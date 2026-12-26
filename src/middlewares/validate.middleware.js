import ApiError from "../utils/ApiError.js";

export const validate = (validator) => (req, _res, next) => {
  try {
    const result = validator(req.body);
    req.body = result;
    next();
  } catch (error) {
    if (error instanceof ApiError) return next(error);
    next(new ApiError(400, error.message || "Validation failed"));
  }
};
