import type {RequestHandler} from 'express';

import type {AuthenticatedRequest} from '../../shared/http/authenticated-request.js';
import type {ValidatedQueryRequest} from '../../shared/http/validated-query-request.js';
import type {SearchUsersQuery, UpdateProfileInput} from './users.schemas.js';
import {usersService} from './users.service.js';

export const getMe: RequestHandler = (request, response) => {
  response.json({user: (request as AuthenticatedRequest).user});
};

export const searchUsers: RequestHandler = async (request, response) => {
  const users = await usersService.searchUsers(
    (request as AuthenticatedRequest).user.id,
    (request as ValidatedQueryRequest<SearchUsersQuery>).validatedQuery,
  );

  response.json({users});
};

export const updateMe: RequestHandler = async (request, response) => {
  const user = await usersService.updateProfile(
    (request as AuthenticatedRequest).user.id,
    request.body as UpdateProfileInput,
  );

  response.json({user});
};
