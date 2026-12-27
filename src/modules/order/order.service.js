import { ObjectId } from "mongodb";
import { getCollection } from "../../config/database.js";
import ApiError from "../../utils/ApiError.js";

const ORDERS = "orders";
const LISTINGS = "listings";
const USERS = "users";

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

const normalizeListingQuantity = (listing) => {
  if (typeof listing?.quantity === "number" && Number.isFinite(listing.quantity)) {
    return Math.max(0, Math.floor(listing.quantity));
  }
  return listing?.availability ? 1 : 0;
};

const syncListingAvailability = async (listingId) => {
  const col = getCollection(LISTINGS);
  const listing = await col.findOne({ _id: listingId }, { projection: { quantity: 1, availability: 1, status: 1 } });
  if (!listing) return;
  const quantity = normalizeListingQuantity(listing);
  const availability = quantity > 0;
  if (listing.quantity !== quantity || listing.availability !== availability) {
    await col.updateOne({ _id: listingId }, { $set: { quantity, availability, updatedAt: new Date() } });
  }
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

export const listAllOrders = async () => {
  const orders = await getCollection(ORDERS).find({}).sort({ createdAt: -1 }).toArray();
  if (orders.length === 0) return [];

  const userIds = [...new Set(orders.flatMap((o) => [o.buyerId?.toString(), o.sellerId?.toString()]).filter(Boolean))]
    .map((id) => new ObjectId(id));
  const users = userIds.length
    ? await getCollection(USERS).find({ _id: { $in: userIds } }, { projection: { name: 1, email: 1, role: 1 } }).toArray()
    : [];
  const userMap = new Map(users.map((u) => [u._id.toString(), u]));

  return orders.map((o) => {
    const buyer = userMap.get(o.buyerId?.toString());
    const seller = userMap.get(o.sellerId?.toString());
    return {
      ...o,
      buyer: buyer ? { id: buyer._id, name: buyer.name || "", email: buyer.email || "" } : null,
      seller: seller ? { id: seller._id, name: seller.name || "", email: seller.email || "" } : null,
    };
  });
};

export const createOrderForListing = async (buyerId, listingId, requestedQuantity = 1) => {
  const listingObjectId = toObjectId(listingId, "listingId");
  const buyerObjectId = toObjectId(buyerId, "buyerId");
  const quantity = Number(requestedQuantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
    throw new ApiError(400, "Quantity must be a whole number between 1 and 100");
  }

  const existingPending = await getCollection(ORDERS).findOne({
    listingId: listingObjectId,
    buyerId: buyerObjectId,
    status: "pending_payment",
  });
  if (existingPending) {
    // If the same pending order exists for same quantity, reuse it; otherwise keep it (safer than mutating reserved stock).
    if ((existingPending.quantity || 1) === quantity) return existingPending;
    throw new ApiError(409, "You already have a pending payment for this listing. Complete or wait for it to expire before changing quantity.");
  }

  // Atomic reservation: decrement stock only when enough quantity is available.
  const listing = await getCollection(LISTINGS).findOneAndUpdate(
    {
      _id: listingObjectId,
      status: "approved",
      $or: [
        { quantity: { $gte: quantity } },
        { quantity: { $exists: false }, availability: true, ...(quantity === 1 ? {} : { _id: null }) },
      ],
    },
    [
      {
        $set: {
          quantity: {
            $subtract: [
              { $ifNull: ["$quantity", { $cond: ["$availability", 1, 0] }] },
              quantity,
            ],
          },
          updatedAt: new Date(),
        },
      },
      {
        $set: {
          availability: { $gt: ["$quantity", 0] },
        },
      },
    ],
    { returnDocument: "after" },
  );

  if (!listing) {
    const exists = await getCollection(LISTINGS).findOne({ _id: listingObjectId });
    if (!exists) throw new ApiError(404, "Listing not found");
    const availableQty = normalizeListingQuantity(exists);
    if (exists.status !== "approved") throw new ApiError(409, "This listing is not available for purchase");
    if (availableQty < quantity) {
      throw new ApiError(409, availableQty > 0 ? `Only ${availableQty} unit(s) available` : "This listing is out of stock");
    }
    throw new ApiError(409, "This listing is not available for purchase");
  }

  if (listing.sellerId.toString() === buyerId) {
    // release reservation
    await getCollection(LISTINGS).updateOne(
      { _id: listing._id },
      [{ $set: { quantity: { $add: [{ $ifNull: ["$quantity", 0] }, quantity] }, availability: true, updatedAt: new Date() } }],
    );
    throw new ApiError(400, "You cannot purchase your own listing");
  }

  const unitPrice = Number(listing.price);
  const now = new Date();
  const order = {
    listingId: listing._id,
    buyerId: buyerObjectId,
    sellerId: listing.sellerId,
    quantity,
    unitPrice,
    listingSnapshot: {
      title: listing.title,
      price: unitPrice,
      image: listing.images?.[0] || "",
      condition: listing.condition,
      quantity,
      listingId: listing._id.toString(),
    },
    amount: Math.round(unitPrice * quantity * 100) / 100,
    currency: "bdt",
    status: "pending_payment",
    paymentStatus: "unpaid",
    fulfillmentStatus: "pending",
    stripeSessionId: null,
    stripePaymentIntentId: null,
    stripeEventIds: [],
    inventoryReserved: true,
    inventoryRestored: false,
    createdAt: now,
    updatedAt: now,
    paidAt: null,
  };

  try {
    const result = await getCollection(ORDERS).insertOne(order);
    return { ...order, _id: result.insertedId };
  } catch (error) {
    await getCollection(LISTINGS).updateOne(
      { _id: listing._id },
      [{ $set: { quantity: { $add: [{ $ifNull: ["$quantity", 0] }, quantity] }, availability: true, updatedAt: new Date() } }],
    );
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

export const markOrderPaid = async ({ orderId, sessionId, paymentIntentId, eventId }) => {
  const order = await findById(orderId);
  if (!order) return null;
  if (eventId && order.stripeEventIds?.includes(eventId)) return order; // idempotent
  if (order.status === "paid" || order.paymentStatus === "paid") {
    if (eventId) {
      await getCollection(ORDERS).updateOne({ _id: order._id }, { $addToSet: { stripeEventIds: eventId } });
    }
    return await findById(orderId);
  }

  // Payment is source of truth: mark paid. Inventory was already reserved atomically at order creation.
  const updated = await getCollection(ORDERS).findOneAndUpdate(
    { _id: order._id, status: { $ne: "paid" } },
    {
      $set: {
        status: "paid",
        paymentStatus: "paid",
        fulfillmentStatus: order.fulfillmentStatus && order.fulfillmentStatus !== "pending" ? order.fulfillmentStatus : "paid",
        stripeSessionId: sessionId || order.stripeSessionId,
        stripePaymentIntentId: paymentIntentId || order.stripePaymentIntentId,
        paidAt: new Date(),
        updatedAt: new Date(),
      },
      ...(eventId ? { $addToSet: { stripeEventIds: eventId } } : {}),
    },
    { returnDocument: "after" },
  );

  // Ensure listing availability reflects remaining stock (no double-decrement).
  await syncListingAvailability(order.listingId);
  return updated || (await findById(orderId));
};

export const markOrderPaymentFailed = async ({ orderId, sessionId, eventId, reason = "payment_failed" }) => {
  const order = await findById(orderId);
  if (!order) return null;
  if (eventId && order.stripeEventIds?.includes(eventId)) return order;
  if (order.status === "paid" || order.paymentStatus === "paid") return order; // never downgrade a paid order

  const nextStatus = reason === "expired" ? "cancelled" : "payment_failed";
  const nextPaymentStatus = reason === "expired" ? "expired" : "failed";

  const updated = await getCollection(ORDERS).findOneAndUpdate(
    { _id: order._id, status: { $ne: "paid" } },
    {
      $set: {
        status: nextStatus,
        paymentStatus: nextPaymentStatus,
        stripeSessionId: sessionId || order.stripeSessionId,
        updatedAt: new Date(),
      },
      ...(eventId ? { $addToSet: { stripeEventIds: eventId } } : {}),
    },
    { returnDocument: "after" },
  );

  // Restore reserved inventory once.
  const fresh = updated || (await findById(orderId));
  if (fresh && !fresh.inventoryRestored) {
    const qty = Number(fresh.quantity || 1);
    const restored = await getCollection(ORDERS).findOneAndUpdate(
      { _id: fresh._id, inventoryRestored: { $ne: true }, status: { $ne: "paid" } },
      { $set: { inventoryRestored: true, inventoryReserved: false, updatedAt: new Date() } },
      { returnDocument: "after" },
    );
    if (restored) {
      await getCollection(LISTINGS).updateOne(
        { _id: fresh.listingId },
        [
          {
            $set: {
              quantity: { $add: [{ $ifNull: ["$quantity", { $cond: ["$availability", 1, 0] }] }, qty] },
              updatedAt: new Date(),
            },
          },
          { $set: { availability: { $gt: ["$quantity", 0] } } },
        ],
      );
    }
  }

  return await findById(orderId);
};

export const getPaidOrderForBuyerAndListing = async (buyerId, listingId) => {
  if (!ObjectId.isValid(buyerId) || !ObjectId.isValid(listingId)) return null;
  return getCollection(ORDERS).findOne({
    buyerId: new ObjectId(buyerId),
    listingId: new ObjectId(listingId),
    status: "paid",
  });
};

const ALLOWED_FULFILLMENT = {
  paid: ["confirmed"],
  confirmed: ["shipped"],
  shipped: ["delivered"],
};

export const updateOrderFulfillmentStatus = async (orderId, user, nextStatus) => {
  const order = await getOrderByIdForUser(orderId, user);
  const isSeller = order.sellerId.toString() === user.id;
  const isAdmin = user.role === "admin";
  if (!isSeller && !isAdmin) throw new ApiError(403, "You do not have access to this order");
  if (order.paymentStatus !== "paid" || order.status === "pending_payment") {
    throw new ApiError(409, "Only paid orders can be updated for fulfillment");
  }

  const current = order.status;
  const allowed = ALLOWED_FULFILLMENT[current] || [];
  if (!allowed.includes(nextStatus)) {
    throw new ApiError(400, `Cannot change order status from ${current} to ${nextStatus}`);
  }

  const updated = await getCollection(ORDERS).findOneAndUpdate(
    { _id: order._id },
    { $set: { status: nextStatus, fulfillmentStatus: nextStatus, updatedAt: new Date() } },
    { returnDocument: "after" },
  );
  return updated;
};

export const confirmOrderDeliveryByBuyer = async (orderId, user) => {
  const order = await getOrderByIdForUser(orderId, user);
  if (order.buyerId.toString() !== user.id) {
    throw new ApiError(403, "Only the buyer who owns this order can confirm delivery");
  }
  if (order.paymentStatus !== "paid") {
    throw new ApiError(409, "Only paid orders can be confirmed as delivered");
  }
  if (order.status !== "shipped") {
    throw new ApiError(409, "Only shipped orders can be confirmed as delivered");
  }

  const updated = await getCollection(ORDERS).findOneAndUpdate(
    { _id: order._id, buyerId: order.buyerId, status: "shipped", paymentStatus: "paid" },
    { $set: { status: "delivered", fulfillmentStatus: "delivered", deliveredAt: new Date(), updatedAt: new Date() } },
    { returnDocument: "after" },
  );
  if (!updated) throw new ApiError(409, "Order could not be confirmed for delivery");
  return updated;
};
