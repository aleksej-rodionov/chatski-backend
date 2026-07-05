import {Router} from 'express';

import {healthRouter} from '../modules/health/health.router.js';

export const appRouter = Router();

appRouter.use('/health', healthRouter);
