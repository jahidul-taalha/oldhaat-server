import { Router } from "express";
import express from "express";
import * as paymentController from "./payment.controller.js";

const router = Router();

router.post(
  "/webhook",
  express.raw({ type: "application/json" }),
  paymentController.webhook,
);

export default router;
