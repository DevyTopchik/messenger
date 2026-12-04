import express from "express";
import rateLimit from "express-rate-limit";
import { asyncHandler } from "../asyncHandler.js";
import { storedName } from "../upload.js";
import { removeUpload } from "../../application/userService.js";

export function authRoutes(services, upload, config) {
  const router = express.Router();

  if (config.rateLimit) {
    router.use(
      rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 30,
        standardHeaders: true,
        legacyHeaders: false,
        message: {
          message: "Слишком много попыток. Подождите и повторите.",
          code: "RATE_LIMIT",
        },
      })
    );
  }

  router.post(
    "/register",
    upload.single("image"),
    asyncHandler(async (req, res) => {
      try {
        const user = await services.auth.register(req.body, storedName(req.file));
        res.status(201).json(user);
      } catch (error) {
        removeUpload(config, storedName(req.file));
        throw error;
      }
    })
  );

  router.post(
    "/login",
    asyncHandler(async (req, res) => {
      res.json(await services.auth.login(req.body));
    })
  );

  router.post(
    "/refresh",
    asyncHandler(async (req, res) => {
      res.json(services.auth.refresh(req.body));
    })
  );

  router.post(
    "/logout",
    asyncHandler(async (req, res) => {
      res.json(services.auth.logout(req.body));
    })
  );

  router.post(
    "/update-password",
    upload.none(),
    asyncHandler(async (req, res) => {
      res.json(await services.auth.updatePassword(req.body));
    })
  );

  return router;
}
