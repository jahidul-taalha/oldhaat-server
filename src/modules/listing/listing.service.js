import { ObjectId } from "mongodb";
import config from "../../config/env.js";
import { getCollection } from "../../config/database.js";
import ApiError from "../../utils/ApiError.js";
import { getCategoryById } from "../category/category.service.js";
import { getApprovedSellerByUserId } from "../seller/seller.service.js";
import { parsePublicListingQuery } from "./listing.validation.js";

const LISTINGS = "listings";
const CATEGORIES = "categories";
const SELLERS = "sellers";

export const ensureListingIndexes = async () => {
  const col = getCollection(LISTINGS);
  await Promise.all([
    col.createIndex({ sellerId: 1, createdAt: -1 }),
    col.createIndex({ status: 1, availability: 1, createdAt: -1 }),
    col.createIndex({ status: 1, availability: 1, price: 1, createdAt: -1 }),
    col.createIndex({ status: 1, availability: 1, categoryId: 1, createdAt: -1 }),
    col.createIndex({ status: 1, availability: 1, condition: 1, createdAt: -1 }),
    col.createIndex({ categoryId: 1 }),
  ]);
};

const normalizeQuantity = (listing) => {
  if (typeof listing?.quantity === "number" && Number.isFinite(listing.quantity)) {
    return Math.max(0, Math.floor(listing.quantity));
  }
  // Backward compatibility for legacy listings without quantity.
  return listing?.availability ? 1 : 0;
};

const withComputedFields = (listing) => {
  const quantity = normalizeQuantity(listing);
  return {
    ...listing,
    quantity,
    availability: quantity > 0 && listing.status === "approved" ? true : Boolean(listing.availability && quantity > 0),
  };
};

const findById = async (id) => {
  if (!ObjectId.isValid(id)) return null;
  return getCollection(LISTINGS).findOne({ _id: new ObjectId(id) });
};

const enrich = async (listings) => {
  if (listings.length === 0) return [];

  const categoryIds = [...new Set(listings.map((l) => l.categoryId?.toString()).filter(Boolean))]
    .map((id) => new ObjectId(id));

  const sellerProfileIds = [...new Set(listings.map((l) => l.sellerProfileId?.toString()).filter(Boolean))]
    .map((id) => new ObjectId(id));
  const sellerUserIds = [...new Set(listings.map((l) => l.sellerId?.toString()).filter(Boolean))]
    .map((id) => new ObjectId(id));

  const sellerQueryOr = [];
  if (sellerProfileIds.length > 0) sellerQueryOr.push({ _id: { $in: sellerProfileIds } });
  if (sellerUserIds.length > 0) sellerQueryOr.push({ userId: { $in: sellerUserIds } });

  const [categories, sellers] = await Promise.all([
    categoryIds.length ? getCollection(CATEGORIES).find({ _id: { $in: categoryIds } }).toArray() : [],
    sellerQueryOr.length ? getCollection(SELLERS).find({ $or: sellerQueryOr }).toArray() : [],
  ]);

  const categoryMap = new Map(categories.map((c) => [c._id.toString(), c]));
  const sellerById = new Map(sellers.map((s) => [s._id.toString(), s]));
  const sellerByUserId = new Map(sellers.map((s) => [s.userId?.toString(), s]));

  return listings.map((raw) => {
    const listing = withComputedFields(raw);
    const seller = sellerById.get(listing.sellerProfileId?.toString()) || sellerByUserId.get(listing.sellerId?.toString()) || null;
    return {
      ...listing,
      category: categoryMap.get(listing.categoryId?.toString()) || null,
      seller: seller ? { id: seller._id, shopName: seller.shopName, location: seller.location || "" } : null,
    };
  });
};

export const listPublicListings = async (query = {}) => {
  const { page, limit, search, categoryId, condition, minPrice, maxPrice, sort } =
    parsePublicListingQuery(query);

  const filter = {
    status: "approved",
    $or: [
      { quantity: { $gt: 0 } },
      { quantity: { $exists: false }, availability: true },
    ],
  };

  if (categoryId) {
    filter.categoryId = new ObjectId(categoryId);
  }
  if (condition) {
    filter.condition = condition;
  }
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    filter.$and = [...(filter.$and || []), { $or: [{ title: regex }, { description: regex }] }];
  }
  if (minPrice !== undefined || maxPrice !== undefined) {
    filter.price = {};
    if (minPrice !== undefined) filter.price.$gte = minPrice;
    if (maxPrice !== undefined) filter.price.$lte = maxPrice;
  }

  const sortMap = {
    newest: { createdAt: -1, _id: -1 },
    price_asc: { price: 1, createdAt: -1, _id: -1 },
    price_desc: { price: -1, createdAt: -1, _id: -1 },
  };
  const sortBy = sortMap[sort];

  const [listings, total] = await Promise.all([
    getCollection(LISTINGS)
      .find(filter)
      .sort(sortBy)
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    getCollection(LISTINGS).countDocuments(filter),
  ]);

  const totalPages = Math.max(Math.ceil(total / limit), 1);

  return {
    items: await enrich(listings),
    meta: {
      total,
      page,
      limit,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
      sort,
    },
  };
};

