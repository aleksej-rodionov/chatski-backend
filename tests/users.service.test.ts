import {describe, expect, it, vi} from 'vitest';

import type {UsersRepository} from '../src/modules/users/users.repository.js';
import {DefaultUsersService} from '../src/modules/users/users.service.js';

const currentUserId = '2aabf02b-10ea-4e62-bef0-9bcb6123c652';
const currentUser = {
  id: currentUserId,
  email: 'current@example.com',
  username: 'current_user',
  emailVerified: true,
  createdAt: new Date('2026-01-02T00:00:00Z'),
  updatedAt: new Date('2026-01-02T00:00:00Z'),
};

function createDependencies() {
  const repository: UsersRepository = {
    findPublicUserForToken: vi.fn().mockResolvedValue(currentUser),
    updateUsername: vi.fn().mockResolvedValue(currentUser),
    searchPublicUsers: vi.fn().mockResolvedValue([
      {
        id: '45b87159-58fb-420c-87e1-8343f702c9dc',
        username: 'participant',
      },
    ]),
  };
  const service = new DefaultUsersService(repository);

  return {repository, service};
}

describe('UsersService', () => {
  it('looks up the current user for the token issue time', async () => {
    const dependencies = createDependencies();
    const tokenIssuedAt = new Date('2026-11-11T12:00:00Z');

    await expect(
      dependencies.service.findCurrentUser(currentUserId, tokenIssuedAt),
    ).resolves.toEqual(currentUser);
    expect(dependencies.repository.findPublicUserForToken).toHaveBeenCalledWith(
      currentUserId,
      tokenIssuedAt,
    );
  });

  it('searches public users without exposing private fields', async () => {
    const dependencies = createDependencies();

    const result = await dependencies.service.searchUsers(currentUserId, {
      q: 'part',
      type: 'username',
      limit: 10,
    });

    expect(dependencies.repository.searchPublicUsers).toHaveBeenCalledWith({
      currentUserId,
      query: 'part',
      type: 'username',
      limit: 10,
    });
    expect(result).toEqual([{id: '45b87159-58fb-420c-87e1-8343f702c9dc', username: 'participant'}]);
    expect(result[0]).not.toHaveProperty('email');
    expect(result[0]).not.toHaveProperty('emailVerified');
  });

  it('updates the current user username without exposing private fields', async () => {
    const dependencies = createDependencies();

    const result = await dependencies.service.updateProfile(currentUserId, {
      username: 'updated_user',
    });

    expect(dependencies.repository.updateUsername).toHaveBeenCalledWith(
      currentUserId,
      'updated_user',
    );
    expect(result).toEqual(currentUser);
    expect(result).not.toHaveProperty('passwordHash');
  });

  it('returns a conflict when the username is already used', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.repository.updateUsername).mockRejectedValue({code: 'P2002'});

    await expect(
      dependencies.service.updateProfile(currentUserId, {username: 'taken_user'}),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'USERNAME_ALREADY_EXISTS',
    });
  });
});
