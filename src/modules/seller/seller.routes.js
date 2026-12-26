import { Router } from "express";
import { authenticate } from "../../middlewares/auth.middleware.js";
import { authorize } from "../../middlewares/role.middleware.js";
import { validate } from "../../middlewares/validate.middleware.js";
import * as sellerController from "./seller.controller.js";
import {
  validateSellerApplication,
  validateSellerDecision,
  validateSellerProfileUpdate,
} from "./seller.validation.js";

const router = Router();

router.use(authenticate);

router.post("/apply", validate(validateSellerApplication), sellerController.apply);
router.get("/me", sellerController.getMyProfile);
router.patch("/me", validate(validateSellerProfileUpdate), sellerController.updateMyProfile);

router.get("/applications", authorize("admin"), sellerController.listApplications);
router.patch(
  "/applications/:id/decision",
  authorize("admin"),
  validate(validateSellerDecision),
  sellerController.decide,
);

export default router;
