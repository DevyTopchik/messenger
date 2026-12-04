import React, { useEffect, useRef, useState } from "react";
import { IoSend } from "react-icons/io5";
import "../assets/styles/SendMessage.css";
import { webSocketService } from "../api/wsservice";

const draftKey = (chatId) => `draft:${chatId}`;

const SendMessage = ({ setIsSent, chatId, reply, onClearReply }) => {
  const [currentMessage, setCurrentMessage] = useState("");
  const [launching, setLaunching] = useState(false);
  const typingTimer = useRef(null);
  const launchTimer = useRef(null);

  useEffect(() => {
    setCurrentMessage(chatId ? localStorage.getItem(draftKey(chatId)) || "" : "");
  }, [chatId]);

  useEffect(() => {
    if (!chatId) return undefined;
    if (currentMessage) localStorage.setItem(draftKey(chatId), currentMessage);
    else localStorage.removeItem(draftKey(chatId));
    return undefined;
  }, [chatId, currentMessage]);

  const signalTyping = (active) => {
    if (!chatId) return;
    webSocketService.typing(chatId, active).catch(() => {});
  };

  const sendCurrentMessage = () => {
    if (currentMessage.trim() === "" || !chatId) return;
    clearTimeout(typingTimer.current);
    signalTyping(false);
    setLaunching(true);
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
        onClearReply?.();
      })
      .catch(console.error);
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
          }}
          onChange={(event) => {
            const value = event.target.value;
            setCurrentMessage(value);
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
    </div>
  );
};

export default SendMessage;
