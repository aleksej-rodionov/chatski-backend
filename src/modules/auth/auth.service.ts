import {randomUUID} from 'node:crypto';

import {env} from '../../config/env.js';
import type {EmailService} from '../../shared/email/email.service.js';
import {emailService} from '../../shared/email/index.js';
import {AppError} from '../../shared/errors/app-error.js';
import {logger} from '../../shared/logger/logger.js';
import {
  REALTIME_UNAUTHORIZED_CLOSE_CODE,
  realtimeConnectionRegistry,
  type RealtimeSessionTerminator,
} from '../realtime/realtime-connection-registry.js';
import {actionTokenService, type ActionTokenService} from './action-token.service.js';
import {authRepository, type AuthRepository} from './auth.repository.js';
import type {LoginInput, RegisterInput} from './auth.schemas.js';
import {passwordService, type PasswordService} from './password.service.js';
import {tokenService, type TokenService} from './token.service.js';
import type {AuthResponse, AuthUser, PublicUser, RegistrationResponse} from './auth.types.js';

const INVALID_CREDENTIALS = new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
const EMAIL_NOT_VERIFIED = new AppError(
  403,
  'EMAIL_NOT_VERIFIED',
  'Email address must be verified before login',
);
const INVALID_REFRESH_TOKEN = new AppError(
  401,
  'INVALID_REFRESH_TOKEN',
  'Invalid or expired refresh token',
);
const INVALID_VERIFICATION_TOKEN = new AppError(
  400,
  'INVALID_VERIFICATION_TOKEN',
  'Invalid or expired email verification token',
);
const INVALID_PASSWORD_RESET_TOKEN = new AppError(
  400,
  'INVALID_PASSWORD_RESET_TOKEN',
  'Invalid or expired password reset token',
);

const HOUR = 60 * 60 * 1000;
const MINUTE = 60 * 1000;

// Pick fields explicitly so internal user columns never leak into API responses.
function toPublicUser({
  id,
  email,
  username,
  emailVerified,
  createdAt,
  updatedAt,
}: AuthUser): PublicUser {
  return {id, email, username, emailVerified, createdAt, updatedAt};
}

function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}

function actionUrl(base: string, token: string): string {
  const url = new URL(base);
  url.searchParams.set('token', token);
  return url.toString();
}

export class AuthService {
  constructor(
    private readonly repository: AuthRepository,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly actionTokens: ActionTokenService,
    private readonly emails: EmailService,
    private readonly realtimeSessions: RealtimeSessionTerminator = realtimeConnectionRegistry,
  ) {}

  async register(input: RegisterInput): Promise<RegistrationResponse> {
    const passwordHash = await this.passwords.hash(input.password);
    const userSeed: AuthUser = {
      id: randomUUID(),
      email: input.email,
      username: input.username,
      passwordHash,
      emailVerified: false,
      tokenVersion: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const verificationToken = this.createVerificationToken();

    try {
      const user = await this.repository.createUserWithActionToken(userSeed, {
        purpose: 'EMAIL_VERIFICATION',
        tokenHash: verificationToken.hash,
        expiresAt: verificationToken.expiresAt,
      });
      await this.trySendVerificationEmail(user, verificationToken.value);
      return {user: toPublicUser(user)};
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new AppError(409, 'USER_ALREADY_EXISTS', 'Email or username is already in use');
      }
      throw error;
    }
  }

  async login(input: LoginInput): Promise<AuthResponse> {
    const user = await this.repository.findUserByEmail(input.email);

    if (!user || !(await this.passwords.verify(user.passwordHash, input.password))) {
      throw INVALID_CREDENTIALS;
    }
    if (!user.emailVerified) {
      throw EMAIL_NOT_VERIFIED;
    }

    const refreshToken = this.tokens.createRefreshToken();
    await this.repository.saveRefreshToken(user.id, {
      tokenHash: refreshToken.hash,
      expiresAt: refreshToken.expiresAt,
      tokenVersion: user.tokenVersion,
    });
    return this.response(user, refreshToken.value);
  }

