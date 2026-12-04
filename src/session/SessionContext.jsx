import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { logoutRequest } from "../api/logout";

const SessionContext = createContext(null);

export function SessionProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem("u_id") || "");
  const [loggedIn, setLoggedIn] = useState(
    () => localStorage.getItem("isLoginned") === "true" && Boolean(localStorage.getItem("u_id"))
  );

  useEffect(() => {
    const onToken = (event) => {
      const next = event.detail || localStorage.getItem("u_id") || "";
      setToken(next);
      if (!next) setLoggedIn(false);
    };
    window.addEventListener("messenger:token", onToken);
    return () => window.removeEventListener("messenger:token", onToken);
  }, []);

  const value = useMemo(
    () => ({
      token,
      loggedIn,
      login(accessToken, refreshToken) {
        localStorage.setItem("u_id", accessToken);
        localStorage.setItem("refreshToken", refreshToken);
        localStorage.setItem("isLoginned", "true");
        setToken(accessToken);
        setLoggedIn(true);
      },
      async logout() {
        const refreshToken = localStorage.getItem("refreshToken");
        if (refreshToken) {
          try {
            await logoutRequest(refreshToken);
          } catch {
            // The local session still has to end if the API is down.
          }
        }
        localStorage.setItem("isLoginned", "false");
        localStorage.removeItem("u_id");
        localStorage.removeItem("refreshToken");
        setToken("");
        setLoggedIn(false);
      },
    }),
    [token, loggedIn]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) {
    throw new Error("useSession must be used inside SessionProvider");
  }
  return value;
}
