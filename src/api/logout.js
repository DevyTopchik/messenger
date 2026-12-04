import { apiRequest } from "./http";

export function logoutRequest(refreshTokenValue) {
  return apiRequest("/api/auth/logout", {
    method: "POST",
    body: { refreshToken: refreshTokenValue },
    retry: false,
  });
}
