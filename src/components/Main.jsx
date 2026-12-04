import React, { useEffect, useRef, useState } from "react";
import "../assets/styles/Main.css";
import LeftBar from "./LeftBar";
import RightPart from "./RightPart";
import { fetchChats } from "../api/chats";
import { webSocketService } from "../api/wsservice";
import { useSession } from "../session/SessionContext";

function placeChat(chats, message, activeChatId) {
  const index = chats.findIndex((chat) => chat.chatId === message.chatId);
  if (index === -1) return chats;
  const current = chats[index];
  const isOpen = message.chatId === activeChatId;
  const next = {
    ...current,
    lastMessage: message.message,
    lastMessageAt: message.createdAt || current.lastMessageAt,
    unreadCount: isOpen || message.isFrom ? 0 : Number(current.unreadCount || 0) + 1,
  };
  return [next, ...chats.filter((chat) => chat.chatId !== message.chatId)];
}

const Main = () => {
  const { token } = useSession();
  const [chats, setChats] = useState([]);
  const [activeChatId, setActiveChatId] = useState(null);
  const [panel, setPanel] = useState("list");
  const [page, setPage] = useState(1);
  const [messPage, setMessPage] = useState(1);
  const [isSent, setIsSent] = useState(false);
  const [loadingChats, setLoadingChats] = useState(true);
  const [presence, setPresence] = useState({});
  const [entryUnread, setEntryUnread] = useState(0);
  const [pins, setPins] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("pinnedChats") || "[]");
    } catch {
      return [];
    }
  });
  const activeChatIdRef = useRef(null);
  const tokenRef = useRef(token);

  activeChatIdRef.current = activeChatId;
  tokenRef.current = token;

  const fetchChatsCompApi = (chatName = "", pageOverride) => {
    const requestedPage = pageOverride ?? page;
    setLoadingChats(true);
    return fetchChats(tokenRef.current, requestedPage, chatName)
      .then((data) => {
        const next = data.chats || [];
        if (requestedPage === 1) setChats(next);
        else if (next.length) setChats((prevChats) => [...prevChats, ...next]);
        return next;
      })
      .catch((error) => {
        console.error(error);
        return [];
      })
      .finally(() => setLoadingChats(false));
  };

  const openChat = (chatId) => {
    const current = chats.find((chat) => chat.chatId === chatId);
    setEntryUnread(Number(current?.unreadCount || 0));
    setActiveChatId(chatId);
    setPanel("thread");
    setChats((prev) =>
      prev.map((chat) => (chat.chatId === chatId ? { ...chat, unreadCount: 0 } : chat))
    );
  };

  useEffect(() => {
    fetchChatsCompApi();
  }, [token]);

  useEffect(() => {
    if (!token) return undefined;
    webSocketService.connect(token);
    const offPresence = webSocketService.on("presence", (event) => {
      setPresence((prev) => ({
        ...prev,
        [event.userId]: {
          online: Boolean(event.online),
          lastSeenAt: event.lastSeenAt || null,
        },
      }));
    });
    const offPrivate = webSocketService.on("private", (message) => {
      setChats((prev) => placeChat(prev, message, activeChatIdRef.current));
    });
    const offRead = webSocketService.on("read", (event) => {
      setChats((prev) =>
        prev.map((chat) =>
          chat.chatId === event.chatId
            ? { ...chat, peerLastReadMessageId: event.lastReadMessageId }
            : chat
        )
      );
    });
    return () => {
      offPresence();
      offPrivate();
      offRead();
      webSocketService.disconnect();
    };
  }, [token]);

  const active = chats.find((item) => item.chatId === activeChatId) || null;
  const peer = presence[active?.otherUserId] || {};
  const togglePin = (chatId) => {
    setPins((prev) => {
      const next = prev.includes(chatId) ? prev.filter((id) => id !== chatId) : [chatId, ...prev];
      localStorage.setItem("pinnedChats", JSON.stringify(next));
      return next;
    });
  };

  return (
    <div className="main" data-panel={panel}>
      <LeftBar
        chats={chats}
        activeChatId={activeChatId}
        onSelectChat={openChat}
        setPage={setPage}
        page={page}
        fetchChatsCompApi={fetchChatsCompApi}
        loadingChats={loadingChats}
        presence={presence}
        pins={pins}
      />
      <RightPart
        chat={active}
        online={Boolean(peer.online)}
        lastSeenAt={peer.lastSeenAt || null}
        entryUnread={entryUnread}
        pinned={pins.includes(activeChatId)}
        onTogglePin={() => activeChatId && togglePin(activeChatId)}
        isSent={isSent}
        setIsSent={setIsSent}
        messPage={messPage}
        setMessPage={setMessPage}
        onBack={() => setPanel("list")}
      />
    </div>
  );
};

export default Main;
