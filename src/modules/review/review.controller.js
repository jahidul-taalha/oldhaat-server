import catchAsync from "../../utils/catchAsync.js";
import ApiResponse from "../../utils/ApiResponse.js";
import * as reviewService from "./review.service.js";

export const create = catchAsync(async (req, res) => {
  if (req.user.role !== "buyer") {
    res.status(403).json(new ApiResponse(403, null, "Only buyers can leave reviews"));
    return;
  }
  const review = await reviewService.createReview(req.user.id, req.body);
  res.status(201).json(new ApiResponse(201, review, "Review submitted"));
});

export const listForListing = catchAsync(async (req, res) => {
  const [reviews, summary] = await Promise.all([
    reviewService.listListingReviews(req.params.listingId),
    reviewService.getListingRatingSummary(req.params.listingId),
  ]);
  res.status(200).json(new ApiResponse(200, { reviews, summary }, "Reviews fetched"));
});

export const listAdmin = catchAsync(async (_req, res) => {
  const reviews = await reviewService.listAllReviewsForAdmin();
  res.status(200).json(new ApiResponse(200, reviews, "Reviews fetched"));
});

export const removeAdmin = catchAsync(async (req, res) => {
  const result = await reviewService.deleteReviewByAdmin(req.params.id);
  res.status(200).json(new ApiResponse(200, result, "Review removed"));
});
