import {createServer} from 'node:http';

import {createApp} from './app/create-app.js';
import {env} from './config/env.js';
import {attachRealtimeServer} from './modules/realtime/realtime-server.js';
import {prisma} from './shared/database/prisma.js';
import {logger} from './shared/logger/logger.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;
const server = createServer(createApp());
const realtimeServer = attachRealtimeServer(server);
let isShuttingDown = false;

server.listen(env.PORT, () => {
  logger.info({port: env.PORT}, 'Chatski API is listening');
});

server.on('error', error => {
  logger.fatal({err: error}, 'HTTP server error');
  process.exitCode = 1;
});

function shutdown(signal: NodeJS.Signals): void {
  if (isShuttingDown) {
    return; //todo comment just to create any diff be able to create PR to cummon сodex-reviewer to review the task 37 diffs
  }

  isShuttingDown = true;
  logger.info({signal}, 'Shutting down');

  let forced = false;
  const shutdownTimeout = setTimeout(() => {
    forced = true;
    process.exitCode = 1;
    logger.error({timeoutMs: SHUTDOWN_TIMEOUT_MS}, 'Forcing HTTP connections to close');
    server.closeAllConnections();
  }, SHUTDOWN_TIMEOUT_MS);

  shutdownTimeout.unref();

  void (async () => {
    try {
      await realtimeServer.close();
    } catch (realtimeError) {
      logger.error({err: realtimeError}, 'Failed to close realtime server');
      process.exitCode = 1;
    }

    server.close(async error => {
      clearTimeout(shutdownTimeout);

      if (error) {
        logger.error({err: error}, 'Failed to close HTTP server');
        process.exitCode = 1;
      }

      try {
        await prisma.$disconnect();
      } catch (databaseError) {
        logger.error({err: databaseError}, 'Failed to disconnect from database');
        process.exitCode = 1;
      }

      logger.info({forced}, 'HTTP server closed');
    });

    server.closeIdleConnections();
  })();
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
