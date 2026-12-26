import { Router } from "express";
import { getDB } from "../config/database.js";
import authRoutes from "../modules/auth/auth.routes.js";
import userRoutes from "../modules/user/user.routes.js";
import sellerRoutes from "../modules/seller/seller.routes.js";
import categoryRoutes from "../modules/category/category.routes.js";
import listingRoutes from "../modules/listing/listing.routes.js";
import orderRoutes from "../modules/order/order.routes.js";
import paymentRoutes from "../modules/payment/payment.routes.js";
import reviewRoutes from "../modules/review/review.routes.js";
import aiRoutes from "../modules/ai/ai.routes.js";
import dashboardRoutes from "../modules/dashboard/dashboard.routes.js";

const router = Router();

router.get("/health", async (_req, res) => {
  let database = "disconnected";

  try {
    await getDB().command({ ping: 1 });
    database = "connected";
  } catch {
    database = "disconnected";
  }

  const statusCode = database === "connected" ? 200 : 503;

  res.status(statusCode).json({
    success: database === "connected",
    message: "OldHaat API health check",
    data: {
      status: database === "connected" ? "ok" : "degraded",
      database,
      timestamp: new Date().toISOString(),
    },
  });
});

router.use("/auth", authRoutes);
router.use("/users", userRoutes);
router.use("/sellers", sellerRoutes);
router.use("/categories", categoryRoutes);
router.use("/listings", listingRoutes);
router.use("/orders", orderRoutes);
router.use("/payments", paymentRoutes);
router.use("/reviews", reviewRoutes);
router.use("/ai", aiRoutes);
router.use("/dashboard", dashboardRoutes);

export default router;
