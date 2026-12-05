import React, { useState } from "react";
import { FaEdit } from "react-icons/fa";
import { GoTrash } from "react-icons/go";
import { MdKeyboardArrowLeft, MdNotifications, MdNotificationsOff, MdPushPin, MdSearch, MdStar } from "react-icons/md";
import "../assets/styles/TopBar.css";

const TopBar = ({
  chatname,
  statusText,
  onBack,
  setIsDeleteMode,
  setIsEditMode,
  isEditMode,
  isDeleteMode,
  selectedMessagesIds,
  searching,
  onToggleSearch,
  pinned,
  onTogglePin,
  muted,
  onToggleMute,
  starsOpen,
  onToggleStars,
}) => {
  const [isHoveredDelete, setIsHoveredDelete] = useState(false);
  const [isHoveredRedact, setIsHoveredRedact] = useState(false);

  const handleDeleteMode = () => {
    setIsDeleteMode(!isDeleteMode);

    if (selectedMessagesIds.length === 0) setIsDeleteMode(false);

    if (isEditMode) {
      setIsEditMode(!isEditMode);
    }
  };

  const handleEditMode = () => {
    setIsEditMode(!isEditMode);

    if (selectedMessagesIds.length === 0 || !selectedMessagesIds[0].isFrom)
      setIsEditMode(false);

    if (isDeleteMode) {
      setIsDeleteMode(!isDeleteMode);
    }
  };

  const handleMouseEnterRedact = () => {
    setIsHoveredRedact(true);
  };

  const handleMouseLeaveRedact = () => {
    setIsHoveredRedact(false);
  };

  const handleMouseEnterDelete = () => {
    setIsHoveredDelete(true);
  };

  const handleMouseLeaveDelete = () => {
    setIsHoveredDelete(false);
  };

  return (
    <div className="top-bar">
      <button type="button" className="arrow-back" onClick={onBack} aria-label="К списку чатов">
        <MdKeyboardArrowLeft />
      </button>
      <div className="peer" key={chatname}>
        <h1>{chatname}</h1>
        {statusText ? (
          <p className={statusText.startsWith("печатает") ? "status typing" : "status"}>{statusText}</p>
        ) : null}
      </div>
      <div className="options-panel">
        <button
          type="button"
          className={`icon-button ${searching ? "active" : ""}`}
          onClick={onToggleSearch}
          aria-label="Поиск по диалогу"
        >
          <MdSearch />
        </button>
        <button
          type="button"
          className={`icon-button ${pinned ? "active" : ""}`}
          onClick={onTogglePin}
          aria-label={pinned ? "Открепить чат" : "Закрепить чат"}
          aria-pressed={pinned}
        >
          <MdPushPin />
        </button>
        <button
          type="button"
          className={`icon-button ${muted ? "active" : ""}`}
          onClick={onToggleMute}
          aria-label={muted ? "Включить уведомления" : "Заглушить чат"}
          aria-pressed={muted}
        >
          {muted ? <MdNotificationsOff /> : <MdNotifications />}
        </button>
        <button
          type="button"
          className={`icon-button ${starsOpen ? "active" : ""}`}
          onClick={onToggleStars}
          aria-label="Избранные сообщения"
          aria-pressed={starsOpen}
        >
          <MdStar />
        </button>
        {selectedMessagesIds.length === 1 && selectedMessagesIds[0]?.isFrom ? (
          <FaEdit
            style={{
              width: 30,
              height: 30,
              fill: isHoveredRedact ? "var(--online)" : "currentColor",
              transition: "all 0.3s",
            }}
            onMouseEnter={handleMouseEnterRedact}
            onMouseLeave={handleMouseLeaveRedact}
            onClick={handleEditMode}
          />
        ) : (
          ""
        )}
        {selectedMessagesIds.length > 0 ? (
          <GoTrash
            style={{
              width: 30,
              height: 30,
              fill: isHoveredDelete ? "var(--danger)" : "currentColor",
              transition: "all 0.3s",
            }}
            onMouseEnter={handleMouseEnterDelete}
            onMouseLeave={handleMouseLeaveDelete}
            onClick={() => {
              handleDeleteMode();
              handleMouseLeaveDelete();
            }}
          />
        ) : (
          ""
        )}
      </div>
    </div>
  );
};

export default TopBar;
