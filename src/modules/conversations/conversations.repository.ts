import {prisma} from '../../shared/database/prisma.js';
import type {PublicConversation} from './conversations.types.js';

const publicUserSelect = {
  id: true,
  email: true,
  username: true,
  emailVerified: true,
  createdAt: true,
  updatedAt: true,
} as const;

const publicConversationInclude = {
  creator: {select: publicUserSelect},
  participants: {
    select: {
      joinedAt: true,
      user: {select: publicUserSelect},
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
