import { describe, it, expect, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';
import { db } from '../../db/db';
import { startSession } from '../session/sessionService';
import { getOrCreatePlayer, joinSolo } from '../queue/queueService';
import { previewNextGames } from './nextGamesService';
import { runAutoFill } from './stagingService';

describe('nextGamesService', () => {
  let sessionId: string;

  beforeEach(async () => {
    await db.delete();
    await db.open();
    const session = await startSession({ courtCount: 1 });
    sessionId = session.id;
  });

  async function joinPlayers(prefix: string, count: number) {
    const players = [];
    for (let i = 1; i <= count; i++) {
      const p = await getOrCreatePlayer(`${prefix}${i}`, 'intermediate');
      players.push(p);
      await joinSolo(sessionId, p.id);
    }
    return players;
  }

  describe('Next games preview ordering', () => {
    it('ranks previews in FIFO order and keeps them mutually exclusive', async () => {
      const players = await joinPlayers('P', 8); // two complete foursomes

      const previews = await previewNextGames(sessionId, 3);
      expect(previews).toHaveLength(2);

      // #1 is the oldest foursome (players 1-4), #2 is the next four (5-8).
      const first = previews[0].playerIds.slice().sort();
      const second = previews[1].playerIds.slice().sort();
      expect(first).toEqual(
        players.slice(0, 4).map((p) => p.id).sort()
      );
      expect(second).toEqual(
        players.slice(4, 8).map((p) => p.id).sort()
      );

      // No player appears in two previews.
      for (const id of first) expect(second).not.toContain(id);
      for (const id of second) expect(first).not.toContain(id);
    });

    it('returns nothing when fewer than 4 players are waiting', async () => {
      await joinPlayers('S', 3);
      expect(await previewNextGames(sessionId)).toEqual([]);
    });

    it('excludes players already staged on a court', async () => {
      const players = await joinPlayers('T', 8);
      await runAutoFill(sessionId); // stages the oldest foursome (players 1-4)

      const previews = await previewNextGames(sessionId, 3);
      expect(previews).toHaveLength(1);

      // Only the remaining foursome is previewed, not the staged players.
      expect(previews[0].playerIds.slice().sort()).toEqual(
        players.slice(4, 8).map((p) => p.id).sort()
      );
    });
  });

  describe('Soft repeat-matchup warnings', () => {
    it('does not warn when the previewed foursome has no recent repeats', async () => {
      await joinPlayers('F', 4);
      const [preview] = await previewNextGames(sessionId);
      expect(preview.hasRepeatMatchup).toBe(false);
      expect(preview.tooFewWaitingToAvoid).toBe(false);
    });

    it('flags a repeat matchup when the foursome recently faced each other', async () => {
      const players = await joinPlayers('R', 4);

      // Simulate a recently completed match among all four waiting players so
      // any foursome they form repeats partner/opponent pairs.
      const court = await db.courts
        .where('sessionId')
        .equals(sessionId)
        .and((c) => c.courtNumber === 1)
        .first();
      await db.matches.add({
        id: 'recent-match',
        sessionId,
        courtId: court!.id,
        gameMode: 'open-play',
        playerIds: players.map((p) => p.id),
        team1PlayerIds: [players[0].id, players[1].id],
        team2PlayerIds: [players[2].id, players[3].id],
        consecutiveWins: 0,
        selectionReasons: ['Waited longest'],
        mixedDoubles: false,
        status: 'completed',
        startedAt: Date.now(),
        completedAt: Date.now(),
      });

      const [preview] = await previewNextGames(sessionId);
      expect(preview.hasRepeatMatchup).toBe(true);
    });

    it('reports "too few waiting to avoid it" only when the pool is small', async () => {
      // Small pool: 4 players with a recent match → repeat + too few to avoid.
      const small = await joinPlayers('N', 4);
      const court = await db.courts
        .where('sessionId')
        .equals(sessionId)
        .and((c) => c.courtNumber === 1)
        .first();
      await db.matches.add({
        id: 'small-recent',
        sessionId,
        courtId: court!.id,
        gameMode: 'open-play',
        playerIds: small.map((p) => p.id),
        team1PlayerIds: [small[0].id, small[1].id],
        team2PlayerIds: [small[2].id, small[3].id],
        consecutiveWins: 0,
        selectionReasons: ['Waited longest'],
        mixedDoubles: false,
        status: 'completed',
        startedAt: Date.now(),
        completedAt: Date.now(),
      });

      const [smallPreview] = await previewNextGames(sessionId);
      expect(smallPreview.hasRepeatMatchup).toBe(true);
      expect(smallPreview.tooFewWaitingToAvoid).toBe(true);
      expect(smallPreview.playerIds).toHaveLength(4);

      // Large pool (>= threshold) with a repeat still flags the repeat but not
      // the "too few waiting" qualifier.
      const big = await joinPlayers('B', 8);
      await db.matches.add({
        id: 'big-recent',
        sessionId,
        courtId: court!.id,
        gameMode: 'open-play',
        playerIds: [big[0].id, big[1].id, big[2].id, big[3].id],
        team1PlayerIds: [big[0].id, big[1].id],
        team2PlayerIds: [big[2].id, big[3].id],
        consecutiveWins: 0,
        selectionReasons: ['Waited longest'],
        mixedDoubles: false,
        status: 'completed',
        startedAt: Date.now() + 1,
        completedAt: Date.now() + 1,
      });

      const bigPreviews = await previewNextGames(sessionId, 1);
      expect(bigPreviews).toHaveLength(1);
      expect(bigPreviews[0].hasRepeatMatchup).toBe(true);
      expect(bigPreviews[0].tooFewWaitingToAvoid).toBe(false);
    });
  });
});
