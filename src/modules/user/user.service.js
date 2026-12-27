import { ObjectId } from "mongodb";
import { getCollection } from "../../config/database.js";
import ApiError from "../../utils/ApiError.js";

const USERS = "users";
const ALLOWED_ROLES = ["buyer", "seller", "admin"];
const SELF_ASSIGNABLE_ROLES = ["buyer", "seller"];

export const ensureUserIndexes = async () => {
  await getCollection(USERS).createIndex({ email: 1 }, { unique: true });
};

export const sanitizeUser = (user) => {
  if (!user) return null;
  const { password, ...safeUser } = user;
  return safeUser;
};

export const assertValidRole = (role) => {
  if (!ALLOWED_ROLES.includes(role)) {
    throw new ApiError(400, "Invalid role");
  }
};

export const assertSelfAssignableRole = (role) => {
  if (!SELF_ASSIGNABLE_ROLES.includes(role)) {
    throw new ApiError(403, "You cannot self-assign this role");
  }
};

export const findUserByEmail = async (email) => {
  return getCollection(USERS).findOne({ email: email.toLowerCase().trim() });
};

export const findUserById = async (id) => {
  if (!ObjectId.isValid(id)) return null;
  return getCollection(USERS).findOne({ _id: new ObjectId(id) });
};

export const createUser = async ({ name, email, password, role }) => {
  const now = new Date();
  const doc = {
    name: name.trim(),
    email: email.toLowerCase().trim(),
    password,
    role,
    avatarUrl: "",
    createdAt: now,
    updatedAt: now,
  };

  const result = await getCollection(USERS).insertOne(doc);
  return { ...doc, _id: result.insertedId };
};

export const updateUserProfile = async (id, updates) => {
  if (!ObjectId.isValid(id)) {
    throw new ApiError(404, "User not found");
  }

  const allowed = {};
  if (typeof updates.name === "string" && updates.name.trim()) {
    allowed.name = updates.name.trim();
  }
  if (typeof updates.avatarUrl === "string") {
    allowed.avatarUrl = updates.avatarUrl.trim();
  }

  if (Object.keys(allowed).length === 0) {
    throw new ApiError(400, "No valid profile fields provided");
  }

  allowed.updatedAt = new Date();

  const result = await getCollection(USERS).findOneAndUpdate(
    { _id: new ObjectId(id) },
    { $set: allowed },
    { returnDocument: "after" },
  );

  if (!result) {
    throw new ApiError(404, "User not found");
  }

  return result;
};

export const getPublicProfile = async (id) => {
  const user = await findUserById(id);
  if (!user) {
    throw new ApiError(404, "User not found");
  }
  return sanitizeUser(user);
};

const LISTINGS = "listings";

export const getWishlist = async (userId) => {
  const user = await findUserById(userId);
  if (!user) throw new ApiError(404, "User not found");
  const ids = Array.isArray(user.wishlist) ? user.wishlist.filter((id) => ObjectId.isValid(id)) : [];
  if (ids.length === 0) return [];
  const listings = await getCollection(LISTINGS).find({ _id: { $in: ids } }).toArray();
  const map = new Map(listings.map((l) => [l._id.toString(), l]));
  // preserve order, skip missing listings
  return ids.map((id) => map.get(id.toString())).filter(Boolean).map((l) => ({
    ...l,
    quantity: typeof l.quantity === "number" ? l.quantity : (l.availability ? 1 : 0),
  }));
};

export const addToWishlist = async (userId, listingId) => {
  if (!ObjectId.isValid(listingId)) throw new ApiError(400, "Invalid listing ID");
  const listing = await getCollection(LISTINGS).findOne({ _id: new ObjectId(listingId) });
  if (!listing) throw new ApiError(404, "Listing not found");
  const userOid = new ObjectId(userId);
  await getCollection(USERS).updateOne(
    { _id: userOid },
    { $addToSet: { wishlist: listing._id }, $set: { updatedAt: new Date() } },
  );
  return { listingId: listing._id.toString(), saved: true };
};

export const removeFromWishlist = async (userId, listingId) => {
  if (!ObjectId.isValid(listingId)) throw new ApiError(400, "Invalid listing ID");
  const userOid = new ObjectId(userId);
  await getCollection(USERS).updateOne(
    { _id: userOid },
    { $pull: { wishlist: new ObjectId(listingId) }, $set: { updatedAt: new Date() } },
  );
  return { listingId: String(listingId), saved: false };
};
export const listUsersForAdmin = async ({ search = "" } = {}) => {
  const filter = {};
  const q = String(search || "").trim();
  if (q) {
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    filter.$or = [{ name: regex }, { email: regex }];
  }
  const users = await getCollection(USERS)
    .find(filter, { projection: { password: 0, wishlist: 0 } })
    .sort({ createdAt: -1 })
    .limit(200)
    .toArray();
  return users.map((u) => ({ ...u, isBlocked: Boolean(u.isBlocked) }));
};

export const setUserBlocked = async ({ actorId, targetUserId, blocked }) => {
  if (!ObjectId.isValid(targetUserId)) throw new ApiError(400, "Invalid user ID");
  if (actorId === String(targetUserId)) {
    throw new ApiError(400, "You cannot block your own account");
  }
  const target = await findUserById(targetUserId);
  if (!target) throw new ApiError(404, "User not found");
  if (target.role === "admin") {
    throw new ApiError(400, "Admin accounts cannot be blocked here");
  }
  const updated = await getCollection(USERS).findOneAndUpdate(
    { _id: target._id },
    { $set: { isBlocked: Boolean(blocked), updatedAt: new Date() } },
    { returnDocument: "after", projection: { password: 0, wishlist: 0 } },
  );
  return { ...updated, isBlocked: Boolean(updated?.isBlocked) };
};