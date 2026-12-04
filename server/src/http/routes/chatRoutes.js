import express from "express";
import { asyncHandler } from "../asyncHandler.js";
import { requireUser } from "./userRoutes.js";

export function chatRoutes(services, publish) {
  const router = express.Router();
  router.use(requireUser(services.auth));

  router.post(
    "/search",
    asyncHandler(async (req, res) => {
      res.json(services.chat.search(req.user.id, req.body));
    })
  );

  router.post(
    "/open",
    asyncHandler(async (req, res) => {
      res.json(services.chat.open(req.user.id, req.body));
    })
  );

  router.post(
    "/read",
    asyncHandler(async (req, res) => {
      const result = services.chat.markRead(req.user.id, req.body);
      for (const delivery of result.deliveries) publish(delivery);
      res.json({
        ok: result.ok,
        chatId: result.chatId,
        lastReadMessageId: result.lastReadMessageId,
      });
    })
  );

  return router;
}
