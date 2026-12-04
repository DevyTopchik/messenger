import { apiRequest } from "./http";

export function resetFetch(formData) {
  return apiRequest("/api/auth/update-password", {
    method: "POST",
    formData,
  });
}
