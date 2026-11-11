import {prisma} from '../../shared/database/prisma.js';
import {Prisma} from '../../generated/prisma/client.js';
import type {PublicUser} from '../auth/auth.types.js';
import type {PublicSearchUser} from './users.types.js';

export type UsersSearchType = 'email' | 'username';

export interface UsersRepository {
  /** Finds the user unless the access token was issued before their tokens were revoked. */
  findPublicUserForToken(id: string, tokenIssuedAt: Date): Promise<PublicUser | null>;
  updateUsername(id: string, username: string): Promise<PublicUser>;
  searchPublicUsers(input: {
    currentUserId: string;
    query: string;
    type: UsersSearchType;
    limit: number;
  }): Promise<PublicSearchUser[]>;
}

const publicUserSelect = {
  id: true,
  email: true,
  username: true,
  emailVerified: true,
  createdAt: true,
  updatedAt: true,
} as const;

const publicSearchUserSelect = {
  id: true,
  username: true,
} as const;

export function escapeLikePattern(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
}

export const usersRepository: UsersRepository = {
  findPublicUserForToken: (id, tokenIssuedAt) =>
    prisma.user.findFirst({
      where: {
        id,
        OR: [{tokensValidAfter: null}, {tokensValidAfter: {lte: tokenIssuedAt}}],
      },
      select: publicUserSelect,
    }),
  updateUsername: (id, username) =>
    prisma.user.update({
      where: {id},
      data: {username},
      select: publicUserSelect,
    }),
  searchPublicUsers: ({currentUserId, query, type, limit}) => {
    if (type === 'email') {
      return prisma.user.findMany({
        where: {
          id: {not: currentUserId},
          email: {equals: query, mode: 'insensitive'},
        },
        select: publicSearchUserSelect,
        orderBy: {username: 'asc'},
        take: limit,
      });
    }

    return prisma.$queryRaw<PublicSearchUser[]>(Prisma.sql`
      SELECT id::text, username
      FROM users
      WHERE id <> ${currentUserId}::uuid
        AND username ILIKE ${`%${escapeLikePattern(query)}%`} ESCAPE '\\'
      ORDER BY username ASC
      LIMIT ${limit}
    `);
  },
};
