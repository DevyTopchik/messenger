import React, { useEffect, useRef, useState } from "react";
import { IoSend } from "react-icons/io5";
import "../assets/styles/SendMessage.css";
import { webSocketService } from "../api/wsservice";

const draftKey = (chatId) => `draft:${chatId}`;

const SendMessage = ({ setIsSent, chatId, reply, onClearReply, onEditLast, connected = true }) => {
  const [currentMessage, setCurrentMessage] = useState("");
  const [launching, setLaunching] = useState(false);
  const [sendError, setSendError] = useState("");
  const typingTimer = useRef(null);
  const launchTimer = useRef(null);

  useEffect(() => {
    setCurrentMessage(chatId ? localStorage.getItem(draftKey(chatId)) || "" : "");
    setSendError("");
  }, [chatId]);

  useEffect(() => {
    if (!chatId) return undefined;
    if (currentMessage) localStorage.setItem(draftKey(chatId), currentMessage);
    else localStorage.removeItem(draftKey(chatId));
    window.dispatchEvent(new CustomEvent("messenger:draft", { detail: { chatId, text: currentMessage } }));
    return undefined;
  }, [chatId, currentMessage]);

  const signalTyping = (active) => {
    if (!chatId) return;
    webSocketService.typing(chatId, active).catch(() => {});
  };

  const sendCurrentMessage = () => {
    if (currentMessage.trim() === "" || !chatId) return;
    if (!connected) {
      setSendError("Нет соединения");
      return;
    }
    clearTimeout(typingTimer.current);
    signalTyping(false);
    setLaunching(true);
    setSendError("");
    clearTimeout(launchTimer.current);
    launchTimer.current = setTimeout(() => setLaunching(false), 680);
    webSocketService
      .sendMessage({
        chatId,
        message: currentMessage,
        replyToMessageId: reply?.id || null,
        time: new Date(),
        isFrom: true,
      })
      .then(() => {
        setIsSent(true);
        setCurrentMessage("");
        localStorage.removeItem(draftKey(chatId));
        window.dispatchEvent(new CustomEvent("messenger:draft", { detail: { chatId, text: "" } }));
        onClearReply?.();
      })
      .catch(() => setSendError("Не удалось отправить"));
  };

  return (
    <div className="composer">
      {reply ? (
        <div className="reply-banner">
          <span>{reply.message}</span>
          <button type="button" onClick={onClearReply} aria-label="Отменить ответ">
            ×
          </button>
        </div>
      ) : null}
      <form
        className="send-message"
        onSubmit={(event) => {
          event.preventDefault();
          sendCurrentMessage();
        }}
      >
        <input
          type="text"
          value={currentMessage}
          onKeyDown={(event) => {
            if (event.key === "Escape" && reply) {
              event.preventDefault();
              onClearReply?.();
            }
            if (event.key === "ArrowUp" && !currentMessage.trim() && !reply) {
              event.preventDefault();
              onEditLast?.();
            }
          }}
          onChange={(event) => {
            const value = event.target.value;
            setCurrentMessage(value);
            setSendError("");
            signalTyping(value.trim() !== "");
            clearTimeout(typingTimer.current);
            typingTimer.current = setTimeout(() => signalTyping(false), 1200);
          }}
          placeholder="Сообщение"
        />
        <button type="submit" className={launching ? "send launch" : "send"} aria-label="Отправить">
          <IoSend />
        </button>
      </form>
      {sendError ? <p className="send-error">{sendError}</p> : null}
    </div>
  );
};

export default SendMessage;
