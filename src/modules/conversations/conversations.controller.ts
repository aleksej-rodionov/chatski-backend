import type {RequestHandler} from 'express';

import type {AuthenticatedRequest} from '../../shared/http/authenticated-request.js';
import type {ValidatedQueryRequest} from '../../shared/http/validated-query-request.js';
import {conversationsService} from './conversations.service.js';
import type {
  AddParticipantsInput,
  ConversationIdParams,
  CreateConversationInput,
  CreateDirectConversationInput,
  MessageIdParams,
  MessagesHistoryQuery,
  SendMessageInput,
} from './conversations.schemas.js';

export const createConversation: RequestHandler = async (request, response) => {
  const conversation = await conversationsService.createConversation(
    (request as AuthenticatedRequest).user.id,
    request.body as CreateConversationInput,
  );

  response.status(201).json({conversation});
};

export const createDirectConversation: RequestHandler = async (request, response) => {
  const result = await conversationsService.createDirectConversation(
    (request as AuthenticatedRequest).user.id,
    request.body as CreateDirectConversationInput,
  );

  response.status(result.created ? 201 : 200).json({conversation: result.conversation});
};

export const listMyConversations: RequestHandler = async (request, response) => {
  const conversations = await conversationsService.findMyConversations(
    (request as AuthenticatedRequest).user.id,
  );

  response.json({conversations});
};

export const getConversation: RequestHandler = async (request, response) => {
  const {id} = request.params as ConversationIdParams;
  const conversation = await conversationsService.findConversation(
    (request as AuthenticatedRequest).user.id,
    id,
  );

  response.json({conversation});
};

export const listMessages: RequestHandler = async (request, response) => {
  const {id} = request.params as ConversationIdParams;
  const {validatedQuery} = request as ValidatedQueryRequest<MessagesHistoryQuery>;
  const page = await conversationsService.findMessages(
    (request as AuthenticatedRequest).user.id,
    id,
    validatedQuery,
  );

  response.json(page);
};

export const markConversationRead: RequestHandler = async (request, response) => {
  const {id} = request.params as ConversationIdParams;
  await conversationsService.markConversationRead((request as AuthenticatedRequest).user.id, id);

  response.status(204).send();
};

export const sendMessage: RequestHandler = async (request, response) => {
  const {id} = request.params as ConversationIdParams;
  const result = await conversationsService.sendMessage(
    (request as AuthenticatedRequest).user.id,
    id,
    request.body as SendMessageInput,
  );

  response.status(result.created ? 201 : 200).json({message: result.message});
};

export const deleteMessage: RequestHandler = async (request, response) => {
  const {conversationId, messageId} = request.params as MessageIdParams;
  await conversationsService.deleteOwnMessage(
    (request as AuthenticatedRequest).user.id,
    conversationId,
    messageId,
  );

  response.status(204).send();
};

export const addParticipants: RequestHandler = async (request, response) => {
  const {id} = request.params as ConversationIdParams;
  const conversation = await conversationsService.addParticipants(
    (request as AuthenticatedRequest).user.id,
    id,
    request.body as AddParticipantsInput,
  );

  response.json({conversation});
};

export const leaveConversation: RequestHandler = async (request, response) => {
  const {id} = request.params as ConversationIdParams;
  await conversationsService.leaveConversation((request as AuthenticatedRequest).user.id, id);

  response.status(204).send();
};
