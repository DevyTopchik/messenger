import { apiRequest } from "./http";

export function registerFetch(formData) {
  return apiRequest("/api/auth/register", {
    method: "POST",
    formData,
  });
}
