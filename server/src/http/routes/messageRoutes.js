import express from "express";
import { asyncHandler } from "../asyncHandler.js";
import { requireUser } from "./userRoutes.js";

export function messageRoutes(services) {
  const router = express.Router();
  router.use(requireUser(services.auth));

  router.post(
    "/getMessage",
    asyncHandler(async (req, res) => {
      res.json(services.message.list(req.user.id, req.body));
    })
  );

  return router;
}
