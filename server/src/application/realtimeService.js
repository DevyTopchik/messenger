import { z } from "zod";
import { AppError } from "../domain/errors.js";
import { parse } from "../domain/validate.js";

const typingSchema = z.object({
  chatId: z.coerce.number().int().positive("Не указан чат"),
  active: z.boolean(),
});

export function createRealtimeService({ chats }) {
  return {
    typing(user, input) {
      const data = parse(typingSchema, input);
      if (!chats.isMember(data.chatId, user.id)) {
        throw new AppError(404, "CHAT_NOT_FOUND", "Чат не найден");
      }

      return {
        deliveries: chats
          .memberIds(data.chatId)
          .filter((memberId) => memberId !== user.id)
          .map((memberId) => ({
            userId: memberId,
            destination: "/user/queue/typing",
            payload: {
              chatId: data.chatId,
              userId: user.id,
              login: user.login,
              active: data.active,
            },
          })),
      };
    },
  };
}
