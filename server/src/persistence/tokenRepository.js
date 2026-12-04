export function createTokenRepository(db) {
  const insert = db.prepare(`
    INSERT INTO refresh_tokens (user_id, token_hash, expires_at, created_at)
    VALUES (?, ?, ?, ?)
  `);
  const findValid = db.prepare(`
    SELECT id, user_id, token_hash, expires_at
    FROM refresh_tokens
    WHERE token_hash = ? AND revoked_at IS NULL AND expires_at > ?
  `);
  const revoke = db.prepare(`
    UPDATE refresh_tokens
    SET revoked_at = ?
    WHERE token_hash = ? AND revoked_at IS NULL
  `);
  const revokeAll = db.prepare(`
    UPDATE refresh_tokens
    SET revoked_at = ?
    WHERE user_id = ? AND revoked_at IS NULL
  `);

  return {
    insert({ userId, tokenHash, expiresAt, createdAt }) {
      insert.run(userId, tokenHash, expiresAt, createdAt);
    },

    findValid(tokenHash, now) {
      const row = findValid.get(tokenHash, now);
      if (!row) return null;
      return {
        id: Number(row.id),
        userId: Number(row.user_id),
        tokenHash: row.token_hash,
        expiresAt: row.expires_at,
      };
    },

    revoke(tokenHash, revokedAt) {
      revoke.run(revokedAt, tokenHash);
    },

    revokeAllForUser(userId, revokedAt) {
      revokeAll.run(revokedAt, userId);
    },
  };
}
