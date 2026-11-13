import {prisma} from '../../shared/database/prisma.js';
import type {AuthUser} from './auth.types.js';

export type ActionTokenPurpose = 'EMAIL_VERIFICATION' | 'PASSWORD_RESET';

type NewUser = Pick<AuthUser, 'id' | 'email' | 'username' | 'passwordHash'>;
type NewRefreshToken = {tokenHash: string; expiresAt: Date};
type NewActionToken = NewRefreshToken & {purpose: ActionTokenPurpose};
type IssuedRefreshToken = NewRefreshToken & {tokenVersion: number};

export interface AuthRepository {
  createUserWithActionToken(user: NewUser, token: NewActionToken): Promise<AuthUser>;
  findUserByEmail(email: string): Promise<AuthUser | null>;
  saveRefreshToken(userId: string, token: IssuedRefreshToken): Promise<void>;
  rotateRefreshToken(
    currentHash: string,
    replacement: NewRefreshToken,
    now: Date,
  ): Promise<AuthUser | null>;
  revokeRefreshToken(tokenHash: string): Promise<void>;
  replaceActionToken(userId: string, token: NewActionToken): Promise<void>;
  verifyEmail(tokenHash: string, now: Date): Promise<boolean>;
  hasValidPasswordResetToken(tokenHash: string, now: Date): Promise<boolean>;
  /** Returns the id of the user whose password was reset, or null for an unusable token. */
  resetPassword(tokenHash: string, passwordHash: string, now: Date): Promise<string | null>;
}

export const authRepository: AuthRepository = {
  createUserWithActionToken: (user, token) =>
    prisma.$transaction(async transaction => {
      const createdUser = await transaction.user.create({data: user});
      await transaction.actionToken.create({data: {...token, userId: createdUser.id}});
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

      // A token issued before the user's last password reset must not mint new sessions, even if
      // it was inserted concurrently with the reset and escaped its refresh-token cleanup.
      if (
        !current ||
        !current.user.emailVerified ||
        current.expiresAt <= now ||
        current.tokenVersion !== current.user.tokenVersion
      ) {
        return null;
      }

      const deleted = await transaction.refreshToken.deleteMany({
        where: {id: current.id, tokenHash: currentHash},
      });

      if (deleted.count !== 1) {
        return null;
      }

      await transaction.refreshToken.create({
        data: {...replacement, tokenVersion: current.tokenVersion, userId: current.userId},
      });
      return current.user;
    }),

  revokeRefreshToken: async tokenHash => {
    await prisma.refreshToken.deleteMany({where: {tokenHash}});
  },

  replaceActionToken: async (userId, token) => {
    await prisma.actionToken.upsert({
      where: {userId_purpose: {userId, purpose: token.purpose}},
      create: {...token, userId},
      update: {tokenHash: token.tokenHash, expiresAt: token.expiresAt},
    });
  },

  verifyEmail: (tokenHash, now) =>
    prisma.$transaction(async transaction => {
      const token = await transaction.actionToken.findUnique({where: {tokenHash}});

      if (!token || token.purpose !== 'EMAIL_VERIFICATION' || token.expiresAt <= now) {
        return false;
      }

      const deleted = await transaction.actionToken.deleteMany({where: {id: token.id}});
      if (deleted.count !== 1) {
        return false;
      }

      await transaction.user.update({where: {id: token.userId}, data: {emailVerified: true}});
      return true;
    }),

  hasValidPasswordResetToken: async (tokenHash, now) => {
    const token = await prisma.actionToken.findUnique({where: {tokenHash}});

    return Boolean(token && token.purpose === 'PASSWORD_RESET' && token.expiresAt > now);
  },

  resetPassword: (tokenHash, passwordHash, now) =>
    prisma.$transaction(async transaction => {
      const token = await transaction.actionToken.findUnique({where: {tokenHash}});

      if (!token || token.purpose !== 'PASSWORD_RESET' || token.expiresAt <= now) {
        return null;
      }

      const deleted = await transaction.actionToken.deleteMany({where: {id: token.id}});
      if (deleted.count !== 1) {
        return null;
      }

      await transaction.user.update({
        where: {id: token.userId},
        data: {passwordHash, tokenVersion: {increment: 1}},
      });
      await transaction.refreshToken.deleteMany({where: {userId: token.userId}});
      return token.userId;
    }),
};
