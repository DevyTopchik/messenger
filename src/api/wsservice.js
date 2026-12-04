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
      connectHeaders: {
        Authorization: "",
      },
    });

    this.client.onWebSocketError = (error) => {
      console.error("WebSocket error:", error);
    };

    this.subscriptions = {};
    this.messageHandlers = {
      private: [],
      edited: [],
      deleted: [],
    };
  }

  connect(jwtToken) {
    this.client.brokerURL = WS_URL;
    this.client.connectHeaders = {
      Authorization: `Bearer ${jwtToken}`,
    };

    this.client.onConnect = () => {
      this.subscriptions.private = this.client.subscribe(
        "/user/queue/private",
        this.handlePrivateMessage.bind(this)
      );
      this.subscriptions.edited = this.client.subscribe(
        "/user/queue/message-edited",
        this.handleEditedMessage.bind(this)
      );
      this.subscriptions.deleted = this.client.subscribe(
        "/user/queue/message-deleted",
        this.handleDeletedMessage.bind(this)
      );
    };

    this.client.onStompError = (frame) => {
      console.error("STOMP error:", frame.headers.message);
    };

    if (!this.client.active) {
      this.client.activate();
    }
  }

  handlePrivateMessage(frame) {
    const msg = JSON.parse(frame.body);
    const formattedMessage = {
      ...msg,
      time: formatMessageTime(msg.createdAt || msg.time),
      isFrom: Boolean(msg.isFrom),
    };
    this.messageHandlers.private.forEach((handler) => handler(formattedMessage));
  }

  handleEditedMessage(frame) {
    const msg = JSON.parse(frame.body);
    const formattedMessage = {
      ...msg,
      time: formatMessageTime(msg.time || msg.createdAt),
    };
    this.messageHandlers.edited.forEach((handler) => handler(formattedMessage));
  }

  handleDeletedMessage(frame) {
    const msg = JSON.parse(frame.body);
    this.messageHandlers.deleted.forEach((handler) => handler(msg));
  }

  onPrivateMessage(handler) {
    this.messageHandlers.private = [handler];
  }

  onMessageEdited(handler) {
    this.messageHandlers.edited = [handler];
  }

  onMessageDeleted(handler) {
    this.messageHandlers.deleted = [handler];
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

  publish(destination, body) {
    return new Promise((resolve, reject) => {
      if (!this.client.connected) {
        reject(new Error("WebSocket connection not established"));
        return;
      }

      this.client.publish({
        destination,
        body: JSON.stringify(body),
        headers: {
          "content-type": "application/json",
          Authorization: this.client.connectHeaders.Authorization,
        },
      });

      resolve({ status: "success" });
    });
  }

  disconnect() {
    Object.values(this.subscriptions).forEach((subscription) => {
      try {
        subscription?.unsubscribe();
      } catch (error) {
        console.error(error);
      }
    });
    this.subscriptions = {};
    if (this.client.active) {
      this.client.deactivate();
    }
  }
}

export const webSocketService = new WebSocketService();
