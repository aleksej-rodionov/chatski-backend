export type ConversationUser = {
  id: string;
  username: string;
};

export type ConversationParticipant = ConversationUser & {
  joinedAt: Date;
};

export type ConversationType = 'DIRECT' | 'GROUP';

export type PublicConversation = {
  id: string;
  creatorId: string;
  type: ConversationType;
  unreadCount: number;
  creator: ConversationUser;
  participants: ConversationParticipant[];
  createdAt: Date;
  updatedAt: Date;
};

export type PublicMessage = {
  id: string;
  clientMessageId: string;
  conversationId: string;
  senderId: string;
  sender: ConversationUser;
  content: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
};

export type MessagesPage = {
  messages: PublicMessage[];
  nextCursor: {
    beforeCreatedAt: Date;
    beforeId: string;
  } | null;
};
