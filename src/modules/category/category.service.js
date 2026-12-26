import { ObjectId } from "mongodb";
import { getCollection } from "../../config/database.js";
import ApiError from "../../utils/ApiError.js";

const CATEGORIES = "categories";

export const ensureCategoryIndexes = async () => {
  await getCollection(CATEGORIES).createIndex({ slug: 1 }, { unique: true });
};

export const listCategories = async () => {
  return getCollection(CATEGORIES).find({}).sort({ name: 1 }).toArray();
};

export const getCategoryById = async (id) => {
  if (!ObjectId.isValid(id)) return null;
  return getCollection(CATEGORIES).findOne({ _id: new ObjectId(id) });
};

export const createCategory = async ({ name, slug, description }) => {
  const doc = { name, slug, description, createdAt: new Date() };
  try {
    const result = await getCollection(CATEGORIES).insertOne(doc);
    return { ...doc, _id: result.insertedId };
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError(409, "A category with this name or slug already exists");
    }
    throw error;
  }
};
