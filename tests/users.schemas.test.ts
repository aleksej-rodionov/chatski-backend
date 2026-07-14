import {describe, expect, it} from 'vitest';

import {searchUsersQuerySchema} from '../src/modules/users/users.schemas.js';

describe('searchUsersQuerySchema', () => {
  it('normalizes username queries and applies the default limit', () => {
    const result = searchUsersQuerySchema.parse({q: '  Alice1  '});

    expect(result).toEqual({q: 'alice1', type: 'username', limit: 10});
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

  it('rejects username queries with sql wildcard characters', () => {
    expect(() => searchUsersQuerySchema.parse({q: '__'})).toThrow();
    expect(() => searchUsersQuerySchema.parse({q: '%%'})).toThrow();
  });
});
