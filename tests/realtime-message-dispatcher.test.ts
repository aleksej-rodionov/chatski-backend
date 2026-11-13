import {describe, expect, it, vi} from 'vitest';

import type {PublicUser} from '../src/modules/auth/auth.types.js';
import type {ConversationsService} from '../src/modules/conversations/conversations.service.js';
import type {PublicMessage} from '../src/modules/conversations/conversations.types.js';
import {RealtimeMessageDispatcher} from '../src/modules/realtime/realtime-message-dispatcher.js';
import {NotFoundError} from '../src/shared/errors/not-found-error.js';
import {createRateLimitCounter} from '../src/shared/http/rate-limit.js';

const sender: PublicUser = {
  id: '2aabf02b-10ea-4e62-bef0-9bcb6123c652',
  email: 'sender@example.com',
  username: 'sender',
  emailVerified: true,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
};

const conversationId = '997ca88b-2494-477a-b767-ad8ecbc2e3c7';

const message: PublicMessage = {
  id: 'f847f4fa-38f6-44e0-b53a-e494109a2070',
  clientMessageId: '066fd745-b52c-4220-a496-7851cbdf5043',
  conversationId,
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
    createDirectConversation: vi.fn(),
    addParticipants: vi.fn(),
    leaveConversation: vi.fn(),
    findMyConversations: vi.fn(),
    findConversation: vi.fn(),
    markConversationRead: vi.fn(),
    findMessages: vi.fn(),
    sendMessage: vi.fn().mockResolvedValue({message, created: true}),
    deleteOwnMessage: vi.fn(),
  };
}

describe('RealtimeMessageDispatcher', () => {
  it('persists messages through the shared conversation service', async () => {
    const conversations = createConversationsService();
    const dispatcher = new RealtimeMessageDispatcher(conversations);
    const senderConnection = createConnection();

    await dispatcher.handle(
      sender,
      senderConnection,
      JSON.stringify({
        type: 'message.send',
        conversationId,
        clientMessageId: message.clientMessageId,
        content: '  Hello over websocket  ',
        requestId: 'client-request-1',
      }),
    );

    expect(conversations.sendMessage).toHaveBeenCalledWith(
      sender.id,
      conversationId,
      {
        clientMessageId: message.clientMessageId,
        content: 'Hello over websocket',
      },
      {
        requestId: 'client-request-1',
      },
    );
    expect(conversations.findConversation).not.toHaveBeenCalled();
    expect(senderConnection.send).not.toHaveBeenCalled();
  });

  it('sends an error for invalid realtime messages', async () => {
    const conversations = createConversationsService();
    const dispatcher = new RealtimeMessageDispatcher(conversations);
    const senderConnection = createConnection();

    await dispatcher.handle(sender, senderConnection, JSON.stringify({type: 'unknown'}));

    expect(senderConnection.send).toHaveBeenCalledWith(
      expect.stringContaining('"code":"INVALID_REALTIME_MESSAGE"'),
    );
    expect(conversations.sendMessage).not.toHaveBeenCalled();
  });

  it('acknowledges a deduplicated message without creating another event', async () => {
    const conversations = createConversationsService();
    vi.mocked(conversations.sendMessage).mockResolvedValue({message, created: false});
    const dispatcher = new RealtimeMessageDispatcher(conversations);
    const senderConnection = createConnection();

    await dispatcher.handle(
      sender,
      senderConnection,
      JSON.stringify({
        type: 'message.send',
        conversationId,
        clientMessageId: message.clientMessageId,
        content: message.content,
        requestId: 'retry-1',
      }),
    );

    expect(senderConnection.send).toHaveBeenCalledWith(
      expect.stringContaining('"type":"message.ack"'),
    );
    expect(senderConnection.send).toHaveBeenCalledWith(
      expect.stringContaining('"deduplicated":true'),
    );
  });

  it('sends an authorization error when the sender cannot access the conversation', async () => {
    const conversations = createConversationsService();
    vi.mocked(conversations.sendMessage).mockRejectedValue(
      new NotFoundError('Conversation not found'),
    );
    const dispatcher = new RealtimeMessageDispatcher(conversations);
    const senderConnection = createConnection();

    await dispatcher.handle(
      sender,
      senderConnection,
      JSON.stringify({
        type: 'message.send',
        conversationId,
        clientMessageId: message.clientMessageId,
        content: 'Hello',
      }),
    );

    expect(senderConnection.send).toHaveBeenCalledWith(
      expect.stringContaining('"code":"NOT_FOUND"'),
    );
  });

  it('rejects messages above the per-user rate limit without persisting them', async () => {
    const conversations = createConversationsService();
    const dispatcher = new RealtimeMessageDispatcher(
      conversations,
      createRateLimitCounter({windowMs: 60_000, maxRequests: 1}),
    );
    const connection = createConnection();
    const rawMessage = (requestId: string) =>
      JSON.stringify({
        type: 'message.send',
        conversationId,
        clientMessageId: message.clientMessageId,
        content: 'Hello over websocket',
        requestId,
      });

    await dispatcher.handle(sender, connection, rawMessage('request-1'));
    await dispatcher.handle(sender, connection, rawMessage('request-2'));

    expect(conversations.sendMessage).toHaveBeenCalledOnce();
    expect(JSON.parse(connection.send.mock.lastCall?.[0] as string)).toEqual({
      type: 'error',
      error: {code: 'RATE_LIMIT_EXCEEDED', message: 'Too many requests, please try again later'},
      requestId: 'request-2',
    });
  });
});
