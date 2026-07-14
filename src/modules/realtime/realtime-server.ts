import type {Server} from 'node:http';
import type {IncomingMessage} from 'node:http';
import type {Duplex} from 'node:stream';

import {WebSocketServer} from 'ws';

import type {PublicUser} from '../auth/auth.types.js';
import {tokenService, type TokenService} from '../auth/token.service.js';
import {usersService, type UsersService} from '../users/users.service.js';
import {logger} from '../../shared/logger/logger.js';
import {
  realtimeConnectionRegistry,
  type RealtimeConnectionRegistry,
} from './realtime-connection-registry.js';
import {
  realtimeMessageDispatcher,
  type RealtimeMessageDispatcher,
} from './realtime-message-dispatcher.js';

const WEBSOCKET_PATH = '/ws';
const REALTIME_MAX_PAYLOAD_BYTES = 16 * 1024;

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
  const url = parseRequestUrl(request);
  if (!url) {
    return null;
  }

  const queryToken = url.searchParams.get('accessToken');
  if (queryToken) {
    return queryToken;
  }

  const [scheme, token, extra] = request.headers.authorization?.trim().split(/\s+/) ?? [];
  if (scheme?.toLowerCase() !== 'bearer' || !token || extra) {
    return null;
  }

  return token;
}

async function authenticate(
  request: IncomingMessage,
  tokens: TokenService,
  users: UsersService,
): Promise<PublicUser | null> {
  const accessToken = extractAccessToken(request);
  if (!accessToken) {
    return null;
  }

  const payload = await tokens.verifyAccessToken(accessToken);
  if (!payload) {
    return null;
  }

  return users.findCurrentUser(payload.userId);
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

    let user: PublicUser | null;
    try {
      user = await authenticate(request, dependencies.tokens, dependencies.users);
    } catch (error) {
      logger.error({err: error}, 'Failed to authenticate realtime connection');
      unauthorized(socket);
      return;
    }

    if (!user) {
      unauthorized(socket);
      return;
    }

    webSocketServer.handleUpgrade(request, socket, head, webSocket => {
      const removeConnection = dependencies.registry.add(user.id, webSocket);

      webSocket.on('message', message => {
        void dependencies.dispatcher.handle(user, webSocket, message.toString()).catch(error => {
          logger.error({err: error, userId: user.id}, 'Failed to handle realtime message');
        });
      });
      webSocket.on('close', removeConnection);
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
