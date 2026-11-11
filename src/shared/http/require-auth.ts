import type {RequestHandler} from 'express';

import {tokenService, type TokenService} from '../../modules/auth/token.service.js';
import {usersService, type UsersService} from '../../modules/users/users.service.js';
import {AppError} from '../errors/app-error.js';
import type {AuthenticatedRequest} from './authenticated-request.js';

const MISSING_ACCESS_TOKEN = new AppError(
  401,
  'MISSING_ACCESS_TOKEN',
  'Bearer access token is required',
);
const INVALID_ACCESS_TOKEN = new AppError(
  401,
  'INVALID_ACCESS_TOKEN',
  'Invalid or expired access token',
);

function extractBearerToken(authorization: string | undefined): string | null {
  if (!authorization) {
    return null;
  }

  const [scheme, token, extra] = authorization.trim().split(/\s+/);
  if (scheme?.toLowerCase() !== 'bearer' || !token || extra) {
    return null;
  }

  return token;
}

export function createRequireAuth(tokens: TokenService, users: UsersService): RequestHandler {
  return async (request, _response, next) => {
    const token = extractBearerToken(request.headers.authorization);
    if (!token) {
      next(MISSING_ACCESS_TOKEN);
      return;
    }

    const payload = await tokens.verifyAccessToken(token);
    if (!payload) {
      next(INVALID_ACCESS_TOKEN);
      return;
    }

    const user = await users.findCurrentUser(payload.userId, payload.tokenVersion);
    if (!user) {
      next(INVALID_ACCESS_TOKEN);
      return;
    }

    (request as AuthenticatedRequest).user = user;
    next();
  };
}

export const requireAuth = createRequireAuth(tokenService, usersService);
