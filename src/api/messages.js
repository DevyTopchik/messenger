import { apiRequest } from "./http";

export function fetchMessages(userId, chatId, number) {
  return apiRequest("/api/message/getMessage", {
    method: "POST",
    token: userId,
    body: { chatId, number },
  });
}
