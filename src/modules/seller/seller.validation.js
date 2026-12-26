import ApiError from "../../utils/ApiError.js";

const validateApplicationFields = (body, partial = false) => {
  const errors = [];
  const updates = {};

  if (body?.shopName !== undefined || !partial) {
    const shopName = typeof body?.shopName === "string" ? body.shopName.trim() : "";
    if (shopName.length < 2 || shopName.length > 80) {
      errors.push("Shop name must be between 2 and 80 characters");
    } else {
      updates.shopName = shopName;
    }
  }

  if (body?.description !== undefined || !partial) {
    const description = typeof body?.description === "string" ? body.description.trim() : "";
    if (description.length < 10 || description.length > 1000) {
      errors.push("Description must be between 10 and 1000 characters");
    } else {
      updates.description = description;
    }
  }

  for (const field of ["phone", "location"]) {
    if (body?.[field] !== undefined) {
      const value = typeof body[field] === "string" ? body[field].trim() : "";
      const max = field === "phone" ? 30 : 120;
      if (value.length > max) {
        errors.push(`${field} must be at most ${max} characters`);
      } else {
        updates[field] = value;
      }
    }
  }

  if (errors.length > 0) throw new ApiError(400, "Validation failed", errors);
  return updates;
};

export const validateSellerApplication = (body) => validateApplicationFields(body, false);

export const validateSellerProfileUpdate = (body) => {
  const updates = validateApplicationFields(body, true);
  if (Object.keys(updates).length === 0) {
    throw new ApiError(400, "No valid profile fields provided");
  }
  return updates;
};

export const validateSellerDecision = (body) => {
  const decision = body?.decision;
  if (!["approve", "reject"].includes(decision)) {
    throw new ApiError(400, "Decision must be either approve or reject");
  }
  const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
  if (decision === "reject" && reason.length < 3) {
    throw new ApiError(400, "A rejection reason is required");
  }
  if (reason.length > 500) {
    throw new ApiError(400, "Reason must be at most 500 characters");
  }
  return { decision, reason };
};
