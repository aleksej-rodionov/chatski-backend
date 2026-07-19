import {AppError} from '../../shared/errors/app-error.js';
import {NotFoundError} from '../../shared/errors/not-found-error.js';
import {logger} from '../../shared/logger/logger.js';
import {
  realtimeMessagePublisher,
  type RealtimeMessagePublisher,
} from '../realtime/realtime-message-publisher.js';
import {
  conversationsRepository,
  type ConversationsRepository,
  type DirectConversationResult,
} from './conversations.repository.js';
import type {
  AddParticipantsInput,
  CreateDirectConversationInput,
  CreateConversationInput,
  MessagesHistoryQuery,
  SendMessageInput,
} from './conversations.schemas.js';
import type {MessagesPage, PublicConversation, PublicMessage} from './conversations.types.js';

const PARTICIPANT_NOT_FOUND = new AppError(
  400,
  'PARTICIPANT_NOT_FOUND',
  'One or more participants do not exist',
);
const DIRECT_CONVERSATION_WITH_SELF = new AppError(
  400,
  'DIRECT_CONVERSATION_WITH_SELF',
  'Direct conversation participant must be another user',
);
const DIRECT_CONVERSATION_PARTICIPANTS_LOCKED = new AppError(
  400,
  'DIRECT_CONVERSATION_PARTICIPANTS_LOCKED',
  'Direct conversations cannot have additional participants',
);
const CLIENT_MESSAGE_ID_CONFLICT = new AppError(
  409,
  'CLIENT_MESSAGE_ID_CONFLICT',
  'clientMessageId is already used in another conversation',
);

export type SendMessageOptions = {
  requestId?: string;
};

export type SendMessageResult = {
  message: PublicMessage;
  created: boolean;
};

export interface ConversationsService {
  createConversation(userId: string, input: CreateConversationInput): Promise<PublicConversation>;
  createDirectConversation(
    userId: string,
    input: CreateDirectConversationInput,
  ): Promise<DirectConversationResult>;
  addParticipants(
    userId: string,
    conversationId: string,
    input: AddParticipantsInput,
  ): Promise<PublicConversation>;
  leaveConversation(userId: string, conversationId: string): Promise<void>;
  findMyConversations(userId: string): Promise<PublicConversation[]>;
  findConversation(userId: string, conversationId: string): Promise<PublicConversation>;
  markConversationRead(userId: string, conversationId: string): Promise<void>;
  findMessages(
    userId: string,
    conversationId: string,
    query: MessagesHistoryQuery,
  ): Promise<MessagesPage>;
  sendMessage(
    userId: string,
    conversationId: string,
    input: SendMessageInput,
    options?: SendMessageOptions,
  ): Promise<SendMessageResult>;
  deleteOwnMessage(userId: string, conversationId: string, messageId: string): Promise<void>;
}

export class DefaultConversationsService implements ConversationsService {
  constructor(
    private readonly repository: ConversationsRepository,
    private readonly messagePublisher: RealtimeMessagePublisher = realtimeMessagePublisher,
  ) {}

  async createConversation(
    userId: string,
    input: CreateConversationInput,
  ): Promise<PublicConversation> {
    const participantIds = Array.from(new Set([userId, ...input.participantIds]));
    const existingUserIds = await this.repository.findExistingUserIds(participantIds);

    if (existingUserIds.length !== participantIds.length) {
      throw PARTICIPANT_NOT_FOUND;
    }

    return this.repository.createConversation(userId, participantIds);
  }

  async createDirectConversation(
    userId: string,
    input: CreateDirectConversationInput,
  ): Promise<DirectConversationResult> {
    if (input.participantId.toLowerCase() === userId.toLowerCase()) {
      throw DIRECT_CONVERSATION_WITH_SELF;
    }

    const existingUserIds = await this.repository.findExistingUserIds([input.participantId]);
    if (existingUserIds.length !== 1) {
      throw PARTICIPANT_NOT_FOUND;
    }

    return this.repository.createOrFindDirectConversation(userId, input.participantId);
  }

  async addParticipants(
    userId: string,
    conversationId: string,
    input: AddParticipantsInput,
  ): Promise<PublicConversation> {
    const conversation = await this.ensureParticipant(userId, conversationId);
    if (conversation.type === 'DIRECT') {
      throw DIRECT_CONVERSATION_PARTICIPANTS_LOCKED;
    }

    const participantIds = Array.from(new Set(input.participantIds));
    const existingUserIds = await this.repository.findExistingUserIds(participantIds);

    if (existingUserIds.length !== participantIds.length) {
      throw PARTICIPANT_NOT_FOUND;
    }

    const {conversation: updatedConversation, addedParticipants} =
      await this.repository.addParticipants(conversationId, participantIds);

    if (addedParticipants.length > 0) {
      try {
        this.messagePublisher.publishParticipantsAdded(updatedConversation, addedParticipants);
      } catch (error) {
        logger.warn({err: error, conversationId}, 'Failed to publish participants added');
      }
    }

    return updatedConversation;
  }

