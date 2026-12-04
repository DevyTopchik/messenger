import React, { useEffect, useState, useRef } from "react";
import "../assets/styles/LeftBar.css";
import Chat from "./Chat";
import Overlay from "./Overlay";
import { getUserData } from "../api/get_user_data";
import { openDirectChat } from "../api/open_chat";
import { useSession } from "../session/SessionContext";

const LeftBar = ({
  onSelectChat,
  chats,
  activeChatId,
  page,
  setPage,
  loadingChats,
  fetchChatsCompApi,
  presence,
  pins = [],
}) => {
  const { token } = useSession();
  const [inputChatname, setInputChatname] = useState("");
  const [peerLogin, setPeerLogin] = useState("");
  const [isOverlayOnn, setIsOverlayOnn] = useState(false);
  const chatsContainerRef = useRef(null);
  const [iconUrl, setIconUrl] = useState(null);

  useEffect(() => {
    fetchChatsCompApi(inputChatname);
    setPage(1);
  }, [inputChatname]);

  useEffect(() => {
    const container = chatsContainerRef.current;
    if (!container) return;

    let isLocked = false;

    const handleScroll = () => {
      const isBottom =
        container.scrollHeight - container.scrollTop <=
        container.clientHeight + 1;

      if (isBottom && !loadingChats && !isLocked) {
        isLocked = true;

        const prevScrollHeight = container.scrollHeight;
        console.log(page);
        setPage((prev) => prev + 1);
        container.scrollTop = prevScrollHeight;

        setTimeout(() => {
          isLocked = false;
        }, 100);
      }
    };

    container.addEventListener("scroll", handleScroll);
    return () => container.removeEventListener("scroll", handleScroll);
  }, [loadingChats]);

  useEffect(() => {
    fetchChatsCompApi();
  }, [page]);

  const startChat = (event) => {
    event.preventDefault();
    const login = peerLogin.trim();
    if (!login) return;

    openDirectChat(token, login)
      .then((chat) => {
        setPeerLogin("");
        setInputChatname("");
        setPage(1);
        return fetchChatsCompApi("", 1).then(() => onSelectChat(chat.chatId));
      })
      .catch((error) => alert(error.message || "Не удалось открыть чат"));
  };

  useEffect(() => {
    getUserData(token).then((data) => {
      setIconUrl(data.iconUrl);
    });
  }, [token]);

  return (
    <div className="left-block">
      <Overlay
        isOverlayOnn={isOverlayOnn}
        setIsOverlayOnn={setIsOverlayOnn}
      />

      <div className="top-block">
        <div className="top-row">
        <button
          type="button"
          className="avatar-halo"
          aria-label="Профиль"
          onClick={() => {
            setIsOverlayOnn((prevState) => !prevState);
          }}
        >
          <img
            alt=""
            src={iconUrl || require("../assets/images/images.png")}
            className="current-user-icon"
          />
        </button>

        <input
          value={inputChatname}
          className="input-chat"
          placeholder="Название чата"
          onChange={(e) => {
            setInputChatname(e.target.value);
          }}
        ></input>
      </div>

      <form className="open-chat" onSubmit={startChat}>
        <input
          value={peerLogin}
          placeholder="Логин собеседника"
          onChange={(event) => setPeerLogin(event.target.value)}
        />
        <button type="submit">Написать</button>
      </form>
      </div>

      <div className="chats" ref={chatsContainerRef}>
        {loadingChats && chats.length === 0
          ? Array.from({ length: 6 }, (_, index) => (
              <div
                key={index}
                className="chat-skeleton"
                style={{ animationDelay: `${index * 120}ms` }}
              />
            ))
          : null}
        {chats
          .filter((el) =>
            el.otherUserLogin
              .toLowerCase()
              .includes(inputChatname.toLowerCase())
          )
          .slice()
          .sort((a, b) => Number(pins.includes(b.chatId)) - Number(pins.includes(a.chatId)))
          .map((el, index) => (
            <Chat
              active={el.chatId === activeChatId}
              onSelect={onSelectChat}
              key={el.chatId}
              chat={el}
              online={Boolean(presence[el.otherUserId]?.online)}
              pinned={pins.includes(el.chatId)}
              enterDelay={Math.min(index, 10) * 48}
            />
          ))}
      </div>
    </div>
  );
};

export default LeftBar;
