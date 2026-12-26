import ApiError from "../../utils/ApiError.js";

export const validateCreateOrder = (body) => {
  const listingId = typeof body?.listingId === "string" ? body.listingId.trim() : "";
  if (!listingId) throw new ApiError(400, "listingId is required");
  return { listingId };
};
