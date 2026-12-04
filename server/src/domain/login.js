export function loginKey(login) {
  return login.trim().toLocaleLowerCase("ru-RU");
}

export function containsPattern(value) {
  const escaped = value.replace(/[\\%_]/g, (char) => `\\${char}`);
  return `%${escaped}%`;
}
