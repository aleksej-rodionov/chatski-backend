import type {Request, RequestHandler} from 'express';

import {env} from '../../config/env.js';
import {AppError} from '../errors/app-error.js';

const TOO_MANY_REQUESTS = new AppError(
  429,
  'RATE_LIMIT_EXCEEDED',
  'Too many requests, please try again later',
);

type RateLimitEntry = {
  count: number;
  resetAt: number;
};

export type RateLimiterOptions = {
  windowMs: number;
  maxRequests: number;
  cleanupIntervalMs?: number;
  now?: () => number;
  store?: Map<string, RateLimitEntry>;
};

function clientIp(request: Request): string {
  return request.ip ?? request.socket.remoteAddress ?? 'unknown';
}

function rateLimitKey(request: Request): string {
  return `${clientIp(request)}:${request.method}:${request.baseUrl}${request.path}`;
}

export function createRateLimiter({
  windowMs,
  maxRequests,
  cleanupIntervalMs = windowMs,
  now = Date.now,
  store = new Map<string, RateLimitEntry>(),
}: RateLimiterOptions): RequestHandler {
  let nextCleanupAt = now() + cleanupIntervalMs;

  return (request, response, next) => {
    const currentTime = now();

    if (currentTime >= nextCleanupAt) {
      for (const [storedKey, storedEntry] of store.entries()) {
        if (storedEntry.resetAt <= currentTime) {
          store.delete(storedKey);
        }
      }

      nextCleanupAt = currentTime + cleanupIntervalMs;
    }

    const key = rateLimitKey(request);
    const current = store.get(key);
    const entry =
      current && current.resetAt > currentTime
        ? current
        : {count: 0, resetAt: currentTime + windowMs};

    entry.count += 1;
    store.set(key, entry);

    const retryAfterSeconds = Math.ceil((entry.resetAt - currentTime) / 1000);
    response.setHeader('X-RateLimit-Limit', maxRequests);
    response.setHeader('X-RateLimit-Remaining', Math.max(maxRequests - entry.count, 0));
    response.setHeader('X-RateLimit-Reset', Math.ceil(entry.resetAt / 1000));

    if (entry.count > maxRequests) {
      response.setHeader('Retry-After', retryAfterSeconds);
      next(TOO_MANY_REQUESTS);
      return;
    }

    next();
  };
}

export const authRateLimiter = createRateLimiter({
  windowMs: env.AUTH_RATE_LIMIT_WINDOW_SECONDS * 1000,
  maxRequests: env.AUTH_RATE_LIMIT_MAX_REQUESTS,
});
