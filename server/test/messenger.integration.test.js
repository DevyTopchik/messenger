import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { Client } from "@stomp/stompjs";
import { loadConfig } from "../src/config.js";
import { createServer } from "../src/server.js";

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "messenger-api-"));
process.env.NODE_ENV = "test";
process.env.HOST = "127.0.0.1";
process.env.PORT = "0";
process.env.DATA_DIR = directory;
process.env.DATABASE_PATH = path.join(directory, "test.sqlite");
process.env.UPLOAD_DIR = path.join(directory, "uploads");
process.env.JWT_ACCESS_SECRET = "test-access-secret-test-access-secret";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-test-refresh-secret";
process.env.SEED_DEMO = "false";
process.env.ALLOW_INSECURE_PASSWORD_RESET = "true";
process.env.RATE_LIMIT = "false";
process.env.PUBLIC_BASE_URL = "";
process.env.CORS_ORIGIN = "http://127.0.0.1:3000";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

let runtime;
let base;

async function api(pathname, { method = "GET", token, body, form } = {}) {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  let payload;
  if (form) {
    payload = form;
  } else if (body !== undefined) {
    headers["content-type"] = "application/json";
    payload = JSON.stringify(body);
  }

  const response = await fetch(`${base}${pathname}`, { method, headers, body: payload });
  const text = await response.text();
  return {
    status: response.status,
    data: text ? JSON.parse(text) : null,
  };
}

function connect(token) {
  const client = new Client({
    brokerURL: `ws://127.0.0.1:${runtime.port}/ws`,
    connectHeaders: { Authorization: `Bearer ${token}` },
    reconnectDelay: 0,
    heartbeatIncoming: 0,
    heartbeatOutgoing: 0,
  });

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("STOMP connect timed out")), 4000);
    client.onConnect = () => {
      clearTimeout(timer);
      client.onStompError = () => {};
      resolve(client);
    };
    client.onStompError = (frame) => {
      clearTimeout(timer);
      reject(new Error(frame.headers.message || "STOMP error"));
    };
    client.onWebSocketError = (error) => {
      clearTimeout(timer);
      reject(error);
    };
    client.activate();
  });
}

function track(client, destination) {
  const events = [];
  const receipt = `receipt-${destination}-${Math.random().toString(16).slice(2)}`;
  const ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`receipt timeout ${destination}`)), 4000);
    client.watchForReceipt(receipt, () => {
      clearTimeout(timer);
      resolve();
    });
  });
  client.subscribe(
    destination,
    (frame) => {
      events.push(JSON.parse(frame.body));
    },
    { receipt }
  );
  return { events, ready };
}

