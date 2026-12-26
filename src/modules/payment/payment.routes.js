import { Router } from "express";
import { authenticate } from "../../middlewares/auth.middleware.js";
import { validate } from "../../middlewares/validate.middleware.js";
import * as paymentController from "./payment.controller.js";
import { validateCheckoutSession } from "./payment.validation.js";

const router = Router();

router.post(
  "/checkout-session",
  authenticate,
  validate(validateCheckoutSession),
  paymentController.createCheckoutSession,
);
router.get("/status/:orderId", authenticate, paymentController.getStatus);

export default router;
