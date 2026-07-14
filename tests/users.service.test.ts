import {describe, expect, it, vi} from 'vitest';

import type {UsersRepository} from '../src/modules/users/users.repository.js';
import {DefaultUsersService} from '../src/modules/users/users.service.js';

const currentUserId = '2aabf02b-10ea-4e62-bef0-9bcb6123c652';

function createDependencies() {
  const repository: UsersRepository = {
    findPublicUserById: vi.fn(),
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
});
