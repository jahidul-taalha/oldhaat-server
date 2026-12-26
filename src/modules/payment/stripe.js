import Stripe from "stripe";
import config from "../../config/env.js";

export const getStripe = () => {
  if (!config.stripeSecretKey) return null;
  return new Stripe(config.stripeSecretKey);
};
