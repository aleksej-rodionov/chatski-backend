# Chatski Backend Project Context

## Product

Chatski Backend is the REST and WebSocket API of a portfolio messenger. Its main client is
Chatski Mobile (`/Users/alexeyrodionov/Documents/GitHub/chatski-mobile`), which treats this
repository as the source of truth for API contracts.

## Current platform baseline

- Node.js 24 in CI and Docker, Yarn 4
- TypeScript strict mode, ES modules
- Express 5 for REST, `ws` for WebSocket on the same HTTP server
- Prisma 7 with the `pg` adapter and PostgreSQL
- Zod 4, pino, Vitest

## Architecture decisions

- Keep a modular monolith: feature code lives in `src/modules/<module>`, cross-cutting
  infrastructure in `src/shared`, app wiring in `src/app`.
- Modules follow `*.router.ts` → `*.controller.ts` → `*.service.ts` → `*.repository.ts`, with
  Zod request schemas in `*.schemas.ts` and DTO types in `*.types.ts`.
- Only repositories talk to Prisma. Multi-step writes run in `prisma.$transaction`.
- Services receive dependencies through the constructor and export a default instance. Unit tests
  inject fakes instead of touching the database.
- Validate request bodies, queries, params, WebSocket events and environment config with Zod.
  Application code reads the environment only through `src/config/env.ts`.
- Throw `AppError` with a stable `code`; the central error handler formats every error response.
- Schema changes go through a Prisma migration in `prisma/migrations`. `src/generated/prisma` is
  generated and never edited by hand.
- Realtime events are published only after the database write succeeds. A publish failure is
  logged and never fails the request.
- REST and WebSocket share the same service logic for the same action.
- The deployment is a single instance: rate limit counters and the WebSocket connection registry
  are in memory. Redis, pub/sub and multi-node scaling are out of scope.
- Auth secrets are stored only as hashes: argon2id for passwords, SHA-256 for refresh and action
  tokens.
- Logs redact the `Authorization` header, cookies and request bodies.

## Backend invariants

- REST and WebSocket auth use `Authorization: Bearer <accessToken>`; `/ws` ignores query tokens.
- REST errors use `{ error: { code, message, requestId } }`; `requestId` echoes `x-request-id` or
  is generated.
- WebSocket errors are sent as `{ type: "error", error: { code, message }, requestId }`, where
  `requestId` is the optional client value from the failed event.
- Login requires a verified email.
- Resend-verification and forgot-password return `202` whether or not the account exists.
- Refresh tokens rotate on every refresh. Access and refresh tokens carry the user's
  `tokenVersion`; password reset increments it, which revokes all issued tokens.
- The server closes `/ws` with code `4001` when the access token expires or the password is reset.
- A user who is not a participant gets `404` for the conversation and its messages.
- Direct conversations are unique per user pair and cannot gain participants.
- `clientMessageId` is a client-generated UUID, unique per sender at the database level. A repeated
  send returns the stored message with `200` and publishes no new `message.created`.
- A deduplicated WebSocket send is answered with `message.ack` to the sender only.
- Message history uses the pair `beforeCreatedAt` and `beforeId` as its cursor; deletion is soft.
- Register, login, resend-verification, forgot-password and reset-password are rate limited per
  IP; refresh, logout and verify-email are not.
- Message sends (REST and WebSocket share one budget) and conversation creation are rate limited
  per user.
- A REST rate limit returns `429 RATE_LIMIT_EXCEEDED` with `Retry-After`. A WebSocket send over the
  limit gets an error frame with code `RATE_LIMIT_EXCEEDED` and no retry delay.
- Other users' email addresses are never exposed in search, conversation, message or realtime
  DTOs.
- Production config rejects the example `JWT_ACCESS_SECRET` and a non-HTTPS
  `PASSWORD_RESET_URL`.
