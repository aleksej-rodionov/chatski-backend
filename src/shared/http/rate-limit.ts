import type {Request, RequestHandler} from 'express';

import {env} from '../../config/env.js';
import {AppError} from '../errors/app-error.js';
import type {AuthenticatedRequest} from './authenticated-request.js';

export const TOO_MANY_REQUESTS = new AppError(
  429,
  'RATE_LIMIT_EXCEEDED',
  'Too many requests, please try again later',
);

type RateLimitEntry = {
  count: number;
  resetAt: number;
};

export type RateLimitCounterOptions = {
  windowMs: number;
  maxRequests: number;
  cleanupIntervalMs?: number;
  now?: () => number;
  store?: Map<string, RateLimitEntry>;
};

export type RateLimitDecision = {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
};

export type RateLimitCounter = {
  consume(key: string): RateLimitDecision;
};

export type RateLimitKey = (request: Request) => string;

export type RateLimiterOptions = RateLimitCounterOptions & {
  key?: RateLimitKey;
};

function clientIp(request: Request): string {
  return request.ip ?? request.socket.remoteAddress ?? 'unknown';
}

export const ipRouteRateLimitKey: RateLimitKey = request =>
  `${clientIp(request)}:${request.method}:${request.baseUrl}${request.path}`;

export function userRateLimitKey(userId: string): string {
  return `user:${userId}`;
}

/** Must run after requireAuth, which sets request.user. */
export const authenticatedUserRateLimitKey: RateLimitKey = request =>
  userRateLimitKey((request as AuthenticatedRequest).user.id);

export function createRateLimitCounter({
  windowMs,
  maxRequests,
  cleanupIntervalMs = windowMs,
  now = Date.now,
  store = new Map<string, RateLimitEntry>(),
}: RateLimitCounterOptions): RateLimitCounter {
  let nextCleanupAt = now() + cleanupIntervalMs;

  return {
    consume(key) {
      const currentTime = now();

      if (currentTime >= nextCleanupAt) {
        for (const [storedKey, storedEntry] of store.entries()) {
          if (storedEntry.resetAt <= currentTime) {
            store.delete(storedKey);
          }
        }

        nextCleanupAt = currentTime + cleanupIntervalMs;
      }

      const current = store.get(key);
      const entry =
        current && current.resetAt > currentTime
          ? current
          : {count: 0, resetAt: currentTime + windowMs};

      entry.count += 1;
      store.set(key, entry);

      return {
        allowed: entry.count <= maxRequests,
        limit: maxRequests,
        remaining: Math.max(maxRequests - entry.count, 0),
        resetAt: entry.resetAt,
        retryAfterSeconds: Math.ceil((entry.resetAt - currentTime) / 1000),
      };
    },
  };
}

export function rateLimit(
  counter: RateLimitCounter,
  key: RateLimitKey = ipRouteRateLimitKey,
): RequestHandler {
  return (request, response, next) => {
    const decision = counter.consume(key(request));

    response.setHeader('X-RateLimit-Limit', decision.limit);
    response.setHeader('X-RateLimit-Remaining', decision.remaining);
    response.setHeader('X-RateLimit-Reset', Math.ceil(decision.resetAt / 1000));

    if (!decision.allowed) {
      response.setHeader('Retry-After', decision.retryAfterSeconds);
      next(TOO_MANY_REQUESTS);
      return;
    }

    next();
  };
}

export function createRateLimiter({key, ...counterOptions}: RateLimiterOptions): RequestHandler {
  return rateLimit(createRateLimitCounter(counterOptions), key);
}

export const authRateLimiter = createRateLimiter({
  windowMs: env.AUTH_RATE_LIMIT_WINDOW_SECONDS * 1000,
  maxRequests: env.AUTH_RATE_LIMIT_MAX_REQUESTS,
});

/** Shared by REST and WebSocket sends so both transports draw from one per-user budget. */
export const messageRateLimitCounter = createRateLimitCounter({
  windowMs: env.MESSAGE_RATE_LIMIT_WINDOW_SECONDS * 1000,
  maxRequests: env.MESSAGE_RATE_LIMIT_MAX_REQUESTS,
});

export const messageRateLimiter = rateLimit(messageRateLimitCounter, authenticatedUserRateLimitKey);

export const conversationRateLimiter = createRateLimiter({
  windowMs: env.CONVERSATION_RATE_LIMIT_WINDOW_SECONDS * 1000,
  maxRequests: env.CONVERSATION_RATE_LIMIT_MAX_REQUESTS,
  key: authenticatedUserRateLimitKey,
});
