import {describe, expect, it, vi} from 'vitest';

import type {PublicUser} from '../src/modules/auth/auth.types.js';
import type {ConversationsService} from '../src/modules/conversations/conversations.service.js';
import type {
  PublicConversation,
  PublicMessage,
} from '../src/modules/conversations/conversations.types.js';
import {RealtimeConnectionRegistry} from '../src/modules/realtime/realtime-connection-registry.js';
import {RealtimeMessageDispatcher} from '../src/modules/realtime/realtime-message-dispatcher.js';
import {NotFoundError} from '../src/shared/errors/not-found-error.js';

const sender: PublicUser = {
  id: '2aabf02b-10ea-4e62-bef0-9bcb6123c652',
  email: 'sender@example.com',
  username: 'sender',
  emailVerified: true,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
};

const participant = {
  id: '45b87159-58fb-420c-87e1-8343f702c9dc',
  username: 'participant',
};

const conversation: PublicConversation = {
  id: '997ca88b-2494-477a-b767-ad8ecbc2e3c7',
  creatorId: sender.id,
  creator: {id: sender.id, username: sender.username},
  participants: [
    {
      id: sender.id,
      username: sender.username,
      joinedAt: new Date('2026-01-02T00:00:00Z'),
    },
    {...participant, joinedAt: new Date('2026-01-02T00:00:00Z')},
  ],
  createdAt: new Date('2026-01-02T00:00:00Z'),
  updatedAt: new Date('2026-01-02T00:00:00Z'),
};

const message: PublicMessage = {
  id: 'f847f4fa-38f6-44e0-b53a-e494109a2070',
  conversationId: conversation.id,
  senderId: sender.id,
  sender: {id: sender.id, username: sender.username},
  content: 'Hello over websocket',
  createdAt: new Date('2026-01-02T00:02:00Z'),
  updatedAt: new Date('2026-01-02T00:02:00Z'),
  deletedAt: null,
};

function createConnection() {
  return {
    readyState: 1,
    send: vi.fn(),
  };
}

function createConversationsService(): ConversationsService {
  return {
    createConversation: vi.fn(),
    addParticipants: vi.fn(),
    leaveConversation: vi.fn(),
    findMyConversations: vi.fn(),
    findConversation: vi.fn().mockResolvedValue(conversation),
    findMessages: vi.fn(),
    sendMessage: vi.fn().mockResolvedValue(message),
    deleteOwnMessage: vi.fn(),
  };
}

describe('RealtimeMessageDispatcher', () => {
  it('persists and broadcasts created messages to active conversation participants', async () => {
    const registry = new RealtimeConnectionRegistry();
    const conversations = createConversationsService();
    const dispatcher = new RealtimeMessageDispatcher(registry, conversations);
    const senderConnection = createConnection();
    const participantConnection = createConnection();
    const outsiderConnection = createConnection();
    registry.add(sender.id, senderConnection);
    registry.add(participant.id, participantConnection);
    registry.add('00000000-0000-4000-8000-000000000000', outsiderConnection);

    await dispatcher.handle(
      sender,
      senderConnection,
      JSON.stringify({
        type: 'message.send',
        conversationId: conversation.id,
        content: '  Hello over websocket  ',
        requestId: 'client-request-1',
      }),
    );

    expect(conversations.sendMessage).toHaveBeenCalledWith(sender.id, conversation.id, {
      content: 'Hello over websocket',
    });
    expect(conversations.findConversation).toHaveBeenCalledWith(sender.id, conversation.id);
    expect(senderConnection.send).toHaveBeenCalledWith(
      expect.stringContaining('"type":"message.created"'),
    );
    expect(participantConnection.send).toHaveBeenCalledWith(
      expect.stringContaining('"type":"message.created"'),
    );
    expect(outsiderConnection.send).not.toHaveBeenCalled();
  });

  it('sends an error for invalid realtime messages', async () => {
    const registry = new RealtimeConnectionRegistry();
    const conversations = createConversationsService();
    const dispatcher = new RealtimeMessageDispatcher(registry, conversations);
    const senderConnection = createConnection();

    await dispatcher.handle(sender, senderConnection, JSON.stringify({type: 'unknown'}));

    expect(senderConnection.send).toHaveBeenCalledWith(
      expect.stringContaining('"code":"INVALID_REALTIME_MESSAGE"'),
    );
    expect(conversations.sendMessage).not.toHaveBeenCalled();
  });

  it('sends an authorization error when the sender cannot access the conversation', async () => {
    const registry = new RealtimeConnectionRegistry();
    const conversations = createConversationsService();
    vi.mocked(conversations.sendMessage).mockRejectedValue(
      new NotFoundError('Conversation not found'),
    );
    const dispatcher = new RealtimeMessageDispatcher(registry, conversations);
    const senderConnection = createConnection();

    await dispatcher.handle(
      sender,
      senderConnection,
      JSON.stringify({type: 'message.send', conversationId: conversation.id, content: 'Hello'}),
    );

    expect(senderConnection.send).toHaveBeenCalledWith(
      expect.stringContaining('"code":"NOT_FOUND"'),
    );
  });
});
