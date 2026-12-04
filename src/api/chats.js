import { apiRequest } from "./http";

export function fetchChats(userId, page, chatName) {
  return apiRequest("/api/chat/search", {
    method: "POST",
    token: userId,
    body: { page, chatName },
  });
}
