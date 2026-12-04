import React, { useEffect, useRef, useState } from "react";
import { CSSTransition, SwitchTransition } from "react-transition-group";
import "./assets/styles/App.css";
import "./assets/styles/Transitions.css";
import LoginForm from "./components/LoginForm";
import Main from "./components/Main";
import RegistrationForm from "./components/RegistrationForm";
import ResetPasswordForm from "./components/ResetPasswordForm";
import MotionField from "./components/MotionField";
import { SessionProvider, useSession } from "./session/SessionContext";

function AppShell() {
  const { loggedIn } = useSession();
  const [isRegPage, setIsRegPage] = useState(false);
  const [isResetPasswordPage, setIsResetPasswordPage] = useState(false);
  const loginRef = useRef(null);
  const registerRef = useRef(null);
  const resetRef = useRef(null);

  useEffect(() => {
    const savedTheme = localStorage.getItem("theme") || "purple";
    document.documentElement.setAttribute("data-theme", savedTheme);
  }, []);

  if (loggedIn) return <Main />;

  const screen = isRegPage ? "register" : isResetPasswordPage ? "reset" : "login";
  const nodeRef = screen === "register" ? registerRef : screen === "reset" ? resetRef : loginRef;

  return (
    <div className="App">
      <SwitchTransition mode="out-in">
        <CSSTransition key={screen} timeout={520} classNames="fade" nodeRef={nodeRef}>
          <div ref={nodeRef}>
            {screen === "register" ? (
              <RegistrationForm setIsRegPage={setIsRegPage} />
            ) : screen === "reset" ? (
              <ResetPasswordForm setIsResetPasswordPage={setIsResetPasswordPage} />
            ) : (
              <LoginForm
                setIsRegPage={setIsRegPage}
                setIsResetPasswordPage={setIsResetPasswordPage}
              />
            )}
          </div>
        </CSSTransition>
      </SwitchTransition>
    </div>
  );
}

function App() {
  return (
    <SessionProvider>
      <MotionField />
      <AppShell />
    </SessionProvider>
  );
}

export default App;
