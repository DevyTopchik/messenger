export function toMessageDto(message, viewerId, reactions = []) {
  const reply = message.replyToMessageId
    ? {
        id: message.replyToMessageId,
        message: message.replyDeletedAt ? "Сообщение удалено" : message.replyBody,
        gone: Boolean(message.replyDeletedAt),
      }
    : null;

  return {
    id: message.id,
    chatId: message.chatId,
    message: message.body,
    time: message.createdAt,
    createdAt: message.createdAt,
    editedAt: message.editedAt,
    forwardedFrom: message.forwardedFrom || null,
    isFrom: message.senderId === viewerId,
    reply,
    reactions,
  };
}

export function toDeletionDto(message) {
  return {
    messageId: message.id,
    chatId: message.chatId,
  };
}
