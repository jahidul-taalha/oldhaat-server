import ApiError from "../../utils/ApiError.js";

export const validateChat = (body) => {
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  if (!message) throw new ApiError(400, "Message is required");
  if (message.length > 500) throw new ApiError(400, "Message must be at most 500 characters");

  const history = Array.isArray(body?.history) ? body.history.slice(-6) : [];
  const safeHistory = history
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .map((m) => ({ role: m.role, content: m.content.trim().slice(0, 500) }))
    .filter((m) => m.content.length > 0);

  return { message, history: safeHistory };
};
