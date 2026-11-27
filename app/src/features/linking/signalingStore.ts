export type LinkableDeviceRole = 'kiosk' | 'scorer' | 'display';

export type SignalingMessage =
  | {
      type: 'peer-joined';
      fromPeerId: string;
      toPeerId: string;
      role: LinkableDeviceRole;
      deviceName?: string;
      timestamp: number;
    }
  | {
      type: 'peer-left';
      fromPeerId: string;
      toPeerId: string;
      timestamp: number;
    }
  | {
      type: 'offer' | 'answer' | 'ice';
      fromPeerId: string;
      toPeerId: string;
      payload: unknown;
      timestamp: number;
    };

export type SignalInput = {
  type: 'offer' | 'answer' | 'ice';
  fromPeerId: string;
  toPeerId: string;
  payload: unknown;
};

interface RoomState {
  joinCode: string;
  sessionId: string;
  hostPeerId: string;
  peers: Map<string, { role: LinkableDeviceRole; deviceName?: string; lastSeen: number }>;
  queues: Map<string, SignalingMessage[]>;
  updatedAt: number;
}

export type JoinRoomResult =
  | { ok: true; sessionId: string; hostPeerId: string }
  | { ok: false; error: string };

export interface SignalingStore {
  registerRoom(joinCode: string, sessionId: string, hostPeerId: string): void;
  joinRoom(
    joinCode: string,
    peerId: string,
    role: LinkableDeviceRole,
    deviceName?: string
  ): JoinRoomResult;
  enqueueSignal(joinCode: string, signal: SignalInput): boolean;
  drainMessages(joinCode: string, peerId: string): SignalingMessage[];
  leaveRoom(joinCode: string, peerId: string): void;
  getRoomInfo(joinCode: string): { sessionId: string; hostPeerId: string } | null;
}

const ROOM_TTL_MS = 24 * 60 * 60 * 1000;

export function normalizeJoinCode(code: string): string {
  return code.trim().toUpperCase();
}

export function createSignalingStore(): SignalingStore {
  const rooms = new Map<string, RoomState>();

  const pruneExpired = (now: number) => {
    for (const [code, room] of rooms.entries()) {
      if (now - room.updatedAt > ROOM_TTL_MS) {
        rooms.delete(code);
      }
    }
  };

  const pushMessage = (room: RoomState, toPeerId: string, message: SignalingMessage) => {
    let queue = room.queues.get(toPeerId);
    if (!queue) {
      queue = [];
      room.queues.set(toPeerId, queue);
    }
    queue.push(message);
  };

  return {
    registerRoom(joinCode, sessionId, hostPeerId) {
      const now = Date.now();
      pruneExpired(now);
      const code = normalizeJoinCode(joinCode);
      const existing = rooms.get(code);
      if (existing && existing.sessionId === sessionId) {
        existing.hostPeerId = hostPeerId;
        existing.updatedAt = now;
        return;
      }
      rooms.set(code, {
        joinCode: code,
        sessionId,
        hostPeerId,
        peers: new Map(),
        queues: new Map(),
        updatedAt: now,
      });
    },

    joinRoom(joinCode, peerId, role, deviceName) {
      const now = Date.now();
      const code = normalizeJoinCode(joinCode);
      const room = rooms.get(code);
      if (!room) {
        return { ok: false, error: 'Invalid or expired join code.' };
      }

      room.updatedAt = now;
      room.peers.set(peerId, { role, deviceName, lastSeen: now });
      // Clear any stale messages addressed to this peer before a fresh handshake
      room.queues.delete(peerId);

      pushMessage(room, room.hostPeerId, {
        type: 'peer-joined',
        fromPeerId: peerId,
        toPeerId: room.hostPeerId,
        role,
        deviceName,
        timestamp: now,
      });

      return {
        ok: true,
        sessionId: room.sessionId,
        hostPeerId: room.hostPeerId,
      };
    },

    enqueueSignal(joinCode, signal) {
      const code = normalizeJoinCode(joinCode);
      const room = rooms.get(code);
      if (!room) return false;
      const now = Date.now();
      room.updatedAt = now;
      pushMessage(room, signal.toPeerId, {
        ...signal,
        timestamp: now,
      });
      return true;
    },

    drainMessages(joinCode, peerId) {
      const code = normalizeJoinCode(joinCode);
      const room = rooms.get(code);
      if (!room) return [];
      room.updatedAt = Date.now();
      const queue = room.queues.get(peerId);
      if (!queue || queue.length === 0) return [];
      room.queues.set(peerId, []);
      return queue;
    },

    leaveRoom(joinCode, peerId) {
      const code = normalizeJoinCode(joinCode);
      const room = rooms.get(code);
      if (!room) return;
      room.peers.delete(peerId);
      room.queues.delete(peerId);
      if (peerId !== room.hostPeerId) {
        pushMessage(room, room.hostPeerId, {
          type: 'peer-left',
          fromPeerId: peerId,
          toPeerId: room.hostPeerId,
          timestamp: Date.now(),
        });
      }
    },

    getRoomInfo(joinCode) {
      const code = normalizeJoinCode(joinCode);
      const room = rooms.get(code);
      if (!room) return null;
      return { sessionId: room.sessionId, hostPeerId: room.hostPeerId };
    },
  };
}

const globalForSignaling = globalThis as unknown as {
  __pickleqSignalingStore?: SignalingStore;
};

export function getGlobalSignalingStore(): SignalingStore {
  if (!globalForSignaling.__pickleqSignalingStore) {
    globalForSignaling.__pickleqSignalingStore = createSignalingStore();
  }
  return globalForSignaling.__pickleqSignalingStore;
}
