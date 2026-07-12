import {beforeEach, describe, expect, it, vi} from 'vitest';

import type {ConversationsRepository} from '../src/modules/conversations/conversations.repository.js';
import {DefaultConversationsService} from '../src/modules/conversations/conversations.service.js';
import type {
  ConversationUser,
  PublicConversation,
} from '../src/modules/conversations/conversations.types.js';

const creator: ConversationUser = {
  id: '2aabf02b-10ea-4e62-bef0-9bcb6123c652',
  username: 'creator',
};

const participant: ConversationUser = {
  id: '45b87159-58fb-420c-87e1-8343f702c9dc',
  username: 'participant',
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
    findExistingUserIds: vi
      .fn()
      .mockImplementation((userIds: string[]) =>
        Promise.resolve(userIds.filter(userId => [creator.id, participant.id].includes(userId))),
      ),
    createConversation: vi.fn().mockResolvedValue(conversation),
    addParticipants: vi.fn().mockResolvedValue(conversation),
    leaveConversation: vi.fn().mockResolvedValue(true),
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
    expect(result.creator).not.toHaveProperty('email');
    expect(result.participants[0]).not.toHaveProperty('email');
  });

  it('rejects conversations with missing participants', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.repository.findExistingUserIds).mockResolvedValue([creator.id]);

    await expect(
      dependencies.service.createConversation(creator.id, {participantIds: [participant.id]}),
    ).rejects.toMatchObject({statusCode: 400, code: 'PARTICIPANT_NOT_FOUND'});

    expect(dependencies.repository.createConversation).not.toHaveBeenCalled();
  });

  it('adds participants when the current user is already in the conversation', async () => {
    const dependencies = createDependencies();

    const result = await dependencies.service.addParticipants(creator.id, conversation.id, {
      participantIds: [participant.id, participant.id],
    });

    expect(dependencies.repository.findConversationByIdForUser).toHaveBeenCalledWith(
      conversation.id,
      creator.id,
    );
    expect(dependencies.repository.findExistingUserIds).toHaveBeenCalledWith([participant.id]);
    expect(dependencies.repository.addParticipants).toHaveBeenCalledWith(conversation.id, [
      participant.id,
    ]);
    expect(result).toEqual(conversation);
  });

  it('rejects adding participants to conversations the current user cannot access', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.repository.findConversationByIdForUser).mockResolvedValue(null);

    await expect(
      dependencies.service.addParticipants(creator.id, conversation.id, {
        participantIds: [participant.id],
      }),
    ).rejects.toMatchObject({statusCode: 404, code: 'NOT_FOUND'});

    expect(dependencies.repository.findExistingUserIds).not.toHaveBeenCalled();
    expect(dependencies.repository.addParticipants).not.toHaveBeenCalled();
  });

  it('rejects adding missing users to a conversation', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.repository.findExistingUserIds).mockResolvedValue([]);

    await expect(
      dependencies.service.addParticipants(creator.id, conversation.id, {
        participantIds: [participant.id],
      }),
    ).rejects.toMatchObject({statusCode: 400, code: 'PARTICIPANT_NOT_FOUND'});

    expect(dependencies.repository.addParticipants).not.toHaveBeenCalled();
  });

  it('lets the current user leave a conversation they participate in', async () => {
    const dependencies = createDependencies();

    await dependencies.service.leaveConversation(creator.id, conversation.id);

    expect(dependencies.repository.findConversationByIdForUser).toHaveBeenCalledWith(
      conversation.id,
      creator.id,
    );
    expect(dependencies.repository.leaveConversation).toHaveBeenCalledWith(
      conversation.id,
      creator.id,
    );
  });

  it('rejects leaving conversations the current user cannot access', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.repository.findConversationByIdForUser).mockResolvedValue(null);

    await expect(
      dependencies.service.leaveConversation(creator.id, conversation.id),
    ).rejects.toMatchObject({statusCode: 404, code: 'NOT_FOUND'});

    expect(dependencies.repository.leaveConversation).not.toHaveBeenCalled();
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
