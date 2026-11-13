import {beforeEach, describe, expect, it, vi} from 'vitest';

import type {ConversationsRepository} from '../src/modules/conversations/conversations.repository.js';
import {DefaultConversationsService} from '../src/modules/conversations/conversations.service.js';
import type {
  ConversationUser,
  PublicMessage,
  PublicConversation,
} from '../src/modules/conversations/conversations.types.js';
import type {RealtimeMessagePublisher} from '../src/modules/realtime/realtime-message-publisher.js';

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
  type: 'GROUP',
  unreadCount: 2,
  creator,
  participants: [
    {...creator, joinedAt: new Date('2026-01-02T00:00:00Z')},
    {...participant, joinedAt: new Date('2026-01-02T00:00:00Z')},
  ],
  createdAt: new Date('2026-01-02T00:00:00Z'),
  updatedAt: new Date('2026-01-02T00:00:00Z'),
};

const directConversation: PublicConversation = {
  ...conversation,
  id: '6ebbb0cd-2655-4b26-b5f2-25954efdaaf2',
  type: 'DIRECT',
};

const addedParticipant = {
  id: 'ac3e169d-b3f6-4533-a68d-c4d2457a4999',
  username: 'new_participant',
  joinedAt: new Date('2026-01-02T00:03:00Z'),
};
const concurrentlyAddedParticipant = {
  id: '3e8ae7fb-87bc-4eb3-98b0-53529eaafdf2',
  username: 'concurrent_participant',
  joinedAt: new Date('2026-01-02T00:03:01Z'),
};

const messages: PublicMessage[] = [
  {
    id: 'f847f4fa-38f6-44e0-b53a-e494109a2070',
    clientMessageId: '066fd745-b52c-4220-a496-7851cbdf5043',
    conversationId: conversation.id,
    senderId: creator.id,
    sender: creator,
    content: 'Newest message',
    createdAt: new Date('2026-01-02T00:02:00Z'),
    updatedAt: new Date('2026-01-02T00:02:00Z'),
    deletedAt: null,
  },
  {
    id: 'd1380c4f-b764-45de-a8f2-c9efe760cc68',
    clientMessageId: 'f1cfa55f-5711-4c5b-9559-0bfaae36eb46',
    conversationId: conversation.id,
    senderId: participant.id,
    sender: participant,
    content: 'Older message',
    createdAt: new Date('2026-01-02T00:01:00Z'),
    updatedAt: new Date('2026-01-02T00:01:00Z'),
    deletedAt: null,
  },
];

