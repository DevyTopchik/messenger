import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function flag(value, fallback) {
  if (value === undefined || value === "") return fallback;
  return value === "true" || value === "1";
}

function resolvePath(value, fallback) {
  const target = value || fallback;
  return path.isAbsolute(target) ? target : path.resolve(serverRoot, target);
}

function loadSecrets(dataDir, env, nodeEnv) {
  if (env.JWT_ACCESS_SECRET && env.JWT_REFRESH_SECRET) {
    return {
      accessSecret: env.JWT_ACCESS_SECRET,
      refreshSecret: env.JWT_REFRESH_SECRET,
      generated: false,
    };
  }

  if (nodeEnv === "production") {
    throw new Error(
      "JWT_ACCESS_SECRET and JWT_REFRESH_SECRET are required when NODE_ENV=production"
    );
  }

  const file = path.join(dataDir, "dev-secrets.json");
  if (fs.existsSync(file)) {
    const saved = JSON.parse(fs.readFileSync(file, "utf8"));
    return {
      accessSecret: saved.accessSecret,
      refreshSecret: saved.refreshSecret,
      generated: true,
    };
  }

  fs.mkdirSync(dataDir, { recursive: true });
  const secrets = {
    accessSecret: crypto.randomBytes(32).toString("hex"),
    refreshSecret: crypto.randomBytes(32).toString("hex"),
  };
  fs.writeFileSync(file, `${JSON.stringify(secrets, null, 2)}\n`, { mode: 0o600 });
  return { ...secrets, generated: true };
}

export function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || "development";
  const dataDir = resolvePath(env.DATA_DIR, "data");
  const secrets = loadSecrets(dataDir, env, nodeEnv);
  const host = env.HOST || "0.0.0.0";
  const port = Number(env.PORT ?? 4000);

  return {
    nodeEnv,
    host,
    port,
    serverRoot,
    dataDir,
    databasePath: resolvePath(env.DATABASE_PATH, path.join(dataDir, "messenger.sqlite")),
    uploadDir: resolvePath(env.UPLOAD_DIR, "uploads"),
    publicBaseUrl: env.PUBLIC_BASE_URL || "",
    corsOrigins: (env.CORS_ORIGIN || "http://localhost:3000,http://127.0.0.1:3000")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
    pageSize: Number(env.PAGE_SIZE || 20),
    seedDemo: flag(env.SEED_DEMO, nodeEnv !== "test"),
    allowInsecurePasswordReset: flag(
      env.ALLOW_INSECURE_PASSWORD_RESET,
      nodeEnv !== "production"
    ),
    rateLimit: flag(env.RATE_LIMIT, nodeEnv !== "test"),
    jwt: {
      accessSecret: secrets.accessSecret,
      refreshSecret: secrets.refreshSecret,
      accessTtl: env.ACCESS_TTL || "15m",
      refreshTtl: env.REFRESH_TTL || "7d",
      generated: secrets.generated,
    },
  };
}
