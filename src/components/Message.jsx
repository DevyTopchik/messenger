import React, { useEffect, useRef, useState } from "react";
import { FaCheckCircle } from "react-icons/fa";
import { MdModeEdit } from "react-icons/md";
import "../assets/styles/Message.css";
import { webSocketService } from "../api/wsservice";
import MessageText from "./MessageText";

const REACTIONS = ["❤️", "👍", "😂", "🔥", "👀"];

const Message = ({
  chat,
  message,
  id,
  isDeleteMode,
  isEditMode,
  editIndex,
  setEditIndex,
  setIsEditMode,
  selectedMessagesIds,
  setSelectedMessagesIds,
  peerRead = 0,
  onReply,
  grouped = false,
  highlight = "",
  highlighted = false,
  onReveal,
  onForward,
  onToggleStar,
  starred = false,
}) => {
  const [newMessage, setNewMessage] = useState(message.message);
  const [isHover, setIsHover] = useState(false);
  const [isClicked, setIsClicked] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [toolsBelow, setToolsBelow] = useState(false);
  const picked = useRef(false);

  useEffect(() => {
    setIsClicked(false);
    picked.current = false;
  }, [chat]);

  useEffect(() => {
    setNewMessage(message.message);
  }, [message]);

  useEffect(() => {
    if (isClicked) picked.current = true;
    else if (picked.current && editIndex === id) setIsEditMode(false);
  }, [isClicked, editIndex, id, setIsEditMode]);

  useEffect(() => {
    if (isDeleteMode && selectedMessagesIds.length > 0) {
      setIsClicked(false);
    }
  }, [isDeleteMode]);

  useEffect(() => {
    if (!isEditMode) {
      setIsClicked(false);
    }
  }, [isEditMode]);

  useEffect(() => {
    if (!isEditMode || !selectedMessagesIds || selectedMessagesIds.length !== 1)
      return;

    const selectedId = selectedMessagesIds[0].id;

    if (id !== selectedId) {
      setEditIndex(selectedId);
    }
  }, [isEditMode]);

  const handleEdit = () => {
    const editData = {
      messageId: message.id,
      message: newMessage,
    };
    console.log(editData);
    webSocketService
      .editMessage(editData)
      .then((data) => {
        message.message = newMessage;
        // console.log(data);
        setIsEditMode(false);
      })
      .catch(console.error);
  };

  const read = message.isFrom && Number(id) <= Number(peerRead || 0);
  const pick = (
    <span className="pick-slot">
      {isHover || isClicked ? (
        <FaCheckCircle
          className={isClicked ? "pick on" : "pick"}
          onClick={() => {
            setSelectedMessagesIds((prevIds) => {
              if (isClicked) return prevIds.filter((id_a) => id_a.id !== id);
              return [...prevIds, { id, isFrom: message.isFrom }];
            });
            setIsClicked(!isClicked);
          }}
        />
      ) : null}
    </span>
  );

  return (
    <div
      id={`message-${id}`}
      className={`wrapper ${!message.isFrom ? "to-wr" : "from-wr"} ${grouped ? "grouped" : ""} ${toolsOpen ? "tools-open" : ""} ${highlighted ? "highlighted" : ""} ${toolsBelow ? "tools-below" : ""}`}
      onMouseEnter={(event) => {
        setIsHover(true);
        setToolsBelow(event.currentTarget.getBoundingClientRect().top < 120);
      }}
      onMouseLeave={() => setIsHover(false)}
    >
      {message.isFrom ? pick : null}

      <div
        className={`message-block ${!message.isFrom ? "to" : "from"}`}
        onClick={(event) => {
          if (event.target.closest("a, button, input")) return;
          setToolsOpen((open) => !open);
        }}
      >
        {message.forwardedFrom ? <div className="forwarded">переслано от {message.forwardedFrom}</div> : null}
        {message.reply ? (
          <button
            type="button"
            className={`quote ${message.reply.gone ? "gone" : ""}`}
            onClick={() => {
              if (!message.reply.gone) onReveal?.(message.reply.id);
            }}
          >
            {message.reply.message}
          </button>
        ) : null}
        {isEditMode && editIndex === id ? (
          <div className="input-block">
            <input
              className="edit-input"
              type="text"
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
            />
            <MdModeEdit
              onClick={(event) => {
                event.stopPropagation();
                handleEdit();
              }}
            />
          </div>
        ) : (
          <h3>
            <MessageText text={message.message} highlight={highlight} />
          </h3>
        )}
        <p>
          <span>{message.time}</span>
          {message.editedAt ? <span>изменено</span> : null}
          {message.isFrom ? (
            <span className={`ticks ${read ? "read" : ""}`} aria-label={read ? "Прочитано" : "Отправлено"}>
              {read ? "✓✓" : "✓"}
            </span>
          ) : null}
        </p>
        {message.reactions?.length ? (
          <div className="reaction-row">
            {message.reactions.map((item) => (
              <button
                key={item.emoji}
                type="button"
                className={item.mine ? "reaction mine" : "reaction"}
                onClick={(event) => {
                  event.stopPropagation();
                  webSocketService.react(id, item.emoji).catch(() => {});
                }}
              >
                {item.emoji} {item.count}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="message-tools" onClick={(event) => event.stopPropagation()}>
        <button
          type="button"
          className="reply-action"
          onClick={() => {
            onReply?.({ id, message: message.message });
            setToolsOpen(false);
          }}
        >
          Ответить
        </button>
        <button
          type="button"
          className="reply-action"
          onClick={() => {
            onForward?.({ id, message: message.message });
            setToolsOpen(false);
          }}
        >
          Переслать
        </button>
        <button
          type="button"
          className="reply-action"
          onClick={() => {
            onToggleStar?.({ id, message: message.message });
            setToolsOpen(false);
          }}
        >
          {starred ? "В избранном" : "В избранное"}
        </button>
        <button
          type="button"
          className="reply-action"
          onClick={() => {
            navigator.clipboard?.writeText(message.message).catch(() => {});
            setToolsOpen(false);
          }}
        >
          Копировать
        </button>
        {REACTIONS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            className="react-action"
            onClick={() => {
              webSocketService.react(id, emoji).catch(() => {});
              setToolsOpen(false);
            }}
          >
            {emoji}
          </button>
        ))}
      </div>

      {!message.isFrom ? pick : null}
    </div>
  );
};

export default Message;
