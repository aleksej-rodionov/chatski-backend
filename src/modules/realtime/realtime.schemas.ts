import {z} from 'zod';

export const realtimeSendMessageSchema = z.object({
  type: z.literal('message.send'),
  conversationId: z.string().uuid(),
  clientMessageId: z.string().uuid(),
  content: z.string().trim().min(1).max(4000),
  requestId: z.string().trim().min(1).max(100).optional(),
});

export type RealtimeSendMessageInput = z.infer<typeof realtimeSendMessageSchema>;
