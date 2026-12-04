import { containsPattern, loginKey } from "../domain/login.js";
import { isUniqueConstraint } from "../domain/errors.js";
import { withTransaction } from "./db.js";

function mapChatRow(row) {
  return {
    chatId: Number(row.chat_id),
    otherUserLogin: row.login,
    iconPath: row.icon_path,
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
      u.login AS login,
      u.icon_path AS icon_path,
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

    search({ userId, chatName, limit, offset }) {
      const folded = chatName ? loginKey(chatName) : "";
      return search
        .all(userId, folded, containsPattern(folded), limit, offset)
        .map(mapChatRow);
    },
  };
}
