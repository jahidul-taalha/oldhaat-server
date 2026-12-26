import bcrypt from "bcryptjs";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import config from "../../config/env.js";
import ApiError from "../../utils/ApiError.js";
import {
  assertSelfAssignableRole,
  createUser,
  findUserByEmail,
  findUserById,
  sanitizeUser,
} from "../user/user.service.js";
import { getCollection } from "../../config/database.js";
import { ObjectId } from "mongodb";

const signToken = (user) =>
  jwt.sign(
    { sub: user._id.toString(), role: user.role },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn },
  );

export const register = async ({ name, email, password, role }) => {
  assertSelfAssignableRole(role);

  const existing = await findUserByEmail(email);
  if (existing) {
    throw new ApiError(409, "An account with this email already exists");
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  let user;
  try {
    user = await createUser({ name, email, password: hashedPassword, role });
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError(409, "An account with this email already exists");
    }
    throw error;
  }

  const token = signToken(user);
  return { user: sanitizeUser(user), token };
};

export const login = async ({ email, password }) => {
  const user = await findUserByEmail(email);
  if (!user) {
    throw new ApiError(401, "Invalid email or password");
  }

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    throw new ApiError(401, "Invalid email or password");
  }

  const token = signToken(user);
  return { user: sanitizeUser(user), token };
};

const verifyGoogleCredential = async (credential) => {
  if (!config.googleClientId) {
    throw new ApiError(503, "Google sign-in is not configured on the server");
  }

  const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload) {
    throw new ApiError(401, "Invalid Google credential");
  }

  const aud = payload.aud;
  const email = typeof payload.email === "string" ? payload.email.toLowerCase().trim() : "";
  const emailVerified = payload.email_verified === "true" || payload.email_verified === true;
  const name = typeof payload.name === "string" ? payload.name.trim() : "";
  const picture = typeof payload.picture === "string" ? payload.picture.trim() : "";
  const exp = Number(payload.exp || 0);

  if (aud !== config.googleClientId) {
    throw new ApiError(401, "Google credential was not issued for this application");
  }
  if (!email || !emailVerified) {
    throw new ApiError(401, "Google account email is not verified");
  }
  if (!exp || exp * 1000 < Date.now()) {
    throw new ApiError(401, "Google credential has expired");
  }

  return { email, name: name || email.split("@")[0], avatarUrl: picture };
};

export const loginWithGoogle = async ({ credential }) => {
  const profile = await verifyGoogleCredential(credential);
  let user = await findUserByEmail(profile.email);

  if (!user) {
    const randomPassword = crypto.randomBytes(32).toString("hex");
    const hashedPassword = await bcrypt.hash(randomPassword, 10);
    try {
      user = await createUser({
        name: profile.name,
        email: profile.email,
        password: hashedPassword,
        role: "buyer",
      });
    } catch (error) {
      if (error?.code === 11000) {
        user = await findUserByEmail(profile.email);
      } else {
        throw error;
      }
    }
  }

  // If user has no avatar and Google provides one, store it (non-destructive).
  if (user && !user.avatarUrl && profile.avatarUrl && ObjectId.isValid(user._id.toString())) {
    await getCollection("users").updateOne(
      { _id: new ObjectId(user._id.toString()), $or: [{ avatarUrl: "" }, { avatarUrl: { $exists: false } }] },
      { $set: { avatarUrl: profile.avatarUrl, updatedAt: new Date() } },
    );
    user = await findUserById(user._id.toString());
  }

  const token = signToken(user);
  return { user: sanitizeUser(user), token };
};

export const getMe = async (userId) => {
  const user = await findUserById(userId);
  if (!user) {
    throw new ApiError(404, "User not found");
  }
  return sanitizeUser(user);
};
