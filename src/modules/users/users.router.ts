import {Router} from 'express';

import {requireAuth} from '../../shared/http/require-auth.js';
import {validateQuery} from '../../shared/http/validate-query.js';
import {getMe, searchUsers} from './users.controller.js';
import {searchUsersQuerySchema} from './users.schemas.js';

export const usersRouter = Router();

usersRouter.get('/search', requireAuth, validateQuery(searchUsersQuerySchema), searchUsers);
usersRouter.get('/me', requireAuth, getMe);
