import {prisma} from '../../shared/database/prisma.js';
import {Prisma} from '../../generated/prisma/client.js';
import type {
  ConversationParticipant,
  PublicConversation,
  PublicMessage,
} from './conversations.types.js';

const conversationUserSelect = {
  id: true,
  username: true,
} as const;

const publicConversationInclude = {
  creator: {select: conversationUserSelect},
  participants: {
    select: {
      joinedAt: true,
      lastReadAt: true,
      user: {select: conversationUserSelect},
    },
    orderBy: {joinedAt: 'asc'},
  },
} as const;

const publicMessageInclude = {
  sender: {select: conversationUserSelect},
} as const;

type ConversationWithRelations = {
  id: string;
  creatorId: string;
  type: PublicConversation['type'];
  creator: PublicConversation['creator'];
  participants: Array<{
    joinedAt: Date;
    lastReadAt: Date | null;
    user: Omit<PublicConversation['participants'][number], 'joinedAt'>;
  }>;
  unreadCount?: number;
  createdAt: Date;
  updatedAt: Date;
};

type MessageWithRelations = {
  id: string;
  clientMessageId: string;
  conversationId: string;
  senderId: string;
  sender: PublicMessage['sender'];
  content: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
};

function toPublicConversation(conversation: ConversationWithRelations): PublicConversation {
  return {
    id: conversation.id,
    creatorId: conversation.creatorId,
    type: conversation.type,
    unreadCount: conversation.unreadCount ?? 0,
    creator: conversation.creator,
    participants: conversation.participants.map(participant => ({
      ...participant.user,
      joinedAt: participant.joinedAt,
    })),
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
  };
}

function toPublicMessage(message: MessageWithRelations): PublicMessage {
  return {
    id: message.id,
    clientMessageId: message.clientMessageId,
    conversationId: message.conversationId,
    senderId: message.senderId,
    sender: message.sender,
    content: message.content,
    createdAt: message.createdAt,
    updatedAt: message.updatedAt,
    deletedAt: message.deletedAt,
  };
}

export type MessagesCursor = {
  beforeCreatedAt: Date;
  beforeId: string;
};

export type DirectConversationResult = {
  conversation: PublicConversation;
  created: boolean;
};

export type AddParticipantsResult = {
  conversation: PublicConversation;
  addedParticipants: ConversationParticipant[];
};

export type CreateMessageResult = {
  message: PublicMessage;
  created: boolean;
};

export interface ConversationsRepository {
  findExistingUserIds(userIds: string[]): Promise<string[]>;
  createConversation(creatorId: string, participantIds: string[]): Promise<PublicConversation>;
  createOrFindDirectConversation(
    creatorId: string,
    participantId: string,
  ): Promise<DirectConversationResult>;
  addParticipants(conversationId: string, participantIds: string[]): Promise<AddParticipantsResult>;
  leaveConversation(conversationId: string, userId: string): Promise<boolean>;
  findConversationsByUserId(userId: string): Promise<PublicConversation[]>;
  findConversationByIdForUser(
    conversationId: string,
    userId: string,
  ): Promise<PublicConversation | null>;
  findParticipantConversationById(
    conversationId: string,
    userId: string,
  ): Promise<PublicConversation | null>;
  markConversationRead(conversationId: string, userId: string): Promise<boolean>;
  findMessagesByConversationId(
    conversationId: string,
    input: {limit: number; cursor?: MessagesCursor},
  ): Promise<PublicMessage[]>;
  createMessage(
    conversationId: string,
    senderId: string,
    clientMessageId: string,
    content: string,
  ): Promise<CreateMessageResult>;
  softDeleteOwnMessage(
    conversationId: string,
    messageId: string,
    userId: string,
  ): Promise<PublicMessage | null>;
}

export function directConversationKey(firstUserId: string, secondUserId: string): string {
  return [firstUserId.toLowerCase(), secondUserId.toLowerCase()].sort().join(':');
}

type UnreadCountRow = {
  conversationId: string;
  unreadCount: bigint;
};

