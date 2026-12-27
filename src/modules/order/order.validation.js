import ApiError from "../../utils/ApiError.js";

export const validateCreateOrder = (body) => {
  const listingId = typeof body?.listingId === "string" ? body.listingId.trim() : "";
  if (!listingId) throw new ApiError(400, "listingId is required");
  const quantityRaw = body?.quantity ?? 1;
  const quantity = Number(quantityRaw);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
    throw new ApiError(400, "quantity must be a whole number between 1 and 100");
  }
  return { listingId, quantity };
};

export const FULFILLMENT_STATUSES = ["confirmed", "shipped", "delivered"];

export const validateOrderStatusUpdate = (body) => {
  const status = typeof body?.status === "string" ? body.status.trim().toLowerCase() : "";
  if (!FULFILLMENT_STATUSES.includes(status)) {
    throw new ApiError(400, `Status must be one of: ${FULFILLMENT_STATUSES.join(", ")}`);
  }
  return { status };
};
