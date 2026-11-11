import {beforeEach, describe, expect, it, vi} from 'vitest';

const prismaMock = vi.hoisted(() => ({
  $transaction: vi.fn(),
  user: {findFirst: vi.fn()},
}));

vi.mock('../src/shared/database/prisma.js', () => ({prisma: prismaMock}));

const {authRepository} = await import('../src/modules/auth/auth.repository.js');
const {usersRepository} = await import('../src/modules/users/users.repository.js');

const userId = '2aabf02b-10ea-4e62-bef0-9bcb6123c652';

function createTransaction() {
  return {
    actionToken: {
      deleteMany: vi.fn().mockResolvedValue({count: 1}),
      findUnique: vi.fn().mockResolvedValue({
        id: 'token-id',
        userId,
        purpose: 'PASSWORD_RESET',
        expiresAt: new Date('2099-01-01T00:00:00Z'),
      }),
    },
    refreshToken: {deleteMany: vi.fn().mockResolvedValue({count: 2})},
    user: {update: vi.fn().mockResolvedValue({})},
  };
}

describe('access token revocation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('revokes tokens issued before a password reset, truncated to JWT second precision', async () => {
    const transaction = createTransaction();
    prismaMock.$transaction.mockImplementation(
      (callback: (client: typeof transaction) => unknown) => callback(transaction),
    );

    const resetUserId = await authRepository.resetPassword(
      'token-hash',
      'new-password-hash',
      new Date('2026-11-11T12:00:00.750Z'),
    );

    expect(resetUserId).toBe(userId);
    expect(transaction.user.update).toHaveBeenCalledWith({
      where: {id: userId},
      data: {
        passwordHash: 'new-password-hash',
        tokensValidAfter: new Date('2026-11-11T12:00:00.000Z'),
      },
    });
    expect(transaction.refreshToken.deleteMany).toHaveBeenCalledWith({where: {userId}});
  });

  it('only finds users whose tokens were not revoked after the token was issued', async () => {
    const tokenIssuedAt = new Date('2026-11-11T12:00:00Z');
    prismaMock.user.findFirst.mockResolvedValue(null);

    await expect(usersRepository.findPublicUserForToken(userId, tokenIssuedAt)).resolves.toBeNull();

    expect(prismaMock.user.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: userId,
          OR: [{tokensValidAfter: null}, {tokensValidAfter: {lte: tokenIssuedAt}}],
        },
      }),
    );
  });
});
