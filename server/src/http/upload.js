import crypto from "node:crypto";
import path from "node:path";
import multer from "multer";
import { AppError } from "../domain/errors.js";

const EXTENSIONS = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

export function createUpload(config) {
  return multer({
    storage: multer.diskStorage({
      destination: config.uploadDir,
      filename(req, file, callback) {
        const extension = EXTENSIONS[file.mimetype] || "";
        callback(null, `${crypto.randomUUID()}${extension}`);
      },
    }),
    limits: { fileSize: 2 * 1024 * 1024 },
    fileFilter(req, file, callback) {
      if (!EXTENSIONS[file.mimetype]) {
        callback(
          new AppError(400, "BAD_FILE", "Можно загрузить только JPEG, PNG, WEBP или GIF")
        );
        return;
      }
      callback(null, true);
    },
  });
}

export function storedName(file) {
  return file ? path.basename(file.filename) : null;
}
