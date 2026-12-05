# HTTP API

Базовый адрес в разработке: `http://127.0.0.1:4000`.

Защищённые ручки ждут заголовок `Authorization: Bearer <access>`. Нет заголовка или токен недействителен — `403` и тело `{ "message", "code" }`. Клиент на `403` один раз меняет access через refresh и повторяет запрос.

Тело ошибки всегда содержит человекочитаемый `message` и машинный `code`.

Страница списка — 20 элементов. Номер страницы с 1.

## Сессия

### `POST /api/auth/register`

`multipart/form-data`: `login`, `password`, `confirmPassword`, необязательный файл `image` (JPEG, PNG, WEBP, GIF, до 2 МБ).

`201`

```json
{ "id": 1, "login": "bob", "iconUrl": "http://127.0.0.1:4000/uploads/....png" }
```

`iconUrl` равен `null`, если файла не было. Логин — 1..21 символ после обрезки пробелов, пароль — 8..72. Сравнение логина не зависит от регистра.

### `POST /api/auth/login`

`application/json`: `{ "login", "password" }`.

`200`

```json
{ "accessToken": "...", "refreshToken": "...", "login": "bob" }
```

Неверная пара — `401`, код `BAD_CREDENTIALS`. Ответ одинаковый, есть такой логин или нет.

### `POST /api/auth/refresh`

`{ "refreshToken" }` → `{ "accessToken" }`.

Refresh не одноразовый. Он умирает по сроку, при `logout` и при смене пароля. Недействительный refresh — `401`.

### `POST /api/auth/logout`

`{ "refreshToken" }` → `{ "ok": true }`. Неизвестный токен тоже даёт `200`: кнопка выхода не должна зависеть от сети.

### `POST /api/auth/update-password`

`multipart/form-data`: `login`, `password`, `confirmPassword`.

Работает только при `ALLOW_INSECURE_PASSWORD_RESET=true`. Иначе `403` / `RESET_DISABLED`. Успех отзывает все refresh-токены этого пользователя.

На `login`, `register` и эту ручку стоит лимит: 30 запросов за 15 минут с одного IP. В тестах лимит выключен.

## Пользователь

Все три ручки защищены.

### `POST /api/user/getUser`

Тела нет. Ответ: `{ "login", "iconUrl" }`.

### `POST /api/user/renameLogin`

`{ "newUserName" }`. То же ограничение длины, что у логина. Занятое имя — `409`.

### `POST /api/user/avatar`

`multipart/form-data`, поле `image`. Ответ как у `getUser`. Предыдущий файл аватара удаляется с диска.

## Чаты

### `POST /api/chat/search`

```json
{ "page": 1, "chatName": "" }
```

`chatName` ищет по логину собеседника, без учёта регистра. Символы `%`, `_` и `\` ищутся как обычный текст.

```json
{
  "chats": [
    {
      "chatId": 1,
      "otherUserId": 2,
      "otherUserLogin": "alice",
      "photoUrl": null,
      "lastMessage": "Привет",
      "lastMessageAt": "2026-12-04T15:00:00.000Z",
      "unreadCount": 1
    }
  ],
  "page": 1,
  "hasMore": false
}
```

Порядок — по последнему живому сообщению, а если сообщений нет, по времени создания чата.

### `POST /api/chat/open`

`{ "login" }`. Находит пользователя и возвращает личный диалог. Повторный вызов с той же парой отдаёт тот же `chatId`.

```json
{ "chatId": 1, "otherUserLogin": "alice", "photoUrl": null }
```

Нет пользователя — `404`. Чат с самим собой — `400` / `SELF_CHAT`.

### `POST /api/chat/read`

`{ "chatId" }`. Ставит курсор прочтения на последнее живое сообщение этого диалога. После этого `unreadCount` в поиске для своих входящих обнуляется.

В элементе списка дополнительно приходят:

```json
{
  "otherUserId": 2,
  "lastMessage": "Привет",
  "lastMessageAt": "2026-12-04T15:00:00.000Z",
  "unreadCount": 1
}
```

`unreadCount` считает чужие сообщения с id больше курсора. Свои сообщения счётчик не увеличивают.

### `POST /api/message/locate`

`{ "chatId", "messageId" }`. Возвращает номер страницы `getMessage`, на которой лежит это живое сообщение: `{ "number", "messageId" }`. Страницы считаются так же, новые первыми, размер страницы тот же.

### `POST /api/message/find`

`{ "chatId", "query" }`. До 20 живых сообщений этого диалога, в тексте которых есть запрос. `%`, `_` и `\` ищутся как обычные символы. Ответ — такой же массив, как у `getMessage`, новые совпадения первыми.

## Сообщения

### `POST /api/message/getMessage`

```json
{ "chatId": 1, "number": 1 }
```

Ответ — массив, новые первыми:

```json
[
  {
    "id": 10,
    "chatId": 1,
    "message": "Привет",
    "time": "2026-12-04T15:00:00.000Z",
    "createdAt": "2026-12-04T15:00:00.000Z",
    "editedAt": null,
    "isFrom": true
  }
]
```

`isFrom` считается для того, чей токен пришёл в заголовке. `time` — ISO-строка. Клиент показывает её как `дд.мм чч:мм`.

Запись, правка и удаление идут через STOMP, не через эти POST. См. [websocket.md](websocket.md).

## Служебное

`GET /health` → `{ "ok": true }`.

`GET /uploads/<file>` отдаёт аватар. Заголовок CORP разрешает показ картинки со страницы на другом порту.
