import { containsPattern, loginKey } from "../domain/login.js";
import { isUniqueConstraint } from "../domain/errors.js";
import { withTransaction } from "./db.js";

function mapChatRow(row) {
  return {
    chatId: Number(row.chat_id),
    otherUserId: Number(row.other_user_id),
    otherUserLogin: row.login,
    iconPath: row.icon_path,
    lastMessage: row.last_message,
    lastMessageAt: row.last_message_at,
    unreadCount: Number(row.unread_count || 0),
    peerLastReadMessageId: Number(row.peer_last_read_message_id || 0),
  };
}

export function createChatRepository(db) {
  const findPair = db.prepare(`
    SELECT chat_id FROM direct_pairs WHERE user_low = ? AND user_high = ?
  `);
  const insertChat = db.prepare("INSERT INTO chats (kind, created_at) VALUES ('direct', ?)");
  const insertMember = db.prepare(
    "INSERT INTO chat_members (chat_id, user_id) VALUES (?, ?)"
  );
  const insertPair = db.prepare(`
    INSERT INTO direct_pairs (user_low, user_high, chat_id) VALUES (?, ?, ?)
  `);
  const members = db.prepare("SELECT user_id FROM chat_members WHERE chat_id = ?");
  const membership = db.prepare(`
    SELECT 1 AS ok FROM chat_members WHERE chat_id = ? AND user_id = ?
  `);
  const search = db.prepare(`
    SELECT
      c.id AS chat_id,
      u.id AS other_user_id,
      u.login AS login,
      u.icon_path AS icon_path,
      (
        SELECT m.body
        FROM messages m
        WHERE m.chat_id = c.id AND m.deleted_at IS NULL
        ORDER BY m.created_at DESC, m.id DESC
        LIMIT 1
      ) AS last_message,
      (
        SELECT m.created_at
        FROM messages m
        WHERE m.chat_id = c.id AND m.deleted_at IS NULL
        ORDER BY m.created_at DESC, m.id DESC
        LIMIT 1
      ) AS last_message_at,
      (
        SELECT COUNT(*)
        FROM messages m
        WHERE m.chat_id = c.id
          AND m.deleted_at IS NULL
          AND m.sender_id != me.user_id
          AND m.id > COALESCE(me.last_read_message_id, 0)
      ) AS unread_count,
      COALESCE(them.last_read_message_id, 0) AS peer_last_read_message_id,
      COALESCE(
        (
          SELECT m.created_at
          FROM messages m
          WHERE m.chat_id = c.id AND m.deleted_at IS NULL
          ORDER BY m.created_at DESC, m.id DESC
          LIMIT 1
        ),
        c.created_at
      ) AS activity_at
    FROM chat_members me
    JOIN chats c ON c.id = me.chat_id
    JOIN chat_members them ON them.chat_id = c.id AND them.user_id != me.user_id
    JOIN users u ON u.id = them.user_id
    WHERE me.user_id = ?
      AND (? = '' OR u.login_key LIKE ? ESCAPE '\\')
    ORDER BY activity_at DESC, c.id DESC
    LIMIT ? OFFSET ?
  `);
  const partners = db.prepare(`
    SELECT them.user_id AS user_id, u.login AS login, c.id AS chat_id
    FROM chat_members me
    JOIN chats c ON c.id = me.chat_id
    JOIN chat_members them ON them.chat_id = c.id AND them.user_id != me.user_id
    JOIN users u ON u.id = them.user_id
    WHERE me.user_id = ?
  `);
  const readCursor = db.prepare(`
    SELECT last_read_message_id
    FROM chat_members
    WHERE chat_id = ? AND user_id = ?
  `);
  const markRead = db.prepare(`
    UPDATE chat_members
    SET last_read_message_id = (
      SELECT MAX(id) FROM messages WHERE chat_id = ? AND deleted_at IS NULL
    )
    WHERE chat_id = ? AND user_id = ?
  `);

  return {
    findDirectChatId(userId, otherUserId) {
      const low = Math.min(userId, otherUserId);
      const high = Math.max(userId, otherUserId);
      const row = findPair.get(low, high);
      return row ? Number(row.chat_id) : null;
    },

    openDirect(userId, otherUserId, createdAt) {
      const existing = this.findDirectChatId(userId, otherUserId);
      if (existing) return existing;

      try {
        return withTransaction(db, () => {
          const again = this.findDirectChatId(userId, otherUserId);
          if (again) return again;
          const low = Math.min(userId, otherUserId);
          const high = Math.max(userId, otherUserId);
          const chatId = Number(insertChat.run(createdAt).lastInsertRowid);
          insertMember.run(chatId, userId);
          insertMember.run(chatId, otherUserId);
          insertPair.run(low, high, chatId);
          return chatId;
        });
      } catch (error) {
        if (!isUniqueConstraint(error)) throw error;
        return this.findDirectChatId(userId, otherUserId);
      }
    },

    memberIds(chatId) {
      return members.all(chatId).map((row) => Number(row.user_id));
    },

    isMember(chatId, userId) {
      return Boolean(membership.get(chatId, userId));
    },

    partners(userId) {
      return partners.all(userId).map((row) => ({
        userId: Number(row.user_id),
        login: row.login,
        chatId: Number(row.chat_id),
      }));
    },

    markRead(userId, chatId) {
      markRead.run(chatId, chatId, userId);
      const row = readCursor.get(chatId, userId);
      return Number(row?.last_read_message_id || 0);
    },

    search({ userId, chatName, limit, offset }) {
      const folded = chatName ? loginKey(chatName) : "";
      return search
        .all(userId, folded, containsPattern(folded), limit, offset)
        .map(mapChatRow);
    },
  };
}
