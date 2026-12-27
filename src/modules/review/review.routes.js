import { Router } from "express";
import { authenticate } from "../../middlewares/auth.middleware.js";
import { authorize } from "../../middlewares/role.middleware.js";
import { validate } from "../../middlewares/validate.middleware.js";
import * as reviewController from "./review.controller.js";
import { validateCreateReview } from "./review.validation.js";

const router = Router();

router.get("/listing/:listingId", reviewController.listForListing);
router.post("/", authenticate, validate(validateCreateReview), reviewController.create);
router.get("/admin", authenticate, authorize("admin"), reviewController.listAdmin);
router.delete("/:id", authenticate, authorize("admin"), reviewController.removeAdmin);

export default router;
