import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { AppError } from "../domain/errors.js";
import { parse } from "../domain/validate.js";

const BCRYPT_ROUNDS = 10;
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", BCRYPT_ROUNDS);

const loginName = z
  .string({ required_error: "Введите логин" })
  .trim()
  .min(1, "Введите логин")
  .max(21, "Логин не длиннее 21 символа");

const password = z
  .string({ required_error: "Введите пароль" })
  .min(8, "Пароль должен быть не короче 8 символов")
  .max(72, "Пароль слишком длинный");

const credentialsSchema = z.object({
  login: loginName,
  password,
});

const registerSchema = credentialsSchema.extend({
  confirmPassword: z.string({ required_error: "Повторите пароль" }),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1, "Нет refresh-токена"),
});

const logoutSchema = z.object({
  refreshToken: z.string().optional(),
});

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function nowIso() {
  return new Date().toISOString();
}

export function createAuthService({ users, tokens, config }) {
  function signAccess(user) {
    return jwt.sign(
      { sub: user.id, login: user.login, typ: "access" },
      config.jwt.accessSecret,
      { expiresIn: config.jwt.accessTtl }
    );
  }

  function issueSession(user) {
    const accessToken = signAccess(user);
    const refreshToken = jwt.sign(
      { sub: user.id, typ: "refresh", jti: crypto.randomUUID() },
      config.jwt.refreshSecret,
      { expiresIn: config.jwt.refreshTtl }
    );
    const decoded = jwt.decode(refreshToken);
    tokens.insert({
      userId: user.id,
      tokenHash: sha256(refreshToken),
      expiresAt: new Date(decoded.exp * 1000).toISOString(),
      createdAt: nowIso(),
    });
    return { accessToken, refreshToken };
  }

  return {
    async register(input, iconFilename = null) {
      const data = parse(registerSchema, input);
      if (data.password !== data.confirmPassword) {
        throw new AppError(400, "PASSWORD_MISMATCH", "Пароли не совпадают");
      }

      const passwordHash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);
      const user = users.insert({
        login: data.login,
        passwordHash,
        iconPath: iconFilename,
        createdAt: nowIso(),
      });

      if (!user) {
        throw new AppError(409, "LOGIN_TAKEN", "Логин уже занят");
      }

      return {
        id: user.id,
        login: user.login,
        iconUrl: publicIcon(config, user.iconPath),
      };
    },

    async login(input) {
      const data = parse(credentialsSchema, input);
      const user = users.findByLogin(data.login);
      const matches = await bcrypt.compare(data.password, user?.passwordHash || DUMMY_HASH);
      if (!user || !matches) {
        throw new AppError(401, "BAD_CREDENTIALS", "Неверный логин или пароль");
      }
      return {
        ...issueSession(user),
        login: user.login,
      };
    },

    refresh(input) {
      const data = parse(refreshSchema, input);
      let payload;
      try {
        payload = jwt.verify(data.refreshToken, config.jwt.refreshSecret);
      } catch {
        throw new AppError(401, "REFRESH_FAILED", "Сессия истекла");
      }

      if (payload.typ !== "refresh") {
        throw new AppError(401, "REFRESH_FAILED", "Сессия истекла");
      }

      const stored = tokens.findValid(sha256(data.refreshToken), nowIso());
      const user = stored ? users.findById(stored.userId) : null;
      if (!stored || !user || user.id !== Number(payload.sub)) {
        throw new AppError(401, "REFRESH_FAILED", "Сессия истекла");
      }

      return { accessToken: signAccess(user) };
    },

    logout(input) {
      const data = parse(logoutSchema, input);
      if (!data.refreshToken) return { ok: true };
      tokens.revoke(sha256(data.refreshToken), nowIso());
      return { ok: true };
    },

    async updatePassword(input) {
      if (!config.allowInsecurePasswordReset) {
        throw new AppError(
          403,
          "RESET_DISABLED",
          "Смена пароля без подтверждения владения аккаунтом отключена"
        );
      }

      const data = parse(registerSchema, input);
      if (data.password !== data.confirmPassword) {
        throw new AppError(400, "PASSWORD_MISMATCH", "Пароли не совпадают");
      }

      const user = users.findByLogin(data.login);
      if (!user) {
        throw new AppError(404, "USER_NOT_FOUND", "Пользователь не найден");
      }

      users.setPassword(user.id, await bcrypt.hash(data.password, BCRYPT_ROUNDS));
      tokens.revokeAllForUser(user.id, nowIso());
      return { ok: true };
    },

    authenticateAccessHeader(header) {
      if (!header || !/^Bearer\s+\S+/i.test(header)) {
        throw new AppError(403, "UNAUTHORIZED", "Нужна авторизация");
      }

      const token = header.replace(/^Bearer\s+/i, "").trim();
      try {
        const payload = jwt.verify(token, config.jwt.accessSecret);
        if (payload.typ !== "access") {
          throw new Error("wrong token type");
        }
        return { id: Number(payload.sub), login: payload.login };
      } catch (error) {
        if (error instanceof AppError) throw error;
        throw new AppError(403, "UNAUTHORIZED", "Сессия истекла");
      }
    },
  };
}

export function publicIcon(config, iconPath) {
  if (!iconPath) return null;
  const base = config.publicBaseUrl.replace(/\/$/, "");
  return `${base}/uploads/${iconPath}`;
}
