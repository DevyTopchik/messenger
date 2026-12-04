import express from "express";
import { AppError } from "../../domain/errors.js";
import { removeUpload } from "../../application/userService.js";
import { asyncHandler } from "../asyncHandler.js";
import { storedName } from "../upload.js";

export function requireUser(auth) {
  return (req, res, next) => {
    try {
      req.user = auth.authenticateAccessHeader(req.headers.authorization);
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function userRoutes(services, upload, config) {
  const router = express.Router();
  router.use(requireUser(services.auth));

  router.post(
    "/getUser",
    asyncHandler(async (req, res) => {
      res.json(services.user.getProfile(req.user.id));
    })
  );

  router.post(
    "/renameLogin",
    asyncHandler(async (req, res) => {
      res.json(services.user.rename(req.user.id, req.body));
    })
  );

  router.post(
    "/avatar",
    upload.single("image"),
    asyncHandler(async (req, res) => {
      if (!req.file) {
        throw new AppError(400, "FILE_REQUIRED", "Выберите изображение");
      }
      try {
        res.json(services.user.changeAvatar(req.user.id, storedName(req.file)));
      } catch (error) {
        removeUpload(config, storedName(req.file));
        throw error;
      }
    })
  );

  return router;
}
