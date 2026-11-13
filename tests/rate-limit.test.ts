import type {NextFunction, Request, Response} from 'express';
import {describe, expect, it, vi} from 'vitest';

import {
  authenticatedUserRateLimitKey,
  createRateLimitCounter,
  createRateLimiter,
  rateLimit,
  userRateLimitKey,
} from '../src/shared/http/rate-limit.js';

function createResponse(): Response {
  return {
    setHeader: vi.fn(),
  } as unknown as Response;
}

function createUserRequest(userId: string, path: string): Request {
  return {
    baseUrl: '/conversations',
    method: 'POST',
    path,
    ip: '127.0.0.1',
    socket: {},
    user: {id: userId},
  } as unknown as Request;
}

function createRequest(path: string, ip = '127.0.0.1'): Request {
  return {
    baseUrl: '/auth',
    method: 'POST',
    path,
    ip,
    socket: {},
  } as Request;
}

describe('createRateLimiter', () => {
  it('allows requests while the limit is not exceeded', () => {
    const limiter = createRateLimiter({windowMs: 60_000, maxRequests: 2});
    const request = createRequest('/login');
    const response = createResponse();
    const next = vi.fn() as NextFunction;

    limiter(request, response, next);
    limiter(request, response, next);

    expect(next).toHaveBeenCalledTimes(2);
    expect(next).toHaveBeenNthCalledWith(1);
    expect(next).toHaveBeenNthCalledWith(2);
  });

  it('returns a 429 error after the limit is exceeded', () => {
    const limiter = createRateLimiter({windowMs: 60_000, maxRequests: 1});
    const request = createRequest('/login');
    const response = createResponse();
    const next = vi.fn() as NextFunction;

    limiter(request, response, next);
    limiter(request, response, next);

    expect(next).toHaveBeenLastCalledWith(
      expect.objectContaining({statusCode: 429, code: 'RATE_LIMIT_EXCEEDED'}),
    );
    expect(response.setHeader).toHaveBeenCalledWith('Retry-After', 60);
  });

  it('tracks limits per route and client IP', () => {
    const limiter = createRateLimiter({windowMs: 60_000, maxRequests: 1});
    const response = createResponse();
    const next = vi.fn() as NextFunction;

    limiter(createRequest('/login', '127.0.0.1'), response, next);
    limiter(createRequest('/register', '127.0.0.1'), response, next);
    limiter(createRequest('/login', '127.0.0.2'), response, next);

    expect(next).toHaveBeenCalledTimes(3);
    expect(next).toHaveBeenNthCalledWith(1);
    expect(next).toHaveBeenNthCalledWith(2);
    expect(next).toHaveBeenNthCalledWith(3);
  });

  it('starts a new window after the previous one expires', () => {
    let currentTime = 0;
    const limiter = createRateLimiter({
      windowMs: 60_000,
      maxRequests: 1,
      now: () => currentTime,
    });
    const request = createRequest('/login');
    const response = createResponse();
    const next = vi.fn() as NextFunction;

    limiter(request, response, next);
    currentTime = 60_001;
    limiter(request, response, next);

    expect(next).toHaveBeenCalledTimes(2);
    expect(next).toHaveBeenNthCalledWith(1);
    expect(next).toHaveBeenNthCalledWith(2);
  });

  it('evicts expired buckets during cleanup', () => {
    let currentTime = 0;
    const store = new Map();
    const limiter = createRateLimiter({
      windowMs: 60_000,
      maxRequests: 1,
      cleanupIntervalMs: 60_000,
      now: () => currentTime,
      store,
    });
    const response = createResponse();
    const next = vi.fn() as NextFunction;

    limiter(createRequest('/login', '127.0.0.1'), response, next);
    limiter(createRequest('/register', '127.0.0.2'), response, next);
    expect(store.size).toBe(2);

    currentTime = 60_001;
    limiter(createRequest('/forgot-password', '127.0.0.3'), response, next);

    expect(store.size).toBe(1);
  });

  it('tracks per-user limits across routes and client IPs', () => {
    const limiter = createRateLimiter({
      windowMs: 60_000,
      maxRequests: 1,
      key: authenticatedUserRateLimitKey,
    });
    const response = createResponse();
    const next = vi.fn() as NextFunction;

    limiter(createUserRequest('user-1', '/conversation-a/messages'), response, next);
    limiter(createUserRequest('user-2', '/conversation-a/messages'), response, next);
    limiter(createUserRequest('user-1', '/conversation-b/messages'), response, next);

    expect(next).toHaveBeenNthCalledWith(1);
    expect(next).toHaveBeenNthCalledWith(2);
    expect(next).toHaveBeenLastCalledWith(
      expect.objectContaining({statusCode: 429, code: 'RATE_LIMIT_EXCEEDED'}),
    );
  });

  it('lets several transports share one per-user budget', () => {
    const counter = createRateLimitCounter({windowMs: 60_000, maxRequests: 1});
    const limiter = rateLimit(counter, authenticatedUserRateLimitKey);
    const next = vi.fn() as NextFunction;

    expect(counter.consume(userRateLimitKey('user-1')).allowed).toBe(true);
    limiter(createUserRequest('user-1', '/conversation-a/messages'), createResponse(), next);

    expect(next).toHaveBeenLastCalledWith(
      expect.objectContaining({statusCode: 429, code: 'RATE_LIMIT_EXCEEDED'}),
    );
  });
});
