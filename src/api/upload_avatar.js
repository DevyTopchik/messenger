import { apiRequest } from "./http";

export function uploadAvatar(token, formData) {
  return apiRequest("/api/user/avatar", {
    method: "POST",
    token,
    formData,
  });
}
