import config from "../../config/env.js";
import ApiError from "../../utils/ApiError.js";
import { getStripe } from "./stripe.js";
import {
  attachStripeSession,
  createOrderForListing,
  findOrderByStripeSessionId,
  getOrderByIdForUser,
  markOrderPaid,
  markOrderPaymentFailed,
} from "../order/order.service.js";

const getClientBaseUrl = () => {
  const raw = (config.clientUrl || "").trim();
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new ApiError(500, "Stripe checkout is not configured correctly: CLIENT_URL must be a valid absolute http(s) URL");
  }
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new ApiError(500, "Stripe checkout is not configured correctly: CLIENT_URL must use http or https");
  }
  return url.origin;
};

const toAbsoluteHttpUrl = (value) => {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (!["http:", "https:"].includes(url.protocol)) return null;
    return url.toString();
  } catch {
    return null;
  }
};

export const createCheckoutSession = async (user, { listingId, quantity = 1 }) => {
  if (user.role !== "buyer") {
    throw new ApiError(403, "Only buyers can create checkout sessions");
  }

  const stripe = getStripe();
  if (!stripe) {
    throw new ApiError(503, "Stripe is not configured (STRIPE_SECRET_KEY missing)");
  }

  const clientBaseUrl = getClientBaseUrl();
  const order = await createOrderForListing(user.id, listingId, quantity);

  if (order.status === "paid" || order.paymentStatus === "paid") {
    throw new ApiError(409, "This order is already paid");
  }

  // Reuse an existing open checkout session is not reliable without retrieving it; create a new one.
  let session;
  try {
    const imageUrl = toAbsoluteHttpUrl(order.listingSnapshot?.image);
    const unitAmount = Math.round(Number(order.unitPrice ?? order.amount) * 100);
    session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          quantity: Number(order.quantity || 1),
          price_data: {
            currency: (order.currency || "bdt").toLowerCase(),
            unit_amount: unitAmount,
            product_data: {
              name: order.listingSnapshot?.title || "OldHaat listing",
              description: `Condition: ${order.listingSnapshot?.condition || "used"}`,
              ...(imageUrl ? { images: [imageUrl] } : {}),
            },
          },
        },
      ],
      success_url: `${clientBaseUrl}/checkout/success?orderId=${order._id.toString()}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${clientBaseUrl}/checkout/cancel?orderId=${order._id.toString()}`,
      client_reference_id: order._id.toString(),
      metadata: {
        orderId: order._id.toString(),
        listingId: order.listingId.toString(),
        buyerId: order.buyerId.toString(),
        quantity: String(order.quantity || 1),
      },
    });
  } catch (error) {
    // Release reserved inventory if checkout session could not be created.
    try {
      await markOrderPaymentFailed({
        orderId: order._id.toString(),
        sessionId: null,
        eventId: null,
        reason: "payment_failed",
      });
    } catch {
      // preserve original Stripe error
    }
    const message = error?.message || "Unknown Stripe error";
    throw new ApiError(502, `Stripe checkout session could not be created: ${message}`);
  }

  await attachStripeSession(order._id.toString(), {
    sessionId: session.id,
    paymentIntentId: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id,
  });

  return { orderId: order._id, sessionId: session.id, url: session.url };
};

export const handleStripeWebhook = async ({ rawBody, signature }) => {
  const stripe = getStripe();
  if (!stripe) {
    throw new ApiError(503, "Stripe is not configured");
  }
  if (!config.stripeWebhookSecret) {
    throw new ApiError(503, "Stripe webhook secret is not configured");
  }
  if (!signature) {
    throw new ApiError(400, "Missing Stripe signature");
  }

  let event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, config.stripeWebhookSecret);
  } catch (error) {
    throw new ApiError(400, `Webhook signature verification failed: ${error.message}`);
  }

  const object = event.data?.object;

  if (event.type === "checkout.session.completed") {
    const session = object;
    const orderId = session?.metadata?.orderId || session?.client_reference_id;
    if (orderId) {
      const isPaid = session.payment_status === "paid";
      if (isPaid) {
        await markOrderPaid({
          orderId,
          sessionId: session.id,
          paymentIntentId: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id,
          eventId: event.id,
        });
      } else {
        // unpaid but completed event (e.g. async) - record event, don't mark paid
        const order = await findOrderByStripeSessionId(session.id);
        if (order && !order.stripeEventIds?.includes(event.id)) {
          // no-op state change; rely on async_payment_succeeded
        }
      }
    }
  }

  if (event.type === "checkout.session.async_payment_succeeded") {
    const session = object;
    const orderId = session?.metadata?.orderId || session?.client_reference_id;
    if (orderId) {
      await markOrderPaid({
        orderId,
        sessionId: session.id,
        paymentIntentId: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id,
        eventId: event.id,
      });
    }
  }

  if (event.type === "checkout.session.expired") {
    const session = object;
    const orderId = session?.metadata?.orderId || session?.client_reference_id;
    if (orderId) {
      await markOrderPaymentFailed({
        orderId,
        sessionId: session.id,
        eventId: event.id,
        reason: "expired",
      });
    }
  }

  if (event.type === "checkout.session.async_payment_failed") {
    const session = object;
    const orderId = session?.metadata?.orderId || session?.client_reference_id;
    if (orderId) {
      await markOrderPaymentFailed({
        orderId,
        sessionId: session.id,
        eventId: event.id,
        reason: "payment_failed",
      });
    }
  }

  return { received: true, type: event.type, id: event.id };
};

export const getCheckoutStatus = async (user, orderId) => {
  const order = await getOrderByIdForUser(orderId, user);
  return {
    orderId: order._id,
    status: order.status,
    paymentStatus: order.paymentStatus,
    amount: order.amount,
    currency: order.currency,
    quantity: order.quantity || 1,
    listing: order.listingSnapshot,
    paidAt: order.paidAt,
  };
};
