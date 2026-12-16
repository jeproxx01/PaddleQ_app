import { describe, it, expect, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';
import { db } from '../../db/db';
import { getSidebarCounts } from './sidebarService';

describe('sidebarService', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });

  it('returns active/total courts and waiting player counts for the session', async () => {
    const sessionId = 'session-1';
    const otherSessionId = 'session-2';
    const now = Date.now();

    await db.courts.bulkAdd([
      { id: 'c1', sessionId, courtNumber: 1, status: 'in_play', updatedAt: now },
      { id: 'c2', sessionId, courtNumber: 2, status: 'in_play', updatedAt: now },
      { id: 'c3', sessionId, courtNumber: 3, status: 'open', updatedAt: now },
      { id: 'c4', sessionId, courtNumber: 4, status: 'open', updatedAt: now },
      { id: 'c5', sessionId: otherSessionId, courtNumber: 1, status: 'in_play', updatedAt: now },
    ]);

    await db.stacks.bulkAdd([
      { id: 's1', sessionId, entryType: 'solo', playerIds: ['p1'], queuedAt: now, status: 'waiting' },
      { id: 's2', sessionId, entryType: 'pair', playerIds: ['p2', 'p3'], queuedAt: now + 1, status: 'waiting' },
      { id: 's3', sessionId, entryType: 'foursome', playerIds: ['p4', 'p5', 'p6', 'p7'], queuedAt: now + 2, status: 'dispatched' },
      { id: 's4', sessionId, entryType: 'solo', playerIds: ['p8'], queuedAt: now + 3, status: 'cancelled' },
      { id: 's5', sessionId: otherSessionId, entryType: 'pair', playerIds: ['p9', 'p10'], queuedAt: now, status: 'waiting' },
    ]);

    const counts = await getSidebarCounts(sessionId);

    expect(counts).toEqual({
      activeCourts: 2,
      totalCourts: 4,
      waitingPlayers: 3,
    });
  });

  it('returns zeroes when the session has no courts or waiting stacks', async () => {
    const counts = await getSidebarCounts('empty-session');

    expect(counts).toEqual({
      activeCourts: 0,
      totalCourts: 0,
      waitingPlayers: 0,
    });
  });
});
