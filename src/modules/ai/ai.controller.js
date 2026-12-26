import catchAsync from "../../utils/catchAsync.js";
import ApiResponse from "../../utils/ApiResponse.js";
import * as aiService from "./ai.service.js";

export const chat = catchAsync(async (req, res) => {
  const result = await aiService.generateChatReply(req.body);
  res.status(200).json(new ApiResponse(200, result, "AI response generated"));
});
