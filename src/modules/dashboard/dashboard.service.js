import { ObjectId } from "mongodb";
import { getCollection } from "../../config/database.js";
import ApiError from "../../utils/ApiError.js";

const USERS = "users";
const SELLERS = "sellers";
const LISTINGS = "listings";
const ORDERS = "orders";
const REVIEWS = "reviews";

const toId = (id) => new ObjectId(id);
const safeUserProjection = { projection: { password: 0 } };

const toMap = (rows) => Object.fromEntries(rows.map((r) => [r._id || "unknown", r.count]));

export const getAdminDashboard = async () => {
  const usersCol = getCollection(USERS);
  const sellersCol = getCollection(SELLERS);
  const listingsCol = getCollection(LISTINGS);
  const ordersCol = getCollection(ORDERS);

  const [
    totalUsers,
    totalSellers,
    totalListings,
    pendingSellerApplications,
    pendingListingApprovals,
    ordersByStatus,
    paymentsByStatus,
    revenueAgg,
    revenueByMonth,
    recentUsers,
    recentSellerApplications,
    recentListings,
    recentOrders,
  ] = await Promise.all([
    usersCol.countDocuments({}),
    usersCol.countDocuments({ role: "seller" }),
    listingsCol.countDocuments({}),
    sellersCol.countDocuments({ status: "pending" }),
    listingsCol.countDocuments({ status: "pending" }),
    ordersCol.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]).toArray(),
    ordersCol.aggregate([{ $group: { _id: "$paymentStatus", count: { $sum: 1 } } }]).toArray(),
    ordersCol.aggregate([
      { $match: { paymentStatus: "paid" } },
      { $group: { _id: null, totalRevenue: { $sum: "$amount" }, paidOrders: { $sum: 1 } } },
    ]).toArray(),
    ordersCol.aggregate([
      { $match: { paymentStatus: "paid", paidAt: { $type: "date" } } },
      { $group: { _id: { y: { $year: "$paidAt" }, m: { $month: "$paidAt" } }, revenue: { $sum: "$amount" }, orders: { $sum: 1 } } },
      { $sort: { "_id.y": -1, "_id.m": -1 } },
      { $limit: 6 },
    ]).toArray(),
    usersCol.find({}, { ...safeUserProjection, sort: { createdAt: -1 }, limit: 8 }).toArray(),
    sellersCol.find({}, { sort: { createdAt: -1 }, limit: 8 }).toArray(),
    listingsCol.find({}, { sort: { createdAt: -1 }, limit: 8 }).toArray(),
    ordersCol.aggregate([
      { $sort: { createdAt: -1 } },
      { $limit: 8 },
      { $lookup: { from: "users", localField: "buyerId", foreignField: "_id", as: "buyer" } },
      { $lookup: { from: "users", localField: "sellerId", foreignField: "_id", as: "seller" } },
      { $addFields: {
          buyerName: { $ifNull: [{ $arrayElemAt: ["$buyer.name", 0] }, ""] },
          buyerEmail: { $ifNull: [{ $arrayElemAt: ["$buyer.email", 0] }, ""] },
          sellerName: { $ifNull: [{ $arrayElemAt: ["$seller.name", 0] }, ""] },
      } },
      { $project: { buyer: 0, seller: 0 } },
    ]).toArray(),
  ]);

  const revenue = revenueAgg[0] || { totalRevenue: 0, paidOrders: 0 };
  const ordersStatusMap = toMap(ordersByStatus);

  return {
    summary: {
      totalUsers,
      totalSellers,
      totalListings,
      pendingSellerApplications,
      pendingListingApprovals,
      totalOrders: Object.values(ordersStatusMap).reduce((a, b) => a + b, 0),
      paidOrders: revenue.paidOrders || 0,
      totalRevenue: revenue.totalRevenue || 0,
    },
    ordersByStatus: ordersStatusMap,
    paymentsByStatus: toMap(paymentsByStatus),
    revenueByMonth: revenueByMonth
      .map((r) => ({
        month: `${r._id.y}-${String(r._id.m).padStart(2, "0")}`,
        revenue: r.revenue,
        orders: r.orders,
      }))
      .reverse(),
    recentUsers,
    recentSellerApplications,
    recentListings,
    recentOrders,
  };
};

const ensureSellerProfile = async (userId) => {
  const sellerId = toId(userId);
  const sellersCol = getCollection(SELLERS);
  const existing = await sellersCol.findOne({ userId: sellerId });
  if (existing) return existing;

  const user = await getCollection(USERS).findOne({ _id: sellerId });
  if (!user || user.role !== "seller") return null;

  const now = new Date();
  const doc = {
    userId: sellerId,
    shopName: user.name ? `${user.name}'s Shop` : "Seller Shop",
    description: "Seller profile recovered automatically. Please update your shop details.",
    phone: "",
    location: "",
    status: "approved",
    rejectionReason: "",
    reviewedBy: null,
    reviewedAt: now,
    recovered: true,
    createdAt: now,
    updatedAt: now,
  };
  try {
    const result = await sellersCol.insertOne(doc);
    return { ...doc, _id: result.insertedId };
  } catch (error) {
    if (error?.code === 11000) return sellersCol.findOne({ userId: sellerId });
    throw error;
  }
};

