import jwt from "jsonwebtoken";
import config from "../config/env.js";
import ApiError from "../utils/ApiError.js";
import { findUserById, sanitizeUser } from "../modules/user/user.service.js";

export const authenticate = async (req, _res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new ApiError(401, "Authentication required");
    }

    const token = authHeader.split(" ")[1];
    if (!token) {
      throw new ApiError(401, "Authentication required");
    }

    let decoded;
    try {
      decoded = jwt.verify(token, config.jwtSecret);
    } catch {
      throw new ApiError(401, "Invalid or expired token");
    }

    const user = await findUserById(decoded.sub);
    if (!user) {
      throw new ApiError(401, "User no longer exists");
    }

    req.user = {
      id: user._id.toString(),
      role: user.role,
      email: user.email,
      name: user.name,
    };

    next();
  } catch (error) {
    next(error);
  }
};
