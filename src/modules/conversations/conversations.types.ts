import type {PublicUser} from '../auth/auth.types.js';

export type ConversationParticipant = PublicUser & {
  joinedAt: Date;
};

export type PublicConversation = {
  id: string;
  creatorId: string;
  creator: PublicUser;
  participants: ConversationParticipant[];
  createdAt: Date;
  updatedAt: Date;
};
