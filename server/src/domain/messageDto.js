export function toMessageDto(message, viewerId) {
  return {
    id: message.id,
    chatId: message.chatId,
    message: message.body,
    time: message.createdAt,
    createdAt: message.createdAt,
    editedAt: message.editedAt,
    isFrom: message.senderId === viewerId,
  };
}

export function toDeletionDto(message) {
  return {
    messageId: message.id,
    chatId: message.chatId,
  };
}
