import {AppError} from '../../shared/errors/app-error.js';
import type {PublicUser} from '../auth/auth.types.js';
import type {SearchUsersQuery, UpdateProfileInput} from './users.schemas.js';
import {usersRepository, type UsersRepository} from './users.repository.js';
import type {PublicSearchUser} from './users.types.js';

const USERNAME_ALREADY_EXISTS = new AppError(
  409,
  'USERNAME_ALREADY_EXISTS',
  'Username is already in use',
);

function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}

export interface UsersService {
  findCurrentUser(id: string, tokenVersion: number): Promise<PublicUser | null>;
  updateProfile(id: string, input: UpdateProfileInput): Promise<PublicUser>;
  searchUsers(currentUserId: string, query: SearchUsersQuery): Promise<PublicSearchUser[]>;
}

export class DefaultUsersService implements UsersService {
  constructor(private readonly repository: UsersRepository) {}

  findCurrentUser(id: string, tokenVersion: number): Promise<PublicUser | null> {
    return this.repository.findPublicUserForToken(id, tokenVersion);
  }

  async updateProfile(id: string, input: UpdateProfileInput): Promise<PublicUser> {
    try {
      return await this.repository.updateUsername(id, input.username);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw USERNAME_ALREADY_EXISTS;
      }
      throw error;
    }
  }

  searchUsers(currentUserId: string, query: SearchUsersQuery): Promise<PublicSearchUser[]> {
    return this.repository.searchPublicUsers({
      currentUserId,
      query: query.q,
      type: query.type,
      limit: query.limit,
    });
  }
}

export const usersService = new DefaultUsersService(usersRepository);
