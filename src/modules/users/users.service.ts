import type {PublicUser} from '../auth/auth.types.js';
import {usersRepository, type UsersRepository} from './users.repository.js';

export interface UsersService {
  findCurrentUser(id: string): Promise<PublicUser | null>;
}

export class DefaultUsersService implements UsersService {
  constructor(private readonly repository: UsersRepository) {}

  findCurrentUser(id: string): Promise<PublicUser | null> {
    return this.repository.findPublicUserById(id);
  }
}

export const usersService = new DefaultUsersService(usersRepository);
