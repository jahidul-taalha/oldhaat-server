import app from "./app/app.js";
import { closeDB, connectDB } from "./config/database.js";
import config from "./config/env.js";
import { ensureUserIndexes } from "./modules/user/user.service.js";
import { ensureSellerIndexes } from "./modules/seller/seller.service.js";
import { ensureCategoryIndexes } from "./modules/category/category.service.js";
import { ensureListingIndexes } from "./modules/listing/listing.service.js";
import { ensureOrderIndexes } from "./modules/order/order.service.js";
import { ensureReviewIndexes } from "./modules/review/review.service.js";

let server;

const startServer = async () => {
  try {
    await connectDB();
    await Promise.all([
      ensureUserIndexes(),
      ensureSellerIndexes(),
      ensureCategoryIndexes(),
      ensureListingIndexes(),
      ensureOrderIndexes(),
      ensureReviewIndexes(),
    ]);

    server = app.listen(config.port, () => {
      console.log(`Server running on port ${config.port} (${config.nodeEnv})`);
    });
  } catch (error) {
    console.error("Failed to start server:", error.message);
    process.exit(1);
  }
};

const shutdown = async (signal) => {
  console.log(`\n${signal} received. Shutting down gracefully...`);

  try {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
      console.log("HTTP server closed");
    }

    await closeDB();
    process.exit(0);
  } catch (error) {
    console.error("Error during shutdown:", error.message);
    process.exit(1);
  }
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled rejection:", reason);
  shutdown("unhandledRejection");
});

process.on("uncaughtException", (error) => {
  console.error("Uncaught exception:", error);
  process.exit(1);
});

startServer();