  async refresh(refreshToken: string): Promise<AuthResponse> {
    const replacement = this.tokens.createRefreshToken();
    const user = await this.repository.rotateRefreshToken(
      this.tokens.hashRefreshToken(refreshToken),
      {tokenHash: replacement.hash, expiresAt: replacement.expiresAt},
      new Date(),
    );

    if (!user) {
      throw INVALID_REFRESH_TOKEN;
    }

    return this.response(user, replacement.value);
  }

  async logout(refreshToken: string): Promise<void> {
    await this.repository.revokeRefreshToken(this.tokens.hashRefreshToken(refreshToken));
  }

  async resendVerification(email: string): Promise<void> {
    const user = await this.repository.findUserByEmail(email);
    if (!user || user.emailVerified) {
      return;
    }

    const token = this.createVerificationToken();
    await this.repository.replaceActionToken(user.id, {
      purpose: 'EMAIL_VERIFICATION',
      tokenHash: token.hash,
      expiresAt: token.expiresAt,
    });
    await this.sendVerificationEmail(user, token.value);
  }

  async verifyEmail(token: string): Promise<void> {
    const verified = await this.repository.verifyEmail(this.actionTokens.hash(token), new Date());
    if (!verified) {
      throw INVALID_VERIFICATION_TOKEN;
    }
  }

  async forgotPassword(email: string): Promise<void> {
    const user = await this.repository.findUserByEmail(email);
    if (!user) {
      return;
    }

    const token = this.actionTokens.create(env.PASSWORD_RESET_TOKEN_TTL_MINUTES * MINUTE);
    await this.repository.replaceActionToken(user.id, {
      purpose: 'PASSWORD_RESET',
      tokenHash: token.hash,
      expiresAt: token.expiresAt,
    });
    await this.emails.sendPasswordReset(user, actionUrl(env.PASSWORD_RESET_URL, token.value));
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    const tokenHash = this.actionTokens.hash(token);
    const now = new Date();
    const hasValidToken = await this.repository.hasValidPasswordResetToken(tokenHash, now);
    if (!hasValidToken) {
      throw INVALID_PASSWORD_RESET_TOKEN;
    }

    const passwordHash = await this.passwords.hash(newPassword);
    const userId = await this.repository.resetPassword(tokenHash, passwordHash, new Date());
    if (!userId) {
      throw INVALID_PASSWORD_RESET_TOKEN;
    }

    try {
      this.realtimeSessions.closeUserConnections(
        userId,
        REALTIME_UNAUTHORIZED_CLOSE_CODE,
        'Password was reset',
      );
    } catch (error) {
      logger.warn(
        {err: error, userId},
        'Failed to close realtime connections after password reset',
      );
    }
  }

  private createVerificationToken() {
    return this.actionTokens.create(env.EMAIL_VERIFICATION_TOKEN_TTL_HOURS * HOUR);
  }

  private sendVerificationEmail(user: AuthUser, token: string): Promise<void> {
    return this.emails.sendEmailVerification(
      user,
      actionUrl(new URL('/verify-email', env.CLIENT_URL).toString(), token),
    );
  }

  private async trySendVerificationEmail(user: AuthUser, token: string): Promise<void> {
    try {
      await this.sendVerificationEmail(user, token);
    } catch (error) {
      logger.warn({err: error, userId: user.id}, 'Failed to send verification email');
    }
  }

  private async response(user: AuthUser, refreshToken: string): Promise<AuthResponse> {
    return {
      user: toPublicUser(user),
      accessToken: await this.tokens.createAccessToken(user),
      refreshToken,
      accessTokenExpiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
    };
  }
}

export const authService = new AuthService(
  authRepository,
  passwordService,
  tokenService,
  actionTokenService,
  emailService,
);
