import {describe, expect, it} from 'vitest';

import {searchUsersQuerySchema} from '../src/modules/users/users.schemas.js';

describe('searchUsersQuerySchema', () => {
  it('normalizes query and applies the default limit', () => {
    const result = searchUsersQuerySchema.parse({q: '  Alice_1  '});

    expect(result).toEqual({q: 'alice_1', limit: 10});
  });

  it('rejects too short queries and excessive limits', () => {
    expect(() => searchUsersQuerySchema.parse({q: 'a'})).toThrow();
    expect(() => searchUsersQuerySchema.parse({q: 'alice', limit: 51})).toThrow();
  });
});
