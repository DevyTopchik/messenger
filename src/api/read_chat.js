import { apiRequest } from "./http";

export function markChatRead(token, chatId) {
  return apiRequest("/api/chat/read", {
    method: "POST",
    token,
    body: { chatId },
  });
}
