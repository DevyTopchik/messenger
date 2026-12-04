import { WebSocketServer } from "ws";
import { AppError } from "../domain/errors.js";
import { encodeFrame, StompDecoder } from "./stompFrames.js";

function transmit(socket, command, headers, body = "") {
  if (socket.readyState !== socket.OPEN) return;
  socket.send(encodeFrame(command, headers, body).toString("utf8"));
}

function asBuffer(data) {
  if (Buffer.isBuffer(data)) return data;
  if (Array.isArray(data)) return Buffer.concat(data);
  if (data instanceof ArrayBuffer) return Buffer.from(data);
  return Buffer.from(data);
}

function errorText(error) {
  if (error instanceof AppError) return error.message;
  return "Ошибка обработки кадра";
}

export function attachStomp(httpServer, { path = "/ws", authenticate, onSend, onOnline, onOffline }) {
  const wss = new WebSocketServer({ server: httpServer, path });
  const socketsByUser = new Map();
  let messageSeq = 0;

  const heartbeat = setInterval(() => {
    for (const socket of wss.clients) {
      if (socket.readyState === socket.OPEN && socket.__stompConnected) {
        socket.send("\n");
      }
    }
  }, 4000);
  heartbeat.unref?.();

  function track(socket) {
    const user = socket.__user;
    if (!user) return;
    let group = socketsByUser.get(user.id);
    if (!group) {
      group = new Set();
      socketsByUser.set(user.id, group);
    }
    group.add(socket);
  }

  function untrack(socket) {
    const user = socket.__user;
    const group = user ? socketsByUser.get(user.id) : null;
    if (!group) return;
    group.delete(socket);
    if (group.size === 0) {
      socketsByUser.delete(user.id);
      onOffline?.(user);
    }
  }

  function publish(userId, destination, payload) {
    const group = socketsByUser.get(userId);
    if (!group) return;
    const body = JSON.stringify(payload);
    const length = Buffer.byteLength(body);
    for (const socket of group) {
      if (socket.readyState !== socket.OPEN) continue;
      for (const [subscriptionId, subscribedTo] of socket.__subs) {
        if (subscribedTo !== destination) continue;
        messageSeq += 1;
        transmit(socket, "MESSAGE", {
          subscription: subscriptionId,
          "message-id": String(messageSeq),
          destination,
          "content-type": "application/json",
          "content-length": String(length),
        }, body);
      }
    }
  }

  function ackReceipt(socket, headers) {
    if (!headers.receipt) return;
    transmit(socket, "RECEIPT", { "receipt-id": headers.receipt });
  }

  async function handleFrame(socket, frame) {
    const command = frame.command.toUpperCase();

    if (command === "CONNECT" || command === "STOMP") {
      const authorization = frame.headers.Authorization || frame.headers.authorization;
      socket.__user = authenticate(authorization);
      socket.__stompConnected = true;
      track(socket);
      const clientBeat = frame.headers["heart-beat"] || "0,0";
      transmit(socket, "CONNECTED", {
        version: "1.2",
        "heart-beat": clientBeat === "0,0" ? "0,0" : "4000,4000",
      });
      onOnline?.(socket.__user);
      return;
    }

    if (!socket.__stompConnected) {
      transmit(socket, "ERROR", { message: "Not connected" }, "Ожидается CONNECT");
      socket.close();
      return;
    }

    if (command === "SUBSCRIBE") {
      if (!frame.headers.id || !frame.headers.destination) {
        throw new AppError(400, "BAD_SUBSCRIBE", "Подписка без id или destination");
      }
      socket.__subs.set(frame.headers.id, frame.headers.destination);
      ackReceipt(socket, frame.headers);
      return;
    }

    if (command === "UNSUBSCRIBE") {
      socket.__subs.delete(frame.headers.id);
      ackReceipt(socket, frame.headers);
      return;
    }

    if (command === "SEND") {
      let body = {};
      if (frame.body) {
        try {
          body = JSON.parse(frame.body);
        } catch {
          throw new AppError(400, "BAD_JSON", "Некорректное тело сообщения");
        }
      }
      await onSend(socket.__user, frame.headers.destination, body);
      ackReceipt(socket, frame.headers);
      return;
    }

    if (command === "DISCONNECT") {
      ackReceipt(socket, frame.headers);
      socket.close();
    }
  }

  wss.on("connection", (socket) => {
    const decoder = new StompDecoder();
    socket.__subs = new Map();
    socket.__user = null;
    socket.__stompConnected = false;

    socket.on("message", (data) => {
      let frames;
      try {
        frames = decoder.push(asBuffer(data));
      } catch (error) {
        transmit(socket, "ERROR", { message: "Malformed frame" }, error.message);
        socket.close();
        return;
      }

      for (const frame of frames) {
        handleFrame(socket, frame).catch((error) => {
          const message = errorText(error);
          if (socket.readyState === socket.OPEN) {
            transmit(socket, "ERROR", { message }, message);
          }
        });
      }
    });

    socket.on("close", () => untrack(socket));
    socket.on("error", () => untrack(socket));
  });

  return {
    publish,
    isOnline(userId) {
      return socketsByUser.has(userId);
    },
    close() {
      clearInterval(heartbeat);
      for (const socket of wss.clients) socket.close();
      return new Promise((resolve) => wss.close(() => resolve()));
    },
  };
}
