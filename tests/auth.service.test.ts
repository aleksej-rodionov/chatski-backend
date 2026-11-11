import {beforeEach, describe, expect, it, vi} from 'vitest';

import {env} from '../src/config/env.js';
import {logger} from '../src/shared/logger/logger.js';
import type {EmailService} from '../src/shared/email/email.service.js';
import type {
  ActionTokenData,
  ActionTokenService,
} from '../src/modules/auth/action-token.service.js';
import type {AuthRepository} from '../src/modules/auth/auth.repository.js';
import {registerSchema} from '../src/modules/auth/auth.schemas.js';
import {AuthService} from '../src/modules/auth/auth.service.js';
import type {PasswordService} from '../src/modules/auth/password.service.js';
import type {RefreshTokenData, TokenService} from '../src/modules/auth/token.service.js';
import type {AuthUser} from '../src/modules/auth/auth.types.js';
import type {RealtimeSessionTerminator} from '../src/modules/realtime/realtime-connection-registry.js';

const user: AuthUser = {
  id: '2aabf02b-10ea-4e62-bef0-9bcb6123c652',
  email: 'user@example.com',
  username: 'chatski_user',
  passwordHash: 'hashed-password',
  emailVerified: true,
  tokenVersion: 1,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
};

const refreshToken: RefreshTokenData = {
  value: 'new-refresh-token',
  hash: 'new-refresh-token-hash',
  expiresAt: new Date('2099-01-01T00:00:00Z'),
};

const actionToken: ActionTokenData = {
  value: 'action-token',
  hash: 'action-token-hash',
  expiresAt: new Date('2099-01-01T00:00:00Z'),
};

