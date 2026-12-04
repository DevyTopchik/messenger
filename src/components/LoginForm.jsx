import React from "react";
import "../assets/styles/LoginForm.css";
import { logInFetch } from "../api/log_in";
import { useSession } from "../session/SessionContext";

const LoginForm = ({ setIsRegPage, setIsResetPasswordPage }) => {
  const { login } = useSession();

  const handleSubmit = (event) => {
    event.preventDefault();
    const formData = new FormData(event.target);

    logInFetch(formData)
      .then((data) => login(data.accessToken, data.refreshToken))
      .catch((error) => alert(error.message || "Не удалось войти"));

    event.target.reset();
  };

  return (
    <div className="beginner-form">
      <div className="auth-rise">
      <h2>Вход</h2>
      <p className="auth-lead">Локальный мессенджер. Демо: demo / demo1234</p>
      <form onSubmit={handleSubmit}>
        <input
          type="text"
          placeholder="Логин"
          name="login"
          required
          autoComplete="onn"
        ></input>
        <input
          type="password"
          placeholder="Пароль"
          name="password"
          required
          autoComplete="onn"
        ></input>

        <button type="submit">Войти</button>
      </form>

      <div className="underForm">
        <h5 onClick={() => setIsRegPage(true)}>Регистрация</h5>
        <h5 onClick={() => setIsResetPasswordPage(true)}>Забыли пароль?</h5>
      </div>
      </div>
    </div>
  );
};

export default LoginForm;
