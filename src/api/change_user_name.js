import { apiRequest } from "./http";

export function changeUserName(id, newUserName) {
  return apiRequest("/api/user/renameLogin", {
    method: "POST",
    token: id,
    body: { newUserName },
  });
}
