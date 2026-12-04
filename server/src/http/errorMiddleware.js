import { AppError } from "../domain/errors.js";
import { log } from "../logger.js";

export function errorMiddleware(error, req, res, next) {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof AppError) {
    res.status(error.status).json({ message: error.message, code: error.code });
    return;
  }

  if (error?.code === "LIMIT_FILE_SIZE") {
    res.status(400).json({ message: "Файл больше 2 МБ", code: "FILE_TOO_LARGE" });
    return;
  }

  if (error?.type === "entity.parse.failed") {
    res.status(400).json({ message: "Некорректный JSON", code: "BAD_JSON" });
    return;
  }

  log("error", "unhandled request error", {
    path: req.path,
    error: error?.message || "unknown",
  });
  res.status(500).json({ message: "Внутренняя ошибка сервера", code: "INTERNAL" });
}
