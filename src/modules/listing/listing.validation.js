import { ObjectId } from "mongodb";
import ApiError from "../../utils/ApiError.js";

export const CONDITIONS = ["new", "like-new", "good", "fair", "for-parts"];
export const LISTING_STATUSES = ["pending", "approved", "rejected"];

const isHttpUrl = (value) => /^https?:\/\/\S+$/i.test(value);

const validateListingFields = (body, partial = false) => {
  const errors = [];
  const data = {};

  if (body?.title !== undefined || !partial) {
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    if (title.length < 3 || title.length > 120) {
      errors.push("Title must be between 3 and 120 characters");
    } else {
      data.title = title;
    }
  }

  if (body?.description !== undefined || !partial) {
    const description = typeof body?.description === "string" ? body.description.trim() : "";
    if (description.length < 10 || description.length > 5000) {
      errors.push("Description must be between 10 and 5000 characters");
    } else {
      data.description = description;
    }
  }

  if (body?.price !== undefined || !partial) {
    const price = Number(body?.price);
    if (!Number.isFinite(price) || price < 0 || price > 100000000) {
      errors.push("Price must be a non-negative number");
    } else {
      data.price = Math.round(price * 100) / 100;
    }
  }

  if (body?.categoryId !== undefined || !partial) {
    const categoryId = typeof body?.categoryId === "string" ? body.categoryId.trim() : "";
    if (!ObjectId.isValid(categoryId)) {
      errors.push("A valid category is required");
    } else {
      data.categoryId = new ObjectId(categoryId);
    }
  }

  if (body?.condition !== undefined || !partial) {
    const condition = typeof body?.condition === "string" ? body.condition.trim().toLowerCase() : "";
    if (!CONDITIONS.includes(condition)) {
      errors.push(`Condition must be one of: ${CONDITIONS.join(", ")}`);
    } else {
      data.condition = condition;
    }
  }

  if (body?.images !== undefined || !partial) {
    const raw = body?.images;
    const images = Array.isArray(raw)
      ? raw.map((url) => (typeof url === "string" ? url.trim() : ""))
      : typeof raw === "string" && raw.trim()
        ? [raw.trim()]
        : [];

    if (images.length < 1 || images.length > 6) {
      errors.push("Provide between 1 and 6 image URLs");
    } else if (images.some((url) => !isHttpUrl(url))) {
      errors.push("All images must be valid http(s) URLs");
    } else {
      data.images = images;
    }
  }

  if (body?.availability !== undefined) {
    if (typeof body.availability !== "boolean") {
      errors.push("Availability must be a boolean");
    } else {
      data.availability = body.availability;
    }
  }

  if (errors.length > 0) throw new ApiError(400, "Validation failed", errors);
  return data;
};

export const validateCreateListing = (body) => validateListingFields(body, false);

export const validateUpdateListing = (body) => {
  const data = validateListingFields(body, true);
  if (Object.keys(data).length === 0) {
    throw new ApiError(400, "No valid listing fields provided");
  }
  return data;
};

export const validateModeration = (body) => {
  const status = body?.status;
  if (!LISTING_STATUSES.includes(status)) {
    throw new ApiError(400, "Status must be pending, approved, or rejected");
  }
  const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
  if (status === "rejected" && reason.length < 3) {
    throw new ApiError(400, "A rejection reason is required");
  }
  if (reason.length > 500) {
    throw new ApiError(400, "Reason must be at most 500 characters");
  }
  return { status, reason };
};

export const validateImageUpload = (body) => {
  const image = typeof body?.image === "string" ? body.image.trim() : "";
  if (!image) throw new ApiError(400, "Image data is required");
  if (image.length > 8 * 1024 * 1024) {
    throw new ApiError(400, "Image must be under 6 MB");
  }
  return { image };
};
