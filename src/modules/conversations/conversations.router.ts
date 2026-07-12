import {Router} from 'express';

import {requireAuth} from '../../shared/http/require-auth.js';
import {validateBody} from '../../shared/http/validate-body.js';
import {validateParams} from '../../shared/http/validate-params.js';
import {
  addParticipants,
  createConversation,
  getConversation,
  leaveConversation,
  listMyConversations,
} from './conversations.controller.js';
import {
  addParticipantsSchema,
  conversationIdSchema,
  createConversationSchema,
} from './conversations.schemas.js';

export const conversationsRouter = Router();

conversationsRouter.use(requireAuth);

conversationsRouter.post('/', validateBody(createConversationSchema), createConversation);
conversationsRouter.get('/', listMyConversations);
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
conversationsRouter.get('/:id', validateParams(conversationIdSchema), getConversation);
