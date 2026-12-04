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
});

const editSchema = z.object({
  messageId: z.coerce.number().int().positive("Не указано сообщение"),
  message: text,
});

const deleteSchema = z.object({
  id: z.coerce.number().int().positive("Не указано сообщение"),
});

function fanout(memberIds, destination, payloadFor) {
  return memberIds.map((userId) => ({
    userId,
    destination,
    payload: payloadFor(userId),
  }));
}

export function createMessageService({ chats, messages, config }) {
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

  function list(userId, input) {
    const data = parse(listSchema, input);
    requireMember(data.chatId, userId);
    const limit = config.pageSize;
    return messages
      .listPage({
        chatId: data.chatId,
        limit,
        offset: (data.number - 1) * limit,
      })
      .map((message) => toMessageDto(message, userId));
  }

  function send(userId, input) {
    const data = parse(sendSchema, input);
    const memberIds = requireMember(data.chatId, userId);
    const message = messages.insert({
      chatId: data.chatId,
      senderId: userId,
      body: data.message,
      createdAt: new Date().toISOString(),
    });

    return {
      deliveries: fanout(memberIds, "/user/queue/private", (memberId) =>
        toMessageDto(message, memberId)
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
        toMessageDto(message, memberId)
      ),
    };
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

  function handleCommand(userId, destination, body) {
    if (destination === "/app/addNewMessage") return send(userId, body);
    if (destination === "/app/editMessage") return edit(userId, body);
    if (destination === "/app/deleteMessage") return remove(userId, body);
    throw new AppError(404, "UNKNOWN_DESTINATION", "Неизвестный адрес");
  }

  return { list, send, edit, remove, handleCommand };
}
