import {createHash, randomBytes} from 'node:crypto';

import {jwtVerify, SignJWT} from 'jose';

import {env} from '../../config/env.js';
import type {AuthUser} from './auth.types.js';

export type RefreshTokenData = {
  value: string;
  hash: string;
  expiresAt: Date;
};

export type AccessTokenPayload = {
  userId: string;
  email: string;
  username: string;
  issuedAt: Date;
  expiresAt: Date;
};

export interface TokenService {
  createAccessToken(user: AuthUser): Promise<string>;
  verifyAccessToken(token: string): Promise<AccessTokenPayload | null>;
  createRefreshToken(): RefreshTokenData;
  hashRefreshToken(token: string): string;
}

export class JwtTokenService implements TokenService {
  private readonly secret = new TextEncoder().encode(env.JWT_ACCESS_SECRET);

  hashRefreshToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  createAccessToken(user: AuthUser): Promise<string> {
    return new SignJWT({email: user.email, username: user.username})
      .setProtectedHeader({alg: 'HS256', typ: 'JWT'})
      .setSubject(user.id)
      .setIssuedAt()
      .setExpirationTime(`${env.ACCESS_TOKEN_TTL_SECONDS}s`)
      .sign(this.secret);
  }

  async verifyAccessToken(token: string): Promise<AccessTokenPayload | null> {
    try {
      const {payload} = await jwtVerify(token, this.secret);

      if (
        typeof payload.sub !== 'string' ||
        typeof payload.email !== 'string' ||
        typeof payload.username !== 'string' ||
        typeof payload.iat !== 'number' ||
        typeof payload.exp !== 'number'
      ) {
        return null;
      }

      return {
        userId: payload.sub,
        email: payload.email,
        username: payload.username,
        issuedAt: new Date(payload.iat * 1000),
        expiresAt: new Date(payload.exp * 1000),
      };
    } catch {
      return null;
    }
  }

  createRefreshToken(): RefreshTokenData {
    const value = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

    return {
      value,
      hash: this.hashRefreshToken(value),
      expiresAt,
    };
  }
}

export const tokenService = new JwtTokenService();
