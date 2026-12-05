import fs from "node:fs";
import { withTransaction } from "./db.js";

const migrations = [
  {
    version: 1,
    sql: fs.readFileSync(new URL("./migrations/001_init.sql", import.meta.url), "utf8"),
  },
  {
    version: 2,
    sql: fs.readFileSync(new URL("./migrations/002_read_cursor.sql", import.meta.url), "utf8"),
  },
  {
    version: 3,
    sql: fs.readFileSync(new URL("./migrations/003_replies_and_reactions.sql", import.meta.url), "utf8"),
  },
  {
    version: 4,
    sql: fs.readFileSync(new URL("./migrations/004_forwarded.sql", import.meta.url), "utf8"),
  },
];

export function migrate(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);

  const applied = new Set(
    db.prepare("SELECT version FROM schema_migrations").all().map((row) => Number(row.version))
  );

  const record = db.prepare(
    "INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)"
  );

  for (const migration of migrations) {
    if (applied.has(migration.version)) continue;

    withTransaction(db, () => {
      db.exec(migration.sql);
      record.run(migration.version, new Date().toISOString());
    });
  }
}
