# Chatski Backend

Backend мессенджера на Node.js и TypeScript. Проект развивается как модульный
монолит с PostgreSQL.

## Запуск

Требования: Node.js 22+, Yarn 4 и Docker Desktop.

Создайте локальный файл окружения:

```bash
cp .env.example .env
```

Запустите PostgreSQL:

```bash
yarn db:up
```

Дождитесь состояния `healthy`, которое можно проверить командой:

```bash
yarn db:status
```

Данные PostgreSQL сохраняются в Docker volume между перезапусками контейнера.
База доступна локально на `localhost:5432` с настройками из `.env`.

Запустите backend:

```bash
yarn install
yarn dev
```

Сервер доступен на `http://localhost:3000`. Проверка состояния:

```bash
curl http://localhost:3000/health
```

Порт можно изменить переменной окружения `PORT`.

## Команды

- `yarn dev` — запуск с автоматической перезагрузкой;
- `yarn typecheck` — проверка типов;
- `yarn build` — сборка в `dist`;
- `yarn start` — запуск собранного приложения.
- `yarn db:up` — запуск PostgreSQL;
- `yarn db:down` — остановка PostgreSQL;
- `yarn db:logs` — просмотр логов PostgreSQL;
- `yarn db:status` — состояние контейнера и healthcheck.

Для полного удаления локальных данных остановите Compose вместе с volume:

```bash
docker compose down --volumes
```
