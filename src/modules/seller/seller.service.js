import { ObjectId } from "mongodb";
import { getCollection } from "../../config/database.js";
import ApiError from "../../utils/ApiError.js";

const SELLERS = "sellers";
const USERS = "users";

export const ensureSellerIndexes = async () => {
  await getCollection(SELLERS).createIndex({ userId: 1 }, { unique: true });
  await getCollection(SELLERS).createIndex({ status: 1, createdAt: -1 });
};

const findByUserId = async (userId) => {
  if (!ObjectId.isValid(userId)) return null;
  return getCollection(SELLERS).findOne({ userId: new ObjectId(userId) });
};

const findById = async (id) => {
  if (!ObjectId.isValid(id)) return null;
  return getCollection(SELLERS).findOne({ _id: new ObjectId(id) });
};

export const getMySellerProfile = async (userId) => {
  const profile = await findByUserId(userId);
  if (!profile) throw new ApiError(404, "Seller application not found");
  return profile;
};

export const applyAsSeller = async (userId, data) => {
  const existing = await findByUserId(userId);
  const now = new Date();

  if (existing) {
    if (existing.status === "approved") {
      throw new ApiError(409, "Your seller account is already approved");
    }
    if (existing.status === "pending") {
      throw new ApiError(409, "A seller application is already pending review");
    }

    // Re-apply after a rejection.
    const updated = await getCollection(SELLERS).findOneAndUpdate(
      { _id: existing._id },
      {
        $set: {
          ...data,
          status: "pending",
          rejectionReason: "",
          reviewedBy: null,
          reviewedAt: null,
          updatedAt: now,
        },
      },
      { returnDocument: "after" },
    );
    return updated;
  }

  const doc = {
    userId: new ObjectId(userId),
    ...data,
    phone: data.phone || "",
    location: data.location || "",
    status: "pending",
    rejectionReason: "",
    reviewedBy: null,
    reviewedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  const result = await getCollection(SELLERS).insertOne(doc);
  return { ...doc, _id: result.insertedId };
};

export const updateMySellerProfile = async (userId, updates) => {
  const existing = await findByUserId(userId);
  if (!existing) throw new ApiError(404, "Seller application not found");
  if (existing.status === "rejected") {
    throw new ApiError(400, "Submit a new seller application instead of updating a rejected one");
  }

  const result = await getCollection(SELLERS).findOneAndUpdate(
    { _id: existing._id },
    { $set: { ...updates, updatedAt: new Date() } },
    { returnDocument: "after" },
  );
  return result;
};

export const listSellerApplications = async (status) => {
  const filter = status ? { status } : {};
  return getCollection(SELLERS).find(filter).sort({ createdAt: -1 }).toArray();
};

export const decideSellerApplication = async (id, adminId, { decision, reason }) => {
  const application = await findById(id);
  if (!application) throw new ApiError(404, "Seller application not found");

  const status = decision === "approve" ? "approved" : "rejected";
  const now = new Date();

  const updated = await getCollection(SELLERS).findOneAndUpdate(
    { _id: application._id },
    {
      $set: {
        status,
        rejectionReason: status === "rejected" ? reason : "",
        reviewedBy: new ObjectId(adminId),
        reviewedAt: now,
        updatedAt: now,
      },
    },
    { returnDocument: "after" },
  );

  // Keep the user's role consistent with the seller approval state.
  await getCollection(USERS).updateOne(
    { _id: application.userId },
    { $set: { role: status === "approved" ? "seller" : "buyer", updatedAt: now } },
  );

  return updated;
};

export const getApprovedSellerByUserId = async (userId) => {
  const profile = await findByUserId(userId);
  if (profile?.status === "approved") return profile;
  // Idempotent recovery for seller-role users missing a profile document.
  if (!profile) {
    const recovered = await ensureSellerProfileForSellerRole(userId);
    return recovered?.status === "approved" ? recovered : null;
  }
  return null;
};

export const ensureSellerProfileForSellerRole = async (userId) => {
  if (!ObjectId.isValid(userId)) return null;
  const existing = await findByUserId(userId);
  if (existing) return existing;

  const user = await getCollection(USERS).findOne({ _id: new ObjectId(userId) });
  if (!user || user.role !== "seller") return null;

  const now = new Date();
  const doc = {
    userId: new ObjectId(userId),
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
    const result = await getCollection(SELLERS).insertOne(doc);
    return { ...doc, _id: result.insertedId };
  } catch (error) {
    if (error?.code === 11000) return findByUserId(userId);
    throw error;
  }
};
