import { Router } from "express";
import { validate } from "../../middlewares/validate.middleware.js";
import { rateLimit } from "../../middlewares/rateLimit.middleware.js";
import * as aiController from "./ai.controller.js";
import { validateChat } from "./ai.validation.js";

const router = Router();

router.post("/chat", rateLimit, validate(validateChat), aiController.chat);

export default router;
