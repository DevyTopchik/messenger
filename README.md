# Messenger

Локальный мессенджер: React-клиент и свой Node.js API. Клиент по-прежнему говорит на контракте, который раньше жил на Render (POST-ручки и STOMP). Сервер теперь в этом репозитории, данные лежат в SQLite, реальное время идёт по WebSocket.

Подробности: [docs/architecture.md](docs/architecture.md), [docs/api.md](docs/api.md), [docs/websocket.md](docs/websocket.md), [docs/frontend.md](docs/frontend.md), [docs/gitflow.md](docs/gitflow.md).

## Что нужно

- Node.js 22.13 или новее (`node -v`). Встроенный `node:sqlite` заменяет отдельную установку базы.
- npm 10+.

## Запуск

Два терминала из корня репозитория.

```powershell
cd server
npm install
npm run dev
```

```powershell
npm install
npm start
```

Клиент открывается на [http://localhost:3000](http://localhost:3000) и ходит в API на `http://127.0.0.1:4000`. Адрес задаётся в `.env.development`.

При первом старте сервер создаёт `server/data/messenger.sqlite` и двух пользователей:

| Логин | Пароль    |
| ----- | --------- |
| demo  | demo1234  |
| alice | alice1234 |

Между ними уже есть диалог. На узком экране открытый чат занимает всё окно, стрелка в шапке возвращает к списку. В строке чата видны последнее сообщение, непрочитанные и точка «в сети». Пока собеседник печатает, под именем стоит «печатает…».

## Проверки

```powershell
npm run server:test
```

Фронтовый тест экрана входа:

```powershell
$env:CI = "true"
npm test -- --watchAll=false
```

## Полезные адреса

- `GET http://127.0.0.1:4000/health` — процесс жив
- `ws://127.0.0.1:4000/ws` — STOMP поверх WebSocket
- `http://127.0.0.1:4000/uploads/...` — аватары

Секреты JWT для разработки пишутся в `server/data/dev-secrets.json` и не коммитятся. В production процесс не стартует, пока `JWT_ACCESS_SECRET` и `JWT_REFRESH_SECRET` не заданы в окружении. Образец переменных: `server/.env.example`.
