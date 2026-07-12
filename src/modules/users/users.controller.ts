import type {RequestHandler} from 'express';

import type {AuthenticatedRequest} from '../../shared/http/authenticated-request.js';

export const getMe: RequestHandler = (request, response) => {
  response.json({user: (request as AuthenticatedRequest).user});
};
