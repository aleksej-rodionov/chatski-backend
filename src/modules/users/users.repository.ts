import {prisma} from '../../shared/database/prisma.js';
import type {PublicUser} from '../auth/auth.types.js';

export interface UsersRepository {
  findPublicUserById(id: string): Promise<PublicUser | null>;
}

const publicUserSelect = {
  id: true,
  email: true,
  username: true,
  emailVerified: true,
  createdAt: true,
  updatedAt: true,
} as const;

export const usersRepository: UsersRepository = {
  findPublicUserById: id => prisma.user.findUnique({where: {id}, select: publicUserSelect}),
};
