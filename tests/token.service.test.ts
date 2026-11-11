import {SignJWT} from 'jose';
import {describe, expect, it} from 'vitest';

import {env} from '../src/config/env.js';
import {JwtTokenService} from '../src/modules/auth/token.service.js';
import type {AuthUser} from '../src/modules/auth/auth.types.js';

const user: AuthUser = {
  id: '2aabf02b-10ea-4e62-bef0-9bcb6123c652',
  email: 'user@example.com',
  username: 'chatski_user',
  passwordHash: 'hash',
  emailVerified: true,
  tokenVersion: 3,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
};

describe('JwtTokenService', () => {
  it('returns the access token expiry from a verified token', async () => {
    const tokens = new JwtTokenService();
    const issuedAt = Date.now();

    const payload = await tokens.verifyAccessToken(await tokens.createAccessToken(user));

    expect(payload).toMatchObject({
      userId: user.id,
      email: user.email,
      username: user.username,
      tokenVersion: 3,
    });
    const expectedExpiry = issuedAt + env.ACCESS_TOKEN_TTL_SECONDS * 1000;
    expect(Math.abs(payload!.expiresAt.getTime() - expectedExpiry)).toBeLessThan(2000);
  });

  it('treats tokens issued before versioning as version 0', async () => {
    const legacyToken = await new SignJWT({email: user.email, username: user.username})
      .setProtectedHeader({alg: 'HS256', typ: 'JWT'})
      .setSubject(user.id)
      .setIssuedAt()
      .setExpirationTime('15m')
      .sign(new TextEncoder().encode(env.JWT_ACCESS_SECRET));

    await expect(new JwtTokenService().verifyAccessToken(legacyToken)).resolves.toMatchObject({
      tokenVersion: 0,
    });
  });

  it('rejects tampered tokens', async () => {
    const tokens = new JwtTokenService();
    const token = await tokens.createAccessToken(user);

    await expect(tokens.verifyAccessToken(`${token}x`)).resolves.toBeNull();
  });
});
