import {prisma} from '../../shared/database/prisma.js';
import type {PublicUser} from '../auth/auth.types.js';
import type {PublicSearchUser} from './users.types.js';

export type UsersSearchType = 'email' | 'username';

export interface UsersRepository {
  findPublicUserById(id: string): Promise<PublicUser | null>;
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

export const usersRepository: UsersRepository = {
  findPublicUserById: id => prisma.user.findUnique({where: {id}, select: publicUserSelect}),
  searchPublicUsers: ({currentUserId, query, type, limit}) =>
    prisma.user.findMany({
      where: {
        id: {not: currentUserId},
        ...(type === 'email'
          ? {email: {equals: query, mode: 'insensitive'}}
          : {username: {contains: query, mode: 'insensitive'}}),
      },
      select: publicSearchUserSelect,
      orderBy: {username: 'asc'},
      take: limit,
    }),
};
