import React from "react";
import "../assets/styles/Chat.css";
const Chat = ({ chat, active, onSelect }) => {
  return (
    <div
      className={`chat ${active ? "clicked" : ""}`}
      onClick={() => {
        onSelect(chat.chatId);

        const left_bar = document.querySelector(".left-block");
        const right_part = document.querySelector(".main-part");

        left_bar.classList.toggle("not-active");
        right_part.classList.toggle("active");
      }}
    >
      <img
        src={
          chat.photoUrl ? chat.photoUrl : require("../assets/images/images.png")
        }
        className="user-icon"
      ></img>
      <p>{chat.otherUserLogin}</p>
    </div>
  );
};

export default Chat;
