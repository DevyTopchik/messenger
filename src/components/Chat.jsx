import React from "react";
import "../assets/styles/Chat.css";
import { formatMessageTime } from "../utils/time";

const Chat = ({ chat, active, onSelect, online, pinned, enterDelay = 0 }) => {
  const draft = localStorage.getItem(`draft:${chat.chatId}`) || "";
  return (
    <button
      type="button"
      className={`chat ${active ? "clicked" : ""}`}
      style={{ animationDelay: `${enterDelay}ms` }}
      onClick={() => onSelect(chat.chatId)}
    >
      <span className="avatar-wrap">
        <img
          alt=""
          src={chat.photoUrl ? chat.photoUrl : require("../assets/images/images.png")}
          className="user-icon"
        />
        <span className={`presence-dot ${online ? "online" : ""}`} />
      </span>
      <span className="chat-copy">
        <span className="chat-title-row">
          <span className="chat-title">
            {pinned ? <span className="pin-mark">пин</span> : null}
            {chat.otherUserLogin}
          </span>
          {chat.lastMessageAt ? (
            <span className="chat-time">{formatMessageTime(chat.lastMessageAt)}</span>
          ) : null}
        </span>
        <span className="chat-preview">
          {draft ? `Черновик: ${draft}` : chat.lastMessage || "Нет сообщений"}
        </span>
      </span>
      {chat.unreadCount > 0 ? <span className="unread">{chat.unreadCount}</span> : null}
    </button>
  );
};

export default Chat;
