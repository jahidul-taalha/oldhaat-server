import { Router } from "express";
import { authenticate } from "../../middlewares/auth.middleware.js";
import { authorize } from "../../middlewares/role.middleware.js";
import * as userController from "./user.controller.js";

const router = Router();

router.get("/me", authenticate, userController.getMyProfile);
router.patch("/me", authenticate, userController.updateMyProfile);
router.get("/me/wishlist", authenticate, userController.getMyWishlist);
router.post("/me/wishlist/:listingId", authenticate, userController.addMyWishlist);
router.delete("/me/wishlist/:listingId", authenticate, userController.removeMyWishlist);
router.get("/admin", authenticate, authorize("admin"), userController.listUsersAdmin);
router.patch("/admin/:id/block", authenticate, authorize("admin"), userController.setUserBlocked);

export default router;
