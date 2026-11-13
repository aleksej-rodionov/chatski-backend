import {Router} from 'express';

import {authRouter} from '../modules/auth/auth.router.js';
import {conversationsRouter} from '../modules/conversations/conversations.router.js';
import {healthRouter} from '../modules/health/health.router.js';
import {usersRouter} from '../modules/users/users.router.js';

export const appRouter = Router();

appRouter.use('/health', healthRouter);
appRouter.use('/auth', authRouter);
appRouter.use('/users', usersRouter);
appRouter.use('/conversations', conversationsRouter);