function createDependencies() {
  const repository: ConversationsRepository = {
    findExistingUserIds: vi
      .fn()
      .mockImplementation((userIds: string[]) =>
        Promise.resolve(userIds.filter(userId => [creator.id, participant.id].includes(userId))),
      ),
    createConversation: vi.fn().mockResolvedValue(conversation),
    createOrFindDirectConversation: vi
      .fn()
      .mockResolvedValue({conversation: directConversation, created: true}),
    addParticipants: vi.fn().mockResolvedValue({conversation, addedParticipants: []}),
    leaveConversation: vi.fn().mockResolvedValue(true),
    findConversationsByUserId: vi.fn().mockResolvedValue([conversation]),
    findConversationByIdForUser: vi.fn().mockResolvedValue(conversation),
    findParticipantConversationById: vi.fn().mockResolvedValue(conversation),
    markConversationRead: vi.fn().mockResolvedValue(true),
    findMessagesByConversationId: vi.fn().mockResolvedValue(messages),
    createMessage: vi.fn().mockResolvedValue({message: messages[0], created: true}),
    softDeleteOwnMessage: vi
      .fn()
      .mockResolvedValue({...messages[0], content: '', deletedAt: new Date()}),
  };
  const messagePublisher: RealtimeMessagePublisher = {
    publishMessageCreated: vi.fn(),
    publishMessageDeleted: vi.fn(),
    publishParticipantsAdded: vi.fn(),
    publishParticipantLeft: vi.fn(),
  };
  const service = new DefaultConversationsService(repository, messagePublisher);

  return {service, repository, messagePublisher};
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

  it('creates or returns an existing direct conversation with another user', async () => {
    const dependencies = createDependencies();

    const result = await dependencies.service.createDirectConversation(creator.id, {
      participantId: participant.id,
    });

    expect(dependencies.repository.findExistingUserIds).toHaveBeenCalledWith([participant.id]);
    expect(dependencies.repository.createOrFindDirectConversation).toHaveBeenCalledWith(
      creator.id,
      participant.id,
    );
    expect(result).toEqual({conversation: directConversation, created: true});
  });

  it('rejects direct conversations with self', async () => {
    const dependencies = createDependencies();

    await expect(
      dependencies.service.createDirectConversation(creator.id, {participantId: creator.id}),
    ).rejects.toMatchObject({statusCode: 400, code: 'DIRECT_CONVERSATION_WITH_SELF'});

    expect(dependencies.repository.findExistingUserIds).not.toHaveBeenCalled();
    expect(dependencies.repository.createOrFindDirectConversation).not.toHaveBeenCalled();
  });

  it('rejects direct conversations with self regardless of uuid casing', async () => {
    const dependencies = createDependencies();

    await expect(
      dependencies.service.createDirectConversation(creator.id, {
        participantId: creator.id.toUpperCase(),
      }),
    ).rejects.toMatchObject({statusCode: 400, code: 'DIRECT_CONVERSATION_WITH_SELF'});

    expect(dependencies.repository.findExistingUserIds).not.toHaveBeenCalled();
    expect(dependencies.repository.createOrFindDirectConversation).not.toHaveBeenCalled();
  });

  it('rejects direct conversations with missing users', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.repository.findExistingUserIds).mockResolvedValue([]);

    await expect(
      dependencies.service.createDirectConversation(creator.id, {participantId: participant.id}),
    ).rejects.toMatchObject({statusCode: 400, code: 'PARTICIPANT_NOT_FOUND'});

    expect(dependencies.repository.createOrFindDirectConversation).not.toHaveBeenCalled();
  });

  it('adds participants when the current user is already in the conversation', async () => {
    const dependencies = createDependencies();
    const updatedConversation = {
      ...conversation,
      participants: [...conversation.participants, addedParticipant],
    };
    vi.mocked(dependencies.repository.findExistingUserIds).mockResolvedValue([addedParticipant.id]);
    vi.mocked(dependencies.repository.addParticipants).mockResolvedValue({
      conversation: updatedConversation,
      addedParticipants: [addedParticipant],
    });

    const result = await dependencies.service.addParticipants(creator.id, conversation.id, {
      participantIds: [addedParticipant.id, addedParticipant.id],
    });

    expect(dependencies.repository.findParticipantConversationById).toHaveBeenCalledWith(
      conversation.id,
      creator.id,
    );
    expect(dependencies.repository.findExistingUserIds).toHaveBeenCalledWith([addedParticipant.id]);
    expect(dependencies.repository.addParticipants).toHaveBeenCalledWith(conversation.id, [
      addedParticipant.id,
    ]);
    expect(dependencies.messagePublisher.publishParticipantsAdded).toHaveBeenCalledWith(
      updatedConversation,
      [addedParticipant],
    );
    expect(result).toEqual(updatedConversation);
  });

  it('publishes only participants actually inserted by the current add participants call', async () => {
    const dependencies = createDependencies();
    const updatedConversation = {
      ...conversation,
      participants: [...conversation.participants, addedParticipant, concurrentlyAddedParticipant],
    };
    vi.mocked(dependencies.repository.findExistingUserIds).mockResolvedValue([addedParticipant.id]);
    vi.mocked(dependencies.repository.addParticipants).mockResolvedValue({
      conversation: updatedConversation,
      addedParticipants: [addedParticipant],
    });

    await dependencies.service.addParticipants(creator.id, conversation.id, {
      participantIds: [addedParticipant.id],
    });

    expect(dependencies.messagePublisher.publishParticipantsAdded).toHaveBeenCalledWith(
      updatedConversation,
      [addedParticipant],
    );
  });

  it('publishes added participants when requested uuid casing differs from stored casing', async () => {
    const dependencies = createDependencies();
    const updatedConversation = {
      ...conversation,
      participants: [...conversation.participants, addedParticipant],
    };
    vi.mocked(dependencies.repository.findExistingUserIds).mockResolvedValue([addedParticipant.id]);
    vi.mocked(dependencies.repository.addParticipants).mockResolvedValue({
      conversation: updatedConversation,
      addedParticipants: [addedParticipant],
    });

    await dependencies.service.addParticipants(creator.id, conversation.id, {
      participantIds: [addedParticipant.id.toUpperCase()],
    });

    expect(dependencies.messagePublisher.publishParticipantsAdded).toHaveBeenCalledWith(
      updatedConversation,
      [addedParticipant],
    );
  });

  it('does not publish participant.added when the insert was skipped by a concurrent request', async () => {
    const dependencies = createDependencies();
    const updatedConversation = {
      ...conversation,
      participants: [...conversation.participants, addedParticipant],
    };
    vi.mocked(dependencies.repository.findExistingUserIds).mockResolvedValue([addedParticipant.id]);
    vi.mocked(dependencies.repository.addParticipants).mockResolvedValue({
      conversation: updatedConversation,
      addedParticipants: [],
    });

    const result = await dependencies.service.addParticipants(creator.id, conversation.id, {
      participantIds: [addedParticipant.id],
    });

    expect(dependencies.messagePublisher.publishParticipantsAdded).not.toHaveBeenCalled();
    expect(result).toEqual(updatedConversation);
  });

  it('rejects adding participants to direct conversations', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.repository.findParticipantConversationById).mockResolvedValue(
      directConversation,
    );

    await expect(
      dependencies.service.addParticipants(creator.id, directConversation.id, {
        participantIds: [participant.id],
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'DIRECT_CONVERSATION_PARTICIPANTS_LOCKED',
    });

    expect(dependencies.repository.findExistingUserIds).not.toHaveBeenCalled();
    expect(dependencies.repository.addParticipants).not.toHaveBeenCalled();
  });

  it('rejects adding participants to conversations the current user cannot access', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.repository.findParticipantConversationById).mockResolvedValue(null);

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
    const remainingParticipantsConversation = {
      ...conversation,
      participants: [conversation.participants[1]],
    };

    await dependencies.service.leaveConversation(creator.id, conversation.id);

    expect(dependencies.repository.findParticipantConversationById).toHaveBeenCalledWith(
      conversation.id,
      creator.id,
    );
    expect(dependencies.repository.leaveConversation).toHaveBeenCalledWith(
      conversation.id,
      creator.id,
    );
    expect(dependencies.messagePublisher.publishParticipantLeft).toHaveBeenCalledWith(
      remainingParticipantsConversation,
      conversation.participants[0],
    );
  });

  it('rejects leaving conversations the current user cannot access', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.repository.findParticipantConversationById).mockResolvedValue(null);

    await expect(
      dependencies.service.leaveConversation(creator.id, conversation.id),
    ).rejects.toMatchObject({statusCode: 404, code: 'NOT_FOUND'});

    expect(dependencies.repository.leaveConversation).not.toHaveBeenCalled();
  });

  it('rejects leaving direct conversations', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.repository.findParticipantConversationById).mockResolvedValue(
      directConversation,
    );

    await expect(
      dependencies.service.leaveConversation(creator.id, directConversation.id),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'DIRECT_CONVERSATION_PARTICIPANTS_LOCKED',
    });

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

  it('marks a conversation as read after checking membership', async () => {
    const dependencies = createDependencies();
    await dependencies.service.markConversationRead(creator.id, conversation.id);

    expect(dependencies.repository.findParticipantConversationById).toHaveBeenCalledWith(
      conversation.id,
      creator.id,
    );
    expect(dependencies.repository.markConversationRead).toHaveBeenCalledWith(
      conversation.id,
      creator.id,
    );
  });

  it('rejects marking read for conversations the current user cannot access', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.repository.findParticipantConversationById).mockResolvedValue(null);

    await expect(
      dependencies.service.markConversationRead(creator.id, conversation.id),
    ).rejects.toMatchObject({statusCode: 404, code: 'NOT_FOUND'});

    expect(dependencies.repository.markConversationRead).not.toHaveBeenCalled();
  });

  it('returns a page of messages only after checking conversation membership', async () => {
    const dependencies = createDependencies();
    const extraMessage: PublicMessage = {
      ...messages[1],
      id: '8276367c-fadd-4a5f-86b5-dc762e176862',
      content: 'Extra message',
    };
    vi.mocked(dependencies.repository.findMessagesByConversationId).mockResolvedValue([
      ...messages,
      extraMessage,
    ]);

    const result = await dependencies.service.findMessages(creator.id, conversation.id, {
      limit: 2,
    });

    expect(dependencies.repository.findParticipantConversationById).toHaveBeenCalledWith(
      conversation.id,
      creator.id,
    );
    expect(dependencies.repository.findMessagesByConversationId).toHaveBeenCalledWith(
      conversation.id,
      {limit: 3},
    );
    expect(result.messages).toHaveLength(2);
    expect(result.messages[0]?.sender).not.toHaveProperty('email');
    expect(result.nextCursor).toEqual({
      beforeCreatedAt: messages[1]?.createdAt,
      beforeId: messages[1]?.id,
    });
  });

  it('uses the provided cursor when reading older messages', async () => {
    const dependencies = createDependencies();
    const beforeCreatedAt = new Date('2026-01-02T00:01:00Z');
    const beforeId = 'd1380c4f-b764-45de-a8f2-c9efe760cc68';

    await dependencies.service.findMessages(creator.id, conversation.id, {
      limit: 50,
      beforeCreatedAt,
      beforeId,
    });

    expect(dependencies.repository.findMessagesByConversationId).toHaveBeenCalledWith(
      conversation.id,
      {limit: 51, cursor: {beforeCreatedAt, beforeId}},
    );
  });

  it('returns no next cursor on the last messages page', async () => {
    const dependencies = createDependencies();

    const result = await dependencies.service.findMessages(creator.id, conversation.id, {
      limit: 50,
    });

    expect(result).toEqual({messages, nextCursor: null});
  });

  it('rejects message history for conversations the current user cannot access', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.repository.findParticipantConversationById).mockResolvedValue(null);

    await expect(
      dependencies.service.findMessages(creator.id, conversation.id, {limit: 50}),
    ).rejects.toMatchObject({statusCode: 404, code: 'NOT_FOUND'});

    expect(dependencies.repository.findMessagesByConversationId).not.toHaveBeenCalled();
  });

  it('sends a message after checking conversation membership', async () => {
    const dependencies = createDependencies();

    const result = await dependencies.service.sendMessage(creator.id, conversation.id, {
      clientMessageId: messages[0].clientMessageId,
      content: 'Hello from sender',
    });

    expect(dependencies.repository.findParticipantConversationById).toHaveBeenCalledWith(
      conversation.id,
      creator.id,
    );
    expect(dependencies.repository.createMessage).toHaveBeenCalledWith(
      conversation.id,
      creator.id,
      messages[0].clientMessageId,
      'Hello from sender',
    );
    expect(dependencies.messagePublisher.publishMessageCreated).toHaveBeenCalledWith(
      conversation,
      messages[0],
      undefined,
    );
    expect(result).toEqual({message: messages[0], created: true});
    expect(result.message.sender).not.toHaveProperty('email');
  });

  it('passes realtime request ids when publishing created messages', async () => {
    const dependencies = createDependencies();

    await dependencies.service.sendMessage(
      creator.id,
      conversation.id,
      {clientMessageId: messages[0].clientMessageId, content: 'Hello from sender'},
      {requestId: 'client-request-1'},
    );

    expect(dependencies.messagePublisher.publishMessageCreated).toHaveBeenCalledWith(
      conversation,
      messages[0],
      'client-request-1',
    );
  });

  it('returns an existing message without publishing it again', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.repository.createMessage).mockResolvedValue({
      message: messages[0],
      created: false,
    });

    const result = await dependencies.service.sendMessage(creator.id, conversation.id, {
      clientMessageId: messages[0].clientMessageId,
      content: 'Retried content is ignored',
    });

    expect(result).toEqual({message: messages[0], created: false});
    expect(dependencies.messagePublisher.publishMessageCreated).not.toHaveBeenCalled();
  });

  it('rejects reusing a client message id in another conversation', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.repository.createMessage).mockResolvedValue({
      message: messages[0],
      created: false,
    });

    await expect(
      dependencies.service.sendMessage(creator.id, directConversation.id, {
        clientMessageId: messages[0].clientMessageId,
        content: 'Wrong conversation',
      }),
    ).rejects.toMatchObject({statusCode: 409, code: 'CLIENT_MESSAGE_ID_CONFLICT'});

    expect(dependencies.messagePublisher.publishMessageCreated).not.toHaveBeenCalled();
  });

  it('rejects sending messages to conversations the current user cannot access', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.repository.findParticipantConversationById).mockResolvedValue(null);

    await expect(
      dependencies.service.sendMessage(creator.id, conversation.id, {
        clientMessageId: messages[0].clientMessageId,
        content: 'Hello from sender',
      }),
    ).rejects.toMatchObject({statusCode: 404, code: 'NOT_FOUND'});

    expect(dependencies.repository.createMessage).not.toHaveBeenCalled();
    expect(dependencies.messagePublisher.publishMessageCreated).not.toHaveBeenCalled();
  });

  it('soft deletes the current user message after checking conversation membership', async () => {
    const dependencies = createDependencies();
    const deletedMessage = {...messages[0], content: '', deletedAt: new Date()};
    vi.mocked(dependencies.repository.softDeleteOwnMessage).mockResolvedValue(deletedMessage);

    await dependencies.service.deleteOwnMessage(creator.id, conversation.id, messages[0].id);

    expect(dependencies.repository.findParticipantConversationById).toHaveBeenCalledWith(
      conversation.id,
      creator.id,
    );
    expect(dependencies.repository.softDeleteOwnMessage).toHaveBeenCalledWith(
      conversation.id,
      messages[0].id,
      creator.id,
    );
    expect(dependencies.messagePublisher.publishMessageDeleted).toHaveBeenCalledWith(
      conversation,
      deletedMessage,
    );
  });

  it('rejects deleting messages in conversations the current user cannot access', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.repository.findParticipantConversationById).mockResolvedValue(null);

    await expect(
      dependencies.service.deleteOwnMessage(creator.id, conversation.id, messages[0].id),
    ).rejects.toMatchObject({statusCode: 404, code: 'NOT_FOUND'});

    expect(dependencies.repository.softDeleteOwnMessage).not.toHaveBeenCalled();
  });

  it('rejects deleting missing or non-owned messages', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.repository.softDeleteOwnMessage).mockResolvedValue(null);

    await expect(
      dependencies.service.deleteOwnMessage(creator.id, conversation.id, messages[1].id),
    ).rejects.toMatchObject({statusCode: 404, code: 'NOT_FOUND'});
  });
});
