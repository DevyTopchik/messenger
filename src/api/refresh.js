import { API_URL } from "../config";

export function refreshToken() {
  const storedRefreshToken = localStorage.getItem("refreshToken");

  return fetch(`${API_URL}/api/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken: storedRefreshToken }),
  })
    .then((response) => {
      if (!response.ok) throw new Error("Refresh failed");
      return response.json();
    })
    .then((data) => {
      localStorage.setItem("u_id", data.accessToken);
      if (data.refreshToken) {
        localStorage.setItem("refreshToken", data.refreshToken);
      }
      window.dispatchEvent(new CustomEvent("messenger:token", { detail: data.accessToken }));
      return data.accessToken;
    })
    .catch((error) => {
      localStorage.setItem("isLoginned", "false");
      localStorage.removeItem("u_id");
      localStorage.removeItem("refreshToken");
      window.location.assign(window.location.pathname);
      throw error;
    });
}
