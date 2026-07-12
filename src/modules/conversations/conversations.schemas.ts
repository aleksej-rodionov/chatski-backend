import {z} from 'zod';

export const conversationIdSchema = z.object({
  id: z.string().uuid(),
});

export const createConversationSchema = z.object({
  participantIds: z.array(z.string().uuid()).min(1).max(50),
});

export const addParticipantsSchema = createConversationSchema;

export type ConversationIdParams = z.infer<typeof conversationIdSchema>;
export type CreateConversationInput = z.infer<typeof createConversationSchema>;
export type AddParticipantsInput = z.infer<typeof addParticipantsSchema>;
