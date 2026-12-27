import { Router } from "express";
import { authenticate } from "../../middlewares/auth.middleware.js";
import { authorize } from "../../middlewares/role.middleware.js";
import { validate } from "../../middlewares/validate.middleware.js";
import * as orderController from "./order.controller.js";
import { validateCreateOrder, validateOrderStatusUpdate } from "./order.validation.js";

const router = Router();

router.use(authenticate);

router.post("/", validate(validateCreateOrder), orderController.create);
router.get("/mine", orderController.getMine);
router.get("/seller", authorize("seller", "admin"), orderController.getSellerOrders);
router.get("/admin", authorize("admin"), orderController.listAll);
router.get("/:id", orderController.getById);
router.patch("/:id/status", authorize("seller", "admin"), validate(validateOrderStatusUpdate), orderController.updateStatus);
router.patch("/:id/confirm-delivery", authorize("buyer"), orderController.confirmDelivery);

export default router;
