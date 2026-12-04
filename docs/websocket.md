# WebSocket

Адрес: `ws://127.0.0.1:4000/ws`.

Это не Socket.IO и не «голый» JSON по сокету. Клиент `@stomp/stompjs` говорит STOMP 1.2 текстовыми кадрами. Сервер принимает подмножество, которое этот клиент реально шлёт: `CONNECT`, `SUBSCRIBE`, `UNSUBSCRIBE`, `SEND`, `DISCONNECT`, сердцебиение из одиночных `\n` и заголовок `receipt`.

## Подключение

Кадр `CONNECT` несёт `Authorization: Bearer <access>`. Неверный токен — кадр `ERROR` и закрытие сокета. Успех:

```text
CONNECTED
version:1.2
heart-beat:4000,4000

```

Дальше клиент подписывается на очереди текущего пользователя:

- `/user/queue/private` — новое сообщение
- `/user/queue/message-edited` — правка
- `/user/queue/message-deleted` — удаление
- `/user/queue/typing` — собеседник набирает текст
- `/user/queue/presence` — собеседник вошёл или вышел
- `/user/queue/read` — собеседник дочитал диалог
- `/user/queue/reaction` — реакция на сообщение изменилась

«Текущий пользователь» берётся из access-токена соединения, а не из текста destination. Сервер не притворяется Spring-брокером с `/user/{login}/...`: он рассылает по id из токена тем сокетам, которые подписаны на этот путь.

## Команды клиента

`SEND` с JSON-телом.

| destination | тело | кто может |
| --- | --- | --- |
| `/app/addNewMessage` | `{ "chatId", "message" }` | участник чата |
| `/app/editMessage` | `{ "messageId", "message" }` | только автор |
| `/app/deleteMessage` | `{ "id" }` | любой участник чата |
| `/app/typing` | `{ "chatId", "active" }` | участник, кадр уходит собеседнику |
| `/app/sync` | `{}` | после подписки сервер присылает, кто из собеседников онлайн |
| `/app/react` | `{ "messageId", "emoji" }` | участник чата, эмодзи из набора ❤️ 👍 😂 🔥 👀 |

`/app/addNewMessage` принимает необязательный `replyToMessageId`. В объекте сообщения тогда есть `reply: { id, message }`. Если цитата уже удалена, `message` равен «Сообщение удалено», а `gone` равен `true`.

`POST /api/chat/read` кроме курсора шлёт собеседнику `/user/queue/read`: `{ chatId, userId, lastReadMessageId }`. В списке чатов то же число лежит в `peerLastReadMessageId`: свои сообщения с `id` не больше этого курсора считаются прочитанными.

Повторная реакция тем же эмодзи снимает её. У каждого пользователя одна реакция на сообщение.

Текст сообщения — 1..4000 символов после обрезки.

Ошибка сценария не рвёт сокет: уходит кадр `ERROR`, в теле тот же `message`, что и у HTTP. Успешный `SEND` сам по себе ничего не возвращает в HTTP-смысле. Подтверждение — кадр `MESSAGE` в подписке. Если клиент прислал `receipt`, сервер отвечает `RECEIPT`.

## Что приходит подписчику

Новое и изменённое сообщение — тот же объект, что в `POST /api/message/getMessage`. У автора `isFrom: true`, у собеседника `false`.

Удаление:

```json
{ "messageId": 10, "chatId": 1 }
```

Присутствие хранится в памяти процесса: второй экземпляр API не увидит чужие сокеты. Курсор прочтения лежит в `chat_members.last_read_message_id` и переживает перезапуск. Набор текста не пишется в базу.

```mermaid
sequenceDiagram
  participant A as Клиент A
  participant S as API
  participant B as Клиент B
  A->>S: SEND /app/addNewMessage
  S->>S: членство, INSERT
  S-->>A: MESSAGE private isFrom true
  S-->>B: MESSAGE private isFrom false
```

## Сердцебиение

Клиент в приложении просит интервал 4 секунды. Сервер в ответ шлёт `\n` раз в 4 секунды и не обрывает тихий сокет: вкладка в фоне не должна вылетать из диалога. Кадры с `content-length` читаются по байтам, поэтому кириллица в теле не обрезается.
