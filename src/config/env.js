import dotenv from "dotenv";

dotenv.config();

const required = (value, name) => {
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
};

const isProduction = (process.env.NODE_ENV || "development") === "production";

const config = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT) || 5000,
  clientUrl: process.env.CLIENT_URL || (isProduction ? required("", "CLIENT_URL") : "http://localhost:3000"),
  mongoUri: required(process.env.MONGODB_URI, "MONGODB_URI"),
  dbName: required(process.env.DB_NAME, "DB_NAME"),
  jwtSecret: required(process.env.JWT_SECRET, "JWT_SECRET"),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  imgbbApiKey: process.env.IMGBB_API_KEY || "",
  stripeSecretKey: process.env.STRIPE_SECRET_KEY || "",
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || "",
  geminiApiKey: process.env.GEMINI_API_KEY || "",
  geminiModel: process.env.GEMINI_MODEL || "gemini-3.1-flash-lite-preview",
  googleClientId: process.env.GOOGLE_CLIENT_ID || "",
};

export default config;
