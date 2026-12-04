import { isUniqueConstraint } from "../domain/errors.js";
import { loginKey } from "../domain/login.js";

function mapUser(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    login: row.login,
    loginKey: row.login_key,
    passwordHash: row.password_hash,
    iconPath: row.icon_path,
    createdAt: row.created_at,
  };
}

export function createUserRepository(db) {
  const insert = db.prepare(`
    INSERT INTO users (login, login_key, password_hash, icon_path, created_at)
    VALUES (?, ?, ?, ?, ?)
  `);
  const byKey = db.prepare("SELECT * FROM users WHERE login_key = ?");
  const byId = db.prepare("SELECT * FROM users WHERE id = ?");
  const count = db.prepare("SELECT COUNT(*) AS total FROM users");
  const rename = db.prepare("UPDATE users SET login = ?, login_key = ? WHERE id = ?");
  const setIcon = db.prepare("UPDATE users SET icon_path = ? WHERE id = ?");
  const setPassword = db.prepare("UPDATE users SET password_hash = ? WHERE id = ?");
  const keyTaken = db.prepare("SELECT id FROM users WHERE login_key = ? AND id != ?");

  return {
    count() {
      return Number(count.get().total);
    },

    findById(id) {
      return mapUser(byId.get(id));
    },

    findByLogin(login) {
      return mapUser(byKey.get(loginKey(login)));
    },

    insert({ login, passwordHash, iconPath, createdAt }) {
      try {
        const result = insert.run(login, loginKey(login), passwordHash, iconPath, createdAt);
        return this.findById(Number(result.lastInsertRowid));
      } catch (error) {
        if (isUniqueConstraint(error)) return null;
        throw error;
      }
    },

    isLoginTaken(login, exceptUserId) {
      return Boolean(keyTaken.get(loginKey(login), exceptUserId));
    },

    rename(id, login) {
      rename.run(login, loginKey(login), id);
      return this.findById(id);
    },

    setIcon(id, iconPath) {
      setIcon.run(iconPath, id);
      return this.findById(id);
    },

    setPassword(id, passwordHash) {
      setPassword.run(passwordHash, id);
    },
  };
}
