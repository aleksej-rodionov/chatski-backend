import {Router} from 'express';

import {requireAuth} from '../../shared/http/require-auth.js';
import {validateBody} from '../../shared/http/validate-body.js';
import {validateQuery} from '../../shared/http/validate-query.js';
import {getMe, searchUsers, updateMe} from './users.controller.js';
import {searchUsersQuerySchema, updateProfileSchema} from './users.schemas.js';

export const usersRouter = Router();

usersRouter.get('/search', requireAuth, validateQuery(searchUsersQuerySchema), searchUsers);
usersRouter.get('/me', requireAuth, getMe);
usersRouter.patch('/me', requireAuth, validateBody(updateProfileSchema), updateMe);
