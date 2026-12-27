import { Router } from "express";
import { authenticate } from "../../middlewares/auth.middleware.js";
import * as userController from "./user.controller.js";

const router = Router();

router.get("/me", authenticate, userController.getMyProfile);
router.patch("/me", authenticate, userController.updateMyProfile);
router.get("/me/wishlist", authenticate, userController.getMyWishlist);
router.post("/me/wishlist/:listingId", authenticate, userController.addMyWishlist);
router.delete("/me/wishlist/:listingId", authenticate, userController.removeMyWishlist);

export default router;