type InsertedParticipantRow = {
  userId: string;
};

async function findUnreadCounts(
  userId: string,
  conversationIds: string[],
): Promise<Map<string, number>> {
  if (conversationIds.length === 0) {
    return new Map();
  }

  const rows = await prisma.$queryRaw<UnreadCountRow[]>(Prisma.sql`
    SELECT
      cp.conversation_id::text AS "conversationId",
      COUNT(m.id)::bigint AS "unreadCount"
    FROM conversation_participants cp
    LEFT JOIN messages m
      ON m.conversation_id = cp.conversation_id
      AND m.sender_id <> cp.user_id
      AND m.deleted_at IS NULL
      AND m.created_at > COALESCE(cp.last_read_at, cp.joined_at)
    WHERE cp.user_id = ${userId}::uuid
      AND cp.conversation_id IN (${Prisma.join(conversationIds.map(id => Prisma.sql`${id}::uuid`))})
    GROUP BY cp.conversation_id
  `);

  return new Map(rows.map(row => [row.conversationId, Number(row.unreadCount)]));
}

async function withUnreadCounts(
  conversations: ConversationWithRelations[],
  userId: string,
): Promise<PublicConversation[]> {
  const unreadCounts = await findUnreadCounts(
    userId,
    conversations.map(conversation => conversation.id),
  );

  return conversations.map(conversation =>
    toPublicConversation({
      ...conversation,
      unreadCount: unreadCounts.get(conversation.id) ?? 0,
    }),
  );
}

