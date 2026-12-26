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
