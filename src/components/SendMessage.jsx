import React, { useRef, useState } from "react";
import { IoSend } from "react-icons/io5";
import "../assets/styles/SendMessage.css";
import { webSocketService } from "../api/wsservice";

const SendMessage = ({ setIsSent, chatId }) => {
  const [currentMessage, setCurrentMessage] = useState("");
  const [launching, setLaunching] = useState(false);
  const typingTimer = useRef(null);
  const launchTimer = useRef(null);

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
        time: new Date(),
        isFrom: true,
      })
      .then(() => {
        setIsSent(true);
        setCurrentMessage("");
      })
      .catch(console.error);
  };

  return (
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
  );
};

export default SendMessage;