export const getListingById = async (id, viewer = null) => {
  const listing = await findById(id);
  if (!listing) throw new ApiError(404, "Listing not found");

  const isOwner = viewer && listing.sellerId.toString() === viewer.id;
  const isAdmin = viewer?.role === "admin";
  const isApproved = listing.status === "approved";

  // Approved listings remain viewable (including out-of-stock) so order history links work.
  if (!isApproved && !isOwner && !isAdmin) {
    throw new ApiError(404, "Listing not found");
  }

  const [enriched] = await enrich([listing]);
  return enriched;
};

export const listMyListings = async (userId) => {
  const listings = await getCollection(LISTINGS)
    .find({ sellerId: new ObjectId(userId) })
    .sort({ createdAt: -1 })
    .toArray();
  return enrich(listings);
};

export const listAllListingsForModeration = async (status) => {
  const filter = status ? { status } : {};
  const listings = await getCollection(LISTINGS)
    .find(filter)
    .sort({ createdAt: -1 })
    .toArray();
  return enrich(listings);
};

export const createListing = async (userId, data) => {
  const seller = await getApprovedSellerByUserId(userId);
  if (!seller) {
    throw new ApiError(403, "Only approved sellers can publish listings");
  }

  const category = await getCategoryById(data.categoryId.toString());
  if (!category) throw new ApiError(400, "Selected category does not exist");

  const now = new Date();
  const quantity = typeof data.quantity === "number" ? data.quantity : 1;
  const doc = {
    ...data,
    quantity,
    availability: quantity > 0,
    sellerId: new ObjectId(userId),
    sellerProfileId: seller._id,
    status: "pending",
    moderationReason: "",
    reviewedBy: null,
    reviewedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  const result = await getCollection(LISTINGS).insertOne(doc);
  const [enriched] = await enrich([{ ...doc, _id: result.insertedId }]);
  return enriched;
};

const assertOwnership = (listing, userId, isAdmin = false) => {
  if (!listing) throw new ApiError(404, "Listing not found");
  if (!isAdmin && listing.sellerId.toString() !== userId) {
    throw new ApiError(403, "You do not own this listing");
  }
};

export const updateListing = async (id, userId, data, isAdmin = false) => {
  const listing = await findById(id);
  assertOwnership(listing, userId, isAdmin);

  if (data.categoryId) {
    const category = await getCategoryById(data.categoryId.toString());
    if (!category) throw new ApiError(400, "Selected category does not exist");
  }

  const updates = { ...data, updatedAt: new Date() };

  if ("quantity" in updates) {
    updates.quantity = Math.max(0, Math.floor(Number(updates.quantity)));
    updates.availability = updates.quantity > 0;
  }

  // Content changes require re-moderation; availability/quantity-only toggles do not.
  const contentFields = ["title", "description", "price", "categoryId", "condition", "images"];
  if (!isAdmin && contentFields.some((field) => field in data) && listing.status === "approved") {
    updates.status = "pending";
    updates.moderationReason = "";
  }

  const updated = await getCollection(LISTINGS).findOneAndUpdate(
    { _id: listing._id },
    { $set: updates },
    { returnDocument: "after" },
  );
  const [enriched] = await enrich([updated]);
  return enriched;
};

export const deleteListing = async (id, userId, isAdmin = false) => {
  const listing = await findById(id);
  assertOwnership(listing, userId, isAdmin);
  await getCollection(LISTINGS).deleteOne({ _id: listing._id });
};

export const moderateListing = async (id, adminId, { status, reason }) => {
  const listing = await findById(id);
  if (!listing) throw new ApiError(404, "Listing not found");

  const quantity = normalizeQuantity(listing);
  const updated = await getCollection(LISTINGS).findOneAndUpdate(
    { _id: listing._id },
    {
      $set: {
        status,
        moderationReason: status === "rejected" ? reason : "",
        reviewedBy: new ObjectId(adminId),
        reviewedAt: new Date(),
        updatedAt: new Date(),
        // Keep availability consistent with stock for approved listings.
        availability: status === "approved" ? quantity > 0 : listing.availability,
        quantity,
      },
    },
    { returnDocument: "after" },
  );
  const [enriched] = await enrich([updated]);
  return enriched;
};

export const uploadImage = async (base64Image) => {
  if (!config.imgbbApiKey) {
    throw new ApiError(503, "Image upload is not configured (IMGBB_API_KEY missing)");
  }

  const match = base64Image.match(/^data:([^;]+);base64,(.+)$/);
  const mimeType = match?.[1] || "image/jpeg";
  const data = match?.[2] || base64Image;

  if (!/^image\//.test(mimeType)) {
    throw new ApiError(400, "Only image files are allowed");
  }

  const form = new FormData();
  form.append("key", config.imgbbApiKey);
  form.append("image", data);

  const response = await fetch("https://api.imgbb.com/1/upload", { method: "POST", body: form });
  const payload = await response.json().catch(() => null);

  if (!response.ok || !payload?.success) {
    throw new ApiError(502, payload?.error?.message || "Image upload failed");
  }

  return { url: payload.data.url, deleteUrl: payload.data.delete_url };
};
