import type {PublicUser} from '../auth/auth.types.js';
import type {SearchUsersQuery} from './users.schemas.js';
import {usersRepository, type UsersRepository} from './users.repository.js';
import type {PublicSearchUser} from './users.types.js';

export interface UsersService {
  findCurrentUser(id: string): Promise<PublicUser | null>;
  searchUsers(currentUserId: string, query: SearchUsersQuery): Promise<PublicSearchUser[]>;
}

export class DefaultUsersService implements UsersService {
  constructor(private readonly repository: UsersRepository) {}

  findCurrentUser(id: string): Promise<PublicUser | null> {
    return this.repository.findPublicUserById(id);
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
