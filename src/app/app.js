import cors from "cors";
import express from "express";
import config from "../config/env.js";
import { errorHandler, notFound } from "../middlewares/error.middleware.js";
import routes from "../routes/index.js";
import paymentWebhookRoutes from "../modules/payment/payment.webhook.routes.js";

const app = express();

app.use(
  cors({
    origin: config.clientUrl,
    credentials: true,
  }),
);

// Stripe webhook must receive the raw request body for signature verification.
app.use("/api/payments", paymentWebhookRoutes);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "OldHaat API is running",
  });
});

app.use("/api", routes);

app.use(notFound);
app.use(errorHandler);

export default app;
