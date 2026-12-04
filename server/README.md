# Сервер

Node.js API мессенджера. Запуск и переменные описаны в корневом [README](../README.md) и в [архитектуре](../docs/architecture.md).

```powershell
npm install
npm run dev
npm test
```

Слои:

- `src/http` и `src/ws` — адаптеры. Они не содержат SQL.
- `src/application` — сценарии: регистрация, сессия, диалоги, сообщения.
- `src/persistence` — SQLite и миграции.
- `src/domain` — ошибки, ключ логина, форма сообщения.

Контракт HTTP, который уже вызывает клиент, сохранён. Новые ручки `POST /api/chat/open` и `POST /api/user/avatar` закрывают дыры, без которых локальный мессенджер нельзя было бы начать.
