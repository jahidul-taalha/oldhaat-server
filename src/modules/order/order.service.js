import { ObjectId } from "mongodb";
import { getCollection } from "../../config/database.js";
import ApiError from "../../utils/ApiError.js";

const ORDERS = "orders";
const LISTINGS = "listings";

export const ensureOrderIndexes = async () => {
  const col = getCollection(ORDERS);
  await Promise.all([
    col.createIndex({ buyerId: 1, createdAt: -1 }),
    col.createIndex({ sellerId: 1, createdAt: -1 }),
    col.createIndex({ listingId: 1, createdAt: -1 }),
    col.createIndex(
      { stripeSessionId: 1 },
      { unique: true, partialFilterExpression: { stripeSessionId: { $type: "string" } } },
    ),
    col.createIndex({ stripeEventIds: 1 }),
  ]);
};

const toObjectId = (id, name = "id") => {
  if (!ObjectId.isValid(id)) throw new ApiError(400, `Invalid ${name}`);
  return new ObjectId(id);
};

const findById = async (id) => {
  if (!ObjectId.isValid(id)) return null;
  return getCollection(ORDERS).findOne({ _id: new ObjectId(id) });
};

export const getOrderByIdForUser = async (id, user) => {
  const order = await findById(id);
  if (!order) throw new ApiError(404, "Order not found");
  const isBuyer = order.buyerId.toString() === user.id;
  const isSeller = order.sellerId.toString() === user.id;
  const isAdmin = user.role === "admin";
  if (!isBuyer && !isSeller && !isAdmin) {
    throw new ApiError(403, "You do not have access to this order");
  }
  return order;
};

export const listMyOrders = async (buyerId) => {
  return getCollection(ORDERS)
    .find({ buyerId: toObjectId(buyerId, "buyerId") })
    .sort({ createdAt: -1 })
    .toArray();
};

export const listSellerOrders = async (sellerId) => {
  return getCollection(ORDERS)
    .find({ sellerId: toObjectId(sellerId, "sellerId") })
    .sort({ createdAt: -1 })
    .toArray();
};

export const createOrderForListing = async (buyerId, listingId) => {
  const listingObjectId = toObjectId(listingId, "listingId");
  const buyerObjectId = toObjectId(buyerId, "buyerId");

  const existingPending = await getCollection(ORDERS).findOne({
    listingId: listingObjectId,
    buyerId: buyerObjectId,
    status: "pending_payment",
  });
  if (existingPending) return existingPending;

  // Atomically reserve the listing so it cannot be purchased twice.
  const listing = await getCollection(LISTINGS).findOneAndUpdate(
    { _id: listingObjectId, status: "approved", availability: true },
    { $set: { availability: false, updatedAt: new Date() } },
    { returnDocument: "after" },
  );

  if (!listing) {
    const exists = await getCollection(LISTINGS).findOne({ _id: listingObjectId });
    if (!exists) throw new ApiError(404, "Listing not found");
    if (exists.status !== "approved" || !exists.availability) {
      throw new ApiError(409, "This listing is not available for purchase");
    }
    throw new ApiError(409, "This listing is not available for purchase");
  }

  if (listing.sellerId.toString() === buyerId) {
    // release reservation
    await getCollection(LISTINGS).updateOne({ _id: listing._id }, { $set: { availability: true, updatedAt: new Date() } });
    throw new ApiError(400, "You cannot purchase your own listing");
  }

  const now = new Date();
  const order = {
    listingId: listing._id,
    buyerId: buyerObjectId,
    sellerId: listing.sellerId,
    listingSnapshot: {
      title: listing.title,
      price: listing.price,
      image: listing.images?.[0] || "",
      condition: listing.condition,
    },
    amount: listing.price,
    currency: "bdt",
    status: "pending_payment",
    paymentStatus: "unpaid",
    stripeSessionId: null,
    stripePaymentIntentId: null,
    stripeEventIds: [],
    createdAt: now,
    updatedAt: now,
    paidAt: null,
  };

  try {
    const result = await getCollection(ORDERS).insertOne(order);
    return { ...order, _id: result.insertedId };
  } catch (error) {
    await getCollection(LISTINGS).updateOne({ _id: listing._id }, { $set: { availability: true, updatedAt: new Date() } });
    throw error;
  }
};

export const attachStripeSession = async (orderId, { sessionId, paymentIntentId }) => {
  return getCollection(ORDERS).findOneAndUpdate(
    { _id: toObjectId(orderId, "orderId") },
    {
      $set: {
        stripeSessionId: sessionId,
        stripePaymentIntentId: paymentIntentId || null,
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" },
  );
};

export const findOrderByStripeSessionId = async (sessionId) => {
  return getCollection(ORDERS).findOne({ stripeSessionId: sessionId });
};

const hasStripeEvent = async (orderId, eventId) => {
  const order = await getCollection(ORDERS).findOne({ _id: orderId, stripeEventIds: eventId });
  return !!order;
};

export const markOrderPaid = async ({ orderId, sessionId, paymentIntentId, eventId }) => {
  const order = await findById(orderId);
  if (!order) return null;
  if (eventId && order.stripeEventIds?.includes(eventId)) return order; // idempotent
  if (order.status === "paid") return order;

  const updated = await getCollection(ORDERS).findOneAndUpdate(
    { _id: order._id, status: { $ne: "paid" } },
    {
      $set: {
        status: "paid",
        paymentStatus: "paid",
        stripeSessionId: sessionId || order.stripeSessionId,
        stripePaymentIntentId: paymentIntentId || order.stripePaymentIntentId,
        paidAt: new Date(),
        updatedAt: new Date(),
      },
      ...(eventId ? { $addToSet: { stripeEventIds: eventId } } : {}),
    },
    { returnDocument: "after" },
  );

  // Listing stays unavailable (sold).
  return updated || (await findById(orderId));
};

export const markOrderPaymentFailed = async ({ orderId, sessionId, eventId, reason = "payment_failed" }) => {
  const order = await findById(orderId);
  if (!order) return null;
  if (eventId && order.stripeEventIds?.includes(eventId)) return order;
  if (order.status === "paid") return order; // never downgrade a paid order

  const updated = await getCollection(ORDERS).findOneAndUpdate(
    { _id: order._id, status: { $ne: "paid" } },
    {
      $set: {
        status: reason === "expired" ? "cancelled" : "payment_failed",
        paymentStatus: reason === "expired" ? "expired" : "failed",
        stripeSessionId: sessionId || order.stripeSessionId,
        updatedAt: new Date(),
      },
      ...(eventId ? { $addToSet: { stripeEventIds: eventId } } : {}),
    },
    { returnDocument: "after" },
  );

  // Release listing reservation for failed/cancelled unpaid orders.
  await getCollection(LISTINGS).updateOne(
    { _id: order.listingId, availability: false },
    { $set: { availability: true, updatedAt: new Date() } },
  );

  return updated || (await findById(orderId));
};

export const getPaidOrderForBuyerAndListing = async (buyerId, listingId) => {
  if (!ObjectId.isValid(buyerId) || !ObjectId.isValid(listingId)) return null;
  return getCollection(ORDERS).findOne({
    buyerId: new ObjectId(buyerId),
    listingId: new ObjectId(listingId),
    status: "paid",
  });
};
