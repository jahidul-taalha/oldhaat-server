import config from "../config/env.js";
import ApiError from "../utils/ApiError.js";

export const notFound = (req, _res, next) => {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};

export const errorHandler = (err, _req, res, _next) => {
  const statusCode = err instanceof ApiError ? err.statusCode : 500;
  const message = err.message || "Internal server error";

  const payload = {
    success: false,
    message,
  };

  if (err instanceof ApiError && err.errors.length > 0) {
    payload.errors = err.errors;
  }

  if (config.nodeEnv !== "production") {
    payload.stack = err.stack;
  }

  if (statusCode >= 500) {
    console.error("Error:", err);
  }

  res.status(statusCode).json(payload);
};
