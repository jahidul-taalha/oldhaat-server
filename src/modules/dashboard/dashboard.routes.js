import { Router } from "express";
import { authenticate } from "../../middlewares/auth.middleware.js";
import { authorize } from "../../middlewares/role.middleware.js";
import * as dashboardController from "./dashboard.controller.js";

const router = Router();

router.use(authenticate);

router.get("/admin", authorize("admin"), dashboardController.getAdminDashboard);
router.get("/seller", authorize("seller"), dashboardController.getSellerDashboard);
router.get("/buyer", authorize("buyer"), dashboardController.getBuyerDashboard);

export default router;
