import ApiError from "../../utils/ApiError.js";

const slugify = (value) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export const validateCreateCategory = (body) => {
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const description = typeof body?.description === "string" ? body.description.trim() : "";
  const slug = typeof body?.slug === "string" && body.slug.trim() ? slugify(body.slug) : slugify(name);

  const errors = [];
  if (name.length < 2 || name.length > 60) errors.push("Category name must be 2-60 characters");
  if (!slug) errors.push("Category slug is invalid");
  if (description.length > 300) errors.push("Description must be at most 300 characters");

  if (errors.length > 0) throw new ApiError(400, "Validation failed", errors);
  return { name, slug, description };
};
