import {createServer, type Server} from 'node:http';
import type {AddressInfo} from 'node:net';

import WebSocket from 'ws';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import type {PublicUser} from '../src/modules/auth/auth.types.js';
import type {TokenService} from '../src/modules/auth/token.service.js';
import type {UsersService} from '../src/modules/users/users.service.js';
import {RealtimeConnectionRegistry} from '../src/modules/realtime/realtime-connection-registry.js';
import {
  attachRealtimeServer,
  type RealtimeServer,
} from '../src/modules/realtime/realtime-server.js';
import type {RealtimeMessageDispatcher} from '../src/modules/realtime/realtime-message-dispatcher.js';

const tokenIssuedAt = new Date('2026-11-11T12:00:00Z');

const user: PublicUser = {
  id: '2aabf02b-10ea-4e62-bef0-9bcb6123c652',
  email: 'user@example.com',
  username: 'user',
  emailVerified: true,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
};

function waitForOpen(socket: WebSocket): Promise<void> {
  return new Promise((resolve, reject) => {
    socket.once('open', () => resolve());
    socket.once('error', reject);
  });
}

function waitForCloseEvent(socket: WebSocket): Promise<{code: number; reason: string}> {
  return new Promise(resolve => {
    socket.once('close', (code, reason) => resolve({code, reason: reason.toString()}));
  });
}

function connect(baseUrl: string, token = 'valid-token'): WebSocket {
  return new WebSocket(`${baseUrl}/ws`, {headers: {Authorization: `Bearer ${token}`}});
}

function waitForClose(socket: WebSocket): Promise<void> {
  return new Promise(resolve => {
    if (socket.readyState === WebSocket.CLOSED) {
      resolve();
      return;
    }

    socket.once('error', () => resolve());
    socket.once('close', () => resolve());
  });
}

function createDependencies({tokenTtlMs = 15 * 60 * 1000} = {}) {
  const tokens: TokenService = {
    createAccessToken: vi.fn(),
    verifyAccessToken: vi.fn().mockImplementation((token: string) =>
      Promise.resolve(
        token === 'valid-token'
          ? {
              userId: user.id,
              email: user.email,
              username: user.username,
              issuedAt: tokenIssuedAt,
              expiresAt: new Date(Date.now() + tokenTtlMs),
            }
          : null,
      ),
    ),
    createRefreshToken: vi.fn(),
    hashRefreshToken: vi.fn(),
  };
  const users: UsersService = {
    findCurrentUser: vi.fn().mockResolvedValue(user),
    searchUsers: vi.fn(),
  };
  const registry = new RealtimeConnectionRegistry();
  const dispatcher: RealtimeMessageDispatcher = {
    handle: vi.fn().mockResolvedValue(undefined),
  } as unknown as RealtimeMessageDispatcher;

  return {tokens, users, registry, dispatcher};
}

