import { ObjectId } from "mongodb";
import { getCollection } from "../../config/database.js";
import ApiError from "../../utils/ApiError.js";
import { getPaidOrderForBuyerAndListing } from "../order/order.service.js";

const REVIEWS = "reviews";
const LISTINGS = "listings";

export const ensureReviewIndexes = async () => {
  const col = getCollection(REVIEWS);
  await Promise.all([
    col.createIndex({ listingId: 1, createdAt: -1 }),
    col.createIndex({ buyerId: 1, listingId: 1 }, { unique: true }),
  ]);
};

const toId = (id, name) => {
  if (!ObjectId.isValid(id)) throw new ApiError(400, `Invalid ${name}`);
  return new ObjectId(id);
};

export const createReview = async (buyerId, { listingId, rating, comment }) => {
  const listingObjectId = toId(listingId, "listingId");
  const buyerObjectId = toId(buyerId, "buyerId");

  const listing = await getCollection(LISTINGS).findOne({ _id: listingObjectId });
  if (!listing) throw new ApiError(404, "Listing not found");

  if (listing.sellerId.toString() === buyerId) {
    throw new ApiError(400, "You cannot review your own listing");
  }

  const paidOrder = await getPaidOrderForBuyerAndListing(buyerId, listingId);
  if (!paidOrder) {
    throw new ApiError(403, "You can only review listings you have purchased");
  }

  const existing = await getCollection(REVIEWS).findOne({ listingId: listingObjectId, buyerId: buyerObjectId });
  if (existing) {
    throw new ApiError(409, "You have already reviewed this listing");
  }

  const now = new Date();
  const doc = {
    listingId: listingObjectId,
    buyerId: buyerObjectId,
    sellerId: listing.sellerId,
    orderId: paidOrder._id,
    rating,
    comment,
    createdAt: now,
    updatedAt: now,
  };

  const result = await getCollection(REVIEWS).insertOne(doc);
  return { ...doc, _id: result.insertedId };
};

export const listListingReviews = async (listingId) => {
  const listingObjectId = toId(listingId, "listingId");
  return getCollection(REVIEWS)
    .find({ listingId: listingObjectId })
    .sort({ createdAt: -1 })
    .toArray();
};

export const getListingRatingSummary = async (listingId) => {
  const listingObjectId = toId(listingId, "listingId");
  const rows = await getCollection(REVIEWS)
    .aggregate([
      { $match: { listingId: listingObjectId } },
      { $group: { _id: "$listingId", averageRating: { $avg: "$rating" }, count: { $sum: 1 } } },
    ])
    .toArray();

  const row = rows[0];
  return {
    listingId,
    averageRating: row ? Math.round(row.averageRating * 10) / 10 : 0,
    count: row ? row.count : 0,
  };
};

export const listAllReviewsForAdmin = async () => {
  return getCollection(REVIEWS).aggregate([
    { $sort: { createdAt: -1 } },
    { $limit: 200 },
    { $lookup: { from: "listings", localField: "listingId", foreignField: "_id", as: "listing" } },
    { $lookup: { from: "users", localField: "buyerId", foreignField: "_id", as: "buyer" } },
    { $addFields: {
      listingTitle: { $ifNull: [{ $arrayElemAt: ["$listing.title", 0] }, ""] },
      buyerName: { $ifNull: [{ $arrayElemAt: ["$buyer.name", 0] }, ""] },
      buyerEmail: { $ifNull: [{ $arrayElemAt: ["$buyer.email", 0] }, ""] },
    } },
    { $project: { listing: 0, buyer: 0 } },
  ]).toArray();
};

export const deleteReviewByAdmin = async (reviewId) => {
  const _id = toId(reviewId, "reviewId");
  const result = await getCollection(REVIEWS).deleteOne({ _id });
  if (result.deletedCount === 0) throw new ApiError(404, "Review not found");
  return { _id: reviewId };
};