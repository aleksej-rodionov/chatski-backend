import {describe, expect, it} from 'vitest';

import {directConversationKey} from '../src/modules/conversations/conversations.repository.js';

describe('directConversationKey', () => {
  it('normalizes uuid casing and user order', () => {
    const firstUserId = 'AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA';
    const secondUserId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

    expect(directConversationKey(firstUserId, secondUserId)).toBe(
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa:bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    );
    expect(directConversationKey(secondUserId.toUpperCase(), firstUserId.toLowerCase())).toBe(
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa:bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    );
  });
});
