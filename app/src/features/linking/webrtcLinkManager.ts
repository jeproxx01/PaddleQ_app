'use client';

import {
  createHostMessageHandler,
  removeDeviceLinkRecord,
  upsertDeviceLinkRecord,
  type LinkDataMessage,
} from './deviceLinkProtocol';
import {
  applySessionSnapshot,
  exportSessionSnapshot,
  type SessionSnapshot,
} from './sessionSyncService';
import type { LinkableDeviceRole, SignalingMessage } from './signalingStore';

export type ConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'error';

export interface LinkedPeerInfo {
  peerId: string;
  role: LinkableDeviceRole;
  deviceName?: string;
  status: ConnectionStatus;
  joinedAt: number;
}

const SIGNAL_POLL_MS = 750;
const RECONNECT_DELAY_MS = 1800;

/**
 * Local-network-only RTCPeerConnection configuration:
 * empty `iceServers` ensures zero STUN/TURN or internet dependency.
 */
const LAN_RTC_CONFIG: RTCConfiguration = {
  iceServers: [],
};

async function postSignal(body: Record<string, unknown>): Promise<Response> {
  return fetch('/api/linking/signal', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function pollSignals(
  joinCode: string,
  peerId: string
): Promise<SignalingMessage[]> {
  const params = new URLSearchParams({ joinCode, peerId });
  const res = await fetch(`/api/linking/signal?${params.toString()}`);
  if (!res.ok) return [];
  const data = (await res.json()) as { messages?: SignalingMessage[] };
  return data.messages ?? [];
}

export interface HostLinkController {
  joinCode: string;
  hostPeerId: string;
  broadcastSnapshot: () => Promise<void>;
  stop: () => void;
}

export function startHostLinkSession(options: {
  sessionId: string;
  joinCode: string;
  hostPeerId: string;
  onPeersChange: (peers: LinkedPeerInfo[]) => void;
  onRemoteScoreRecorded?: () => void;
}): HostLinkController {
  const { sessionId, joinCode, hostPeerId, onPeersChange, onRemoteScoreRecorded } =
    options;

  let stopped = false;
  const peers = new Map<
    string,
    {
      info: LinkedPeerInfo;
      pc: RTCPeerConnection;
      dc: RTCDataChannel | null;
      pendingIce: RTCIceCandidateInit[];
    }
  >();

  const emitPeers = () => {
    onPeersChange(Array.from(peers.values()).map((p) => ({ ...p.info })));
  };

  const sendToPeer = (peerId: string, msg: LinkDataMessage) => {
    const entry = peers.get(peerId);
    if (entry?.dc && entry.dc.readyState === 'open') {
      entry.dc.send(JSON.stringify(msg));
    }
  };

  const broadcastSnapshot = async () => {
    const snapshot = await exportSessionSnapshot(sessionId);
    if (!snapshot) return;
    const payload = JSON.stringify({
      type: 'STATE_SNAPSHOT',
      snapshot,
    } satisfies LinkDataMessage);

    for (const entry of peers.values()) {
      if (entry.dc && entry.dc.readyState === 'open') {
        entry.dc.send(payload);
      }
    }
  };

  const handleMessage = createHostMessageHandler({
    sessionId,
    sendToPeer,
    broadcastSnapshot,
    onRemoteScoreRecorded,
  });

  const closePeerEntry = (peerId: string) => {
    const existing = peers.get(peerId);
    if (!existing) return;
    try {
      existing.dc?.close();
      existing.pc.close();
    } catch {
      // ignore cleanup errors
    }
    peers.delete(peerId);
    void removeDeviceLinkRecord(peerId);
    emitPeers();
  };

  const connectToPeer = async (
    peerId: string,
    role: LinkableDeviceRole,
    deviceName?: string
  ) => {
    // Tear down any previous connection for this peer (supports seamless reconnect)
    const prev = peers.get(peerId);
    if (prev) {
      try {
        prev.dc?.close();
        prev.pc.close();
      } catch {
        // ignore
      }
    }

    const pc = new RTCPeerConnection(LAN_RTC_CONFIG);
    const dc = pc.createDataChannel('pickleq-sync', { ordered: true });
    const info: LinkedPeerInfo = {
      peerId,
      role,
      deviceName,
      status: 'connecting',
      joinedAt: Date.now(),
    };
    const entry = { info, pc, dc, pendingIce: [] as RTCIceCandidateInit[] };
    peers.set(peerId, entry);
    emitPeers();

    pc.onicecandidate = (ev) => {
      if (ev.candidate && !stopped) {
        void postSignal({
          action: 'signal',
          joinCode,
          fromPeerId: hostPeerId,
          toPeerId: peerId,
          type: 'ice',
          payload: ev.candidate.toJSON(),
        });
      }
    };

    pc.onconnectionstatechange = () => {
      if (stopped) return;
      if (
        pc.connectionState === 'disconnected' ||
        pc.connectionState === 'failed' ||
        pc.connectionState === 'closed'
      ) {
        entry.info.status = 'disconnected';
        emitPeers();
      }
    };

    dc.onopen = async () => {
      if (stopped) return;
      entry.info.status = 'connected';
      emitPeers();
      await upsertDeviceLinkRecord(peerId, sessionId, role);

      const snapshot = await exportSessionSnapshot(sessionId);
      if (snapshot && dc.readyState === 'open') {
        dc.send(
          JSON.stringify({
            type: 'STATE_SNAPSHOT',
            snapshot,
          } satisfies LinkDataMessage)
        );
      }
    };

    dc.onclose = () => {
      if (stopped) return;
      entry.info.status = 'disconnected';
      emitPeers();
    };

    dc.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as LinkDataMessage;
        void handleMessage(peerId, role, msg);
      } catch (err) {
        console.error('Invalid data channel message from peer:', err);
      }
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await postSignal({
      action: 'signal',
      joinCode,
      fromPeerId: hostPeerId,
      toPeerId: peerId,
      type: 'offer',
      payload: offer,
    });
  };

  // Register room immediately
  void postSignal({
    action: 'register',
    joinCode,
    sessionId,
    hostPeerId,
  });

  const pollInterval = setInterval(async () => {
    if (stopped) return;
    try {
      const messages = await pollSignals(joinCode, hostPeerId);
      for (const msg of messages) {
        if (msg.type === 'peer-joined') {
          await connectToPeer(msg.fromPeerId, msg.role, msg.deviceName);
        } else if (msg.type === 'peer-left') {
          closePeerEntry(msg.fromPeerId);
        } else if (msg.type === 'answer') {
          const entry = peers.get(msg.fromPeerId);
          if (entry) {
            await entry.pc.setRemoteDescription(
              new RTCSessionDescription(msg.payload as RTCSessionDescriptionInit)
            );
            for (const cand of entry.pendingIce) {
              await entry.pc.addIceCandidate(new RTCIceCandidate(cand));
            }
            entry.pendingIce = [];
          }
        } else if (msg.type === 'ice') {
          const entry = peers.get(msg.fromPeerId);
          if (entry) {
            const cand = msg.payload as RTCIceCandidateInit;
            if (entry.pc.remoteDescription) {
              await entry.pc.addIceCandidate(new RTCIceCandidate(cand));
            } else {
              entry.pendingIce.push(cand);
            }
          }
        }
      }
    } catch (err) {
      console.error('Host signaling poll failed:', err);
    }
  }, SIGNAL_POLL_MS);

  return {
    joinCode,
    hostPeerId,
    broadcastSnapshot,
    stop: () => {
      stopped = true;
      clearInterval(pollInterval);
      for (const peerId of Array.from(peers.keys())) {
        closePeerEntry(peerId);
      }
    },
  };
}

export interface PeerLinkController {
  reconnect: () => void;
  sendRecordScore: (params: {
    sessionId: string;
    matchId: string;
    score1: number;
    score2: number;
    winningTeam: 1 | 2;
  }) => Promise<void>;
  stop: () => void;
}

export function startPeerLinkSession(options: {
  joinCode: string;
  peerId: string;
  role: LinkableDeviceRole;
  deviceName?: string;
  onStatusChange: (status: ConnectionStatus, error?: string) => void;
  onSessionResolved?: (sessionId: string) => void;
  onSnapshotApplied?: (snapshot: SessionSnapshot) => void;
}): PeerLinkController {
  const {
    joinCode,
    peerId,
    role,
    deviceName,
    onStatusChange,
    onSessionResolved,
    onSnapshotApplied,
  } = options;

  let stopped = false;
  let pc: RTCPeerConnection | null = null;
  let dc: RTCDataChannel | null = null;
  let hostPeerId: string | null = null;
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingIce: RTCIceCandidateInit[] = [];

  const pendingAcks = new Map<
    string,
    { resolve: () => void; reject: (err: Error) => void }
  >();

  const cleanupConnection = () => {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    try {
      dc?.close();
      pc?.close();
    } catch {
      // ignore
    }
    dc = null;
    pc = null;
    pendingIce = [];
  };

  const scheduleReconnect = () => {
    if (stopped || reconnectTimer) return;
    onStatusChange('reconnecting');
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      if (!stopped) void connect();
    }, RECONNECT_DELAY_MS);
  };

  const connect = async () => {
    cleanupConnection();
    onStatusChange('connecting');

    try {
      const joinRes = await postSignal({
        action: 'join',
        joinCode,
        peerId,
        role,
        deviceName,
      });

      if (!joinRes.ok) {
        const data = (await joinRes.json().catch(() => ({}))) as {
          error?: string;
        };
        onStatusChange('error', data.error ?? 'Failed to join session.');
        return;
      }

      const joinData = (await joinRes.json()) as {
        sessionId: string;
        hostPeerId: string;
      };
      hostPeerId = joinData.hostPeerId;
      onSessionResolved?.(joinData.sessionId);

      const peerConn = new RTCPeerConnection(LAN_RTC_CONFIG);
      pc = peerConn;

      peerConn.onicecandidate = (ev) => {
        if (ev.candidate && hostPeerId && !stopped) {
          void postSignal({
            action: 'signal',
            joinCode,
            fromPeerId: peerId,
            toPeerId: hostPeerId,
            type: 'ice',
            payload: ev.candidate.toJSON(),
          });
        }
      };

      peerConn.onconnectionstatechange = () => {
        if (stopped) return;
        if (
          peerConn.connectionState === 'disconnected' ||
          peerConn.connectionState === 'failed' ||
          peerConn.connectionState === 'closed'
        ) {
          scheduleReconnect();
        }
      };

      peerConn.ondatachannel = (ev) => {
        dc = ev.channel;
        dc.onopen = () => {
          if (!stopped) onStatusChange('connected');
        };
        dc.onclose = () => {
          if (!stopped) scheduleReconnect();
        };
        dc.onmessage = async (msgEvent) => {
          try {
            const msg = JSON.parse(String(msgEvent.data)) as LinkDataMessage;
            if (msg.type === 'STATE_SNAPSHOT') {
              await applySessionSnapshot(msg.snapshot);
              onSnapshotApplied?.(msg.snapshot);
            } else if (msg.type === 'ACTION_ACK') {
              const pending = pendingAcks.get(msg.requestId);
              if (pending) {
                pendingAcks.delete(msg.requestId);
                if (msg.ok) {
                  pending.resolve();
                } else {
                  pending.reject(new Error(msg.error ?? 'Action rejected'));
                }
              }
            }
          } catch (err) {
            console.error('Error handling host message:', err);
          }
        };
      };

      pollTimer = setInterval(async () => {
        if (stopped) return;
        try {
          const messages = await pollSignals(joinCode, peerId);
          for (const msg of messages) {
            if (msg.type === 'offer') {
              await peerConn.setRemoteDescription(
                new RTCSessionDescription(
                  msg.payload as RTCSessionDescriptionInit
                )
              );
              for (const cand of pendingIce) {
                await peerConn.addIceCandidate(new RTCIceCandidate(cand));
              }
              pendingIce = [];

              const answer = await peerConn.createAnswer();
              await peerConn.setLocalDescription(answer);
              await postSignal({
                action: 'signal',
                joinCode,
                fromPeerId: peerId,
                toPeerId: msg.fromPeerId,
                type: 'answer',
                payload: answer,
              });
            } else if (msg.type === 'ice') {
              const cand = msg.payload as RTCIceCandidateInit;
              if (peerConn.remoteDescription) {
                await peerConn.addIceCandidate(new RTCIceCandidate(cand));
              } else {
                pendingIce.push(cand);
              }
            }
          }
        } catch (err) {
          console.error('Peer signaling poll failed:', err);
        }
      }, SIGNAL_POLL_MS);
    } catch (err) {
      onStatusChange(
        'error',
        err instanceof Error ? err.message : 'Connection failed.'
      );
    }
  };

  void connect();

  return {
    reconnect: () => {
      if (!stopped) void connect();
    },
    sendRecordScore: ({ sessionId, matchId, score1, score2, winningTeam }) => {
      return new Promise((resolve, reject) => {
        if (!dc || dc.readyState !== 'open') {
          reject(new Error('Not connected to Kiosk host.'));
          return;
        }
        const requestId = crypto.randomUUID();
        const timeout = setTimeout(() => {
          pendingAcks.delete(requestId);
          reject(new Error('Timed out waiting for Kiosk confirmation.'));
        }, 5000);

        pendingAcks.set(requestId, {
          resolve: () => {
            clearTimeout(timeout);
            resolve();
          },
          reject: (err) => {
            clearTimeout(timeout);
            reject(err);
          },
        });

        dc.send(
          JSON.stringify({
            type: 'RECORD_SCORE',
            requestId,
            sessionId,
            matchId,
            score1,
            score2,
            winningTeam,
          } satisfies LinkDataMessage)
        );
      });
    },
    stop: () => {
      stopped = true;
      cleanupConnection();
      void postSignal({
        action: 'leave',
        joinCode,
        peerId,
      }).catch(() => {});
    },
  };
}
