import ApiError from "../../utils/ApiError.js";

export const validateCheckoutSession = (body) => {
  const listingId = typeof body?.listingId === "string" ? body.listingId.trim() : "";
  if (!listingId) throw new ApiError(400, "listingId is required");
  const quantityRaw = body?.quantity ?? 1;
  const quantity = Number(quantityRaw);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
    throw new ApiError(400, "quantity must be a whole number between 1 and 100");
  }
  return { listingId, quantity };
};
