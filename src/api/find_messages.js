import { apiRequest } from "./http";

export function findMessages(token, chatId, query) {
  return apiRequest("/api/message/find", {
    method: "POST",
    token,
    body: { chatId, query },
  });
}
