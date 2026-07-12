import {beforeEach, describe, expect, it, vi} from 'vitest';

import type {PublicUser} from '../src/modules/auth/auth.types.js';
import type {ConversationsRepository} from '../src/modules/conversations/conversations.repository.js';
import {DefaultConversationsService} from '../src/modules/conversations/conversations.service.js';
import type {PublicConversation} from '../src/modules/conversations/conversations.types.js';

const creator: PublicUser = {
  id: '2aabf02b-10ea-4e62-bef0-9bcb6123c652',
  email: 'creator@example.com',
  username: 'creator',
  emailVerified: true,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
};

const participant: PublicUser = {
  id: '45b87159-58fb-420c-87e1-8343f702c9dc',
  email: 'participant@example.com',
  username: 'participant',
  emailVerified: true,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
};

const conversation: PublicConversation = {
  id: '997ca88b-2494-477a-b767-ad8ecbc2e3c7',
  creatorId: creator.id,
  creator,
  participants: [
    {...creator, joinedAt: new Date('2026-01-02T00:00:00Z')},
    {...participant, joinedAt: new Date('2026-01-02T00:00:00Z')},
  ],
  createdAt: new Date('2026-01-02T00:00:00Z'),
  updatedAt: new Date('2026-01-02T00:00:00Z'),
};

function createDependencies() {
  const repository: ConversationsRepository = {
    findExistingUserIds: vi.fn().mockResolvedValue([creator.id, participant.id]),
    createConversation: vi.fn().mockResolvedValue(conversation),
    findConversationsByUserId: vi.fn().mockResolvedValue([conversation]),
    findConversationByIdForUser: vi.fn().mockResolvedValue(conversation),
  };
  const service = new DefaultConversationsService(repository);

  return {service, repository};
}

describe('ConversationsService', () => {
  beforeEach(() => vi.clearAllMocks());

  it('creates a conversation and automatically adds the creator as a participant', async () => {
    const dependencies = createDependencies();

    const result = await dependencies.service.createConversation(creator.id, {
      participantIds: [participant.id, creator.id, participant.id],
    });

    expect(dependencies.repository.findExistingUserIds).toHaveBeenCalledWith([
      creator.id,
      participant.id,
    ]);
    expect(dependencies.repository.createConversation).toHaveBeenCalledWith(creator.id, [
      creator.id,
      participant.id,
    ]);
    expect(result).toEqual(conversation);
  });

  it('rejects conversations with missing participants', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.repository.findExistingUserIds).mockResolvedValue([creator.id]);

    await expect(
      dependencies.service.createConversation(creator.id, {participantIds: [participant.id]}),
    ).rejects.toMatchObject({statusCode: 400, code: 'PARTICIPANT_NOT_FOUND'});

    expect(dependencies.repository.createConversation).not.toHaveBeenCalled();
  });

  it('lists conversations for the current user', async () => {
    const dependencies = createDependencies();

    await expect(dependencies.service.findMyConversations(creator.id)).resolves.toEqual([
      conversation,
    ]);
    expect(dependencies.repository.findConversationsByUserId).toHaveBeenCalledWith(creator.id);
  });

  it('returns a conversation only when the current user participates in it', async () => {
    const dependencies = createDependencies();

    await expect(
      dependencies.service.findConversation(creator.id, conversation.id),
    ).resolves.toEqual(conversation);
    expect(dependencies.repository.findConversationByIdForUser).toHaveBeenCalledWith(
      conversation.id,
      creator.id,
    );
  });

  it('returns 404 when the conversation is missing or belongs to another user', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.repository.findConversationByIdForUser).mockResolvedValue(null);

    await expect(
      dependencies.service.findConversation(creator.id, conversation.id),
    ).rejects.toMatchObject({statusCode: 404, code: 'NOT_FOUND'});
  });
});