function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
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
        type: 'GROUP',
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

  createOrFindDirectConversation: async (creatorId, participantId) => {
    const directKey = directConversationKey(creatorId, participantId);

    const existingConversation = await prisma.conversation.findUnique({
      where: {directKey},
      include: publicConversationInclude,
    });
    if (existingConversation) {
      return {conversation: toPublicConversation(existingConversation), created: false};
    }

    try {
      const conversation = await prisma.conversation.create({
        data: {
          creatorId,
          type: 'DIRECT',
          directKey,
          participants: {
            createMany: {
              data: [{userId: creatorId}, {userId: participantId}],
            },
          },
        },
        include: publicConversationInclude,
      });

      return {conversation: toPublicConversation(conversation), created: true};
    } catch (error) {
      if (!isUniqueConstraintError(error)) {
        throw error;
      }

      const conversation = await prisma.conversation.findUniqueOrThrow({
        where: {directKey},
        include: publicConversationInclude,
      });

      return {conversation: toPublicConversation(conversation), created: false};
    }
  },

  addParticipants: async (conversationId, participantIds) => {
    const {conversation, insertedParticipantIds} = await prisma.$transaction(async transaction => {
      const insertedParticipants = await transaction.$queryRaw<InsertedParticipantRow[]>(
        Prisma.sql`
          INSERT INTO conversation_participants (conversation_id, user_id)
          VALUES ${Prisma.join(participantIds.map(userId => Prisma.sql`(${conversationId}::uuid, ${userId}::uuid)`))}
          ON CONFLICT DO NOTHING
          RETURNING user_id::text AS "userId"
        `,
      );

      if (insertedParticipants.length > 0) {
        await transaction.conversation.update({
          where: {id: conversationId},
          data: {updatedAt: new Date()},
        });
      }

      const updatedConversation = await transaction.conversation.findUniqueOrThrow({
        where: {id: conversationId},
        include: publicConversationInclude,
      });

      return {
        conversation: updatedConversation,
        insertedParticipantIds: insertedParticipants.map(participant => participant.userId),
      };
    });

    const publicConversation = toPublicConversation(conversation);
    const insertedParticipantIdSet = new Set(
      insertedParticipantIds.map(participantId => participantId.toLowerCase()),
    );

    return {
      conversation: publicConversation,
      addedParticipants: publicConversation.participants.filter(participant =>
        insertedParticipantIdSet.has(participant.id.toLowerCase()),
      ),
    };
  },

  leaveConversation: (conversationId, userId) =>
    prisma.$transaction(async transaction => {
      const deleted = await transaction.conversationParticipant.deleteMany({
        where: {conversationId, userId},
      });

      if (deleted.count === 1) {
        await transaction.conversation.update({
          where: {id: conversationId},
          data: {updatedAt: new Date()},
        });
      }

      return deleted.count === 1;
    }),

  findConversationsByUserId: async userId => {
    const conversations = await prisma.conversation.findMany({
      where: {participants: {some: {userId}}},
      include: publicConversationInclude,
      orderBy: {updatedAt: 'desc'},
    });

    return withUnreadCounts(conversations, userId);
  },

  findConversationByIdForUser: async (conversationId, userId) => {
    const conversation = await prisma.conversation.findFirst({
      where: {
        id: conversationId,
        participants: {some: {userId}},
      },
      include: publicConversationInclude,
    });

    if (!conversation) {
      return null;
    }

    const [conversationWithUnreadCount] = await withUnreadCounts([conversation], userId);
    return conversationWithUnreadCount ?? null;
  },

  findParticipantConversationById: async (conversationId, userId) => {
    const conversation = await prisma.conversation.findFirst({
      where: {
        id: conversationId,
        participants: {some: {userId}},
      },
      include: publicConversationInclude,
    });

    return conversation ? toPublicConversation(conversation) : null;
  },

  markConversationRead: async (conversationId, userId) => {
    const updated = await prisma.$executeRaw`
      UPDATE conversation_participants
      SET last_read_at = CURRENT_TIMESTAMP
      WHERE conversation_id = ${conversationId}::uuid
        AND user_id = ${userId}::uuid
    `;

    return updated === 1;
  },

  findMessagesByConversationId: async (conversationId, input) => {
    const messages = await prisma.message.findMany({
      where: {
        conversationId,
        ...(input.cursor
          ? {
              OR: [
                {createdAt: {lt: input.cursor.beforeCreatedAt}},
                {
                  createdAt: input.cursor.beforeCreatedAt,
                  id: {lt: input.cursor.beforeId},
                },
              ],
            }
          : {}),
      },
      include: publicMessageInclude,
      orderBy: [{createdAt: 'desc'}, {id: 'desc'}],
      take: input.limit,
    });

    return messages.map(toPublicMessage);
  },

  createMessage: async (conversationId, senderId, clientMessageId, content) => {
    try {
      const message = await prisma.$transaction(async transaction => {
        const createdMessage = await transaction.message.create({
          data: {conversationId, senderId, clientMessageId, content},
          include: publicMessageInclude,
        });

        await transaction.$executeRaw(
          Prisma.sql`
            UPDATE conversations
            SET updated_at = GREATEST(updated_at, ${createdMessage.createdAt})
            WHERE id = ${conversationId}::uuid
          `,
        );

        return createdMessage;
      });

      return {message: toPublicMessage(message), created: true};
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
        throw error;
      }

      const existingMessage = await prisma.message.findUnique({
        where: {senderId_clientMessageId: {senderId, clientMessageId}},
        include: publicMessageInclude,
      });

      if (!existingMessage) {
        throw error;
      }

      return {message: toPublicMessage(existingMessage), created: false};
    }
  },

  softDeleteOwnMessage: (conversationId, messageId, userId) =>
    prisma.$transaction(async transaction => {
      const deletedAt = new Date();
      const updated = await transaction.message.updateMany({
        where: {
          id: messageId,
          conversationId,
          senderId: userId,
          deletedAt: null,
        },
        data: {
          content: '',
          deletedAt,
          deletedById: userId,
        },
      });

      if (updated.count !== 1) {
        return null;
      }

      const deletedMessage = await transaction.message.findUniqueOrThrow({
        where: {id: messageId},
        include: publicMessageInclude,
      });

      await transaction.$executeRaw(
        Prisma.sql`
          UPDATE conversations
          SET updated_at = GREATEST(updated_at, ${deletedAt})
          WHERE id = ${conversationId}::uuid
        `,
      );

      return toPublicMessage(deletedMessage);
    }),
};
