import type {
  ConversationParticipant,
  PublicConversation,
  PublicMessage,
} from '../conversations/conversations.types.js';
import {
  realtimeConnectionRegistry,
  type RealtimeConnectionRegistry,
} from './realtime-connection-registry.js';

export interface RealtimeMessagePublisher {
  publishMessageCreated(
    conversation: PublicConversation,
    message: PublicMessage,
    requestId?: string,
  ): void;
  publishMessageDeleted(conversation: PublicConversation, message: PublicMessage): void;
  publishParticipantsAdded(
    conversation: PublicConversation,
    participants: ConversationParticipant[],
  ): void;
  publishParticipantLeft(
    conversation: PublicConversation,
    participant: ConversationParticipant,
  ): void;
}

export class RegistryRealtimeMessagePublisher implements RealtimeMessagePublisher {
  constructor(private readonly registry: RealtimeConnectionRegistry) {}

  publishMessageCreated(
    conversation: PublicConversation,
    message: PublicMessage,
    requestId?: string,
  ): void {
    this.registry.broadcastToUsers(
      conversation.participants.map(participant => participant.id),
      {
        type: 'message.created',
        message,
        requestId,
      },
    );
  }

  publishMessageDeleted(conversation: PublicConversation, message: PublicMessage): void {
    this.registry.broadcastToUsers(
      conversation.participants.map(participant => participant.id),
      {
        type: 'message.deleted',
        message,
      },
    );
  }

  publishParticipantsAdded(
    conversation: PublicConversation,
    participants: ConversationParticipant[],
  ): void {
    this.registry.broadcastToUsers(
      conversation.participants.map(participant => participant.id),
      {
        type: 'participant.added',
        conversationId: conversation.id,
        participants,
      },
    );
  }

  publishParticipantLeft(
    conversation: PublicConversation,
    participant: ConversationParticipant,
  ): void {
    const recipientIds = new Set([
      ...conversation.participants.map(member => member.id),
      participant.id,
    ]);

    this.registry.broadcastToUsers([...recipientIds], {
      type: 'participant.left',
      conversationId: conversation.id,
      participant,
    });
  }
}

export const realtimeMessagePublisher = new RegistryRealtimeMessagePublisher(
  realtimeConnectionRegistry,
);
