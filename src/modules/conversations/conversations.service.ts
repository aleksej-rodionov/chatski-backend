import {AppError} from '../../shared/errors/app-error.js';
import {NotFoundError} from '../../shared/errors/not-found-error.js';
import {conversationsRepository, type ConversationsRepository} from './conversations.repository.js';
import type {CreateConversationInput} from './conversations.schemas.js';
import type {PublicConversation} from './conversations.types.js';

const PARTICIPANT_NOT_FOUND = new AppError(
  400,
  'PARTICIPANT_NOT_FOUND',
  'One or more participants do not exist',
);

export interface ConversationsService {
  createConversation(userId: string, input: CreateConversationInput): Promise<PublicConversation>;
  findMyConversations(userId: string): Promise<PublicConversation[]>;
  findConversation(userId: string, conversationId: string): Promise<PublicConversation>;
}

export class DefaultConversationsService implements ConversationsService {
  constructor(private readonly repository: ConversationsRepository) {}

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
}

export const conversationsService = new DefaultConversationsService(conversationsRepository);
