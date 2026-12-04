import { apiRequest } from "./http";

export function getUserData(id) {
  return apiRequest("/api/user/getUser", {
    method: "POST",
    token: id,
  });
}
