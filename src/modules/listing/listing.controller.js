import catchAsync from "../../utils/catchAsync.js";
import ApiResponse from "../../utils/ApiResponse.js";
import * as listingService from "./listing.service.js";

export const listPublic = catchAsync(async (req, res) => {
  const result = await listingService.listPublicListings(req.query);
  res.status(200).json(new ApiResponse(200, result, "Listings fetched successfully"));
});

export const getPublic = catchAsync(async (req, res) => {
  const listing = await listingService.getListingById(req.params.id, req.user || null);
  res.status(200).json(new ApiResponse(200, listing, "Listing fetched successfully"));
});

export const listMine = catchAsync(async (req, res) => {
  const listings = await listingService.listMyListings(req.user.id);
  res.status(200).json(new ApiResponse(200, listings, "Your listings fetched successfully"));
});

export const listForModeration = catchAsync(async (req, res) => {
  const status = typeof req.query.status === "string" ? req.query.status : undefined;
  if (status && !["pending", "approved", "rejected"].includes(status)) {
    res.status(400).json(new ApiResponse(400, null, "Invalid status filter"));
    return;
  }
  const listings = await listingService.listAllListingsForModeration(status);
  res.status(200).json(new ApiResponse(200, listings, "Listings fetched successfully"));
});

export const create = catchAsync(async (req, res) => {
  const listing = await listingService.createListing(req.user.id, req.body);
  res.status(201).json(new ApiResponse(201, listing, "Listing submitted for review"));
});

export const update = catchAsync(async (req, res) => {
  const listing = await listingService.updateListing(
    req.params.id,
    req.user.id,
    req.body,
    req.user.role === "admin",
  );
  res.status(200).json(new ApiResponse(200, listing, "Listing updated successfully"));
});

export const remove = catchAsync(async (req, res) => {
  await listingService.deleteListing(req.params.id, req.user.id, req.user.role === "admin");
  res.status(200).json(new ApiResponse(200, null, "Listing deleted successfully"));
});

export const moderate = catchAsync(async (req, res) => {
  const listing = await listingService.moderateListing(req.params.id, req.user.id, req.body);
  res.status(200).json(new ApiResponse(200, listing, "Listing moderation updated"));
});

export const upload = catchAsync(async (req, res) => {
  const result = await listingService.uploadImage(req.body.image);
  res.status(200).json(new ApiResponse(200, result, "Image uploaded successfully"));
});
