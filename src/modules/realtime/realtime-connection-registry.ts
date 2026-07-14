export interface RealtimeConnection {
  readyState: number;
  send(data: string): void;
}

const OPEN_READY_STATE = 1;

export class RealtimeConnectionRegistry {
  private readonly connectionsByUserId = new Map<string, Set<RealtimeConnection>>();

  add(userId: string, connection: RealtimeConnection): () => void {
    const connections = this.connectionsByUserId.get(userId) ?? new Set<RealtimeConnection>();
    connections.add(connection);
    this.connectionsByUserId.set(userId, connections);

    return () => this.remove(userId, connection);
  }

  broadcastToUsers(userIds: string[], payload: unknown): void {
    const data = JSON.stringify(payload);
    const sentConnections = new Set<RealtimeConnection>();

    for (const userId of new Set(userIds)) {
      const connections = this.connectionsByUserId.get(userId);
      if (!connections) {
        continue;
      }

      for (const connection of connections) {
        if (connection.readyState !== OPEN_READY_STATE || sentConnections.has(connection)) {
          continue;
        }

        connection.send(data);
        sentConnections.add(connection);
      }
    }
  }

  count(userId?: string): number {
    if (userId) {
      return this.connectionsByUserId.get(userId)?.size ?? 0;
    }

    return Array.from(this.connectionsByUserId.values()).reduce(
      (total, connections) => total + connections.size,
      0,
    );
  }

  private remove(userId: string, connection: RealtimeConnection): void {
    const connections = this.connectionsByUserId.get(userId);
    if (!connections) {
      return;
    }

    connections.delete(connection);
    if (connections.size === 0) {
      this.connectionsByUserId.delete(userId);
    }
  }
}

export const realtimeConnectionRegistry = new RealtimeConnectionRegistry();
