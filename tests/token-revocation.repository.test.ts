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

  it('bumps the token version on password reset', async () => {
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
      data: {passwordHash: 'new-password-hash', tokenVersion: {increment: 1}},
    });
    expect(transaction.refreshToken.deleteMany).toHaveBeenCalledWith({where: {userId}});
  });

  it('only finds users whose current token version matches the token', async () => {
    prismaMock.user.findFirst.mockResolvedValue(null);

    await expect(usersRepository.findPublicUserForToken(userId, 1)).resolves.toBeNull();

    expect(prismaMock.user.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({where: {id: userId, tokenVersion: 1}}),
    );
  });

  describe('refresh rotation', () => {
    function createRotationTransaction(tokenVersion: number, userTokenVersion: number) {
      return {
        refreshToken: {
          create: vi.fn().mockResolvedValue({}),
          deleteMany: vi.fn().mockResolvedValue({count: 1}),
          findUnique: vi.fn().mockResolvedValue({
            id: 'refresh-id',
            userId,
            tokenVersion,
            expiresAt: new Date('2099-01-01T00:00:00Z'),
            user: {id: userId, emailVerified: true, tokenVersion: userTokenVersion},
          }),
        },
      };
    }

    const replacement = {
      tokenHash: 'replacement-hash',
      expiresAt: new Date('2099-02-01T00:00:00Z'),
    };

    it('carries the token version into the replacement token', async () => {
      const transaction = createRotationTransaction(2, 2);
      prismaMock.$transaction.mockImplementation(
        (callback: (client: typeof transaction) => unknown) => callback(transaction),
      );

      await expect(
        authRepository.rotateRefreshToken('current-hash', replacement, new Date()),
      ).resolves.toMatchObject({id: userId, tokenVersion: 2});
      expect(transaction.refreshToken.create).toHaveBeenCalledWith({
        data: {...replacement, tokenVersion: 2, userId},
      });
    });

    it('rejects a refresh token issued before the last password reset', async () => {
      const transaction = createRotationTransaction(1, 2);
      prismaMock.$transaction.mockImplementation(
        (callback: (client: typeof transaction) => unknown) => callback(transaction),
      );

      await expect(
        authRepository.rotateRefreshToken('current-hash', replacement, new Date()),
      ).resolves.toBeNull();
      expect(transaction.refreshToken.deleteMany).not.toHaveBeenCalled();
      expect(transaction.refreshToken.create).not.toHaveBeenCalled();
    });
  });
});