describe('attachRealtimeServer', () => {
  let server: Server;
  let realtimeServer: RealtimeServer;
  let baseUrl: string;

  beforeEach(async () => {
    server = createServer();
    await new Promise<void>(resolve => {
      server.listen(0, '127.0.0.1', () => resolve());
    });

    const address = server.address() as AddressInfo;
    baseUrl = `ws://127.0.0.1:${address.port}`;
  });

  afterEach(async () => {
    await realtimeServer?.close();
    await new Promise<void>(resolve => {
      server.close(() => resolve());
    });
  });

  it('accepts valid access tokens and dispatches incoming messages', async () => {
    const dependencies = createDependencies();
    realtimeServer = attachRealtimeServer(server, dependencies);
    const socket = connect(baseUrl);

    await waitForOpen(socket);
    socket.send(JSON.stringify({type: 'message.send'}));

    await vi.waitFor(() => {
      expect(dependencies.dispatcher.handle).toHaveBeenCalledWith(
        user,
        expect.any(Object),
        expect.stringContaining('"message.send"'),
      );
    });

    expect(dependencies.registry.count(user.id)).toBe(1);
    socket.close();
    await waitForClose(socket);
  });

  it('rejects missing or invalid tokens', async () => {
    const dependencies = createDependencies();
    realtimeServer = attachRealtimeServer(server, dependencies);
    const socket = connect(baseUrl, 'invalid-token');

    await waitForClose(socket);

    expect(dependencies.registry.count()).toBe(0);
    expect(dependencies.dispatcher.handle).not.toHaveBeenCalled();
  });

  it('rejects tokens revoked by a password reset', async () => {
    const dependencies = createDependencies();
    vi.mocked(dependencies.users.findCurrentUser).mockResolvedValue(null);
    realtimeServer = attachRealtimeServer(server, dependencies);
    const socket = connect(baseUrl);

    await waitForClose(socket);

    expect(dependencies.users.findCurrentUser).toHaveBeenCalledWith(user.id, tokenIssuedAt);
    expect(dependencies.registry.count()).toBe(0);
  });

  it('ignores access tokens passed in the query string', async () => {
    const dependencies = createDependencies();
    realtimeServer = attachRealtimeServer(server, dependencies);
    const socket = new WebSocket(`${baseUrl}/ws?accessToken=valid-token`);

    await waitForClose(socket);

    expect(dependencies.tokens.verifyAccessToken).not.toHaveBeenCalled();
    expect(dependencies.registry.count()).toBe(0);
  });

  it('closes the connection with 4001 when the access token expires', async () => {
    const dependencies = createDependencies({tokenTtlMs: 200});
    realtimeServer = attachRealtimeServer(server, dependencies);
    const socket = connect(baseUrl);

    await waitForOpen(socket);
    const closeEvent = await waitForCloseEvent(socket);

    expect(closeEvent).toEqual({code: 4001, reason: 'Access token expired'});
    await vi.waitFor(() => {
      expect(dependencies.registry.count(user.id)).toBe(0);
    });
  });

  it('closes every connection of a user on request', async () => {
    const dependencies = createDependencies();
    realtimeServer = attachRealtimeServer(server, dependencies);
    const firstSocket = connect(baseUrl);
    const secondSocket = connect(baseUrl);

    await Promise.all([waitForOpen(firstSocket), waitForOpen(secondSocket)]);
    const closeEvents = Promise.all([
      waitForCloseEvent(firstSocket),
      waitForCloseEvent(secondSocket),
    ]);
    dependencies.registry.closeUserConnections(user.id, 4001, 'Password was reset');

    expect(await closeEvents).toEqual([
      {code: 4001, reason: 'Password was reset'},
      {code: 4001, reason: 'Password was reset'},
    ]);
  });

  it('closes malformed upgrade requests with a controlled response', async () => {
    const dependencies = createDependencies();
    realtimeServer = attachRealtimeServer(server, dependencies);
    const socket = {
      write: vi.fn(),
      destroy: vi.fn(),
    };

    server.emit('upgrade', {url: 'http://[::1'} as never, socket, Buffer.alloc(0));

    expect(socket.write).toHaveBeenCalledWith(
      'HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n',
    );
    expect(socket.destroy).toHaveBeenCalledOnce();
    expect(dependencies.tokens.verifyAccessToken).not.toHaveBeenCalled();
    expect(dependencies.dispatcher.handle).not.toHaveBeenCalled();
  });

  it('removes disconnected sockets and allows reconnecting', async () => {
    const dependencies = createDependencies();
    realtimeServer = attachRealtimeServer(server, dependencies);
    const firstSocket = connect(baseUrl);

    await waitForOpen(firstSocket);
    expect(dependencies.registry.count(user.id)).toBe(1);

    firstSocket.close();
    await waitForClose(firstSocket);
    await vi.waitFor(() => {
      expect(dependencies.registry.count(user.id)).toBe(0);
    });

    const secondSocket = connect(baseUrl);
    await waitForOpen(secondSocket);
    expect(dependencies.registry.count(user.id)).toBe(1);

    secondSocket.close();
    await waitForClose(secondSocket);
    await vi.waitFor(() => {
      expect(dependencies.registry.count(user.id)).toBe(0);
    });
  });
});
