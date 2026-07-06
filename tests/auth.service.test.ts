import {beforeEach, describe, expect, it, vi} from 'vitest';

import type {AuthRepository} from '../src/modules/auth/auth.repository.js';
import {registerSchema} from '../src/modules/auth/auth.schemas.js';
import {AuthService} from '../src/modules/auth/auth.service.js';
import type {PasswordService} from '../src/modules/auth/password.service.js';
import type {RefreshTokenData, TokenService} from '../src/modules/auth/token.service.js';
import type {AuthUser} from '../src/modules/auth/auth.types.js';

const user: AuthUser = {
  id: '2aabf02b-10ea-4e62-bef0-9bcb6123c652',
  email: 'user@example.com',
  username: 'chatski_user',
  passwordHash: 'hashed-password',
  emailVerified: false,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
};

const refreshToken: RefreshTokenData = {
  value: 'new-refresh-token',
  hash: 'new-refresh-token-hash',
  expiresAt: new Date('2099-01-01T00:00:00Z'),
};

function createDependencies() {
  const repository: AuthRepository = {
    createUserWithRefreshToken: vi.fn().mockResolvedValue(user),
    findUserByEmail: vi.fn().mockResolvedValue(user),
    saveRefreshToken: vi.fn().mockResolvedValue(undefined),
    rotateRefreshToken: vi.fn().mockResolvedValue(user),
    revokeRefreshToken: vi.fn().mockResolvedValue(undefined),
  };
  const passwords: PasswordService = {
    hash: vi.fn().mockResolvedValue(user.passwordHash),
    verify: vi.fn().mockResolvedValue(true),
  };
  const tokens: TokenService = {
    createAccessToken: vi.fn().mockResolvedValue('access-token'),
    createRefreshToken: vi.fn().mockReturnValue(refreshToken),
    hashRefreshToken: vi.fn().mockReturnValue('submitted-token-hash'),
  };

  return {repository, passwords, tokens};
}

describe('AuthService', () => {
  beforeEach(() => vi.clearAllMocks());

  it('registers a user without exposing the password hash', async () => {
    const dependencies = createDependencies();
    const service = new AuthService(
      dependencies.repository,
      dependencies.passwords,
      dependencies.tokens,
    );

    const result = await service.register({
      email: user.email,
      username: user.username,
      password: 'secure-password',
    });

    expect(dependencies.passwords.hash).toHaveBeenCalledWith('secure-password');
    expect(dependencies.repository.createUserWithRefreshToken).toHaveBeenCalledWith(
      expect.objectContaining({email: user.email, passwordHash: user.passwordHash}),
      {tokenHash: refreshToken.hash, expiresAt: refreshToken.expiresAt},
    );
    expect(result.user).not.toHaveProperty('passwordHash');
    expect(result).toMatchObject({accessToken: 'access-token', refreshToken: refreshToken.value});
  });

  it('rejects invalid login credentials', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.passwords.verify).mockResolvedValue(false);
    const service = new AuthService(
      dependencies.repository,
      dependencies.passwords,
      dependencies.tokens,
    );

    await expect(
      service.login({email: user.email, password: 'wrong-password'}),
    ).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_CREDENTIALS',
    });
  });

  it('logs in with valid credentials and stores a refresh token hash', async () => {
    const dependencies = createDependencies();
    const service = new AuthService(
      dependencies.repository,
      dependencies.passwords,
      dependencies.tokens,
    );

    const result = await service.login({email: user.email, password: 'secure-password'});

    expect(dependencies.passwords.verify).toHaveBeenCalledWith(
      user.passwordHash,
      'secure-password',
    );
    expect(dependencies.repository.saveRefreshToken).toHaveBeenCalledWith(user.id, {
      tokenHash: refreshToken.hash,
      expiresAt: refreshToken.expiresAt,
    });
    expect(result).toMatchObject({accessToken: 'access-token', refreshToken: refreshToken.value});
  });

  it('rotates a valid refresh token', async () => {
    const dependencies = createDependencies();
    const service = new AuthService(
      dependencies.repository,
      dependencies.passwords,
      dependencies.tokens,
    );

    const result = await service.refresh('submitted-token');

    expect(dependencies.repository.rotateRefreshToken).toHaveBeenCalledWith(
      'submitted-token-hash',
      {tokenHash: refreshToken.hash, expiresAt: refreshToken.expiresAt},
      expect.any(Date),
    );
    expect(result.refreshToken).toBe(refreshToken.value);
  });

  it('rejects an invalid refresh token', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.repository.rotateRefreshToken).mockResolvedValue(null);
    const service = new AuthService(
      dependencies.repository,
      dependencies.passwords,
      dependencies.tokens,
    );

    await expect(service.refresh('invalid-token')).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_REFRESH_TOKEN',
    });
  });

  it('revokes the hashed refresh token on logout', async () => {
    const dependencies = createDependencies();
    const service = new AuthService(
      dependencies.repository,
      dependencies.passwords,
      dependencies.tokens,
    );

    await service.logout('submitted-token');

    expect(dependencies.repository.revokeRefreshToken).toHaveBeenCalledWith('submitted-token-hash');
  });

  it('normalizes email and username during request validation', () => {
    const result = registerSchema.parse({
      email: '  User@Example.COM ',
      username: '  Chatski_User ',
      password: 'secure-password',
    });

    expect(result).toMatchObject({email: 'user@example.com', username: 'chatski_user'});
  });
});
