import { db, type DeviceLink } from '../../db/db';
import { runAutoDispatch } from '../dispatch/dispatchEngine';
import { recordScore } from '../scoring/scoringService';
import type { SessionSnapshot } from './sessionSyncService';
import type { LinkableDeviceRole } from './signalingStore';

const JOIN_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const JOIN_CODE_LENGTH = 6;

export function generateJoinCode(): string {
  let code = '';
  for (let i = 0; i < JOIN_CODE_LENGTH; i++) {
    const idx = Math.floor(Math.random() * JOIN_CODE_ALPHABET.length);
    code += JOIN_CODE_ALPHABET[idx];
  }
  return code;
}

export interface RecordScoreParams {
  sessionId: string;
  matchId: string;
  score1: number;
  score2: number;
  winningTeam: 1 | 2;
}

export type LinkDataMessage =
  | {
      type: 'STATE_SNAPSHOT';
      snapshot: SessionSnapshot;
    }
  | ({
      type: 'RECORD_SCORE';
      requestId: string;
    } & RecordScoreParams)
  | {
      type: 'ACTION_ACK';
      requestId: string;
      ok: boolean;
      error?: string;
    };

export interface HostMessageHandlerOptions {
  sessionId: string;
  sendToPeer: (peerId: string, msg: LinkDataMessage) => void;
  broadcastSnapshot: () => Promise<void>;
  onRemoteScoreRecorded?: () => void;
}

export function createHostMessageHandler(options: HostMessageHandlerOptions) {
  const { sessionId, sendToPeer, broadcastSnapshot, onRemoteScoreRecorded } =
    options;

  return async function handlePeerMessage(
    peerId: string,
    role: LinkableDeviceRole,
    msg: LinkDataMessage
  ): Promise<void> {
    if (msg.type === 'RECORD_SCORE') {
      if (role !== 'scorer' && role !== 'kiosk') {
        sendToPeer(peerId, {
          type: 'ACTION_ACK',
          requestId: msg.requestId,
          ok: false,
          error: 'Display devices are read-only and cannot record scores.',
        });
        return;
      }

      if (msg.sessionId !== sessionId) {
        sendToPeer(peerId, {
          type: 'ACTION_ACK',
          requestId: msg.requestId,
          ok: false,
          error: 'Session mismatch.',
        });
        return;
      }

      try {
        await recordScore(
          sessionId,
          msg.matchId,
          msg.score1,
          msg.score2,
          msg.winningTeam
        );

        const session = await db.sessions.get(sessionId);
        if (session?.autoFill) {
          for (let i = 0; i < 4; i++) {
            const dispatched = await runAutoDispatch(sessionId);
            if (dispatched.length === 0) break;
          }
        }

        sendToPeer(peerId, {
          type: 'ACTION_ACK',
          requestId: msg.requestId,
          ok: true,
        });

        await broadcastSnapshot();
        onRemoteScoreRecorded?.();
      } catch (err) {
        sendToPeer(peerId, {
          type: 'ACTION_ACK',
          requestId: msg.requestId,
          ok: false,
          error:
            err instanceof Error ? err.message : 'Failed to record score.',
        });
      }
    }
  };
}

export async function upsertDeviceLinkRecord(
  id: string,
  sessionId: string,
  role: LinkableDeviceRole
): Promise<void> {
  const record: DeviceLink = {
    id,
    sessionId,
    role,
    joinedAt: Date.now(),
  };
  await db.deviceLinks.put(record);
}

export async function removeDeviceLinkRecord(id: string): Promise<void> {
  await db.deviceLinks.delete(id);
}

export async function listDeviceLinkRecords(
  sessionId: string
): Promise<DeviceLink[]> {
  return db.deviceLinks.where('sessionId').equals(sessionId).toArray();
}
