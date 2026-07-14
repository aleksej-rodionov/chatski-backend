import {describe, expect, it} from 'vitest';

import {escapeLikePattern} from '../src/modules/users/users.repository.js';

describe('escapeLikePattern', () => {
  it('escapes postgres LIKE wildcard characters', () => {
    expect(escapeLikePattern('john_doe%\\')).toBe('john\\_doe\\%\\\\');
  });
});
