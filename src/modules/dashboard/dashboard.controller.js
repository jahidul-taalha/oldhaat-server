import catchAsync from "../../utils/catchAsync.js";
import ApiResponse from "../../utils/ApiResponse.js";
import * as dashboardService from "./dashboard.service.js";

export const getAdminDashboard = catchAsync(async (_req, res) => {
  const data = await dashboardService.getAdminDashboard();
  res.status(200).json(new ApiResponse(200, data, "Admin dashboard fetched"));
});

export const getSellerDashboard = catchAsync(async (req, res) => {
  const data = await dashboardService.getSellerDashboard(req.user.id);
  res.status(200).json(new ApiResponse(200, data, "Seller dashboard fetched"));
});

export const getBuyerDashboard = catchAsync(async (req, res) => {
  const data = await dashboardService.getBuyerDashboard(req.user.id);
  res.status(200).json(new ApiResponse(200, data, "Buyer dashboard fetched"));
});
