import { z } from "zod";
import { AppError } from "../domain/errors.js";
import { parse } from "../domain/validate.js";
import { publicIcon } from "./authService.js";

const searchSchema = z.object({
  page: z.preprocess(
    (value) => (value === undefined || value === null || value === "" ? 1 : value),
    z.coerce.number().int().min(1).max(10000)
  ),
  chatName: z.preprocess(
    (value) => (typeof value === "string" ? value.trim() : ""),
    z.string().max(21, "Название чата не длиннее 21 символа")
  ),
});

const openSchema = z.object({
  login: z
    .string({ required_error: "Введите логин" })
    .trim()
    .min(1, "Введите логин")
    .max(21, "Логин не длиннее 21 символа"),
});

const readSchema = z.object({
  chatId: z.coerce.number().int().positive("Не указан чат"),
});

function toChat(config, row) {
  return {
    chatId: row.chatId,
    otherUserId: row.otherUserId,
    otherUserLogin: row.otherUserLogin,
    photoUrl: publicIcon(config, row.iconPath),
    lastMessage: row.lastMessage ?? null,
    lastMessageAt: row.lastMessageAt ?? null,
    unreadCount: row.unreadCount ?? 0,
    peerLastReadMessageId: row.peerLastReadMessageId ?? 0,
  };
}

export function createChatService({ users, chats, config }) {
  return {
    search(userId, input) {
      const data = parse(searchSchema, input);
      const limit = config.pageSize;
      const rows = chats.search({
        userId,
        chatName: data.chatName,
        limit: limit + 1,
        offset: (data.page - 1) * limit,
      });
      const hasMore = rows.length > limit;
      return {
        chats: rows.slice(0, limit).map((row) => toChat(config, row)),
        page: data.page,
        hasMore,
      };
    },

    open(userId, input) {
      const data = parse(openSchema, input);
      const other = users.findByLogin(data.login);
      if (!other) throw new AppError(404, "USER_NOT_FOUND", "Пользователь не найден");
      if (other.id === userId) {
        throw new AppError(400, "SELF_CHAT", "Нельзя открыть чат с самим собой");
      }

      const chatId = chats.openDirect(userId, other.id, new Date().toISOString());
      return {
        chatId,
        otherUserId: other.id,
        otherUserLogin: other.login,
        photoUrl: publicIcon(config, other.iconPath),
        lastMessage: null,
        lastMessageAt: null,
        unreadCount: 0,
        peerLastReadMessageId: 0,
      };
    },

    partners(userId) {
      return chats.partners(userId);
    },

    markRead(userId, input) {
      const data = parse(readSchema, input);
      this.assertMember(data.chatId, userId);
      const lastReadMessageId = chats.markRead(userId, data.chatId);
      const others = chats.memberIds(data.chatId).filter((memberId) => memberId !== userId);
      return {
        ok: true,
        chatId: data.chatId,
        lastReadMessageId,
        deliveries: others.map((memberId) => ({
          userId: memberId,
          destination: "/user/queue/read",
          payload: { chatId: data.chatId, userId, lastReadMessageId },
        })),
      };
    },

    assertMember(chatId, userId) {
      if (!chats.isMember(chatId, userId)) {
        throw new AppError(404, "CHAT_NOT_FOUND", "Чат не найден");
      }
    },
  };
}
