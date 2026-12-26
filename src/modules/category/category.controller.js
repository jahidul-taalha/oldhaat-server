import catchAsync from "../../utils/catchAsync.js";
import ApiResponse from "../../utils/ApiResponse.js";
import * as categoryService from "./category.service.js";

export const list = catchAsync(async (_req, res) => {
  const categories = await categoryService.listCategories();
  res.status(200).json(new ApiResponse(200, categories, "Categories fetched successfully"));
});

export const create = catchAsync(async (req, res) => {
  const category = await categoryService.createCategory(req.body);
  res.status(201).json(new ApiResponse(201, category, "Category created successfully"));
});
