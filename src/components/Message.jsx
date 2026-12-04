import React, { useEffect, useState } from "react";
import { FaCheckCircle } from "react-icons/fa";
import { MdModeEdit } from "react-icons/md";
import "../assets/styles/Message.css";
import { webSocketService } from "../api/wsservice";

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
}) => {
  const [newMessage, setNewMessage] = useState(message.message);
  const [isHover, setIsHover] = useState(false);
  const [isClicked, setIsClicked] = useState(false);

  useEffect(() => {
    setIsClicked(false);
  }, [chat]);

  useEffect(() => {
    setNewMessage(message.message);
  }, [message]);

  useEffect(() => {
    if (!isClicked) {
      setIsEditMode(false);
    }
  }, [isClicked]);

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

  return (
    <div
      className={`wrapper ${!message.isFrom ? "to-wr" : "from-wr"}`}
      onMouseEnter={() => setIsHover(true)}
      onMouseLeave={() => setIsHover(false)}
    >
      {message.isFrom && (isHover || isClicked) ? (
        <FaCheckCircle
          style={{
            width: 30,
            height: 30,
          }}
          color={!isClicked ? `white` : "pink"}
          onClick={() => {
            setSelectedMessagesIds((prevIds) => {
              if (isClicked) {
                return prevIds.filter((id_a) => id_a.id !== id);
              } else {
                return [...prevIds, { id: id, isFrom: message.isFrom }];
              }
            });
            setIsClicked(!isClicked);
          }}
        />
      ) : (
        ""
      )}

      <div className={`message-block ${!message.isFrom ? "to" : "from"}`}>
        {message.reply ? (
          <div className={`quote ${message.reply.gone ? "gone" : ""}`}>{message.reply.message}</div>
        ) : null}
        {isEditMode && editIndex === id ? (
          <div className="input-block">
            <input
              className="edit-input"
              type="text"
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
            />
            <MdModeEdit onClick={handleEdit} />
          </div>
        ) : (
          <h3>{message.message}</h3>
        )}
        <p>
          <span>{message.time}</span>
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
                onClick={() => webSocketService.react(id, item.emoji).catch(() => {})}
              >
                {item.emoji} {item.count}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="message-tools">
        <button type="button" className="reply-action" onClick={() => onReply?.({ id, message: message.message })}>
          Ответить
        </button>
        {REACTIONS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            className="react-action"
            onClick={() => webSocketService.react(id, emoji).catch(() => {})}
          >
            {emoji}
          </button>
        ))}
      </div>

      {!message.isFrom && (isHover || isClicked) ? (
        <FaCheckCircle
          style={{
            width: 30,
            height: 30,
          }}
          color={!isClicked ? `white` : "pink"}
          onClick={() => {
            setSelectedMessagesIds((prevIds) => {
              if (isClicked) {
                return prevIds.filter((id_a) => id_a.id !== id);
              } else {
                return [...prevIds, { id: id, isFrom: message.isFrom }];
              }
            });
            setIsClicked(!isClicked);
          }}
        />
      ) : (
        ""
      )}
    </div>
  );
};

export default Message;
