# Chatski Backend API

Документация описывает текущий REST и WebSocket API backend. Примеры рассчитаны на
локальный запуск по адресу `http://localhost:3000`.

## Общие правила

- Формат тела запроса и ответа: JSON.
- Защищённые REST endpoints требуют заголовок:

```http
Authorization: Bearer <accessToken>
```

- Ошибки возвращаются в едином формате:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request",
    "requestId": "request-id"
  }
}
```

- Rate limits возвращают `429 RATE_LIMIT_EXCEEDED` с заголовком `Retry-After`. Auth endpoints
  ограничены по IP. Отправка сообщений (REST и WebSocket вместе) и создание conversations
  (`POST /conversations`, `POST /conversations/direct`) ограничены по пользователю; лимиты
  настраиваются через `MESSAGE_RATE_LIMIT_*` и `CONVERSATION_RATE_LIMIT_*`.

## Health

### `GET /health`

Публичная проверка состояния API.

Response `200`:

```json
{
  "status": "ok"
}
```

## Auth

### `POST /auth/register`

Создаёт пользователя и отправляет email verification link.

Request:

```json
{
  "email": "user@example.com",
  "username": "user_name",
  "password": "strong-password-123"
}
```

Response `201`:

```json
{
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "username": "user_name",
    "emailVerified": false,
    "createdAt": "2026-07-15T00:00:00.000Z",
    "updatedAt": "2026-07-15T00:00:00.000Z"
  }
}
```

### `POST /auth/verify-email`

Подтверждает email по token из письма.

Request:

```json
{
  "token": "verification-token"
}
```

Response `204`.

### `POST /auth/resend-verification`

Повторно отправляет verification email. Для несуществующего или уже подтверждённого
пользователя тоже возвращает `202`, чтобы не раскрывать наличие аккаунта.

Request:

```json
{
  "email": "user@example.com"
}
```

Response `202`.

### `POST /auth/login`

Логинит пользователя с подтверждённым email и возвращает пару токенов.

Request:

```json
{
  "email": "user@example.com",
  "password": "strong-password-123"
}
```

Response `200`:

```json
{
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "username": "user_name",
    "emailVerified": true,
    "createdAt": "2026-07-15T00:00:00.000Z",
    "updatedAt": "2026-07-15T00:00:00.000Z"
  },
  "accessToken": "jwt",
  "refreshToken": "refresh-token",
  "accessTokenExpiresIn": 900
}
```

### `POST /auth/refresh`

Ротирует refresh token и выдаёт новую пару токенов.

Request:

```json
{
  "refreshToken": "refresh-token"
}
```

Response `200`: такой же, как у `POST /auth/login`.

### `POST /auth/logout`

Отзывает refresh token.

Request:

```json
{
  "refreshToken": "refresh-token"
}
```

Response `204`.

### `POST /auth/forgot-password`

Отправляет password reset link. Для несуществующего email тоже возвращает `202`.

Request:

```json
{
  "email": "user@example.com"
}
```

Response `202`.

### `POST /auth/reset-password`

Меняет пароль по token из письма.

Request:

```json
{
  "token": "password-reset-token",
  "newPassword": "new-strong-password-123"
}
```

Response `204`.

После сброса все refresh tokens пользователя удаляются, ранее выданные access tokens перестают
приниматься REST и WebSocket, а открытые WebSocket-соединения закрываются с кодом `4001`.

## Users and profile

### `GET /users/me`

Возвращает текущего пользователя.

Auth: required.

Response `200`:

```json
{
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "username": "user_name",
    "emailVerified": true,
    "createdAt": "2026-07-15T00:00:00.000Z",
    "updatedAt": "2026-07-15T00:00:00.000Z"
  }
}
```

### `PATCH /users/me`

Обновляет username текущего пользователя.

Auth: required.

Request:

```json
{
  "username": "new_user_name"
}
```

Response `200`:

```json
{
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "username": "new_user_name",
    "emailVerified": true,
    "createdAt": "2026-07-15T00:00:00.000Z",
    "updatedAt": "2026-07-15T00:00:00.000Z"
  }
}
```

### `GET /users/search?q=<query>&limit=<limit>`

Ищет пользователей по username или точному email. Текущий пользователь исключается
из результата. Ответ не раскрывает email других пользователей.

Auth: required.

Response `200`:

```json
{
  "users": [
    {
      "id": "uuid",
      "username": "other_user"
    }
  ]
}
```

## Conversations

Conversation DTO:

```json
{
  "id": "uuid",
  "creatorId": "uuid",
  "type": "GROUP",
  "unreadCount": 0,
  "creator": {
    "id": "uuid",
    "username": "creator"
  },
  "participants": [
    {
      "id": "uuid",
      "username": "participant",
      "joinedAt": "2026-07-15T00:00:00.000Z"
    }
  ],
  "createdAt": "2026-07-15T00:00:00.000Z",
  "updatedAt": "2026-07-15T00:00:00.000Z"
}
```

### `POST /conversations`

Создаёт group conversation.

Auth: required.

Request:

```json
{
  "participantIds": ["uuid"]
}
```

Response `201`:

```json
{
  "conversation": {
    "id": "uuid",
    "type": "GROUP",
    "participants": []
  }
}
```

### `POST /conversations/direct`

Создаёт или возвращает существующий direct conversation.

Auth: required.

Request:

```json
{
  "participantId": "uuid"
}
```

Response `201` для нового direct chat или `200` для уже существующего:

```json
{
  "conversation": {
    "id": "uuid",
    "type": "DIRECT",
    "participants": []
  }
}
```

### `GET /conversations`

Возвращает список чатов текущего пользователя, отсортированный по `updatedAt desc`.

Auth: required.

Response `200`:

```json
{
  "conversations": []
}
```

### `GET /conversations/:id`

Возвращает один чат, если текущий пользователь является участником.

Auth: required.

Response `200`:

```json
{
  "conversation": {}
}
```

### `POST /conversations/:id/participants`

Добавляет участников в group conversation. Direct conversations не поддерживают
добавление участников.

Auth: required.

Request:

```json
{
  "participantIds": ["uuid"]
}
```

Response `200`:

```json
{
  "conversation": {}
}
```

### `DELETE /conversations/:id/participants/me`

Текущий пользователь выходит из group conversation.

Auth: required.

Response `204`.

### `POST /conversations/:id/read`

Помечает чат прочитанным текущим пользователем.

Auth: required.

Response `204`.

## Messages

Message DTO:

```json
{
  "id": "uuid",
  "conversationId": "uuid",
  "senderId": "uuid",
  "sender": {
    "id": "uuid",
    "username": "sender"
  },
  "content": "Hello",
  "createdAt": "2026-07-15T00:00:00.000Z",
  "updatedAt": "2026-07-15T00:00:00.000Z",
  "deletedAt": null
}
```

### `GET /conversations/:id/messages`

Возвращает историю сообщений с cursor pagination.

Auth: required.

Query:

- `limit` — optional, default `50`, max `100`;
- `beforeCreatedAt` и `beforeId` — optional cursor, должны передаваться вместе.

Response `200`:

```json
{
  "messages": [],
  "nextCursor": {
    "beforeCreatedAt": "2026-07-15T00:00:00.000Z",
    "beforeId": "uuid"
  }
}
```

Если следующей страницы нет, `nextCursor` равен `null`.

### `POST /conversations/:id/messages`

Создаёт сообщение через REST fallback path.

Auth: required.

Request:

```json
{
  "clientMessageId": "066fd745-b52c-4220-a496-7851cbdf5043",
  "content": "Hello from REST"
}
```

`clientMessageId` генерируется клиентом и обеспечивает идемпотентность для одного
отправителя. Первый запрос возвращает `201`; повтор с тем же `clientMessageId`
возвращает то же сообщение с `200` и не создаёт новое realtime-событие.

Response `200` или `201`:

```json
{
  "message": {}
}
```

### `DELETE /conversations/:conversationId/messages/:messageId`

Soft-delete своего сообщения.

Auth: required.

Response `204`.

## Realtime WebSocket

WebSocket endpoint:

```text
ws://localhost:3000/ws
Authorization: Bearer <accessToken>
```

Подключение требует валидный access token в заголовке `Authorization`; токен в query string
не принимается. Пользователь должен быть участником conversation, чтобы отправлять сообщения в него.

Сервер закрывает соединение с кодом `4001`, когда истекает access token или пароль пользователя
сброшен. Клиент должен обновить токен через `POST /auth/refresh` и переподключиться.

### Client event: `message.send`

```json
{
  "type": "message.send",
  "conversationId": "uuid",
  "clientMessageId": "066fd745-b52c-4220-a496-7851cbdf5043",
  "content": "Hello from WebSocket",
  "requestId": "optional-client-request-id"
}
```

При повторной отправке уже сохранённого `clientMessageId` сервер не рассылает
повторный `message.created`, а отвечает отправителю:

```json
{
  "type": "message.ack",
  "message": {},
  "requestId": "optional-client-request-id",
  "deduplicated": true
}
```

### Server event: `message.created`

Отправляется участникам чата после создания сообщения через WebSocket или REST.

```json
{
  "type": "message.created",
  "message": {},
  "requestId": "optional-client-request-id"
}
```

### Server event: `message.deleted`

```json
{
  "type": "message.deleted",
  "message": {}
}
```

### Server event: `participant.added`

```json
{
  "type": "participant.added",
  "conversationId": "uuid",
  "participants": []
}
```

### Server event: `participant.left`

```json
{
  "type": "participant.left",
  "conversationId": "uuid",
  "participant": {
    "id": "uuid",
    "username": "user_name",
    "joinedAt": "2026-07-15T00:00:00.000Z"
  }
}
```

## Manual QA

Для ручной проверки импортируйте Postman collection из
`postman/chatski-backend.postman_collection.json` и local environment из
`postman/chatski-backend-local.postman_environment.json`.

Для сценариев с поиском пользователей и созданием чатов нужен второй тестовый
пользователь. В Postman environment для него есть отдельные переменные:
`targetEmail`, `targetUsername`, `targetPassword`. Сначала зарегистрируйте и
подтвердите target user, затем залогиньтесь основным пользователем и выполните
`GET /users/search` — он заполнит `targetUserId`.
