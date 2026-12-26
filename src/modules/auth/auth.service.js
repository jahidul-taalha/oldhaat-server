import bcrypt from "bcryptjs";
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

export const getMe = async (userId) => {
  const user = await findUserById(userId);
  if (!user) {
    throw new ApiError(404, "User not found");
  }
  return sanitizeUser(user);
};
