import fs from "node:fs";
import http from "node:http";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { createServices } from "./application/services.js";
import { closeDatabase, openDatabase } from "./persistence/db.js";
import { migrate } from "./persistence/migrate.js";
import { authRoutes } from "./http/routes/authRoutes.js";
import { chatRoutes } from "./http/routes/chatRoutes.js";
import { errorMiddleware } from "./http/errorMiddleware.js";
import { messageRoutes } from "./http/routes/messageRoutes.js";
import { createUpload } from "./http/upload.js";
import { userRoutes } from "./http/routes/userRoutes.js";
import { seedDemoData } from "./seed.js";
import { attachStomp } from "./ws/stompServer.js";
import { log } from "./logger.js";

export async function createServer(config) {
  fs.mkdirSync(config.dataDir, { recursive: true });
  fs.mkdirSync(config.uploadDir, { recursive: true });

  const db = openDatabase(config.databasePath);
  migrate(db);
  const services = createServices(db, config);
  const seeded = config.seedDemo ? seedDemoData(db, services.users) : false;

  const app = express();
  app.disable("x-powered-by");
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    })
  );
  app.use(
    cors({
      origin: config.corsOrigins,
      allowedHeaders: ["Content-Type", "Authorization"],
    })
  );
  app.use(express.json({ limit: "1mb" }));

  const upload = createUpload(config);
  app.get("/health", (req, res) => {
    res.json({ ok: true });
  });
  app.use("/uploads", express.static(config.uploadDir));
  const publisher = { send() {} };
  app.use("/api/auth", authRoutes(services, upload, config));
  app.use("/api/user", userRoutes(services, upload, config));
  app.use("/api/chat", chatRoutes(services, (delivery) => publisher.send(delivery)));
  app.use("/api/message", messageRoutes(services));
  app.use((req, res) => {
    res.status(404).json({ message: "Маршрут не найден", code: "NOT_FOUND" });
  });
  app.use(errorMiddleware);

  const httpServer = http.createServer(app);

  function publishDelivery(delivery) {
    realtime.publish(delivery.userId, delivery.destination, delivery.payload);
  }

  const lastSeen = new Map();

  function announcePresence(user, online) {
    if (!online) lastSeen.set(user.id, new Date().toISOString());
    else lastSeen.delete(user.id);
    for (const partner of services.chat.partners(user.id)) {
      realtime.publish(partner.userId, "/user/queue/presence", {
        userId: user.id,
        login: user.login,
        online,
        lastSeenAt: online ? null : lastSeen.get(user.id) || null,
      });
    }
  }

  function pushPresenceSnapshot(user) {
    for (const partner of services.chat.partners(user.id)) {
      const online = realtime.isOnline(partner.userId);
      realtime.publish(user.id, "/user/queue/presence", {
        userId: partner.userId,
        login: partner.login,
        online,
        lastSeenAt: online ? null : lastSeen.get(partner.userId) || null,
      });
    }
  }

  const realtime = attachStomp(httpServer, {
    authenticate: (header) => services.auth.authenticateAccessHeader(header),
    onOnline: (user) => announcePresence(user, true),
    onOffline: (user) => announcePresence(user, false),
    onSend: async (user, destination, body) => {
      if (destination === "/app/sync") {
        pushPresenceSnapshot(user);
        return;
      }
      const result =
        destination === "/app/typing"
          ? services.realtime.typing(user, body)
          : services.message.handleCommand(user.id, destination, body);
      for (const delivery of result.deliveries) publishDelivery(delivery);
    },
  });
  publisher.send = publishDelivery;

  const runtime = {
    app,
    config,
    seeded,
    port: null,
    async listen(port = config.port, host = config.host) {
      await new Promise((resolve, reject) => {
        const onError = (error) => {
          httpServer.removeListener("listening", onListening);
          reject(error);
        };
        const onListening = () => {
          httpServer.removeListener("error", onError);
          resolve();
        };
        httpServer.once("error", onError);
        httpServer.once("listening", onListening);
        httpServer.listen(port, host);
      });

      const address = httpServer.address();
      runtime.port = address.port;
      if (!config.publicBaseUrl) {
        const hostname = host === "0.0.0.0" || host === "::" ? "127.0.0.1" : host;
        config.publicBaseUrl = `http://${hostname}:${address.port}`;
      }
      return runtime;
    },
    async close() {
      await realtime.close();
      httpServer.closeAllConnections?.();
      if (httpServer.listening) {
        await new Promise((resolve, reject) => {
          httpServer.close((error) => (error ? reject(error) : resolve()));
        });
      }
      closeDatabase(db);
    },
  };

  runtime.logReady = () => {
    log("info", "messenger api listening", {
      port: runtime.port,
      host: config.host,
      database: config.databasePath,
      seeded,
    });
    if (config.jwt.generated) {
      log("info", "development jwt secrets were loaded from data/dev-secrets.json");
    }
  };

  return runtime;
}
