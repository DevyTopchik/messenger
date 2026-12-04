import { API_URL } from "../config";
import { refreshToken } from "./refresh";

export class ApiError extends Error {
  constructor(message, status) {
    super(message || "Ошибка запроса");
    this.name = "ApiError";
    this.status = status;
  }
}

async function readError(response) {
  try {
    const data = await response.json();
    return new ApiError(data.message || "Ошибка запроса", response.status);
  } catch {
    return new ApiError("Ошибка запроса", response.status);
  }
}

export async function apiRequest(path, options = {}) {
  const { method = "GET", body, token, formData, retry = true } = options;
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;

  let payload;
  if (formData) {
    payload = formData;
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }

  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: payload,
  });

  if (response.status === 403 && token && retry) {
    const nextToken = await refreshToken();
    return apiRequest(path, { ...options, token: nextToken, retry: false });
  }

  if (!response.ok) throw await readError(response);
  if (response.status === 204) return null;
  return response.json();
}
