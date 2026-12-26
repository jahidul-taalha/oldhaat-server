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
