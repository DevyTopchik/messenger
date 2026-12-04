import React, { useEffect, useState } from "react";
import "../assets/styles/ProfileMenu.css";
import ThemeSwitcher from "./ThemeSwitcher";
import { changeUserName } from "../api/change_user_name";
import { getUserData } from "../api/get_user_data";
import { logoutRequest } from "../api/logout";
import { uploadAvatar } from "../api/upload_avatar";

const ProfileMenu = ({ u_id, setIsLoginned }) => {
  const [isHover, setIsHover] = useState();
  const [userName, setUserName] = useState("Иван Иванов");
  const [iconUrl, setIconUrl] = useState(null);

  useEffect(() => {
    getUserData(u_id).then((data) => {
      setUserName(data.login);
      setIconUrl(data.iconUrl);
    });
  }, [u_id]);

  const handleNameChange = () => {
    const newName = prompt("Введите новое имя:", userName);
    if (newName !== null && newName.trim() !== "" && newName.length <= 21) {
      // console.log(u_id, newName);
      changeUserName(u_id, newName)
        .then((data) => setUserName(data.login || newName))
        .catch((error) => alert(error.message || "Не удалось сменить имя"));
    } else {
      alert("Вводенное имя некорректно");
    }
  };

  return (
    <div className="profile-menu" onClick={(e) => e.stopPropagation()}>
      <div className="top">
        <img
          src={iconUrl || require("../assets/images/images.png")}
          style={{
            opacity: !isHover ? 1 : 0.5,
            transition: "all 0.5s",
          }}
          className="current-user-icon-menu"
          onClick={() => document.getElementById("avatar-input").click()}
          onMouseEnter={() => setIsHover(true)}
          onMouseLeave={() => setIsHover(false)}
        ></img>
        <input
          id="avatar-input"
          type="file"
          accept="image/*"
          style={{ display: "none" }}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            const formData = new FormData();
            formData.append("image", file);
            uploadAvatar(u_id, formData)
              .then((data) => setIconUrl(data.iconUrl))
              .catch((error) => alert(error.message || "Не удалось обновить аватар"));
          }}
        />
        <h4 className="user-name">{userName}</h4>
      </div>
      <div className="bottom">
        <button onClick={handleNameChange}>Сменить имя</button>
        <ThemeSwitcher />
        <button
          className="log-out"
          onClick={() => {
            const storedRefreshToken = localStorage.getItem("refreshToken");
            const finish = () => {
              setIsLoginned(false);
              localStorage.setItem("isLoginned", "false");
              localStorage.removeItem("u_id");
              localStorage.removeItem("refreshToken");
            };
            if (!storedRefreshToken) {
              finish();
              return;
            }
            logoutRequest(storedRefreshToken).catch(() => {}).finally(finish);
          }}
        >
          Выйти
        </button>
      </div>
    </div>
  );
};

export default ProfileMenu;
