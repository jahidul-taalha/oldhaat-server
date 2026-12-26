import ApiError from "../../utils/ApiError.js";

const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

export const validateRegister = (body) => {
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email = typeof body?.email === "string" ? body.email.toLowerCase().trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const role = typeof body?.role === "string" ? body.role.toLowerCase().trim() : "buyer";

  const errors = [];
  if (name.length < 2 || name.length > 80) errors.push("Name must be between 2 and 80 characters");
  if (!isEmail(email)) errors.push("A valid email is required");
  if (password.length < 6) errors.push("Password must be at least 6 characters");
  if (!["buyer", "seller"].includes(role)) {
    errors.push("Role must be either buyer or seller");
  }

  if (errors.length > 0) {
    throw new ApiError(400, "Validation failed", errors);
  }

  return { name, email, password, role };
};

export const validateLogin = (body) => {
  const email = typeof body?.email === "string" ? body.email.toLowerCase().trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";

  const errors = [];
  if (!isEmail(email)) errors.push("A valid email is required");
  if (!password) errors.push("Password is required");

  if (errors.length > 0) {
    throw new ApiError(400, "Validation failed", errors);
  }

  return { email, password };
};

export const validateGoogleAuth = (body) => {
  const credential = typeof body?.credential === "string" ? body.credential.trim() : "";
  if (!credential) {
    throw new ApiError(400, "Google credential is required");
  }
  return { credential };
};
