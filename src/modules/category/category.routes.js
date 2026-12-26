import { Router } from "express";
import { authenticate } from "../../middlewares/auth.middleware.js";
import { authorize } from "../../middlewares/role.middleware.js";
import { validate } from "../../middlewares/validate.middleware.js";
import * as categoryController from "./category.controller.js";
import { validateCreateCategory } from "./category.validation.js";

const router = Router();

router.get("/", categoryController.list);
router.post(
  "/",
  authenticate,
  authorize("admin"),
  validate(validateCreateCategory),
  categoryController.create,
);

export default router;