export const getSellerDashboard = async (userId) => {
  const sellerId = toId(userId);
  const sellersCol = getCollection(SELLERS);
  const listingsCol = getCollection(LISTINGS);
  const ordersCol = getCollection(ORDERS);

  const seller = await ensureSellerProfile(userId);
  if (!seller) throw new ApiError(404, "Seller profile not found. Please complete your seller application first.");

  const [listingStats, ordersByStatus, revenueAgg, revenueByMonth, recentListings, recentOrders] = await Promise.all([
    listingsCol.aggregate([{ $match: { sellerId } }, { $group: { _id: "$status", count: { $sum: 1 } } }]).toArray(),
    ordersCol.aggregate([{ $match: { sellerId } }, { $group: { _id: "$status", count: { $sum: 1 }, amount: { $sum: "$amount" } } }]).toArray(),
    ordersCol.aggregate([
      { $match: { sellerId, paymentStatus: "paid" } },
      { $group: { _id: null, totalRevenue: { $sum: "$amount" }, paidOrders: { $sum: 1 } } },
    ]).toArray(),
    ordersCol.aggregate([
      { $match: { sellerId, paymentStatus: "paid", paidAt: { $type: "date" } } },
      { $group: { _id: { y: { $year: "$paidAt" }, m: { $month: "$paidAt" } }, revenue: { $sum: "$amount" }, orders: { $sum: 1 } } },
      { $sort: { "_id.y": -1, "_id.m": -1 } },
      { $limit: 6 },
    ]).toArray(),
    listingsCol.find({ sellerId }).sort({ createdAt: -1 }).limit(8).toArray(),
    ordersCol.find({ sellerId }).sort({ createdAt: -1 }).limit(8).toArray(),
  ]);

  const listingMap = toMap(listingStats);
  const revenue = revenueAgg[0] || { totalRevenue: 0, paidOrders: 0 };

  return {
    seller,
    summary: {
      totalListings: listingStats.reduce((a, r) => a + r.count, 0),
      approvedListings: listingMap.approved || 0,
      pendingListings: listingMap.pending || 0,
      rejectedListings: listingMap.rejected || 0,
      totalOrders: ordersByStatus.reduce((a, r) => a + r.count, 0),
      paidOrders: revenue.paidOrders || 0,
      totalRevenue: revenue.totalRevenue || 0,
    },
    listingStats: listingMap,
    ordersByStatus: toMap(ordersByStatus),
    revenueByMonth: revenueByMonth
      .map((r) => ({
        month: `${r._id.y}-${String(r._id.m).padStart(2, "0")}`,
        revenue: r.revenue,
        orders: r.orders,
      }))
      .reverse(),
    recentListings,
    recentOrders,
  };
};

export const getBuyerDashboard = async (userId) => {
  const buyerId = toId(userId);
  const usersCol = getCollection(USERS);
  const ordersCol = getCollection(ORDERS);
  const reviewsCol = getCollection(REVIEWS);

  const [user, orderStats, spendingAgg, recentOrders, recentReviews, totalReviews] = await Promise.all([
    usersCol.findOne({ _id: buyerId }, safeUserProjection),
    ordersCol.aggregate([{ $match: { buyerId } }, { $group: { _id: "$status", count: { $sum: 1 } } }]).toArray(),
    ordersCol.aggregate([
      { $match: { buyerId, paymentStatus: "paid" } },
      { $group: { _id: null, totalSpent: { $sum: "$amount" }, paidOrders: { $sum: 1 } } },
    ]).toArray(),
    ordersCol.find({ buyerId }).sort({ createdAt: -1 }).limit(10).toArray(),
    reviewsCol.find({ buyerId }).sort({ createdAt: -1 }).limit(10).toArray(),
    reviewsCol.countDocuments({ buyerId }),
  ]);

  if (!user) throw new ApiError(404, "User not found");
  const ordersMap = toMap(orderStats);
  const spending = spendingAgg[0] || { totalSpent: 0, paidOrders: 0 };

  return {
    profile: user,
    summary: {
      totalOrders: orderStats.reduce((a, r) => a + r.count, 0),
      paidOrders: spending.paidOrders || 0,
      pendingOrders: ordersMap.pending_payment || 0,
      cancelledOrders: (ordersMap.cancelled || 0) + (ordersMap.payment_failed || 0),
      totalSpent: spending.totalSpent || 0,
      totalReviews,
    },
    ordersByStatus: ordersMap,
    recentOrders,
    recentReviews,
  };
};
