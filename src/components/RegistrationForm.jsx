import React from "react";
import { FaArrowCircleLeft } from "react-icons/fa";
import "../assets/styles/RegistrationAndResetForms.css";
import { registerFetch } from "../api/register";

const RegistrationForm = ({ setIsRegPage }) => {
  const handleSubmit = (e) => {
    e.preventDefault();

    const formData = new FormData(e.target);
    registerFetch(formData)
      .then(data => {
        if (data) {
          console.log(data)
          alert("Успех!");
          setIsRegPage(false);
          e.target.reset();
        }
      })
      .catch((error) => alert(error.message || "Не удалось зарегистрироваться"))
  };

  return (
    <div className="reg-form">
      <h2>Регистрация</h2>
      <button type="button" className="auth-back" aria-label="Назад" onClick={() => setIsRegPage(false)}>
        <FaArrowCircleLeft />
      </button>
      <form onSubmit={handleSubmit}>
        <input type="text" placeholder="Введите логин" name="login" required />
        <input
          type="password"
          placeholder="Введите пароль"
          name="password"
          required
        />
        <input
          type="password"
          placeholder="Повторите пароль"
          name="confirmPassword"
          required
        />

        <label className="file-field">
          <span>Аватар необязателен</span>
          <input type="file" name="image" accept="image/*" />
        </label>

        <button type="submit">Зарегистрироваться</button>
      </form>
    </div>
  );
};

export default RegistrationForm;
