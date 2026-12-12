import React, { useEffect, useRef, useState } from "react";
import "../assets/styles/RightPart.css";
import Messages from "./Messages";
import SendMessage from "./SendMessage";
import TopBar from "./TopBar";
import { fetchMessages } from "../api/messages";
import { findMessages } from "../api/find_messages";
import { locateMessage } from "../api/locate_message";
import { markChatRead } from "../api/read_chat";
import { webSocketService } from "../api/wsservice";
import { useSession } from "../session/SessionContext";
import { formatMessageTime } from "../utils/time";

function formatPage(data) {
  return (data || [])
    .map((item) => ({ ...item, time: formatMessageTime(item.time) }))
    .reverse();
}

function loadStars(chatId) {
  try {
    const parsed = JSON.parse(localStorage.getItem(`stars:${chatId}`) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const RightPart = ({
  chat,
  chats = [],
  online,
  lastSeenAt,
  entryUnread = 0,
  pinned,
  muted,
  onTogglePin,
  onToggleMute,
  onPreview,
  connected,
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
  const [searched, setSearched] = useState(false);
  const [highlightId, setHighlightId] = useState(null);
  const [forwardDraft, setForwardDraft] = useState(null);
  const [starsOpen, setStarsOpen] = useState(false);
  const [stars, setStars] = useState([]);
  const [scrollToken, setScrollToken] = useState(0);
  const [notice, setNotice] = useState("");
  const messPageRef = useRef(messPage);
  const historyEpoch = useRef(0);
  const onPreviewRef = useRef(onPreview);
  onPreviewRef.current = onPreview;

  useEffect(() => {
    setReply(null);
    setIsEditMode(false);
    setIsDeleteMode(false);
    setSelectedMessagesIds([]);
    setSearchOpen(false);
    setQuery("");
    setHits([]);
    setSearched(false);
    setHighlightId(null);
    setForwardDraft(null);
    setStarsOpen(false);
    setNotice("");
    setStars(chat?.chatId ? loadStars(chat.chatId) : []);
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
      setMessages((prev) => {
        if (prev[prev.length - 1]?.id === updatedMessage.id) {
          onPreviewRef.current?.(updatedMessage.chatId, updatedMessage.message, updatedMessage.createdAt);
        }
        return prev.map((msg) => (msg.id === updatedMessage.id ? { ...msg, ...updatedMessage } : msg));
      });
    });
    const offDeleted = webSocketService.on("deleted", ({ messageId }) => {
      setMessages((prev) => {
        const next = prev.filter((msg) => msg.id !== messageId);
        if (prev[prev.length - 1]?.id === messageId) {
          const last = next[next.length - 1];
          onPreviewRef.current?.(chatId, last?.message || "", last?.createdAt || null);
        }
        return next;
      });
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

  const replacePage = (number) => {
    if (!chat?.chatId) return Promise.resolve(false);
    const epoch = ++historyEpoch.current;
    const chatId = chat.chatId;
    setLoadingMess(true);
    return fetchMessages(token, chatId, number)
      .then((data) => {
        if (historyEpoch.current !== epoch) return false;
        setMessages(formatPage(data));
        messPageRef.current = number;
        setMessPage(number);
        return true;
      })
      .catch((error) => {
        console.error(error);
        return false;
      })
      .finally(() => {
        if (historyEpoch.current !== epoch) return;
        setSelectedMessagesIds([]);
        setLoadingMess(false);
        if (number === 1) markChatRead(token, chatId).catch(() => {});
      });
  };

  useEffect(() => {
    if (!isSent || !chat?.chatId) return undefined;
    const epoch = ++historyEpoch.current;
    const chatId = chat.chatId;
    fetchMessages(token, chatId, 1)
      .then((data) => {
        if (historyEpoch.current !== epoch) return;
        setMessages(formatPage(data));
        messPageRef.current = 1;
        setMessPage(1);
        setScrollToken((value) => value + 1);
      })
      .catch(console.error)
      .finally(() => setIsSent(false));
    return undefined;
  }, [isSent, chat?.chatId, token, setIsSent, setMessPage]);

  useEffect(() => {
    if (!chat?.chatId) return undefined;
    const epoch = ++historyEpoch.current;
    const chatId = chat.chatId;
    setMessages([]);
    setLoadingMess(true);
    fetchMessages(token, chatId, 1)
      .then((data) => {
        if (historyEpoch.current !== epoch) return;
        setMessages(formatPage(data));
        messPageRef.current = 1;
        setMessPage(1);
      })
      .catch(console.error)
      .finally(() => {
        if (historyEpoch.current !== epoch) return;
        setSelectedMessagesIds([]);
        setLoadingMess(false);
        markChatRead(token, chatId).catch(() => {});
      });
    return undefined;
  }, [chat?.chatId, token, setMessPage]);

  const loadOlder = async () => {
    if (!chat?.chatId) return 0;
    const epoch = historyEpoch.current;
    const next = messPageRef.current + 1;
    const data = await fetchMessages(token, chat.chatId, next);
    if (historyEpoch.current !== epoch) return 0;
    const formatted = formatPage(data);
    if (!formatted.length) return 0;
    setMessages((prev) => {
      const seen = new Set(prev.map((item) => item.id));
      return [...formatted.filter((item) => !seen.has(item.id)), ...prev];
    });
    messPageRef.current = next;
    setMessPage(next);
    return formatted.length;
  };

  const reveal = async (id) => {
    setNotice("");
    setHighlightId(id);
    if (document.getElementById(`message-${id}`)) return;
    try {
      const located = await locateMessage(token, chat.chatId, id);
      const shown = await replacePage(located.number);
      if (shown) setHighlightId(id);
    } catch {
      setHighlightId(null);
      setNotice("Сообщение уже недоступно");
    }
  };

  const jumpLatest = () => {
    setHighlightId(null);
    replacePage(1).then(() => setScrollToken((value) => value + 1));
  };

  const editLast = () => {
    const own = [...messages].reverse().find((item) => item.isFrom);
    if (!own) return;
    setSelectedMessagesIds([{ id: own.id, isFrom: true }]);
    setIsEditMode(true);
    reveal(own.id);
  };

  const toggleStar = (item) => {
    setStars((prev) => {
      const next = prev.some((star) => star.id === item.id)
        ? prev.filter((star) => star.id !== item.id)
        : [{ id: item.id, message: item.message }, ...prev];
      localStorage.setItem(`stars:${chat.chatId}`, JSON.stringify(next));
      return next;
    });
  };

  const sendForward = (targetId) => {
    if (!forwardDraft) return;
    setNotice("");
    webSocketService
      .forward(forwardDraft.id, targetId)
      .then(() => setForwardDraft(null))
      .catch(() => setNotice("Не удалось переслать"));
  };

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
    reveal(hit.id);
  };
  const forwardTargets = chats.filter((item) => item.chatId !== chat.chatId);

  return (
    <div className="main-part" aria-busy={loadingMess}>
      <TopBar
        chatname={chat.otherUserLogin}
        statusText={connected ? statusText : "нет связи"}
        onBack={onBack}
        setIsDeleteMode={setIsDeleteMode}
        setIsEditMode={setIsEditMode}
        isDeleteMode={isDeleteMode}
        isEditMode={isEditMode}
        selectedMessagesIds={selectedMessagesIds}
        searching={searchOpen}
        onToggleSearch={() => {
          setSearchOpen((prev) => !prev);
          setStarsOpen(false);
          setForwardDraft(null);
        }}
        pinned={pinned}
        onTogglePin={onTogglePin}
        muted={muted}
        onToggleMute={onToggleMute}
        starsOpen={starsOpen}
        onToggleStars={() => {
          setStarsOpen((prev) => !prev);
          setSearchOpen(false);
          setForwardDraft(null);
        }}
      />
      {searchOpen ? (
        <form
          className="thread-search"
          onSubmit={(event) => {
            event.preventDefault();
            const needle = query.trim();
            if (!needle) return;
            findMessages(token, chat.chatId, needle)
              .then((data) => {
                setHits(data || []);
                setSearched(true);
              })
              .catch(() => {
                setHits([]);
                setSearched(true);
              });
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
      {searchOpen && hits.length ? (
        <div className="search-hits">
          {hits.map((hit) => (
            <button key={hit.id} type="button" onClick={() => focusHit(hit)}>
              {hit.message}
            </button>
          ))}
        </div>
      ) : null}
      {searchOpen && searched && !hits.length ? <p className="sheet-empty">Ничего не найдено</p> : null}
      {notice ? <p className="sheet-empty">{notice}</p> : null}
      {starsOpen ? (
        <div className="search-hits">
          {stars.length ? (
            stars.map((star) => (
              <button key={star.id} type="button" onClick={() => reveal(star.id)}>
                {star.message}
              </button>
            ))
          ) : (
            <p className="sheet-empty">В избранном пока пусто</p>
          )}
        </div>
      ) : null}
      {forwardDraft ? (
        <div className="forward-sheet">
          <div className="forward-head">
            <span>Переслать</span>
            <button type="button" onClick={() => setForwardDraft(null)} aria-label="Закрыть пересылку">
              ×
            </button>
          </div>
          {forwardTargets.length ? (
            forwardTargets.map((target) => (
              <button key={target.chatId} type="button" onClick={() => sendForward(target.chatId)}>
                {target.otherUserLogin}
              </button>
            ))
          ) : (
            <p className="sheet-empty">Нет другого диалога</p>
          )}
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
        typing={typing}
        peerRead={Number(chat.peerLastReadMessageId || 0)}
        onReply={setReply}
        entryUnread={entryUnread}
        highlight={searchOpen ? query : ""}
        highlightId={highlightId}
        onReveal={reveal}
        onForward={setForwardDraft}
        onToggleStar={toggleStar}
        starredIds={stars.map((star) => star.id)}
        onLoadOlder={loadOlder}
        onJumpLatest={jumpLatest}
        scrollToken={scrollToken}
      />

      <SendMessage
        chatId={chat?.chatId}
        setIsSent={setIsSent}
        reply={reply}
        onClearReply={() => setReply(null)}
        onEditLast={editLast}
        connected={connected}
      />
    </div>
  );
};

export default RightPart;
