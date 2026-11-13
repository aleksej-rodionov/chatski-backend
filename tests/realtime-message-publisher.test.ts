import {describe, expect, it, vi} from 'vitest';

import type {
  ConversationParticipant,
  PublicConversation,
  PublicMessage,
} from '../src/modules/conversations/conversations.types.js';
import {RealtimeConnectionRegistry} from '../src/modules/realtime/realtime-connection-registry.js';
import {RegistryRealtimeMessagePublisher} from '../src/modules/realtime/realtime-message-publisher.js';

const sender = {
  id: '2aabf02b-10ea-4e62-bef0-9bcb6123c652',
  username: 'sender',
};
const participant: ConversationParticipant = {
  id: '45b87159-58fb-420c-87e1-8343f702c9dc',
  username: 'participant',
  joinedAt: new Date('2026-01-02T00:00:00Z'),
};

const conversation: PublicConversation = {
  id: '997ca88b-2494-477a-b767-ad8ecbc2e3c7',
  creatorId: sender.id,
  type: 'GROUP',
  unreadCount: 0,
  creator: sender,
  participants: [{...sender, joinedAt: new Date('2026-01-02T00:00:00Z')}, participant],
  createdAt: new Date('2026-01-02T00:00:00Z'),
  updatedAt: new Date('2026-01-02T00:00:00Z'),
};

const message: PublicMessage = {
  id: 'f847f4fa-38f6-44e0-b53a-e494109a2070',
  clientMessageId: '066fd745-b52c-4220-a496-7851cbdf5043',
  conversationId: conversation.id,
  senderId: sender.id,
  sender,
  content: '',
  createdAt: new Date('2026-01-02T00:02:00Z'),
  updatedAt: new Date('2026-01-02T00:02:00Z'),
  deletedAt: new Date('2026-01-02T00:03:00Z'),
};

function createConnection() {
  return {
    readyState: 1,
    send: vi.fn(),
    close: vi.fn(),
  };
}

describe('RegistryRealtimeMessagePublisher', () => {
  it('broadcasts message.deleted only to conversation participants', () => {
    const registry = new RealtimeConnectionRegistry();
    const publisher = new RegistryRealtimeMessagePublisher(registry);
    const senderConnection = createConnection();
    const participantConnection = createConnection();
    const outsiderConnection = createConnection();
    registry.add(sender.id, senderConnection);
    registry.add(participant.id, participantConnection);
    registry.add('00000000-0000-4000-8000-000000000000', outsiderConnection);

    publisher.publishMessageDeleted(conversation, message);

    expect(senderConnection.send).toHaveBeenCalledWith(
      expect.stringContaining('"type":"message.deleted"'),
    );
    expect(participantConnection.send).toHaveBeenCalledWith(
      expect.stringContaining('"type":"message.deleted"'),
    );
    expect(outsiderConnection.send).not.toHaveBeenCalled();
  });

  it('broadcasts participant events only to conversation participants', () => {
    const registry = new RealtimeConnectionRegistry();
    const publisher = new RegistryRealtimeMessagePublisher(registry);
    const senderConnection = createConnection();
    const participantConnection = createConnection();
    const outsiderConnection = createConnection();
    registry.add(sender.id, senderConnection);
    registry.add(participant.id, participantConnection);
    registry.add('00000000-0000-4000-8000-000000000000', outsiderConnection);

    publisher.publishParticipantsAdded(conversation, [participant]);
    publisher.publishParticipantLeft(conversation, participant);

    expect(senderConnection.send).toHaveBeenCalledWith(
      expect.stringContaining('"type":"participant.added"'),
    );
    expect(senderConnection.send).toHaveBeenCalledWith(
      expect.stringContaining(`"conversationId":"${conversation.id}"`),
    );
    expect(senderConnection.send).not.toHaveBeenCalledWith(
      expect.stringContaining('"unreadCount"'),
    );
    expect(senderConnection.send).toHaveBeenCalledWith(
      expect.stringContaining('"type":"participant.left"'),
    );
    expect(participantConnection.send).toHaveBeenCalledTimes(2);
    expect(outsiderConnection.send).not.toHaveBeenCalled();
  });

  it('broadcasts participant.left to remaining participants and the leaver', () => {
    const registry = new RealtimeConnectionRegistry();
    const publisher = new RegistryRealtimeMessagePublisher(registry);
    const senderConnection = createConnection();
    const participantConnection = createConnection();
    const outsiderConnection = createConnection();
    registry.add(sender.id, senderConnection);
    registry.add(participant.id, participantConnection);
    registry.add('00000000-0000-4000-8000-000000000000', outsiderConnection);
    const conversationAfterLeave: PublicConversation = {
      ...conversation,
      participants: [{...sender, joinedAt: new Date('2026-01-02T00:00:00Z')}],
    };

    publisher.publishParticipantLeft(conversationAfterLeave, participant);

    expect(senderConnection.send).toHaveBeenCalledWith(
      expect.stringContaining('"type":"participant.left"'),
    );
    expect(participantConnection.send).toHaveBeenCalledWith(
      expect.stringContaining('"type":"participant.left"'),
    );
    expect(outsiderConnection.send).not.toHaveBeenCalled();
  });
});
