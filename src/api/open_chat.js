import { apiRequest } from "./http";

export function openDirectChat(token, login) {
  return apiRequest("/api/chat/open", {
    method: "POST",
    token,
    body: { login },
  });
}
