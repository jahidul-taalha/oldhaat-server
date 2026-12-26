import catchAsync from "../../utils/catchAsync.js";
import ApiResponse from "../../utils/ApiResponse.js";
import * as paymentService from "./payment.service.js";

export const createCheckoutSession = catchAsync(async (req, res) => {
  const result = await paymentService.createCheckoutSession(req.user, req.body);
  res.status(200).json(new ApiResponse(200, result, "Checkout session created"));
});

export const webhook = catchAsync(async (req, res) => {
  const result = await paymentService.handleStripeWebhook({
    rawBody: req.body,
    signature: req.headers["stripe-signature"],
  });
  res.status(200).json(result);
});

export const getStatus = catchAsync(async (req, res) => {
  const result = await paymentService.getCheckoutStatus(req.user, req.params.orderId);
  res.status(200).json(new ApiResponse(200, result, "Payment status fetched"));
});
