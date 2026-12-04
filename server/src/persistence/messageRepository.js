function mapMessage(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    chatId: Number(row.chat_id),
    senderId: Number(row.sender_id),
    body: row.body,
    createdAt: row.created_at,
    editedAt: row.edited_at,
    deletedAt: row.deleted_at,
  };
}

export function createMessageRepository(db) {
  const insert = db.prepare(`
    INSERT INTO messages (chat_id, sender_id, body, created_at)
    VALUES (?, ?, ?, ?)
  `);
  const byId = db.prepare(`
    SELECT id, chat_id, sender_id, body, created_at, edited_at, deleted_at
    FROM messages
    WHERE id = ?
  `);
  const page = db.prepare(`
    SELECT id, chat_id, sender_id, body, created_at, edited_at, deleted_at
    FROM messages
    WHERE chat_id = ? AND deleted_at IS NULL
    ORDER BY created_at DESC, id DESC
    LIMIT ? OFFSET ?
  `);
  const edit = db.prepare(`
    UPDATE messages
    SET body = ?, edited_at = ?
    WHERE id = ? AND deleted_at IS NULL
  `);
  const remove = db.prepare(`
    UPDATE messages
    SET deleted_at = ?
    WHERE id = ? AND deleted_at IS NULL
  `);

  return {
    insert({ chatId, senderId, body, createdAt }) {
      const result = insert.run(chatId, senderId, body, createdAt);
      return this.findById(Number(result.lastInsertRowid));
    },

    findById(id) {
      return mapMessage(byId.get(id));
    },

    listPage({ chatId, limit, offset }) {
      return page.all(chatId, limit, offset).map(mapMessage);
    },

    edit(id, body, editedAt) {
      const result = edit.run(body, editedAt, id);
      if (!result.changes) return null;
      return this.findById(id);
    },

    softDelete(id, deletedAt) {
      const result = remove.run(deletedAt, id);
      return result.changes > 0;
    },
  };
}