  async leaveConversation(userId: string, conversationId: string): Promise<void> {
    const conversation = await this.ensureParticipant(userId, conversationId);
    if (conversation.type === 'DIRECT') {
      throw DIRECT_CONVERSATION_PARTICIPANTS_LOCKED;
    }

    const left = await this.repository.leaveConversation(conversationId, userId);
    if (!left) {
      throw new NotFoundError('Conversation not found');
    }

    const participant = conversation.participants.find(member => member.id === userId);
    if (participant) {
      const remainingParticipantsConversation = {
        ...conversation,
        participants: conversation.participants.filter(member => member.id !== userId),
      };

      try {
        this.messagePublisher.publishParticipantLeft(
          remainingParticipantsConversation,
          participant,
        );
      } catch (error) {
        logger.warn({err: error, conversationId, userId}, 'Failed to publish participant left');
      }
    }
  }

  findMyConversations(userId: string): Promise<PublicConversation[]> {
    return this.repository.findConversationsByUserId(userId);
  }

  async findConversation(userId: string, conversationId: string): Promise<PublicConversation> {
    const conversation = await this.repository.findConversationByIdForUser(conversationId, userId);
    if (!conversation) {
      throw new NotFoundError('Conversation not found');
    }

    return conversation;
  }

  async markConversationRead(userId: string, conversationId: string): Promise<void> {
    await this.ensureParticipant(userId, conversationId);
    await this.repository.markConversationRead(conversationId, userId);
  }

  async findMessages(
    userId: string,
    conversationId: string,
    query: MessagesHistoryQuery,
  ): Promise<MessagesPage> {
    await this.ensureParticipant(userId, conversationId);

    const messages = await this.repository.findMessagesByConversationId(conversationId, {
      limit: query.limit + 1,
      ...(query.beforeCreatedAt && query.beforeId
        ? {cursor: {beforeCreatedAt: query.beforeCreatedAt, beforeId: query.beforeId}}
        : {}),
    });
    const hasNextPage = messages.length > query.limit;
    const pageMessages = hasNextPage ? messages.slice(0, query.limit) : messages;
    const lastMessage = pageMessages.at(-1);

    return {
      messages: pageMessages,
      nextCursor:
        hasNextPage && lastMessage
          ? {beforeCreatedAt: lastMessage.createdAt, beforeId: lastMessage.id}
          : null,
    };
  }

  async sendMessage(
    userId: string,
    conversationId: string,
    input: SendMessageInput,
    options: SendMessageOptions = {},
  ): Promise<SendMessageResult> {
    const conversation = await this.ensureParticipant(userId, conversationId);

    const {message, created} = await this.repository.createMessage(
      conversationId,
      userId,
      input.clientMessageId,
      input.content,
    );

    if (message.conversationId !== conversationId) {
      throw CLIENT_MESSAGE_ID_CONFLICT;
    }

    if (created) {
      try {
        this.messagePublisher.publishMessageCreated(conversation, message, options.requestId);
      } catch (error) {
        logger.warn(
          {err: error, conversationId, messageId: message.id},
          'Failed to publish message',
        );
      }
    }

    return {message, created};
  }

  async deleteOwnMessage(userId: string, conversationId: string, messageId: string): Promise<void> {
    const conversation = await this.ensureParticipant(userId, conversationId);

    const deletedMessage = await this.repository.softDeleteOwnMessage(
      conversationId,
      messageId,
      userId,
    );
    if (!deletedMessage) {
      throw new NotFoundError('Message not found');
    }

    try {
      this.messagePublisher.publishMessageDeleted(conversation, deletedMessage);
    } catch (error) {
      logger.warn({err: error, conversationId, messageId}, 'Failed to publish message deleted');
    }
  }

  private async ensureParticipant(
    userId: string,
    conversationId: string,
  ): Promise<PublicConversation> {
    const conversation = await this.repository.findParticipantConversationById(
      conversationId,
      userId,
    );
    if (!conversation) {
      throw new NotFoundError('Conversation not found');
    }

    return conversation;
  }
}

export const conversationsService = new DefaultConversationsService(conversationsRepository);
