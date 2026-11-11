import {describe, expect, it, vi} from 'vitest';

import {RealtimeConnectionRegistry} from '../src/modules/realtime/realtime-connection-registry.js';

function createConnection(readyState = 1) {
  return {
    readyState,
    send: vi.fn(),
    close: vi.fn(),
  };
}

describe('RealtimeConnectionRegistry', () => {
  it('tracks connections and removes them on disconnect', () => {
    const registry = new RealtimeConnectionRegistry();
    const connection = createConnection();

    const remove = registry.add('user-1', connection);
    expect(registry.count()).toBe(1);
    expect(registry.count('user-1')).toBe(1);

    remove();
    expect(registry.count()).toBe(0);
    expect(registry.count('user-1')).toBe(0);
  });

  it('broadcasts only to active target users', () => {
    const registry = new RealtimeConnectionRegistry();
    const targetConnection = createConnection();
    const closedTargetConnection = createConnection(3);
    const otherConnection = createConnection();

    registry.add('target-user', targetConnection);
    registry.add('target-user', closedTargetConnection);
    registry.add('other-user', otherConnection);

    registry.broadcastToUsers(['target-user'], {type: 'message.created'});

    expect(targetConnection.send).toHaveBeenCalledOnce();
    expect(closedTargetConnection.send).not.toHaveBeenCalled();
    expect(otherConnection.send).not.toHaveBeenCalled();
  });

  it('closes all connections of one user only', () => {
    const registry = new RealtimeConnectionRegistry();
    const firstConnection = createConnection();
    const secondConnection = createConnection();
    const otherConnection = createConnection();
    registry.add('user-1', firstConnection);
    registry.add('user-1', secondConnection);
    registry.add('user-2', otherConnection);

    registry.closeUserConnections('user-1', 4001, 'Password was reset');
    registry.closeUserConnections('missing-user', 4001, 'Password was reset');

    expect(firstConnection.close).toHaveBeenCalledWith(4001, 'Password was reset');
    expect(secondConnection.close).toHaveBeenCalledWith(4001, 'Password was reset');
    expect(otherConnection.close).not.toHaveBeenCalled();
  });
});
