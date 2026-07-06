import {prisma} from '../../shared/database/prisma.js';
import type {AuthUser} from './auth.types.js';

type NewUser = Pick<AuthUser, 'id' | 'email' | 'username' | 'passwordHash'>;
type NewRefreshToken = {tokenHash: string; expiresAt: Date};

export interface AuthRepository {
  createUserWithRefreshToken(user: NewUser, token: NewRefreshToken): Promise<AuthUser>;
  findUserByEmail(email: string): Promise<AuthUser | null>;
  saveRefreshToken(userId: string, token: NewRefreshToken): Promise<void>;
  rotateRefreshToken(
    currentHash: string,
    replacement: NewRefreshToken,
    now: Date,
  ): Promise<AuthUser | null>;
  revokeRefreshToken(tokenHash: string): Promise<void>;
}

export const authRepository: AuthRepository = {
  createUserWithRefreshToken: (user, token) =>
    prisma.$transaction(async transaction => {
      const createdUser = await transaction.user.create({data: user});
      await transaction.refreshToken.create({
        data: {...token, userId: createdUser.id},
      });
      return createdUser;
    }),

  findUserByEmail: email => prisma.user.findUnique({where: {email}}),

  saveRefreshToken: async (userId, token) => {
    await prisma.refreshToken.create({data: {...token, userId}});
  },

  rotateRefreshToken: (currentHash, replacement, now) =>
    prisma.$transaction(async transaction => {
      const current = await transaction.refreshToken.findUnique({
        where: {tokenHash: currentHash},
        include: {user: true},
      });

      if (!current || current.expiresAt <= now) {
        return null;
      }

      const deleted = await transaction.refreshToken.deleteMany({
        where: {id: current.id, tokenHash: currentHash},
      });

      if (deleted.count !== 1) {
        return null;
      }

      await transaction.refreshToken.create({
        data: {...replacement, userId: current.userId},
      });
      return current.user;
    }),

  revokeRefreshToken: async tokenHash => {
    await prisma.refreshToken.deleteMany({where: {tokenHash}});
  },
};
