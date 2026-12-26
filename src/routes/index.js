import { Router } from "express";
import { getDB } from "../config/database.js";
import authRoutes from "../modules/auth/auth.routes.js";
import userRoutes from "../modules/user/user.routes.js";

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

export default router;
