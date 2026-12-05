import { z } from "zod";
import { AppError } from "../domain/errors.js";
import { toDeletionDto, toMessageDto } from "../domain/messageDto.js";
import { parse } from "../domain/validate.js";

const listSchema = z.object({
  chatId: z.coerce.number().int().positive("Не указан чат"),
  number: z.preprocess(
    (value) => (value === undefined || value === null || value === "" ? 1 : value),
    z.coerce.number().int().min(1).max(10000)
  ),
});

const text = z
  .string({ required_error: "Введите сообщение" })
  .trim()
  .min(1, "Сообщение не может быть пустым")
  .max(4000, "Сообщение слишком длинное");

const sendSchema = z.object({
  chatId: z.coerce.number().int().positive("Не указан чат"),
  message: text,
  replyToMessageId: z.coerce.number().int().positive().nullable().optional(),
});

const editSchema = z.object({
  messageId: z.coerce.number().int().positive("Не указано сообщение"),
  message: text,
});

const searchSchema = z.object({
  chatId: z.coerce.number().int().positive("Не указан чат"),
  query: z.string().trim().min(1, "Введите текст").max(80, "Запрос слишком длинный"),
});

const deleteSchema = z.object({
  id: z.coerce.number().int().positive("Не указано сообщение"),
});

const locateSchema = z.object({
  chatId: z.coerce.number().int().positive("Не указан чат"),
  messageId: z.coerce.number().int().positive("Не указано сообщение"),
});

const forwardSchema = z.object({
  messageId: z.coerce.number().int().positive("Не указано сообщение"),
  toChatId: z.coerce.number().int().positive("Не указан чат"),
});

const REACTIONS = ["❤️", "👍", "😂", "🔥", "👀"];

const reactSchema = z.object({
  messageId: z.coerce.number().int().positive("Не указано сообщение"),
  emoji: z.enum(REACTIONS),
});

function fanout(memberIds, destination, payloadFor) {
  return memberIds.map((userId) => ({
    userId,
    destination,
    payload: payloadFor(userId),
  }));
}

export function createMessageService({ chats, messages, users, config }) {
  function requireMember(chatId, userId) {
    if (!chats.isMember(chatId, userId)) {
      throw new AppError(404, "CHAT_NOT_FOUND", "Чат не найден");
    }
    return chats.memberIds(chatId);
  }

  function requireMessage(messageId) {
    const message = messages.findById(messageId);
    if (!message || message.deletedAt) {
      throw new AppError(404, "MESSAGE_NOT_FOUND", "Сообщение не найдено");
    }
    return message;
  }

  function present(message, viewerId) {
    const reactions = messages.reactionsFor([message.id], viewerId).get(message.id) || [];
    return toMessageDto(message, viewerId, reactions);
  }

  function list(userId, input) {
    const data = parse(listSchema, input);
    requireMember(data.chatId, userId);
    const limit = config.pageSize;
    const page = messages.listPage({
      chatId: data.chatId,
      limit,
      offset: (data.number - 1) * limit,
    });
    const reactions = messages.reactionsFor(
      page.map((message) => message.id),
      userId
    );
    return page.map((message) => toMessageDto(message, userId, reactions.get(message.id)));
  }

  function send(userId, input) {
    const data = parse(sendSchema, input);
    const memberIds = requireMember(data.chatId, userId);
    let replyToMessageId = data.replyToMessageId || null;
    if (replyToMessageId) {
      const quoted = requireMessage(replyToMessageId);
      if (quoted.chatId !== data.chatId) {
        throw new AppError(400, "BAD_REPLY", "Ответить можно только на сообщение этого чата");
      }
    }
    const message = messages.insert({
      chatId: data.chatId,
      senderId: userId,
      body: data.message,
      createdAt: new Date().toISOString(),
      replyToMessageId,
    });

    return {
      deliveries: fanout(memberIds, "/user/queue/private", (memberId) =>
        present(message, memberId)
      ),
    };
  }

  function edit(userId, input) {
    const data = parse(editSchema, input);
    const current = requireMessage(data.messageId);
    const memberIds = requireMember(current.chatId, userId);
    if (current.senderId !== userId) {
      throw new AppError(403, "FORBIDDEN", "Можно редактировать только свои сообщения");
    }

    const message = messages.edit(current.id, data.message, new Date().toISOString());
    return {
      deliveries: fanout(memberIds, "/user/queue/message-edited", (memberId) =>
        present(message, memberId)
      ),
    };
  }

  function locate(userId, input) {
    const data = parse(locateSchema, input);
    requireMember(data.chatId, userId);
    const message = requireMessage(data.messageId);
    if (message.chatId !== data.chatId) {
      throw new AppError(404, "MESSAGE_NOT_FOUND", "Сообщение не найдено");
    }
    const newer = messages.countNewer(data.chatId, message.id);
    return { number: Math.floor(newer / config.pageSize) + 1, messageId: message.id };
  }

  function forward(userId, input) {
    const data = parse(forwardSchema, input);
    const source = requireMessage(data.messageId);
    requireMember(source.chatId, userId);
    if (data.toChatId === source.chatId) {
      throw new AppError(400, "BAD_FORWARD", "Выберите другой диалог");
    }
    const memberIds = requireMember(data.toChatId, userId);
    const author = users.findById(source.senderId);
    const message = messages.insert({
      chatId: data.toChatId,
      senderId: userId,
      body: source.body,
      createdAt: new Date().toISOString(),
      forwardedFrom: source.forwardedFrom || author?.login || "удалён",
    });
    return {
      deliveries: fanout(memberIds, "/user/queue/private", (memberId) => present(message, memberId)),
    };
  }

  function find(userId, input) {
    const data = parse(searchSchema, input);
    requireMember(data.chatId, userId);
    return messages
      .search({ chatId: data.chatId, query: data.query, limit: 20 })
      .map((message) => toMessageDto(message, userId, []));
  }

  function remove(userId, input) {
    const data = parse(deleteSchema, input);
    const current = requireMessage(data.id);
    const memberIds = requireMember(current.chatId, userId);
    messages.softDelete(current.id, new Date().toISOString());
    const payload = toDeletionDto(current);
    return {
      deliveries: memberIds.map((memberId) => ({
        userId: memberId,
        destination: "/user/queue/message-deleted",
        payload,
      })),
    };
  }

  function react(userId, input) {
    const data = parse(reactSchema, input);
    const current = requireMessage(data.messageId);
    const memberIds = requireMember(current.chatId, userId);
    messages.toggleReaction(current.id, userId, data.emoji);
    return {
      deliveries: fanout(memberIds, "/user/queue/reaction", (memberId) => ({
        messageId: current.id,
        chatId: current.chatId,
        reactions: messages.reactionsFor([current.id], memberId).get(current.id),
      })),
    };
  }

  function handleCommand(userId, destination, body) {
    if (destination === "/app/addNewMessage") return send(userId, body);
    if (destination === "/app/editMessage") return edit(userId, body);
    if (destination === "/app/deleteMessage") return remove(userId, body);
    if (destination === "/app/react") return react(userId, body);
    if (destination === "/app/forward") return forward(userId, body);
    throw new AppError(404, "UNKNOWN_DESTINATION", "Неизвестный адрес");
  }

  return { list, find, locate, send, edit, remove, react, forward, handleCommand };
}