async function waitUntil(predicate, label) {
  const started = Date.now();
  while (!predicate()) {
    if (Date.now() - started > 4000) {
      throw new Error(`timed out waiting for ${label}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

test("auth, direct chats and STOMP deliveries", async (t) => {
  runtime = await createServer(loadConfig());
  await runtime.listen();
  base = `http://127.0.0.1:${runtime.port}`;
  t.after(async () => {
    await runtime.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const health = await api("/health");
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);

  const mismatch = await api("/api/auth/register", {
    method: "POST",
    form: formFields({
      login: "bob",
      password: "password1",
      confirmPassword: "password2",
    }),
  });
  assert.equal(mismatch.status, 400);
  assert.equal(mismatch.data.code, "PASSWORD_MISMATCH");

  const avatar = new FormData();
  avatar.set("login", "bob");
  avatar.set("password", "password1");
  avatar.set("confirmPassword", "password1");
  avatar.set("image", new File([PNG], "dot.png", { type: "image/png" }));
  const registered = await api("/api/auth/register", { method: "POST", form: avatar });
  assert.equal(registered.status, 201);
  assert.equal(registered.data.login, "bob");
  assert.match(registered.data.iconUrl, /\/uploads\/.+\.png$/);

  const icon = await fetch(registered.data.iconUrl);
  assert.equal(icon.status, 200);

  const duplicate = await api("/api/auth/register", {
    method: "POST",
    form: formFields({
      login: "Bob",
      password: "password1",
      confirmPassword: "password1",
    }),
  });
  assert.equal(duplicate.status, 409);

  const kate = await api("/api/auth/register", {
    method: "POST",
    form: formFields({
      login: "kate",
      password: "password1",
      confirmPassword: "password1",
    }),
  });
  assert.equal(kate.status, 201);

  const badLogin = await api("/api/auth/login", {
    method: "POST",
    body: { login: "bob", password: "wrong-password" },
  });
  assert.equal(badLogin.status, 401);

  const bobSession = await api("/api/auth/login", {
    method: "POST",
    body: { login: "bob", password: "password1" },
  });
  const kateSession = await api("/api/auth/login", {
    method: "POST",
    body: { login: "kate", password: "password1" },
  });
  assert.equal(bobSession.status, 200);
  assert.ok(bobSession.data.accessToken);
  assert.ok(bobSession.data.refreshToken);

  const anonymous = await api("/api/user/getUser", { method: "POST" });
  assert.equal(anonymous.status, 403);

  const profile = await api("/api/user/getUser", {
    method: "POST",
    token: bobSession.data.accessToken,
  });
  assert.equal(profile.data.login, "bob");
  assert.equal(profile.data.iconUrl, registered.data.iconUrl);

  const selfChat = await api("/api/chat/open", {
    method: "POST",
    token: bobSession.data.accessToken,
    body: { login: "bob" },
  });
  assert.equal(selfChat.status, 400);

  const missing = await api("/api/chat/open", {
    method: "POST",
    token: bobSession.data.accessToken,
    body: { login: "nobody" },
  });
  assert.equal(missing.status, 404);

  const opened = await api("/api/chat/open", {
    method: "POST",
    token: bobSession.data.accessToken,
    body: { login: "Kate" },
  });
  assert.equal(opened.status, 200);
  assert.equal(opened.data.otherUserLogin, "kate");
  const chatId = opened.data.chatId;

  const again = await api("/api/chat/open", {
    method: "POST",
    token: kateSession.data.accessToken,
    body: { login: "bob" },
  });
  assert.equal(again.data.chatId, chatId);

  const found = await api("/api/chat/search", {
    method: "POST",
    token: bobSession.data.accessToken,
    body: { page: 1, chatName: "ka" },
  });
  assert.equal(found.data.chats.length, 1);
  assert.equal(found.data.chats[0].chatId, chatId);
  assert.equal(found.data.chats[0].photoUrl, null);
  assert.equal(found.data.chats[0].otherUserId, kate.data.id);
  assert.equal(found.data.chats[0].unreadCount, 0);

  const bobSocket = await connect(bobSession.data.accessToken);
  const kateSocket = await connect(kateSession.data.accessToken);
  const bobPrivate = track(bobSocket, "/user/queue/private");
  const katePrivate = track(kateSocket, "/user/queue/private");
  const bobEdited = track(bobSocket, "/user/queue/message-edited");
  const kateEdited = track(kateSocket, "/user/queue/message-edited");
  const bobDeleted = track(bobSocket, "/user/queue/message-deleted");
  const kateDeleted = track(kateSocket, "/user/queue/message-deleted");
  const bobPresence = track(bobSocket, "/user/queue/presence");
  const kateTyping = track(kateSocket, "/user/queue/typing");
  const bobRead = track(bobSocket, "/user/queue/read");
  const kateReaction = track(kateSocket, "/user/queue/reaction");
  await Promise.all([
    bobPrivate.ready,
    katePrivate.ready,
    bobEdited.ready,
    kateEdited.ready,
    bobDeleted.ready,
    kateDeleted.ready,
    bobPresence.ready,
    kateTyping.ready,
    bobRead.ready,
    kateReaction.ready,
  ]);

  bobSocket.publish({ destination: "/app/sync", body: "{}" });
  await waitUntil(
    () => bobPresence.events.some((event) => event.login === "kate" && event.online),
    "presence snapshot"
  );

  bobSocket.publish({
    destination: "/app/typing",
    body: JSON.stringify({ chatId, active: true }),
  });
  await waitUntil(() => kateTyping.events.length === 1, "typing");
  assert.equal(kateTyping.events[0].active, true);
  assert.equal(kateTyping.events[0].login, "bob");

  bobSocket.publish({
    destination: "/app/addNewMessage",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chatId, message: "Привет, Kate" }),
  });
  await waitUntil(
    () => bobPrivate.events.length === 1 && katePrivate.events.length === 1,
    "private delivery"
  );
  assert.equal(bobPrivate.events[0].isFrom, true);
  assert.equal(katePrivate.events[0].isFrom, false);
  assert.equal(katePrivate.events[0].message, "Привет, Kate");
  assert.equal(katePrivate.events[0].chatId, chatId);
  assert.equal(katePrivate.events[0].reply, null);
  assert.deepEqual(katePrivate.events[0].reactions, []);
  const foundText = await api("/api/message/find", {
    method: "POST",
    token: bobSession.data.accessToken,
    body: { chatId, query: "Kate" },
  });
  assert.equal(foundText.status, 200);
  assert.equal(foundText.data[0].id, katePrivate.events[0].id);
  const located = await api("/api/message/locate", {
    method: "POST",
    token: bobSession.data.accessToken,
    body: { chatId, messageId: katePrivate.events[0].id },
  });
  assert.equal(located.status, 200);
  assert.equal(located.data.number, 1);

  const kateInbox = await api("/api/chat/search", {
    method: "POST",
    token: kateSession.data.accessToken,
    body: { page: 1, chatName: "" },
  });
  assert.equal(kateInbox.data.chats[0].lastMessage, "Привет, Kate");
  assert.equal(kateInbox.data.chats[0].unreadCount, 1);
  const read = await api("/api/chat/read", {
    method: "POST",
    token: kateSession.data.accessToken,
    body: { chatId },
  });
  assert.equal(read.status, 200);
  await waitUntil(() => bobRead.events.length === 1, "read receipt");
  assert.equal(bobRead.events[0].chatId, chatId);
  assert.equal(bobRead.events[0].userId, kate.data.id);
  assert.equal(bobRead.events[0].lastReadMessageId, katePrivate.events[0].id);
  const kateRead = await api("/api/chat/search", {
    method: "POST",
    token: kateSession.data.accessToken,
    body: { page: 1, chatName: "" },
  });
  assert.equal(kateRead.data.chats[0].unreadCount, 0);
  const bobInbox = await api("/api/chat/search", {
    method: "POST",
    token: bobSession.data.accessToken,
    body: { page: 1, chatName: "" },
  });
  assert.equal(bobInbox.data.chats[0].peerLastReadMessageId, katePrivate.events[0].id);

  const history = await api("/api/message/getMessage", {
    method: "POST",
    token: kateSession.data.accessToken,
    body: { chatId, number: 1 },
  });
  assert.equal(history.data[0].message, "Привет, Kate");
  assert.equal(history.data[0].isFrom, false);
  const messageId = history.data[0].id;

  bobSocket.publish({
    destination: "/app/editMessage",
    body: JSON.stringify({ messageId, message: "Привет, я исправил" }),
  });
  await waitUntil(() => kateEdited.events.length === 1, "edit delivery");
  assert.equal(kateEdited.events[0].id, messageId);
  assert.equal(kateEdited.events[0].message, "Привет, я исправил");
  assert.equal(kateEdited.events[0].isFrom, false);
  assert.ok(kateEdited.events[0].editedAt);

  kateSocket.publish({
    destination: "/app/editMessage",
    body: JSON.stringify({ messageId, message: "чужое" }),
  });
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.equal(bobEdited.events.length, 1);

  const afterRejectedEdit = await api("/api/message/getMessage", {
    method: "POST",
    token: bobSession.data.accessToken,
    body: { chatId, number: 1 },
  });
  assert.equal(afterRejectedEdit.data[0].message, "Привет, я исправил");

  kateSocket.publish({
    destination: "/app/deleteMessage",
    body: JSON.stringify({ id: messageId }),
  });
  await waitUntil(
    () => bobDeleted.events.length === 1 && kateDeleted.events.length === 1,
    "delete delivery"
  );
  assert.equal(bobDeleted.events[0].messageId, messageId);

  const empty = await api("/api/message/getMessage", {
    method: "POST",
    token: bobSession.data.accessToken,
    body: { chatId, number: 1 },
  });
  assert.deepEqual(empty.data, []);

  bobSocket.publish({
    destination: "/app/addNewMessage",
    body: JSON.stringify({ chatId, message: "ещё раз" }),
  });
  await waitUntil(() => katePrivate.events.length === 2, "second message");
  const freshId = katePrivate.events[1].id;
  bobSocket.publish({
    destination: "/app/addNewMessage",
    body: JSON.stringify({ chatId, message: "это ответ", replyToMessageId: freshId }),
  });
  await waitUntil(() => katePrivate.events.length === 3, "reply");
  assert.equal(katePrivate.events[2].reply.id, freshId);
  assert.equal(katePrivate.events[2].reply.message, "ещё раз");

  bobSocket.publish({
    destination: "/app/react",
    body: JSON.stringify({ messageId: freshId, emoji: "❤️" }),
  });
  await waitUntil(() => kateReaction.events.length === 1, "reaction");
  assert.equal(kateReaction.events[0].messageId, freshId);
  assert.equal(kateReaction.events[0].reactions[0].emoji, "❤️");
  assert.equal(kateReaction.events[0].reactions[0].count, 1);
  assert.equal(kateReaction.events[0].reactions[0].mine, false);

  const sam = await api("/api/auth/register", {
    method: "POST",
    form: formFields({
      login: "sam",
      password: "password1",
      confirmPassword: "password1",
    }),
  });
  assert.equal(sam.status, 201);
  const samChat = await api("/api/chat/open", {
    method: "POST",
    token: bobSession.data.accessToken,
    body: { login: "sam" },
  });
  assert.equal(samChat.status, 200);
  const beforeForward = bobPrivate.events.length;
  const kateBeforeForward = katePrivate.events.length;
  bobSocket.publish({
    destination: "/app/forward",
    body: JSON.stringify({ messageId: freshId, toChatId: samChat.data.chatId }),
  });
  await waitUntil(() => bobPrivate.events.length === beforeForward + 1, "forward");
  const forwarded = bobPrivate.events[bobPrivate.events.length - 1];
  assert.equal(forwarded.chatId, samChat.data.chatId);
  assert.equal(forwarded.message, "ещё раз");
  assert.equal(forwarded.forwardedFrom, "bob");
  assert.equal(forwarded.isFrom, true);
  assert.equal(katePrivate.events.length, kateBeforeForward);
  bobSocket.publish({
    destination: "/app/forward",
    body: JSON.stringify({ messageId: freshId, toChatId: chatId }),
  });
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.equal(bobPrivate.events.length, beforeForward + 1);

  const renamed = await api("/api/user/renameLogin", {
    method: "POST",
    token: kateSession.data.accessToken,
    body: { newUserName: "Екатерина" },
  });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.data.login, "Екатерина");

  const refreshed = await api("/api/auth/refresh", {
    method: "POST",
    body: { refreshToken: bobSession.data.refreshToken },
  });
  assert.equal(refreshed.status, 200);
  const stillThere = await api("/api/user/getUser", {
    method: "POST",
    token: refreshed.data.accessToken,
  });
  assert.equal(stillThere.status, 200);

  const loggedOut = await api("/api/auth/logout", {
    method: "POST",
    body: { refreshToken: bobSession.data.refreshToken },
  });
  assert.equal(loggedOut.status, 200);
  const revoked = await api("/api/auth/refresh", {
    method: "POST",
    body: { refreshToken: bobSession.data.refreshToken },
  });
  assert.equal(revoked.status, 401);

  const reset = await api("/api/auth/update-password", {
    method: "POST",
    form: formFields({
      login: "Екатерина",
      password: "new-password",
      confirmPassword: "new-password",
    }),
  });
  assert.equal(reset.status, 200);
  const oldPassword = await api("/api/auth/login", {
    method: "POST",
    body: { login: "екатерина", password: "password1" },
  });
  assert.equal(oldPassword.status, 401);
  const newPassword = await api("/api/auth/login", {
    method: "POST",
    body: { login: "екатерина", password: "new-password" },
  });
  assert.equal(newPassword.status, 200);

  await bobSocket.deactivate();
  await kateSocket.deactivate();
});

function formFields(fields) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return form;
}
