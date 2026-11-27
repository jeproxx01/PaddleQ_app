'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { generateJoinCode } from './deviceLinkProtocol';
import type { LinkableDeviceRole } from './signalingStore';
import {
  startHostLinkSession,
  startPeerLinkSession,
  type ConnectionStatus,
  type HostLinkController,
  type LinkedPeerInfo,
  type PeerLinkController,
} from './webrtcLinkManager';

export interface StoredPeerLinkConfig {
  joinCode: string;
  peerId: string;
  role: LinkableDeviceRole;
  deviceName?: string;
}

export function getStoredPeerLinkConfig(
  sessionId: string
): StoredPeerLinkConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(`pickleq_peer_link_${sessionId}`);
    if (!raw) return null;
    return JSON.parse(raw) as StoredPeerLinkConfig;
  } catch {
    return null;
  }
}

export function saveStoredPeerLinkConfig(
  sessionId: string,
  config: StoredPeerLinkConfig
): void {
  if (typeof window === 'undefined') return;
  window.sessionStorage.setItem(
    `pickleq_peer_link_${sessionId}`,
    JSON.stringify(config)
  );
}

export function clearStoredPeerLinkConfig(sessionId: string): void {
  if (typeof window === 'undefined') return;
  window.sessionStorage.removeItem(`pickleq_peer_link_${sessionId}`);
}

function getOrCreateHostJoinCode(sessionId: string): string {
  if (typeof window === 'undefined') return 'PQ2468';
  const key = `pickleq_join_code_${sessionId}`;
  const existing = window.localStorage.getItem(key);
  if (existing && existing.length === 6) return existing;
  const fresh = generateJoinCode();
  window.localStorage.setItem(key, fresh);
  return fresh;
}

export interface DeviceLinkContextValue {
  role: LinkableDeviceRole;
  joinCode: string | null;
  peers: LinkedPeerInfo[];
  connectionStatus: ConnectionStatus;
  connectionError: string | null;
  broadcastSnapshot: () => Promise<void>;
  regenerateJoinCode: () => void;
  reconnect: () => void;
  sendRecordScore: (params: {
    sessionId: string;
    matchId: string;
    score1: number;
    score2: number;
    winningTeam: 1 | 2;
  }) => Promise<void>;
}

const DeviceLinkContext = createContext<DeviceLinkContextValue | null>(null);

export function useDeviceLink(): DeviceLinkContextValue | null {
  return useContext(DeviceLinkContext);
}

export function DeviceLinkProvider({
  sessionId,
  children,
}: {
  sessionId: string;
  children: React.ReactNode;
}) {
  const [peerConfig] = useState<StoredPeerLinkConfig | null>(() =>
    getStoredPeerLinkConfig(sessionId)
  );
  const role: LinkableDeviceRole = peerConfig?.role ?? 'kiosk';

  const [joinCode, setJoinCode] = useState<string | null>(() =>
    peerConfig ? peerConfig.joinCode : getOrCreateHostJoinCode(sessionId)
  );
  const [peers, setPeers] = useState<LinkedPeerInfo[]>([]);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>(
    peerConfig ? 'connecting' : 'connected'
  );
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const hostRef = useRef<HostLinkController | null>(null);
  const peerRef = useRef<PeerLinkController | null>(null);

  // Start Host (Kiosk) or Peer (Scorer/Display) WebRTC session
  useEffect(() => {
    if (!sessionId || !joinCode) return;

    if (!peerConfig) {
      const hostPeerId = `host-${sessionId.slice(0, 8)}`;
      const controller = startHostLinkSession({
        sessionId,
        joinCode,
        hostPeerId,
        onPeersChange: setPeers,
        onRemoteScoreRecorded: () => {
          window.dispatchEvent(
            new CustomEvent('pickleq:snapshot-applied', {
              detail: { sessionId },
            })
          );
        },
      });
      hostRef.current = controller;

      const handleBoardUpdated = (ev: Event) => {
        const detail = (ev as CustomEvent<{ sessionId?: string }>).detail;
        if (!detail?.sessionId || detail.sessionId === sessionId) {
          void controller.broadcastSnapshot();
        }
      };

      window.addEventListener('pickleq:board-updated', handleBoardUpdated);
      return () => {
        window.removeEventListener('pickleq:board-updated', handleBoardUpdated);
        controller.stop();
        hostRef.current = null;
      };
    } else {
      const controller = startPeerLinkSession({
        joinCode: peerConfig.joinCode,
        peerId: peerConfig.peerId,
        role: peerConfig.role,
        deviceName: peerConfig.deviceName,
        onStatusChange: (status, err) => {
          setConnectionStatus(status);
          setConnectionError(err ?? null);
        },
        onSnapshotApplied: () => {
          window.dispatchEvent(
            new CustomEvent('pickleq:snapshot-applied', {
              detail: { sessionId },
            })
          );
        },
      });
      peerRef.current = controller;

      return () => {
        controller.stop();
        peerRef.current = null;
      };
    }
  }, [sessionId, joinCode, peerConfig]);

  const broadcastSnapshot = useCallback(async () => {
    await hostRef.current?.broadcastSnapshot();
  }, []);

  const regenerateJoinCode = useCallback(() => {
    if (peerConfig) return;
    const fresh = generateJoinCode();
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(`pickleq_join_code_${sessionId}`, fresh);
    }
    setJoinCode(fresh);
  }, [peerConfig, sessionId]);

  const reconnect = useCallback(() => {
    peerRef.current?.reconnect();
  }, []);

  const sendRecordScore = useCallback(
    async (params: {
      sessionId: string;
      matchId: string;
      score1: number;
      score2: number;
      winningTeam: 1 | 2;
    }) => {
      if (!peerRef.current) {
        throw new Error('Peer link is not active.');
      }
      await peerRef.current.sendRecordScore(params);
    },
    []
  );

  return (
    <DeviceLinkContext.Provider
      value={{
        role,
        joinCode,
        peers,
        connectionStatus,
        connectionError,
        broadcastSnapshot,
        regenerateJoinCode,
        reconnect,
        sendRecordScore,
      }}
    >
      {children}
    </DeviceLinkContext.Provider>
  );
}
