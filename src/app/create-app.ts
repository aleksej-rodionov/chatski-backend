import express, {type Express} from 'express';

import {env} from '../config/env.js';
import {errorHandler} from '../shared/http/error-handler.js';
import {notFoundHandler} from '../shared/http/not-found-handler.js';
import {httpLogger} from '../shared/logger/logger.js';
import {appRouter} from './routes.js';

export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY_HOPS);
  app.use(httpLogger);
  app.use(express.json());
  app.use(appRouter);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
