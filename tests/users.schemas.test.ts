import {describe, expect, it} from 'vitest';

import {searchUsersQuerySchema, updateProfileSchema} from '../src/modules/users/users.schemas.js';

describe('searchUsersQuerySchema', () => {
  it('normalizes username queries and applies the default limit', () => {
    const result = searchUsersQuerySchema.parse({q: '  Alice_1  '});

    expect(result).toEqual({q: 'alice_1', type: 'username', limit: 10});
  });

  it('allows full-length email queries', () => {
    const localPart = 'a'.repeat(64);
    const domainLabel = 'b'.repeat(63);
    const longEmail = `${localPart}@${domainLabel}.${domainLabel}.${domainLabel}.com`;

    const result = searchUsersQuerySchema.parse({q: longEmail});

    expect(result).toEqual({q: longEmail, type: 'email', limit: 10});
  });

  it('rejects too short queries and excessive limits', () => {
    expect(() => searchUsersQuerySchema.parse({q: 'a'})).toThrow();
    expect(() => searchUsersQuerySchema.parse({q: 'alice', limit: 51})).toThrow();
  });

  it('rejects percent wildcard characters in username queries', () => {
    expect(() => searchUsersQuerySchema.parse({q: '%%'})).toThrow();
  });
});

describe('updateProfileSchema', () => {
  it('normalizes username using registration rules', () => {
    expect(updateProfileSchema.parse({username: '  Alice_1  '})).toEqual({
      username: 'alice_1',
    });
  });

  it('rejects usernames that registration would reject', () => {
    expect(() => updateProfileSchema.parse({username: 'ab'})).toThrow();
    expect(() => updateProfileSchema.parse({username: 'invalid-name'})).toThrow();
  });
});