function createDependencies() {
  const repository: AuthRepository = {
    createUserWithActionToken: vi.fn().mockResolvedValue({...user, emailVerified: false}),
    findUserByEmail: vi.fn().mockResolvedValue(user),
    saveRefreshToken: vi.fn().mockResolvedValue(undefined),
    rotateRefreshToken: vi.fn().mockResolvedValue(user),
    revokeRefreshToken: vi.fn().mockResolvedValue(undefined),
    replaceActionToken: vi.fn().mockResolvedValue(undefined),
    verifyEmail: vi.fn().mockResolvedValue(true),
    hasValidPasswordResetToken: vi.fn().mockResolvedValue(true),
    resetPassword: vi.fn().mockResolvedValue(user.id),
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
  const actionTokens: ActionTokenService = {
    create: vi.fn().mockReturnValue(actionToken),
    hash: vi.fn().mockReturnValue('submitted-action-token-hash'),
  };
  const emails: EmailService = {
    sendEmailVerification: vi.fn().mockResolvedValue(undefined),
    sendPasswordReset: vi.fn().mockResolvedValue(undefined),
  };
  const realtimeSessions: RealtimeSessionTerminator = {
    closeUserConnections: vi.fn(),
  };
  const service = new AuthService(
    repository,
    passwords,
    tokens,
    actionTokens,
    emails,
    realtimeSessions,
  );

  return {service, repository, passwords, tokens, actionTokens, emails, realtimeSessions};
}

describe('AuthService', () => {
  beforeEach(() => vi.clearAllMocks());

  it('registers an unverified user and sends a verification link', async () => {
    const dependencies = createDependencies();

    const result = await dependencies.service.register({
      email: user.email,
      username: user.username,
      password: 'secure-password',
    });

    expect(dependencies.repository.createUserWithActionToken).toHaveBeenCalledWith(
      expect.objectContaining({email: user.email, passwordHash: user.passwordHash}),
      {
        purpose: 'EMAIL_VERIFICATION',
        tokenHash: actionToken.hash,
        expiresAt: actionToken.expiresAt,
      },
    );
    expect(dependencies.emails.sendEmailVerification).toHaveBeenCalledWith(
      expect.objectContaining({email: user.email}),
      expect.stringContaining(`token=${actionToken.value}`),
    );
    expect(result.user).not.toHaveProperty('passwordHash');
    expect(result).not.toHaveProperty('accessToken');
  });

  it('does not fail registration if the verification email cannot be sent', async () => {
    const dependencies = createDependencies();
    const loggerWarn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    vi.mocked(dependencies.emails.sendEmailVerification).mockRejectedValue(
      new Error('Mail provider is unavailable'),
    );

    const result = await dependencies.service.register({
      email: user.email,
      username: user.username,
      password: 'secure-password',
    });

    expect(result.user).toMatchObject({email: user.email});
    expect(loggerWarn).toHaveBeenCalledWith(
      expect.objectContaining({userId: user.id}),
      'Failed to send verification email',
    );
  });

  it('rejects login until email is verified', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.repository.findUserByEmail).mockResolvedValue({
      ...user,
      emailVerified: false,
    });

    await expect(
      dependencies.service.login({email: user.email, password: 'secure-password'}),
    ).rejects.toMatchObject({statusCode: 403, code: 'EMAIL_NOT_VERIFIED'});
  });

  it('logs in a verified user and stores a refresh token hash', async () => {
    const dependencies = createDependencies();

    const result = await dependencies.service.login({
      email: user.email,
      password: 'secure-password',
    });

    expect(dependencies.repository.saveRefreshToken).toHaveBeenCalledWith(user.id, {
      tokenHash: refreshToken.hash,
      expiresAt: refreshToken.expiresAt,
      tokenVersion: user.tokenVersion,
    });
    expect(result).toMatchObject({accessToken: 'access-token', refreshToken: refreshToken.value});
  });

  it('does not expose internal user columns in auth responses', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.repository.findUserByEmail).mockResolvedValue({
      ...user,
      tokenVersion: 2,
    });

    const result = await dependencies.service.login({
      email: user.email,
      password: 'secure-password',
    });

    expect(Object.keys(result.user).sort()).toEqual(
      ['createdAt', 'email', 'emailVerified', 'id', 'updatedAt', 'username'].sort(),
    );
  });

  it('rejects invalid login credentials', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.passwords.verify).mockResolvedValue(false);

    await expect(
      dependencies.service.login({email: user.email, password: 'wrong-password'}),
    ).rejects.toMatchObject({statusCode: 401, code: 'INVALID_CREDENTIALS'});
  });

  it('verifies email using a hashed one-time token', async () => {
    const dependencies = createDependencies();

    await dependencies.service.verifyEmail('submitted-token');

    expect(dependencies.repository.verifyEmail).toHaveBeenCalledWith(
      'submitted-action-token-hash',
      expect.any(Date),
    );
  });

  it('rejects an invalid email verification token', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.repository.verifyEmail).mockResolvedValue(false);

    await expect(dependencies.service.verifyEmail('invalid-token')).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_VERIFICATION_TOKEN',
    });
  });

  it('replaces the verification token when resending', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.repository.findUserByEmail).mockResolvedValue({
      ...user,
      emailVerified: false,
    });

    await dependencies.service.resendVerification(user.email);

    expect(dependencies.repository.replaceActionToken).toHaveBeenCalledWith(user.id, {
      purpose: 'EMAIL_VERIFICATION',
      tokenHash: actionToken.hash,
      expiresAt: actionToken.expiresAt,
    });
    expect(dependencies.emails.sendEmailVerification).toHaveBeenCalledOnce();
  });

  it('does not reveal whether a password-reset email exists', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.repository.findUserByEmail).mockResolvedValue(null);

    await dependencies.service.forgotPassword('missing@example.com');

    expect(dependencies.repository.replaceActionToken).not.toHaveBeenCalled();
    expect(dependencies.emails.sendPasswordReset).not.toHaveBeenCalled();
  });

  it('creates and emails a password-reset token', async () => {
    const dependencies = createDependencies();
    const expectedUrl = new URL(env.PASSWORD_RESET_URL);
    expectedUrl.searchParams.set('token', actionToken.value);

    await dependencies.service.forgotPassword(user.email);

    expect(dependencies.repository.replaceActionToken).toHaveBeenCalledWith(user.id, {
      purpose: 'PASSWORD_RESET',
      tokenHash: actionToken.hash,
      expiresAt: actionToken.expiresAt,
    });
    expect(dependencies.emails.sendPasswordReset).toHaveBeenCalledWith(
      expect.objectContaining({email: user.email}),
      expectedUrl.toString(),
    );
  });

  it('resets the password using a hashed token', async () => {
    const dependencies = createDependencies();

    await dependencies.service.resetPassword('submitted-token', 'new-secure-password');

    expect(dependencies.passwords.hash).toHaveBeenCalledWith('new-secure-password');
    expect(dependencies.repository.hasValidPasswordResetToken).toHaveBeenCalledWith(
      'submitted-action-token-hash',
      expect.any(Date),
    );
    expect(dependencies.repository.resetPassword).toHaveBeenCalledWith(
      'submitted-action-token-hash',
      user.passwordHash,
      expect.any(Date),
    );
    expect(dependencies.realtimeSessions.closeUserConnections).toHaveBeenCalledWith(
      user.id,
      4001,
      'Password was reset',
    );
  });

  it('keeps a successful password reset when closing realtime connections fails', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.realtimeSessions.closeUserConnections).mockImplementation(() => {
      throw new Error('socket failure');
    });

    await expect(
      dependencies.service.resetPassword('submitted-token', 'new-secure-password'),
    ).resolves.toBeUndefined();
  });

  it('does not close realtime connections when the reset token was already used', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.repository.resetPassword).mockResolvedValue(null);

    await expect(
      dependencies.service.resetPassword('submitted-token', 'new-secure-password'),
    ).rejects.toMatchObject({code: 'INVALID_PASSWORD_RESET_TOKEN'});

    expect(dependencies.realtimeSessions.closeUserConnections).not.toHaveBeenCalled();
  });

  it('rejects invalid password-reset tokens before hashing the new password', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.repository.hasValidPasswordResetToken).mockResolvedValue(false);

    await expect(
      dependencies.service.resetPassword('invalid-token', 'new-secure-password'),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_PASSWORD_RESET_TOKEN',
    });

    expect(dependencies.passwords.hash).not.toHaveBeenCalled();
    expect(dependencies.repository.resetPassword).not.toHaveBeenCalled();
  });

  it('rotates a valid refresh token', async () => {
    const dependencies = createDependencies();

    const result = await dependencies.service.refresh('submitted-token');

    expect(dependencies.repository.rotateRefreshToken).toHaveBeenCalledWith(
      'submitted-token-hash',
      {tokenHash: refreshToken.hash, expiresAt: refreshToken.expiresAt},
      expect.any(Date),
    );
    expect(result.refreshToken).toBe(refreshToken.value);
  });

  it('revokes the hashed refresh token on logout', async () => {
    const dependencies = createDependencies();

    await dependencies.service.logout('submitted-token');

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
