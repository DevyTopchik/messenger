import React, { useEffect, useState } from "react";
import "../assets/styles/RightPart.css";
import Messages from "./Messages";
import SendMessage from "./SendMessage";
import TopBar from "./TopBar";
import { fetchMessages } from "../api/messages";
import { findMessages } from "../api/find_messages";
import { markChatRead } from "../api/read_chat";
import { webSocketService } from "../api/wsservice";
import { useSession } from "../session/SessionContext";
import { formatMessageTime } from "../utils/time";

const RightPart = ({
  chat,
  online,
  lastSeenAt,
  entryUnread = 0,
  pinned,
  onTogglePin,
  isSent,
  setIsSent,
  setMessPage,
  messPage,
  onBack,
}) => {
  const { token } = useSession();
  const [isDeleteMode, setIsDeleteMode] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [selectedMessagesIds, setSelectedMessagesIds] = useState([]);
  const [messages, setMessages] = useState([]);
  const [loadingMess, setLoadingMess] = useState(true);
  const [typing, setTyping] = useState(false);
  const [reply, setReply] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState([]);
  const [highlightId, setHighlightId] = useState(null);

  useEffect(() => {
    setReply(null);
    setSearchOpen(false);
    setQuery("");
    setHits([]);
    setHighlightId(null);
  }, [chat?.chatId]);

  useEffect(() => {
    const chatId = chat?.chatId;
    const offPrivate = webSocketService.on("private", (message) => {
      if (message.chatId !== chatId) return;
      setMessages((prev) => (prev.some((item) => item.id === message.id) ? prev : [...prev, message]));
      setTyping(false);
      if (token && chatId) markChatRead(token, chatId).catch(() => {});
    });
    const offEdited = webSocketService.on("edited", (updatedMessage) => {
      setMessages((prev) => prev.map((msg) => (msg.id === updatedMessage.id ? updatedMessage : msg)));
    });
    const offDeleted = webSocketService.on("deleted", ({ messageId }) => {
      setMessages((prev) => prev.filter((msg) => msg.id !== messageId));
    });
    const offTyping = webSocketService.on("typing", (event) => {
      if (event.chatId !== chatId) return;
      setTyping(Boolean(event.active));
    });
    const offReaction = webSocketService.on("reaction", (event) => {
      if (event.chatId !== chatId) return;
      setMessages((prev) =>
        prev.map((item) => (item.id === event.messageId ? { ...item, reactions: event.reactions } : item))
      );
    });
    return () => {
      offPrivate();
      offEdited();
      offDeleted();
      offTyping();
      offReaction();
    };
  }, [chat?.chatId, token]);

  const fetchMessagesCompApi = () => {
    if (chat?.chatId) {
      setLoadingMess(true);
      fetchMessages(token, chat.chatId, messPage)
        .then((data) => {
          if (data.length) {
            const formattedMessages = data
              .map((obj) => ({
                ...obj,
                time: formatMessageTime(obj.time),
              }))
              .reverse();

            setMessages((prev) =>
              messPage === 1
                ? formattedMessages
                : [...formattedMessages, ...prev]
            );
          } else if (messPage === 1) {
            setMessages([]);
          }
        })
        .catch(console.error)
        .finally(() => {
          setSelectedMessagesIds([]);
          setLoadingMess(false);
          if (messPage === 1) markChatRead(token, chat.chatId).catch(() => {});
        });
    }
  };

  useEffect(() => {
    if (isSent) {
      setMessPage(1);
      setTimeout(() => {
        fetchMessagesCompApi();
      }, 500);
      setIsSent(false);
    }
  }, [isSent]);

  useEffect(() => {
    fetchMessagesCompApi();
    setMessPage(1);
  }, [chat]);

  if (!chat) {
    return (
      <section className="main-part empty-thread">
        <div>
          <div className="orbit" aria-hidden="true">
            <span><i /></span>
            <span><i /></span>
            <span><i /></span>
          </div>
          <h2>Выберите диалог</h2>
          <p>Слева можно найти существующий чат или начать новый по логину.</p>
        </div>
      </section>
    );
  }

  const statusText = typing
    ? "печатает…"
    : online
      ? "в сети"
      : lastSeenAt
        ? `был(а) ${formatMessageTime(lastSeenAt)}`
        : "не в сети";

  const focusHit = (hit) => {
    setHighlightId(hit.id);
    document.getElementById(`message-${hit.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <div className="main-part">
      <TopBar
        chatname={chat.otherUserLogin}
        statusText={statusText}
        onBack={onBack}
        setIsDeleteMode={setIsDeleteMode}
        setIsEditMode={setIsEditMode}
        isDeleteMode={isDeleteMode}
        isEditMode={isEditMode}
        selectedMessagesIds={selectedMessagesIds}
        searching={searchOpen}
        onToggleSearch={() => setSearchOpen((prev) => !prev)}
        pinned={pinned}
        onTogglePin={onTogglePin}
      />
      {searchOpen ? (
        <form
          className="thread-search"
          onSubmit={(event) => {
            event.preventDefault();
            if (!query.trim()) return;
            findMessages(token, chat.chatId, query.trim())
              .then((data) => setHits(data || []))
              .catch(() => setHits([]));
          }}
        >
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Найти в диалоге"
            aria-label="Найти в диалоге"
          />
          <button type="submit">Найти</button>
        </form>
      ) : null}
      {hits.length ? (
        <div className="search-hits">
          {hits.map((hit) => (
            <button key={hit.id} type="button" onClick={() => focusHit(hit)}>
              {hit.message}
            </button>
          ))}
        </div>
      ) : null}

      <Messages
        isSent={isSent}
        messages={messages}
        setMessages={setMessages}
        isDeleteMode={isDeleteMode}
        isEditMode={isEditMode}
        setIsEditMode={setIsEditMode}
        setIsDeleteMode={setIsDeleteMode}
        selectedMessagesIds={selectedMessagesIds}
        setSelectedMessagesIds={setSelectedMessagesIds}
        chat={chat}
        setMessPage={setMessPage}
        messPage={messPage}
        fetchMessagesCompApi={fetchMessagesCompApi}
        loadingMess={loadingMess}
        typing={typing}
        peerRead={Number(chat.peerLastReadMessageId || 0)}
        onReply={setReply}
        entryUnread={entryUnread}
        highlight={query}
        highlightId={highlightId}
      />

      <SendMessage
        chatId={chat?.chatId}
        setIsSent={setIsSent}
        reply={reply}
        onClearReply={() => setReply(null)}
      />
    </div>
  );
};

export default RightPart;
