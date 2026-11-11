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

## Ссылки аутентификации

В development `PASSWORD_RESET_URL=chatskimobile:///reset-password` формирует mobile
deep link `chatskimobile:///reset-password?token=...`. `CLIENT_URL` остаётся базовым
URL для подтверждения email.

В production `PASSWORD_RESET_URL` обязан быть HTTPS URL, настроенным как iOS Universal
Link и Android App Link, например `https://app.example.com/reset-password`. Этот URL
должен служить web fallback, если приложение не установлено. Запуск production с
custom scheme или HTTP URL завершается ошибкой валидации конфигурации.

## API

Документация по REST и WebSocket API находится в [API.md](./API.md).

Для ручной проверки можно импортировать Postman collection:

- `postman/chatski-backend.postman_collection.json`;
- `postman/chatski-backend-local.postman_environment.json`.

## Команды

- `yarn dev` — запуск с автоматической перезагрузкой;
- `yarn typecheck` — проверка типов;
- `yarn build` — сборка в `dist`;
- `yarn start` — запуск собранного приложения.
- `yarn db:up` — запуск PostgreSQL;
- `yarn db:down` — остановка PostgreSQL;
- `yarn db:logs` — просмотр логов PostgreSQL;
- `yarn db:status` — состояние контейнера и healthcheck.
- `yarn prisma:generate` — генерация Prisma Client;
- `yarn prisma:migrate:dev --name <name>` — создание и применение локальной миграции;
- `yarn prisma:migrate:deploy` — применение готовых миграций при деплое;
- `yarn prisma:studio` — запуск веб-интерфейса Prisma для просмотра данных.

Для полного удаления локальных данных остановите Compose вместе с volume:

```bash
docker compose down --volumes
```

## Production

`compose.prod.yml` поднимает PostgreSQL без публичного порта, одноразовый сервис
`prisma migrate deploy` и API на `127.0.0.1:3000` для nginx на хосте. Порт на хосте
меняется переменной `API_PORT`.

На сервере создайте `.env` из `.env.example` и задайте как минимум `POSTGRES_PASSWORD`,
`JWT_ACCESS_SECRET`, `CLIENT_URL`, HTTPS `PASSWORD_RESET_URL`, `EMAIL_PROVIDER=mailgun` и
настройки Mailgun.
`DATABASE_URL`, `NODE_ENV`, `PORT` и `TRUST_PROXY_HOPS` задаёт сам compose.
`POSTGRES_PASSWORD` подставляется в `DATABASE_URL` без экранирования, поэтому в нём
допустимы только буквы и цифры, например `openssl rand -hex 32`.

```bash
docker compose -f compose.prod.yml up -d --build
```

Миграции применяются перед каждым стартом API. Логи API:

```bash
docker compose -f compose.prod.yml logs -f api
```
