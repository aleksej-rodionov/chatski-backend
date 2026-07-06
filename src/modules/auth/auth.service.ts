import {randomUUID} from 'node:crypto';

import {AppError} from '../../shared/errors/app-error.js';
import {env} from '../../config/env.js';
import {authRepository, type AuthRepository} from './auth.repository.js';
import type {LoginInput, RegisterInput} from './auth.schemas.js';
import {passwordService, type PasswordService} from './password.service.js';
import {tokenService, type TokenService} from './token.service.js';
import type {AuthResponse, AuthUser, PublicUser} from './auth.types.js';

const INVALID_CREDENTIALS = new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
const INVALID_REFRESH_TOKEN = new AppError(
  401,
  'INVALID_REFRESH_TOKEN',
  'Invalid or expired refresh token',
);

function toPublicUser({passwordHash: _passwordHash, ...user}: AuthUser): PublicUser {
  return user;
}

function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}

export class AuthService {
  constructor(
    private readonly repository: AuthRepository,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
  ) {}

  async register(input: RegisterInput): Promise<AuthResponse> {
    const passwordHash = await this.passwords.hash(input.password);
    const userSeed: AuthUser = {
      id: randomUUID(),
      email: input.email,
      username: input.username,
      passwordHash,
      emailVerified: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const refreshToken = this.tokens.createRefreshToken();

    try {
      const user = await this.repository.createUserWithRefreshToken(userSeed, {
        tokenHash: refreshToken.hash,
        expiresAt: refreshToken.expiresAt,
      });
      return this.response(user, refreshToken.value);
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

    const refreshToken = this.tokens.createRefreshToken();
    await this.repository.saveRefreshToken(user.id, {
      tokenHash: refreshToken.hash,
      expiresAt: refreshToken.expiresAt,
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

  private async response(user: AuthUser, refreshToken: string): Promise<AuthResponse> {
    return {
      user: toPublicUser(user),
      accessToken: await this.tokens.createAccessToken(user),
      refreshToken,
      accessTokenExpiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
    };
  }
}

export const authService = new AuthService(authRepository, passwordService, tokenService);
