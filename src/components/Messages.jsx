import React, { useEffect, useRef, useState } from "react";
import "../assets/styles/Messages.css";
import Message from "./Message";
import { formatDayLabel } from "../utils/time";
import { webSocketService } from "../api/wsservice";

const Messages = ({
  messages,
  setMessages,
  isDeleteMode,
  isEditMode,
  setIsEditMode,
  selectedMessagesIds,
  setSelectedMessagesIds,
  setIsDeleteMode,
  chat,
  messPage,
  setMessPage,
  fetchMessagesCompApi,
  loadingMess,
  isSent,
  typing,
  peerRead,
  onReply,
}) => {
  const [editIndex, setEditIndex] = useState(-1);
  const messagesEndRef = useRef(null);
  const messContainerRef = useRef(null);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [awayFromBottom, setAwayFromBottom] = useState(false);

  const deleteMessFunction = () => {
    selectedMessagesIds.forEach((selectedMsg) => {
      console.log(selectedMsg.id);
      webSocketService
        .deleteMessage(selectedMsg.id)
        .then(() => {
          setIsDeleteMode(false);
        })
        .catch(console.error);
    });

    setMessages(
      messages.filter(
        (mes, index) => !selectedMessagesIds.some((el) => el.id === mes.id)
      )
    );

    setSelectedMessagesIds([]);
  };

  useEffect(() => {
    const container = messContainerRef.current;
    if (!container) return;

    const handleScroll = () => {
      if (container.scrollTop === 0 && !loadingMess && !isInitialLoad) {
        setMessPage((prev) => prev + 1);
        container.scrollTop =
          container.scrollHeight - container.clientHeight * messPage;
      }
      const distance = container.scrollHeight - container.scrollTop - container.clientHeight;
      setAwayFromBottom(distance > 120);
    };

    container.addEventListener("scroll", handleScroll);
    return () => container.removeEventListener("scroll", handleScroll);
  }, [loadingMess, isInitialLoad]);

  useEffect(() => {
    if (isInitialLoad && messages.length > 0) {
      messagesEndRef.current?.scrollIntoView({ behavior: "auto" });
      setIsInitialLoad(false);
    } else if (!isInitialLoad && isSent) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isSent]);

  useEffect(() => {
    setSelectedMessagesIds([]);
    setIsInitialLoad(true);
  }, [chat]);

  useEffect(() => {
    if (!isEditMode) {
      setEditIndex(-1);
      setSelectedMessagesIds([]);
    }
  }, [isEditMode]);

  useEffect(() => {
    fetchMessagesCompApi();
  }, [messPage]);

  useEffect(() => {
    if (isDeleteMode && selectedMessagesIds.length > 0) {
      deleteMessFunction();
    }
  }, [isDeleteMode]);

  return (
    <div className="messages" ref={messContainerRef}>
      {messages.map((el, index) => {
        const label = formatDayLabel(el.createdAt || el.time);
        const previous = index > 0 ? formatDayLabel(messages[index - 1].createdAt || messages[index - 1].time) : "";
        return (
          <React.Fragment key={el.id ?? index}>
            {label && label !== previous ? <div className="day-chip">{label}</div> : null}
            <Message
              isDeleteMode={isDeleteMode}
              isEditMode={isEditMode}
              id={el.id}
              message={el}
              editIndex={editIndex}
              setEditIndex={setEditIndex}
              setIsEditMode={setIsEditMode}
              setSelectedMessagesIds={setSelectedMessagesIds}
              selectedMessagesIds={selectedMessagesIds}
              chat={chat}
              peerRead={peerRead}
              onReply={onReply}
            />
          </React.Fragment>
        );
      })}
      {typing ? (
        <div className="typing-bubble" aria-label="Собеседник печатает">
          <span />
          <span />
          <span />
        </div>
      ) : null}
      {awayFromBottom ? (
        <button
          type="button"
          className="jump-latest"
          onClick={() => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })}
        >
          Вниз
        </button>
      ) : null}
      <div ref={messagesEndRef} />
    </div>
  );
};

export default Messages;
