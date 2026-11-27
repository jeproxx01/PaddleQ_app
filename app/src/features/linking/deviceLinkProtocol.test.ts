import { describe, it, expect, beforeEach, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { db } from '../../db/db';
import {
  generateJoinCode,
  createHostMessageHandler,
  type LinkDataMessage,
} from './deviceLinkProtocol';

describe('deviceLinkProtocol', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });

  it('generates 6-character uppercase join codes without ambiguous characters', () => {
    for (let i = 0; i < 20; i++) {
      const code = generateJoinCode();
      expect(code).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
    }
  });

  it('allows a Scorer peer to record a score and broadcasts an updated snapshot', async () => {
    const sessionId = 'proto-session-1';
    const now = Date.now();

    await db.sessions.add({
      id: sessionId,
      name: 'Live Open Play',
      status: 'live',
      courtCount: 1,
      gameMode: 'open-play',
      recordScores: 'winners-and-scores',
      targetScore: 11,
      pin: '1234',
      audioEnabled: false,
      autoFill: false,
      skillMixing: 'auto-balance',
      startedAt: now,
    });

    await db.players.bulkAdd([
      { id: 'p1', name: 'P1', skillLevel: 'intermediate', gender: 'any', gamesPlayed: 0, wins: 0, losses: 0, createdAt: now },
      { id: 'p2', name: 'P2', skillLevel: 'intermediate', gender: 'any', gamesPlayed: 0, wins: 0, losses: 0, createdAt: now },
      { id: 'p3', name: 'P3', skillLevel: 'intermediate', gender: 'any', gamesPlayed: 0, wins: 0, losses: 0, createdAt: now },
      { id: 'p4', name: 'P4', skillLevel: 'intermediate', gender: 'any', gamesPlayed: 0, wins: 0, losses: 0, createdAt: now },
    ]);

    await db.courts.add({
      id: 'c1',
      sessionId,
      courtNumber: 1,
      status: 'in_play',
      activeMatchId: 'm1',
      updatedAt: now,
    });

    await db.matches.add({
      id: 'm1',
      sessionId,
      courtId: 'c1',
      gameMode: 'open-play',
      playerIds: ['p1', 'p2', 'p3', 'p4'],
      team1PlayerIds: ['p1', 'p2'],
      team2PlayerIds: ['p3', 'p4'],
      consecutiveWins: 0,
      selectionReasons: [],
      mixedDoubles: false,
      status: 'in_play',
      startedAt: now,
    });

    const replies: LinkDataMessage[] = [];
    const broadcastSnapshot = vi.fn(async () => {});

    const handleMessage = createHostMessageHandler({
      sessionId,
      sendToPeer: (_peerId, msg) => replies.push(msg),
      broadcastSnapshot,
    });

    await handleMessage('scorer-1', 'scorer', {
      type: 'RECORD_SCORE',
      requestId: 'req-1',
      sessionId,
      matchId: 'm1',
      score1: 11,
      score2: 7,
      winningTeam: 1,
    });

    expect(replies).toHaveLength(1);
    expect(replies[0]).toEqual({
      type: 'ACTION_ACK',
      requestId: 'req-1',
      ok: true,
    });
    expect(broadcastSnapshot).toHaveBeenCalledTimes(1);

    const updatedMatch = await db.matches.get('m1');
    expect(updatedMatch?.status).toBe('completed');
    expect(updatedMatch?.score1).toBe(11);
    expect(updatedMatch?.score2).toBe(7);
    expect(updatedMatch?.winningTeam).toBe(1);
  });

  it('rejects RECORD_SCORE from a read-only Display peer', async () => {
    const replies: LinkDataMessage[] = [];
    const broadcastSnapshot = vi.fn(async () => {});

    const handleMessage = createHostMessageHandler({
      sessionId: 'proto-session-2',
      sendToPeer: (_peerId, msg) => replies.push(msg),
      broadcastSnapshot,
    });

    await handleMessage('display-1', 'display', {
      type: 'RECORD_SCORE',
      requestId: 'req-2',
      sessionId: 'proto-session-2',
      matchId: 'm1',
      score1: 11,
      score2: 5,
      winningTeam: 1,
    });

    expect(replies).toHaveLength(1);
    expect(replies[0]).toMatchObject({
      type: 'ACTION_ACK',
      requestId: 'req-2',
      ok: false,
    });
    expect(broadcastSnapshot).not.toHaveBeenCalled();
  });
});
