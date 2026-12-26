import { Router } from "express";
import { authenticate } from "../../middlewares/auth.middleware.js";
import { authorize } from "../../middlewares/role.middleware.js";
import { validate } from "../../middlewares/validate.middleware.js";
import * as listingController from "./listing.controller.js";
import {
  validateCreateListing,
  validateImageUpload,
  validateModeration,
  validateUpdateListing,
} from "./listing.validation.js";

const router = Router();

router.get("/", listingController.listPublic);
router.get("/mine", authenticate, listingController.listMine);
router.get("/admin", authenticate, authorize("admin"), listingController.listForModeration);

router.post(
  "/upload-image",
  authenticate,
  validate(validateImageUpload),
  listingController.upload,
);
router.post("/", authenticate, validate(validateCreateListing), listingController.create);

router.get("/:id", listingController.getPublic);
router.patch("/:id", authenticate, validate(validateUpdateListing), listingController.update);
router.delete("/:id", authenticate, listingController.remove);

router.patch(
  "/:id/moderation",
  authenticate,
  authorize("admin"),
  validate(validateModeration),
  listingController.moderate,
);

export default router;
