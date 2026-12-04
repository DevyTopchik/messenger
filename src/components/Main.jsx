import React, { useState, useLayoutEffect } from "react";
import "../assets/styles/Main.css";
import LeftBar from "./LeftBar";
import RightPart from "./RightPart";
import { fetchChats } from "../api/chats";

const Main = ({ u_id, setUid, setIsLoginned }) => {
  const [chats, setChats] = useState([]);
  const [activeChatId, setActiveChatId] = useState(null);

  const [page, setPage] = useState(1);
  const [messPage, setMessPage] = useState(1);

  const [isSent, setIsSent] = useState(false);
  const [loadingChats, setLoadingChats] = useState(true);

  const fetchChatsCompApi = (chatName = "", pageOverride) => {
    const requestedPage = pageOverride ?? page;
    setLoadingChats(true);

    return fetchChats(u_id, requestedPage, chatName)
      .then((data) => {
        const next = data.chats || [];
        if (requestedPage === 1) {
          setChats(next);
        } else if (next.length) {
          setChats((prevChats) => [...prevChats, ...next]);
        }
        return next;
      })
      .catch((error) => {
        console.error(error);
        return [];
      })
      .finally(() => {
        setLoadingChats(false);
        setUid(localStorage.getItem("u_id"));
      });
  };

  useLayoutEffect(() => {
    const fetchData = () => {
      fetchChatsCompApi();
    };
    fetchData();
  }, [u_id]);

  return (
    <div className="main">
      <LeftBar
        u_id={u_id}
        setUid={setUid}
        setActiveChatId={setActiveChatId}
        chats={chats}
        activeChatId={activeChatId}
        setIsLoginned={setIsLoginned}
        setPage={setPage}
        page={page}
        fetchChatsCompApi={fetchChatsCompApi}
        loadingChats={loadingChats}
      />

      <RightPart
        u_id={u_id}
        setUid={setUid}
        chat={chats.find((item) => item.chatId === activeChatId)}
        isSent={isSent}
        setIsSent={setIsSent}
        messPage={messPage}
        setMessPage={setMessPage}
      />
    </div>
  );
};

export default Main;
