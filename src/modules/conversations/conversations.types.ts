export type ConversationUser = {
  id: string;
  username: string;
};

export type ConversationParticipant = ConversationUser & {
  joinedAt: Date;
};

export type PublicConversation = {
  id: string;
  creatorId: string;
  creator: ConversationUser;
  participants: ConversationParticipant[];
  createdAt: Date;
  updatedAt: Date;
};
