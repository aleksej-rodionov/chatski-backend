import {createServer} from 'node:http';

import {createApp} from './app/create-app.js';
import {env} from './config/env.js';
import {logger} from './shared/logger/logger.js';

const server = createServer(createApp());

server.listen(env.PORT, () => {
  logger.info({port: env.PORT}, 'Chatski API is listening');
});

function shutDown(signal: NodeJS.Signals): void {
  logger.info({signal}, 'Shutting down');

  server.close(error => {
    if (error) {
      logger.error({err: error}, 'Failed to close HTTP server');
      process.exitCode = 1;
    }
  });
}

process.once('SIGINT', shutDown);
process.once('SIGTERM', shutDown);
