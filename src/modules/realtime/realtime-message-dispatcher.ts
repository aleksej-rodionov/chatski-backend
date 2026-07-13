import type {PublicUser} from '../auth/auth.types.js';
import {
  conversationsService,
  type ConversationsService,
} from '../conversations/conversations.service.js';
import {AppError} from '../../shared/errors/app-error.js';
import {
  RealtimeConnectionRegistry,
  type RealtimeConnection,
} from './realtime-connection-registry.js';
import {realtimeSendMessageSchema} from './realtime.schemas.js';

const INVALID_REALTIME_MESSAGE = new AppError(
  400,
  'INVALID_REALTIME_MESSAGE',
  'Invalid realtime message',
);
const INTERNAL_SERVER_ERROR = new AppError(
  500,
  'INTERNAL_SERVER_ERROR',
  'An unexpected error occurred',
);

export class RealtimeMessageDispatcher {
  constructor(
    private readonly registry: RealtimeConnectionRegistry,
    private readonly conversations: ConversationsService,
  ) {}

  async handle(
    user: PublicUser,
    connection: RealtimeConnection,
    rawMessage: string,
  ): Promise<void> {
    const parsed = this.parseMessage(rawMessage);
    if (!parsed.success) {
      this.sendError(connection, INVALID_REALTIME_MESSAGE);
      return;
    }

    try {
      const message = await this.conversations.sendMessage(user.id, parsed.data.conversationId, {
        content: parsed.data.content,
      });
      const conversation = await this.conversations.findConversation(
        user.id,
        message.conversationId,
      );

      this.registry.broadcastToUsers(
        conversation.participants.map(participant => participant.id),
        {
          type: 'message.created',
          message,
          requestId: parsed.data.requestId,
        },
      );
    } catch (error) {
      this.sendError(
        connection,
        error instanceof AppError ? error : INTERNAL_SERVER_ERROR,
        parsed.data.requestId,
      );
    }
  }

  private parseMessage(rawMessage: string) {
    try {
      return realtimeSendMessageSchema.safeParse(JSON.parse(rawMessage));
    } catch {
      return {success: false as const};
    }
  }

  private sendError(connection: RealtimeConnection, error: AppError, requestId?: string): void {
    connection.send(
      JSON.stringify({
        type: 'error',
        error: {code: error.code, message: error.message},
        requestId,
      }),
    );
  }
}

export const realtimeConnectionRegistry = new RealtimeConnectionRegistry();
export const realtimeMessageDispatcher = new RealtimeMessageDispatcher(
  realtimeConnectionRegistry,
  conversationsService,
);
