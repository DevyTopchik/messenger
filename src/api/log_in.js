import { apiRequest } from "./http";

export function logInFetch(formData) {
  return apiRequest("/api/auth/login", {
    method: "POST",
    body: Object.fromEntries(formData.entries()),
  });
}
