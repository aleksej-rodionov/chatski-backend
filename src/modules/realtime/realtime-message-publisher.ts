import type {PublicConversation, PublicMessage} from '../conversations/conversations.types.js';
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
}

export const realtimeMessagePublisher = new RegistryRealtimeMessagePublisher(
  realtimeConnectionRegistry,
);
