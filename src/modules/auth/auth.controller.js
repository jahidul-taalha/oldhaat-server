import catchAsync from "../../utils/catchAsync.js";
import ApiResponse from "../../utils/ApiResponse.js";
import * as authService from "./auth.service.js";

export const register = catchAsync(async (req, res) => {
  const result = await authService.register(req.body);
  res.status(201).json(new ApiResponse(201, result, "Registration successful"));
});

export const login = catchAsync(async (req, res) => {
  const result = await authService.login(req.body);
  res.status(200).json(new ApiResponse(200, result, "Login successful"));
});

export const google = catchAsync(async (req, res) => {
  const result = await authService.loginWithGoogle(req.body);
  res.status(200).json(new ApiResponse(200, result, "Google sign-in successful"));
});

export const getMe = catchAsync(async (req, res) => {
  const user = await authService.getMe(req.user.id);
  res.status(200).json(new ApiResponse(200, user, "User session fetched"));
});

export const logout = catchAsync(async (_req, res) => {
  res.status(200).json(new ApiResponse(200, null, "Logout successful"));
});
