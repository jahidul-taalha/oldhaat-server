import ApiError from "../../utils/ApiError.js";

export const validateCreateReview = (body) => {
  const listingId = typeof body?.listingId === "string" ? body.listingId.trim() : "";
  const rating = Number(body?.rating);
  const comment = typeof body?.comment === "string" ? body.comment.trim() : "";

  const errors = [];
  if (!listingId) errors.push("listingId is required");
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) errors.push("rating must be an integer between 1 and 5");
  if (comment.length < 3 || comment.length > 1000) errors.push("comment must be between 3 and 1000 characters");
  if (errors.length > 0) throw new ApiError(400, "Validation failed", errors);

  return { listingId, rating, comment };
};
