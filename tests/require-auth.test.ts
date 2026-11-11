import type {NextFunction, Request, Response} from 'express';
import {describe, expect, it, vi} from 'vitest';

import type {PublicUser} from '../src/modules/auth/auth.types.js';
import type {TokenService} from '../src/modules/auth/token.service.js';
import type {UsersService} from '../src/modules/users/users.service.js';
import {createRequireAuth} from '../src/shared/http/require-auth.js';

const tokenIssuedAt = new Date('2026-11-11T12:00:00Z');

const user: PublicUser = {
  id: '2aabf02b-10ea-4e62-bef0-9bcb6123c652',
  email: 'user@example.com',
  username: 'chatski_user',
  emailVerified: true,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
};

function createDependencies() {
  const tokens: TokenService = {
    createAccessToken: vi.fn(),
    verifyAccessToken: vi.fn().mockResolvedValue({
      userId: user.id,
      email: user.email,
      username: user.username,
      issuedAt: tokenIssuedAt,
      expiresAt: new Date('2099-01-01T00:00:00Z'),
    }),
    createRefreshToken: vi.fn(),
    hashRefreshToken: vi.fn(),
  };
  const users: UsersService = {
    findCurrentUser: vi.fn().mockResolvedValue(user),
    searchUsers: vi.fn(),
  };
  const middleware = createRequireAuth(tokens, users);
  const response = {} as Response;
  const next = vi.fn() as NextFunction;

  return {tokens, users, middleware, response, next};
}

function requestWithAuthorization(authorization?: string): Request {
  return {headers: {authorization}} as Request;
}

describe('requireAuth', () => {
  it('rejects requests without a bearer token', async () => {
    const dependencies = createDependencies();

    await dependencies.middleware(
      requestWithAuthorization(),
      dependencies.response,
      dependencies.next,
    );

    expect(dependencies.next).toHaveBeenCalledWith(
      expect.objectContaining({statusCode: 401, code: 'MISSING_ACCESS_TOKEN'}),
    );
    expect(dependencies.tokens.verifyAccessToken).not.toHaveBeenCalled();
  });

  it('rejects invalid access tokens', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.tokens.verifyAccessToken).mockResolvedValue(null);

    await dependencies.middleware(
      requestWithAuthorization('Bearer invalid-token'),
      dependencies.response,
      dependencies.next,
    );

    expect(dependencies.tokens.verifyAccessToken).toHaveBeenCalledWith('invalid-token');
    expect(dependencies.next).toHaveBeenCalledWith(
      expect.objectContaining({statusCode: 401, code: 'INVALID_ACCESS_TOKEN'}),
    );
    expect(dependencies.users.findCurrentUser).not.toHaveBeenCalled();
  });

  it('rejects valid tokens for missing users or tokens revoked by a password reset', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.users.findCurrentUser).mockResolvedValue(null);

    await dependencies.middleware(
      requestWithAuthorization('Bearer valid-token'),
      dependencies.response,
      dependencies.next,
    );

    expect(dependencies.users.findCurrentUser).toHaveBeenCalledWith(user.id, tokenIssuedAt);
    expect(dependencies.next).toHaveBeenCalledWith(
      expect.objectContaining({statusCode: 401, code: 'INVALID_ACCESS_TOKEN'}),
    );
  });

  it('attaches the current user to authenticated requests', async () => {
    const dependencies = createDependencies();
    const request = requestWithAuthorization('Bearer valid-token') as Request & {
      user?: PublicUser;
    };

    await dependencies.middleware(request, dependencies.response, dependencies.next);

    expect(request.user).toEqual(user);
    expect(dependencies.next).toHaveBeenCalledWith();
  });

  it('accepts case-insensitive bearer schemes', async () => {
    const dependencies = createDependencies();
    const request = requestWithAuthorization('bearer valid-token') as Request & {
      user?: PublicUser;
    };

    await dependencies.middleware(request, dependencies.response, dependencies.next);

    expect(dependencies.tokens.verifyAccessToken).toHaveBeenCalledWith('valid-token');
    expect(request.user).toEqual(user);
    expect(dependencies.next).toHaveBeenCalledWith();
  });
});
