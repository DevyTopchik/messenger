import { apiRequest } from "./http";

export function locateMessage(token, chatId, messageId) {
  return apiRequest("/api/message/locate", {
    method: "POST",
    token,
    body: { chatId, messageId },
  });
}
