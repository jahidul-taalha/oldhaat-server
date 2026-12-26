import catchAsync from "../../utils/catchAsync.js";
import ApiResponse from "../../utils/ApiResponse.js";
import * as sellerService from "./seller.service.js";

export const apply = catchAsync(async (req, res) => {
  const application = await sellerService.applyAsSeller(req.user.id, req.body);
  res.status(201).json(new ApiResponse(201, application, "Seller application submitted"));
});

export const getMyProfile = catchAsync(async (req, res) => {
  const profile = await sellerService.getMySellerProfile(req.user.id);
  res.status(200).json(new ApiResponse(200, profile, "Seller profile fetched"));
});

export const updateMyProfile = catchAsync(async (req, res) => {
  const profile = await sellerService.updateMySellerProfile(req.user.id, req.body);
  res.status(200).json(new ApiResponse(200, profile, "Seller profile updated"));
});

export const listApplications = catchAsync(async (req, res) => {
  const status = typeof req.query.status === "string" ? req.query.status : undefined;
  if (status && !["pending", "approved", "rejected"].includes(status)) {
    res.status(400).json(new ApiResponse(400, null, "Invalid status filter"));
    return;
  }
  const applications = await sellerService.listSellerApplications(status);
  res.status(200).json(new ApiResponse(200, applications, "Seller applications fetched"));
});

export const decide = catchAsync(async (req, res) => {
  const application = await sellerService.decideSellerApplication(req.params.id, req.user.id, req.body);
  res.status(200).json(new ApiResponse(200, application, "Seller application reviewed"));
});
