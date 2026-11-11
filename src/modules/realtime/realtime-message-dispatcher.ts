import type {PublicUser} from '../auth/auth.types.js';
import {
  conversationsService,
  type ConversationsService,
} from '../conversations/conversations.service.js';
import {AppError} from '../../shared/errors/app-error.js';
import {
  messageRateLimitCounter,
  TOO_MANY_REQUESTS,
  userRateLimitKey,
  type RateLimitCounter,
} from '../../shared/http/rate-limit.js';
import type {RealtimeConnection} from './realtime-connection-registry.js';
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
    private readonly conversations: ConversationsService,
    private readonly messageRateLimit: RateLimitCounter = messageRateLimitCounter,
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

    if (!this.messageRateLimit.consume(userRateLimitKey(user.id)).allowed) {
      this.sendError(connection, TOO_MANY_REQUESTS, parsed.data.requestId);
      return;
    }

    try {
      const options = parsed.data.requestId ? {requestId: parsed.data.requestId} : undefined;
      const result = await this.conversations.sendMessage(
        user.id,
        parsed.data.conversationId,
        {
          clientMessageId: parsed.data.clientMessageId,
          content: parsed.data.content,
        },
        options,
      );

      if (!result.created) {
        connection.send(
          JSON.stringify({
            type: 'message.ack',
            message: result.message,
            requestId: parsed.data.requestId,
            deduplicated: true,
          }),
        );
      }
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

export const realtimeMessageDispatcher = new RealtimeMessageDispatcher(conversationsService);
