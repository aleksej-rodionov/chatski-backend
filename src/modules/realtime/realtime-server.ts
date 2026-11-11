import type {Server} from 'node:http';
import type {IncomingMessage} from 'node:http';
import type {Duplex} from 'node:stream';

import {WebSocketServer} from 'ws';

import type {PublicUser} from '../auth/auth.types.js';
import {tokenService, type TokenService} from '../auth/token.service.js';
import {usersService, type UsersService} from '../users/users.service.js';
import {logger} from '../../shared/logger/logger.js';
import {
  REALTIME_UNAUTHORIZED_CLOSE_CODE,
  realtimeConnectionRegistry,
  type RealtimeConnectionRegistry,
} from './realtime-connection-registry.js';
import {
  realtimeMessageDispatcher,
  type RealtimeMessageDispatcher,
} from './realtime-message-dispatcher.js';

const WEBSOCKET_PATH = '/ws';
const REALTIME_MAX_PAYLOAD_BYTES = 16 * 1024;
// setTimeout fires immediately for delays above 2^31 - 1 milliseconds.
const MAX_TIMER_DELAY_MS = 2_147_483_647;

export type RealtimeServer = {
  close(): Promise<void>;
};

export type RealtimeServerDependencies = {
  tokens: TokenService;
  users: UsersService;
  registry: RealtimeConnectionRegistry;
  dispatcher: RealtimeMessageDispatcher;
};

function unauthorized(socket: Duplex): void {
  socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
  socket.destroy();
}

function badRequest(socket: Duplex): void {
  socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
  socket.destroy();
}

function notFound(socket: Duplex): void {
  socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
  socket.destroy();
}

function parseRequestUrl(request: IncomingMessage): URL | null {
  try {
    return new URL(request.url ?? '/', 'http://localhost');
  } catch {
    return null;
  }
}

function extractAccessToken(request: IncomingMessage): string | null {
  const [scheme, token, extra] = request.headers.authorization?.trim().split(/\s+/) ?? [];
  if (scheme?.toLowerCase() !== 'bearer' || !token || extra) {
    return null;
  }

  return token;
}

type RealtimeSession = {
  user: PublicUser;
  accessTokenExpiresAt: Date;
};

async function authenticate(
  request: IncomingMessage,
  tokens: TokenService,
  users: UsersService,
): Promise<RealtimeSession | null> {
  const accessToken = extractAccessToken(request);
  if (!accessToken) {
    return null;
  }

  const payload = await tokens.verifyAccessToken(accessToken);
  if (!payload) {
    return null;
  }

  const user = await users.findCurrentUser(payload.userId);
  return user ? {user, accessTokenExpiresAt: payload.expiresAt} : null;
}

export function attachRealtimeServer(
  server: Server,
  dependencies: RealtimeServerDependencies = {
    tokens: tokenService,
    users: usersService,
    registry: realtimeConnectionRegistry,
    dispatcher: realtimeMessageDispatcher,
  },
): RealtimeServer {
  const webSocketServer = new WebSocketServer({
    noServer: true,
    maxPayload: REALTIME_MAX_PAYLOAD_BYTES,
  });

  server.on('upgrade', async (request, socket, head) => {
    const url = parseRequestUrl(request);
    if (!url) {
      badRequest(socket);
      return;
    }

    if (url.pathname !== WEBSOCKET_PATH) {
      notFound(socket);
      return;
    }

    let session: RealtimeSession | null;
    try {
      session = await authenticate(request, dependencies.tokens, dependencies.users);
    } catch (error) {
      logger.error({err: error}, 'Failed to authenticate realtime connection');
      unauthorized(socket);
      return;
    }

    if (!session) {
      unauthorized(socket);
      return;
    }

    const {user, accessTokenExpiresAt} = session;

    webSocketServer.handleUpgrade(request, socket, head, webSocket => {
      const removeConnection = dependencies.registry.add(user.id, webSocket);
      const expiryTimer = setTimeout(
        () => {
          webSocket.close(REALTIME_UNAUTHORIZED_CLOSE_CODE, 'Access token expired');
        },
        Math.min(Math.max(accessTokenExpiresAt.getTime() - Date.now(), 0), MAX_TIMER_DELAY_MS),
      );

      webSocket.on('message', message => {
        void dependencies.dispatcher.handle(user, webSocket, message.toString()).catch(error => {
          logger.error({err: error, userId: user.id}, 'Failed to handle realtime message');
        });
      });
      webSocket.on('close', () => {
        clearTimeout(expiryTimer);
        removeConnection();
      });
      webSocket.on('error', error => {
        logger.warn({err: error, userId: user.id}, 'Realtime connection error');
      });
    });
  });

  return {
    close: () =>
      new Promise(resolve => {
        for (const client of webSocketServer.clients) {
          client.terminate();
        }

        webSocketServer.close(() => resolve());
      }),
  };
}
