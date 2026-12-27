import catchAsync from "../../utils/catchAsync.js";
import ApiResponse from "../../utils/ApiResponse.js";
import * as orderService from "./order.service.js";

export const create = catchAsync(async (req, res) => {
  if (req.user.role !== "buyer") {
    res.status(403).json(new ApiResponse(403, null, "Only buyers can place orders"));
    return;
  }
  const order = await orderService.createOrderForListing(req.user.id, req.body.listingId, req.body.quantity ?? 1);
  res.status(201).json(new ApiResponse(201, order, "Order created"));
});

export const getMine = catchAsync(async (req, res) => {
  const orders = await orderService.listMyOrders(req.user.id);
  res.status(200).json(new ApiResponse(200, orders, "Orders fetched"));
});

export const getSellerOrders = catchAsync(async (req, res) => {
  const orders = await orderService.listSellerOrders(req.user.id);
  res.status(200).json(new ApiResponse(200, orders, "Seller orders fetched"));
});

export const listAll = catchAsync(async (_req, res) => {
  const orders = await orderService.listAllOrders();
  res.status(200).json(new ApiResponse(200, orders, "Orders fetched"));
});

export const getById = catchAsync(async (req, res) => {
  const order = await orderService.getOrderByIdForUser(req.params.id, req.user);
  res.status(200).json(new ApiResponse(200, order, "Order fetched"));
});

export const updateStatus = catchAsync(async (req, res) => {
  const order = await orderService.updateOrderFulfillmentStatus(req.params.id, req.user, req.body.status);
  res.status(200).json(new ApiResponse(200, order, "Order status updated"));
});

export const confirmDelivery = catchAsync(async (req, res) => {
  if (req.user.role !== "buyer") {
    res.status(403).json(new ApiResponse(403, null, "Only buyers can confirm delivery"));
    return;
  }
  const order = await orderService.confirmOrderDeliveryByBuyer(req.params.id, req.user);
  res.status(200).json(new ApiResponse(200, order, "Delivery confirmed"));
});
