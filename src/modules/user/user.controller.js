import catchAsync from "../../utils/catchAsync.js";
import ApiResponse from "../../utils/ApiResponse.js";
import * as userService from "./user.service.js";

export const getMyProfile = catchAsync(async (req, res) => {
  const user = await userService.getPublicProfile(req.user.id);
  res.status(200).json(new ApiResponse(200, user, "Profile fetched successfully"));
});

export const updateMyProfile = catchAsync(async (req, res) => {
  const user = await userService.updateUserProfile(req.user.id, req.body);
  res.status(200).json(new ApiResponse(200, userService.sanitizeUser(user), "Profile updated successfully"));
});

export const getMyWishlist = catchAsync(async (req, res) => {
  if (req.user.role !== "buyer") {
    res.status(403).json(new ApiResponse(403, null, "Only buyers can access wishlist"));
    return;
  }
  const items = await userService.getWishlist(req.user.id);
  res.status(200).json(new ApiResponse(200, items, "Wishlist fetched"));
});

export const addMyWishlist = catchAsync(async (req, res) => {
  if (req.user.role !== "buyer") {
    res.status(403).json(new ApiResponse(403, null, "Only buyers can access wishlist"));
    return;
  }
  const result = await userService.addToWishlist(req.user.id, req.params.listingId);
  res.status(200).json(new ApiResponse(200, result, "Added to wishlist"));
});

export const removeMyWishlist = catchAsync(async (req, res) => {
  if (req.user.role !== "buyer") {
    res.status(403).json(new ApiResponse(403, null, "Only buyers can access wishlist"));
    return;
  }
  const result = await userService.removeFromWishlist(req.user.id, req.params.listingId);
  res.status(200).json(new ApiResponse(200, result, "Removed from wishlist"));
});

export const listUsersAdmin = catchAsync(async (req, res) => {
  if (req.user.role !== "admin") {
    res.status(403).json(new ApiResponse(403, null, "Admin access required"));
    return;
  }
  const users = await userService.listUsersForAdmin({ search: req.query.search || "" });
  res.status(200).json(new ApiResponse(200, users, "Users fetched"));
});

export const setUserBlocked = catchAsync(async (req, res) => {
  if (req.user.role !== "admin") {
    res.status(403).json(new ApiResponse(403, null, "Admin access required"));
    return;
  }
  const blocked = Boolean(req.body?.blocked);
  const user = await userService.setUserBlocked({ actorId: req.user.id, targetUserId: req.params.id, blocked });
  res.status(200).json(new ApiResponse(200, user, blocked ? "User blocked" : "User unblocked"));
});