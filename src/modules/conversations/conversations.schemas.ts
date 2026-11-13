import {z} from 'zod';

const cursorDate = z.iso.datetime().transform(value => new Date(value));

export const conversationIdSchema = z.object({
  id: z.string().uuid(),
});

export const messageIdSchema = z.object({
  conversationId: z.string().uuid(),
  messageId: z.string().uuid(),
});

export const createConversationSchema = z.object({
  participantIds: z.array(z.string().uuid()).min(1).max(50),
});

export const createDirectConversationSchema = z.object({
  participantId: z.string().uuid(),
});

export const addParticipantsSchema = createConversationSchema;

export const messagesHistoryQuerySchema = z
  .object({
    beforeCreatedAt: cursorDate.optional(),
    beforeId: z.string().uuid().optional(),
    limit: z.coerce.number().int().positive().max(100).default(50),
  })
  .superRefine((query, context) => {
    if (Boolean(query.beforeCreatedAt) !== Boolean(query.beforeId)) {
      context.addIssue({
        code: 'custom',
        message: 'beforeCreatedAt and beforeId must be provided together',
      });
    }
  });

export const sendMessageSchema = z.object({
  clientMessageId: z.string().uuid(),
  content: z.string().trim().min(1).max(4000),
});

export type ConversationIdParams = z.infer<typeof conversationIdSchema>;
export type MessageIdParams = z.infer<typeof messageIdSchema>;
export type CreateConversationInput = z.infer<typeof createConversationSchema>;
export type CreateDirectConversationInput = z.infer<typeof createDirectConversationSchema>;
export type AddParticipantsInput = z.infer<typeof addParticipantsSchema>;
export type MessagesHistoryQuery = z.infer<typeof messagesHistoryQuerySchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;
