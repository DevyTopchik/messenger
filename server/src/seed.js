import bcrypt from "bcryptjs";
import { withTransaction } from "./persistence/db.js";

const DEMO_PASSWORD = "demo1234";

export function seedDemoData(db, users) {
  if (users.count() > 0) return false;

  const createdAt = new Date().toISOString();
  const passwordHash = bcrypt.hashSync(DEMO_PASSWORD, 10);
  const chat = db.prepare("INSERT INTO chats (kind, created_at) VALUES ('direct', ?)");
  const member = db.prepare("INSERT INTO chat_members (chat_id, user_id) VALUES (?, ?)");
  const pair = db.prepare(
    "INSERT INTO direct_pairs (user_low, user_high, chat_id) VALUES (?, ?, ?)"
  );
  const message = db.prepare(`
    INSERT INTO messages (chat_id, sender_id, body, created_at)
    VALUES (?, ?, ?, ?)
  `);

  return withTransaction(db, () => {
    if (users.count() > 0) return false;

    const demo = users.insert({
      login: "demo",
      passwordHash,
      iconPath: null,
      createdAt,
    });
    const alice = users.insert({
      login: "alice",
      passwordHash,
      iconPath: null,
      createdAt,
    });

    const chatId = Number(chat.run(createdAt).lastInsertRowid);
    const low = Math.min(demo.id, alice.id);
    const high = Math.max(demo.id, alice.id);
    member.run(chatId, demo.id);
    member.run(chatId, alice.id);
    pair.run(low, high, chatId);

    const lines = [
      [alice.id, "Привет. Это локальный сервер, база лежит рядом с приложением."],
      [demo.id, "Сообщения уходят по STOMP и сохраняются в SQLite."],
      [alice.id, "Свои можно исправить или удалить."],
    ];

    lines.forEach(([senderId, body], index) => {
      const stamp = new Date(Date.now() + index * 1000).toISOString();
      message.run(chatId, senderId, body, stamp);
    });
    return true;
  });
}

export { DEMO_PASSWORD };
