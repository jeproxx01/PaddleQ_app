import { describe, it, expect, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';
import { db } from '../../db/db';
import {
  exportSessionSnapshot,
  applySessionSnapshot,
} from './sessionSyncService';

describe('sessionSyncService', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });

  it('exports a complete session snapshot and applies it cleanly to an empty database', async () => {
    const sessionId = 'session-sync-1';
    const now = Date.now();

    await db.sessions.add({
      id: sessionId,
      name: 'Friday Night Open Play',
      status: 'live',
      courtCount: 2,
      gameMode: 'open-play',
      recordScores: 'winners-and-scores',
      targetScore: 11,
      pin: '1234',
      audioEnabled: true,
      autoFill: true,
      skillMixing: 'auto-balance',
      startedAt: now,
    });

    await db.players.bulkAdd([
      { id: 'p1', name: 'Alice', skillLevel: 'intermediate', gender: 'female', gamesPlayed: 0, wins: 0, losses: 0, createdAt: now },
      { id: 'p2', name: 'Bob', skillLevel: 'intermediate', gender: 'male', gamesPlayed: 0, wins: 0, losses: 0, createdAt: now },
      { id: 'p3', name: 'Carol', skillLevel: 'advanced', gender: 'female', gamesPlayed: 0, wins: 0, losses: 0, createdAt: now },
      { id: 'p4', name: 'Dave', skillLevel: 'advanced', gender: 'male', gamesPlayed: 0, wins: 0, losses: 0, createdAt: now },
    ]);

    await db.sessionPlayers.bulkAdd([
      { id: 'sp1', sessionId, playerId: 'p1', checkInState: 'ready', joinedAt: now },
      { id: 'sp2', sessionId, playerId: 'p2', checkInState: 'ready', joinedAt: now },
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
      selectionReasons: ['waited longest'],
      mixedDoubles: true,
      status: 'in_play',
      startedAt: now,
    });

    const snapshot = await exportSessionSnapshot(sessionId);
    expect(snapshot).not.toBeNull();
    expect(snapshot!.session.name).toBe('Friday Night Open Play');
    expect(snapshot!.players).toHaveLength(4);
    expect(snapshot!.courts).toHaveLength(1);
    expect(snapshot!.matches).toHaveLength(1);

    // Simulate a fresh peer device with an empty IndexedDB
    await db.delete();
    await db.open();

    await applySessionSnapshot(snapshot!);

    const syncedSession = await db.sessions.get(sessionId);
    expect(syncedSession?.name).toBe('Friday Night Open Play');
    expect(await db.players.count()).toBe(4);
    expect(await db.courts.where('sessionId').equals(sessionId).count()).toBe(1);
    expect(await db.matches.where('sessionId').equals(sessionId).count()).toBe(1);
  });

  it('replaces stale session-scoped records when applying an updated snapshot', async () => {
    const sessionId = 'session-sync-2';
    const now = Date.now();

    await db.sessions.add({
      id: sessionId,
      name: 'Sunday Ladder',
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

    await db.stacks.add({
      id: 'stale-stack',
      sessionId,
      entryType: 'solo',
      playerIds: ['p1'],
      queuedAt: now,
      status: 'waiting',
    });

    const snapshot = await exportSessionSnapshot(sessionId);
    expect(snapshot).not.toBeNull();

    // Update snapshot to remove the stale stack and update session name
    snapshot!.stacks = [];
    snapshot!.session.name = 'Sunday Ladder Updated';

    await applySessionSnapshot(snapshot!);

    expect((await db.sessions.get(sessionId))?.name).toBe('Sunday Ladder Updated');
    expect(await db.stacks.where('sessionId').equals(sessionId).count()).toBe(0);
  });
});
