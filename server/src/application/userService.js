import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { AppError } from "../domain/errors.js";
import { parse } from "../domain/validate.js";
import { publicIcon } from "./authService.js";

const renameSchema = z.object({
  newUserName: z
    .string({ required_error: "Введите имя" })
    .trim()
    .min(1, "Введите имя")
    .max(21, "Имя не длиннее 21 символа"),
});

function profile(config, user) {
  return {
    login: user.login,
    iconUrl: publicIcon(config, user.iconPath),
  };
}

export function removeUpload(config, filename) {
  if (!filename) return;
  const full = path.join(config.uploadDir, path.basename(filename));
  fs.rmSync(full, { force: true });
}

export function createUserService({ users, config }) {
  return {
    getProfile(userId) {
      const user = users.findById(userId);
      if (!user) throw new AppError(404, "USER_NOT_FOUND", "Пользователь не найден");
      return profile(config, user);
    },

    rename(userId, input) {
      const data = parse(renameSchema, input);
      if (users.isLoginTaken(data.newUserName, userId)) {
        throw new AppError(409, "LOGIN_TAKEN", "Логин уже занят");
      }
      const user = users.rename(userId, data.newUserName);
      return profile(config, user);
    },

    changeAvatar(userId, filename) {
      const current = users.findById(userId);
      if (!current) throw new AppError(404, "USER_NOT_FOUND", "Пользователь не найден");
      const user = users.setIcon(userId, filename);
      if (current.iconPath && current.iconPath !== filename) {
        removeUpload(config, current.iconPath);
      }
      return profile(config, user);
    },
  };
}
