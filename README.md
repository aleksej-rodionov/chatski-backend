# Chatski Backend

Backend мессенджера на Node.js и TypeScript. Проект развивается как модульный
монолит; PostgreSQL, Prisma и Docker Compose будут подключаться по мере появления
первых модулей.

## Запуск

Требования: Node.js 22+ и Yarn 4.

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
