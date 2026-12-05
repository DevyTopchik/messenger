import { containsPattern } from "../domain/login.js";

const MESSAGE_COLUMNS = `
  m.id, m.chat_id, m.sender_id, m.body, m.created_at, m.edited_at, m.deleted_at,
  m.reply_to_message_id, m.forwarded_from, r.body AS reply_body, r.deleted_at AS reply_deleted_at
`;

const MESSAGE_FROM = `
  FROM messages m
  LEFT JOIN messages r ON r.id = m.reply_to_message_id
`;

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
    replyToMessageId: row.reply_to_message_id ? Number(row.reply_to_message_id) : null,
    forwardedFrom: row.forwarded_from || null,
    replyBody: row.reply_body,
    replyDeletedAt: row.reply_deleted_at,
  };
}

function summarizeReactions(rows, viewerId) {
  const byEmoji = new Map();
  for (const row of rows) {
    const current = byEmoji.get(row.emoji) || { emoji: row.emoji, count: 0, mine: false };
    current.count += 1;
    if (Number(row.user_id) === viewerId) current.mine = true;
    byEmoji.set(row.emoji, current);
  }
  return [...byEmoji.values()];
}

export function createMessageRepository(db) {
  const insert = db.prepare(`
    INSERT INTO messages (chat_id, sender_id, body, created_at, reply_to_message_id, forwarded_from)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const newerCount = db.prepare(`
    SELECT COUNT(*) AS total
    FROM messages
    WHERE chat_id = ? AND deleted_at IS NULL AND id > ?
  `);
  const byId = db.prepare(`
    SELECT ${MESSAGE_COLUMNS}
    ${MESSAGE_FROM}
    WHERE m.id = ?
  `);
  const page = db.prepare(`
    SELECT ${MESSAGE_COLUMNS}
    ${MESSAGE_FROM}
    WHERE m.chat_id = ? AND m.deleted_at IS NULL
    ORDER BY m.created_at DESC, m.id DESC
    LIMIT ? OFFSET ?
  `);
  const findText = db.prepare(`
    SELECT ${MESSAGE_COLUMNS}
    ${MESSAGE_FROM}
    WHERE m.chat_id = ? AND m.deleted_at IS NULL AND m.body LIKE ? ESCAPE '\\'
    ORDER BY m.created_at DESC, m.id DESC
    LIMIT ?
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
  const currentReaction = db.prepare(`
    SELECT emoji FROM message_reactions WHERE message_id = ? AND user_id = ?
  `);
  const insertReaction = db.prepare(`
    INSERT INTO message_reactions (message_id, user_id, emoji) VALUES (?, ?, ?)
  `);
  const updateReaction = db.prepare(`
    UPDATE message_reactions SET emoji = ? WHERE message_id = ? AND user_id = ?
  `);
  const deleteReaction = db.prepare(`
    DELETE FROM message_reactions WHERE message_id = ? AND user_id = ?
  `);

  return {
    insert({ chatId, senderId, body, createdAt, replyToMessageId = null, forwardedFrom = null }) {
      const result = insert.run(chatId, senderId, body, createdAt, replyToMessageId, forwardedFrom);
      return this.findById(Number(result.lastInsertRowid));
    },

    countNewer(chatId, messageId) {
      return Number(newerCount.get(chatId, messageId).total);
    },

    findById(id) {
      return mapMessage(byId.get(id));
    },

    listPage({ chatId, limit, offset }) {
      return page.all(chatId, limit, offset).map(mapMessage);
    },

    search({ chatId, query, limit }) {
      return findText.all(chatId, containsPattern(query), limit).map(mapMessage);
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

    reactionsFor(messageIds, viewerId) {
      const grouped = new Map(messageIds.map((id) => [id, []]));
      if (!messageIds.length) return grouped;
      const marks = messageIds.map(() => "?").join(", ");
      const rows = db
        .prepare(
          `SELECT message_id, user_id, emoji FROM message_reactions WHERE message_id IN (${marks})`
        )
        .all(...messageIds);
      for (const row of rows) {
        grouped.get(Number(row.message_id)).push(row);
      }
      for (const [id, list] of grouped) {
        grouped.set(id, summarizeReactions(list, viewerId));
      }
      return grouped;
    },

    toggleReaction(messageId, userId, emoji) {
      const current = currentReaction.get(messageId, userId);
      if (!current) insertReaction.run(messageId, userId, emoji);
      else if (current.emoji === emoji) deleteReaction.run(messageId, userId);
      else updateReaction.run(emoji, messageId, userId);
    },
  };
}
