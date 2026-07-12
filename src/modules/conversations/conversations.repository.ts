import {prisma} from '../../shared/database/prisma.js';
import type {PublicConversation} from './conversations.types.js';

const conversationUserSelect = {
  id: true,
  username: true,
} as const;

const publicConversationInclude = {
  creator: {select: conversationUserSelect},
  participants: {
    select: {
      joinedAt: true,
      user: {select: conversationUserSelect},
    },
    orderBy: {joinedAt: 'asc'},
  },
} as const;

type ConversationWithRelations = {
  id: string;
  creatorId: string;
  creator: PublicConversation['creator'];
  participants: Array<{
    joinedAt: Date;
    user: Omit<PublicConversation['participants'][number], 'joinedAt'>;
  }>;
  createdAt: Date;
  updatedAt: Date;
};

function toPublicConversation(conversation: ConversationWithRelations): PublicConversation {
  return {
    id: conversation.id,
    creatorId: conversation.creatorId,
    creator: conversation.creator,
    participants: conversation.participants.map(participant => ({
      ...participant.user,
      joinedAt: participant.joinedAt,
    })),
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
  };
}

export interface ConversationsRepository {
  findExistingUserIds(userIds: string[]): Promise<string[]>;
  createConversation(creatorId: string, participantIds: string[]): Promise<PublicConversation>;
  addParticipants(conversationId: string, participantIds: string[]): Promise<PublicConversation>;
  leaveConversation(conversationId: string, userId: string): Promise<boolean>;
  findConversationsByUserId(userId: string): Promise<PublicConversation[]>;
  findConversationByIdForUser(
    conversationId: string,
    userId: string,
  ): Promise<PublicConversation | null>;
}

export const conversationsRepository: ConversationsRepository = {
  findExistingUserIds: async userIds => {
    const users = await prisma.user.findMany({
      where: {id: {in: userIds}},
      select: {id: true},
    });

    return users.map(user => user.id);
  },

  createConversation: async (creatorId, participantIds) => {
    const conversation = await prisma.conversation.create({
      data: {
        creatorId,
        participants: {
          createMany: {
            data: participantIds.map(userId => ({userId})),
          },
        },
      },
      include: publicConversationInclude,
    });

    return toPublicConversation(conversation);
  },

  addParticipants: async (conversationId, participantIds) => {
    const conversation = await prisma.$transaction(async transaction => {
      await transaction.conversationParticipant.createMany({
        data: participantIds.map(userId => ({conversationId, userId})),
        skipDuplicates: true,
      });

      return transaction.conversation.findUniqueOrThrow({
        where: {id: conversationId},
        include: publicConversationInclude,
      });
    });

    return toPublicConversation(conversation);
  },

  leaveConversation: async (conversationId, userId) => {
    const deleted = await prisma.conversationParticipant.deleteMany({
      where: {conversationId, userId},
    });

    return deleted.count === 1;
  },

  findConversationsByUserId: async userId => {
    const conversations = await prisma.conversation.findMany({
      where: {participants: {some: {userId}}},
      include: publicConversationInclude,
      orderBy: {updatedAt: 'desc'},
    });

    return conversations.map(toPublicConversation);
  },

  findConversationByIdForUser: async (conversationId, userId) => {
    const conversation = await prisma.conversation.findFirst({
      where: {
        id: conversationId,
        participants: {some: {userId}},
      },
      include: publicConversationInclude,
    });

    return conversation ? toPublicConversation(conversation) : null;
  },
};
