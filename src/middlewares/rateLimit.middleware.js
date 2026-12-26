import ApiError from "../utils/ApiError.js";

const buckets = new Map();
const WINDOW_MS = 60 * 1000;
const MAX_REQUESTS = 20;

export const rateLimit = (req, _res, next) => {
  const ip = req.ip || req.socket?.remoteAddress || "unknown";
  const now = Date.now();
  const entry = buckets.get(ip);

  if (!entry || entry.resetAt <= now) {
    buckets.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return next();
  }

  if (entry.count >= MAX_REQUESTS) {
    return next(new ApiError(429, "Too many requests. Please wait a moment and try again."));
  }

  entry.count += 1;
  next();
};
