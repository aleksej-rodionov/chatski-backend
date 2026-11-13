import {Router} from 'express';

import {conversationRateLimiter, messageRateLimiter} from '../../shared/http/rate-limit.js';
import {requireAuth} from '../../shared/http/require-auth.js';
import {validateBody} from '../../shared/http/validate-body.js';
import {validateParams} from '../../shared/http/validate-params.js';
import {validateQuery} from '../../shared/http/validate-query.js';
import {
  addParticipants,
  createConversation,
  createDirectConversation,
  deleteMessage,
  getConversation,
  leaveConversation,
  listMessages,
  listMyConversations,
  markConversationRead,
  sendMessage,
} from './conversations.controller.js';
import {
  addParticipantsSchema,
  conversationIdSchema,
  createConversationSchema,
  createDirectConversationSchema,
  messageIdSchema,
  messagesHistoryQuerySchema,
  sendMessageSchema,
} from './conversations.schemas.js';

export const conversationsRouter = Router();

conversationsRouter.use(requireAuth);

conversationsRouter.post(
  '/',
  conversationRateLimiter,
  validateBody(createConversationSchema),
  createConversation,
);
conversationsRouter.get('/', listMyConversations);
conversationsRouter.post(
  '/direct',
  conversationRateLimiter,
  validateBody(createDirectConversationSchema),
  createDirectConversation,
);
conversationsRouter.post(
  '/:id/participants',
  validateParams(conversationIdSchema),
  validateBody(addParticipantsSchema),
  addParticipants,
);
conversationsRouter.delete(
  '/:id/participants/me',
  validateParams(conversationIdSchema),
  leaveConversation,
);
conversationsRouter.get(
  '/:id/messages',
  validateParams(conversationIdSchema),
  validateQuery(messagesHistoryQuerySchema),
  listMessages,
);
conversationsRouter.post('/:id/read', validateParams(conversationIdSchema), markConversationRead);
conversationsRouter.post(
  '/:id/messages',
  messageRateLimiter,
  validateParams(conversationIdSchema),
  validateBody(sendMessageSchema),
  sendMessage,
);
conversationsRouter.delete(
  '/:conversationId/messages/:messageId',
  validateParams(messageIdSchema),
  deleteMessage,
);
conversationsRouter.get('/:id', validateParams(conversationIdSchema), getConversation);
