import { Client } from "@stomp/stompjs";
import { WS_DEBUG, WS_URL } from "../config";
import { formatMessageTime } from "../utils/time";

class WebSocketService {
  constructor() {
    this.client = new Client({
      brokerURL: WS_URL,
      reconnectDelay: 5000,
      heartbeatIncoming: 4000,
      heartbeatOutgoing: 4000,
      debug: (message) => {
        if (WS_DEBUG) console.log("STOMP:", message);
      },
    });
    this.client.onWebSocketError = (error) => {
      console.error("WebSocket error:", error);
    };
    this.subscriptions = {};
    this.listeners = {
      private: new Set(),
      edited: new Set(),
      deleted: new Set(),
      typing: new Set(),
      presence: new Set(),
      read: new Set(),
      reaction: new Set(),
      connection: new Set(),
    };
    this.token = "";
  }

  connect(jwtToken) {
    if (!jwtToken) return;
    this.token = jwtToken;
    this.client.brokerURL = WS_URL;
    this.client.connectHeaders = { Authorization: `Bearer ${jwtToken}` };
    this.client.onConnect = () => {
      this.bindQueues();
      this.publish("/app/sync", {}).catch(() => {});
      this.emit("connection", { online: true });
    };
    this.client.onDisconnect = () => {
      this.emit("connection", { online: false });
    };
    this.client.onWebSocketClose = () => {
      this.emit("connection", { online: false });
    };
    this.client.onStompError = (frame) => {
      console.error("STOMP error:", frame.headers.message);
    };

    if (this.client.active) {
      this.client.deactivate().then(() => {
        if (this.token === jwtToken) this.client.activate();
      });
      return;
    }
    this.client.activate();
  }

  bindQueues() {
    Object.values(this.subscriptions).forEach((subscription) => subscription.unsubscribe());
    this.subscriptions = {
      private: this.client.subscribe("/user/queue/private", (frame) => {
        const message = JSON.parse(frame.body);
        this.emit("private", {
          ...message,
          time: formatMessageTime(message.createdAt || message.time),
          isFrom: Boolean(message.isFrom),
        });
      }),
      edited: this.client.subscribe("/user/queue/message-edited", (frame) => {
        const message = JSON.parse(frame.body);
        this.emit("edited", {
          ...message,
          time: formatMessageTime(message.time || message.createdAt),
        });
      }),
      deleted: this.client.subscribe("/user/queue/message-deleted", (frame) => {
        this.emit("deleted", JSON.parse(frame.body));
      }),
      typing: this.client.subscribe("/user/queue/typing", (frame) => {
        this.emit("typing", JSON.parse(frame.body));
      }),
      presence: this.client.subscribe("/user/queue/presence", (frame) => {
        this.emit("presence", JSON.parse(frame.body));
      }),
      read: this.client.subscribe("/user/queue/read", (frame) => {
        this.emit("read", JSON.parse(frame.body));
      }),
      reaction: this.client.subscribe("/user/queue/reaction", (frame) => {
        this.emit("reaction", JSON.parse(frame.body));
      }),
    };
  }

  on(event, handler) {
    this.listeners[event].add(handler);
    return () => this.listeners[event].delete(handler);
  }

  emit(event, payload) {
    this.listeners[event].forEach((handler) => handler(payload));
  }

  sendMessage(messageData) {
    return this.publish("/app/addNewMessage", messageData);
  }

  editMessage(editData) {
    return this.publish("/app/editMessage", editData);
  }

  deleteMessage(id) {
    return this.publish("/app/deleteMessage", { id });
  }

  typing(chatId, active) {
    return this.publish("/app/typing", { chatId, active });
  }

  react(messageId, emoji) {
    return this.publish("/app/react", { messageId, emoji });
  }

  forward(messageId, toChatId) {
    return this.publish("/app/forward", { messageId, toChatId });
  }

  publish(destination, body) {
    return new Promise((resolve, reject) => {
      if (!this.client.connected) {
        reject(new Error("WebSocket connection not established"));
        return;
      }
      this.client.publish({
        destination,
        body: JSON.stringify(body),
        headers: { "content-type": "application/json" },
      });
      resolve({ status: "success" });
    });
  }

  disconnect() {
    this.token = "";
    Object.values(this.subscriptions).forEach((subscription) => {
      try {
        subscription?.unsubscribe();
      } catch (error) {
        console.error(error);
      }
    });
    this.subscriptions = {};
    if (this.client.active) this.client.deactivate();
  }
}

export const webSocketService = new WebSocketService();
