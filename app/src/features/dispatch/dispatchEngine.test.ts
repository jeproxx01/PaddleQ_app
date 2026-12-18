import { describe, it, expect, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';
import { db } from '../../db/db';
import { startSession } from '../session/sessionService';
import { getOrCreatePlayer, joinSolo, joinPair } from '../queue/queueService';
import {
  buildQueueContext,
  candidateKey,
  evaluateCandidateFoursomes,
  dispatchStack,
  selectBestCandidate,
} from './dispatchEngine';
import { stageCourt } from './stagingService';

describe('dispatchEngine', () => {
  let sessionId: string;

  beforeEach(async () => {
    await db.delete();
    await db.open();
    const session = await startSession({ courtCount: 2 });
    sessionId = session.id;
  });

  describe('Candidate selection', () => {
    it('selects nothing when fewer than 4 players are waiting', async () => {
      const p1 = await getOrCreatePlayer('P1', 'beginner');
      const p2 = await getOrCreatePlayer('P2', 'intermediate');
      await joinPair(sessionId, p1.id, p2.id);

      const ctx = await buildQueueContext(sessionId);
      expect(selectBestCandidate(ctx)).toBeNull();
    });

    it('picks the oldest waiting players and never lets the 16th jump the line', async () => {
      const playerList = [];
      for (let i = 1; i <= 16; i++) {
        const skill = i === 16 ? 'advanced' : 'beginner';
        const p = await getOrCreatePlayer(`Player ${i}`, skill);
        playerList.push(p);
        await joinSolo(sessionId, p.id);
      }

      const choice = selectBestCandidate(await buildQueueContext(sessionId));
      expect(choice).not.toBeNull();

      const selectedIds = choice!.scored.players.map((p) => p.id);
      expect(selectedIds).toHaveLength(4);
      // Player 16 sits outside the first-14 window, so the advanced player
      // can never jump ahead of the FIFO backbone.
      expect(selectedIds).not.toContain(playerList[15].id);
      expect(selectedIds).toEqual(
        expect.arrayContaining([playerList[0].id, playerList[1].id])
      );
    });

    it('keeps Team Lock pairs atomic in the selected candidate', async () => {
      const p1 = await getOrCreatePlayer('Partner 1', 'advanced');
      const p2 = await getOrCreatePlayer('Partner 2', 'advanced');
      await joinPair(sessionId, p1.id, p2.id);

      const p3 = await getOrCreatePlayer('Solo 1', 'beginner');
      const p4 = await getOrCreatePlayer('Solo 2', 'beginner');
      await joinSolo(sessionId, p3.id);
      await joinSolo(sessionId, p4.id);

      const choice = selectBestCandidate(await buildQueueContext(sessionId));
      expect(choice).not.toBeNull();

      const team1 = choice!.scored.team1.map((p) => p.id);
      const team2 = choice!.scored.team2.map((p) => p.id);
      const together =
        team1.includes(p1.id) && team1.includes(p2.id)
          ? true
          : team2.includes(p1.id) && team2.includes(p2.id);
      expect(together).toBe(true);
    });

    it('excludes players already staged on another court', async () => {
      const players = [];
      for (let i = 1; i <= 6; i++) {
        const p = await getOrCreatePlayer(`P${i}`, 'intermediate');
        players.push(p);
        await joinSolo(sessionId, p.id);
      }

      const ctx = await buildQueueContext(sessionId, new Set([players[0].id, players[1].id]));
      const choice = selectBestCandidate(ctx);
      expect(choice).not.toBeNull();

      const selectedIds = choice!.scored.players.map((p) => p.id);
      expect(selectedIds).not.toContain(players[0].id);
      expect(selectedIds).not.toContain(players[1].id);
      expect(selectedIds).toHaveLength(4);
    });

    it('skips candidate foursomes listed in rejectedKeys (Another lineup)', async () => {
      const players = [];
      for (let i = 1; i <= 5; i++) {
        const p = await getOrCreatePlayer(`R${i}`, 'intermediate');
        players.push(p);
        await joinSolo(sessionId, p.id);
      }

      const ctx = await buildQueueContext(sessionId);
      const first = selectBestCandidate(ctx);
      expect(first).not.toBeNull();

      const rejected = new Set([candidateKey(first!.scored.players.map((p) => p.id))]);
      const second = selectBestCandidate(ctx, rejected);
      expect(second).not.toBeNull();
      expect(candidateKey(second!.scored.players.map((p) => p.id))).not.toBe(
        candidateKey(first!.scored.players.map((p) => p.id))
      );

      // With only 5 players every candidate is now rejected.
      const allKeys = new Set<string>();
      for (let i = 0; i < 5; i++) {
        for (let j = i + 1; j < 5; j++) {
          for (let k = j + 1; k < 5; k++) {
            for (let l = k + 1; l < 5; l++) {
              allKeys.add(
                candidateKey([players[i].id, players[j].id, players[k].id, players[l].id])
              );
            }
          }
        }
      }
      const none = selectBestCandidate(ctx, allKeys);
      expect(none).toBeNull();
    });
  });

  describe('Skill balancing and partner/opponent novelty evaluation', () => {
    const makePlayer = (id: string, skillLevel: 'advanced' | 'beginner' | 'intermediate') => ({
      id,
      name: id,
      skillLevel,
      gender: 'any' as const,
      gamesPlayed: 0,
      wins: 0,
      losses: 0,
      createdAt: 0,
    });

    it('balances teams evenly across five skill tiers', () => {
      const pA = makePlayer('a', 'advanced');
      const pB = makePlayer('b', 'advanced');
      const pC = makePlayer('c', 'beginner');
      const pD = makePlayer('d', 'beginner');

      const result = evaluateCandidateFoursomes([pA, pB, pC, pD], [], []);
      // Rather than Adv+Adv vs Beg+Beg (diff 4), it should balance Adv+Beg vs Adv+Beg (diff 0)
      expect(result.team1.map((p) => p.skillLevel).sort()).toEqual(['advanced', 'beginner']);
      expect(result.team2.map((p) => p.skillLevel).sort()).toEqual(['advanced', 'beginner']);
      expect(result.reasons).toContain('Skill mix balanced');
    });

    it('emits partner and opponent novelty reasons when no recent repeats exist', () => {
      const players = [makePlayer('a', 'beginner'), makePlayer('b', 'beginner'), makePlayer('c', 'beginner'), makePlayer('d', 'beginner')];

      const result = evaluateCandidateFoursomes(players, [], []);
      expect(result.reasons).toContain('New partners');
      expect(result.reasons).toContain('No repeat opponents');
    });

    it('suppresses novelty reasons when all four players recently faced each other', () => {
      const players = [makePlayer('a', 'beginner'), makePlayer('b', 'beginner'), makePlayer('c', 'beginner'), makePlayer('d', 'beginner')];

      // A recent match had A+B vs C+D, so every partner and opponent pair repeats.
      const recent = [{ team1PlayerIds: ['a', 'b'], team2PlayerIds: ['c', 'd'] }];
      const result = evaluateCandidateFoursomes(players, recent, []);

      expect(result.reasons).toContain('Skill mix balanced');
      expect(result.reasons).not.toContain('New partners');
      expect(result.reasons).not.toContain('No repeat opponents');
    });
  });

  describe('Manual dispatch', () => {
    it('dispatches a specific complete stack on demand', async () => {
      const players = await Promise.all([
        getOrCreatePlayer('A', 'beginner'),
        getOrCreatePlayer('B', 'beginner'),
        getOrCreatePlayer('C', 'beginner'),
        getOrCreatePlayer('D', 'beginner'),
      ]);
      let stackId: string | undefined;
      for (const p of players) {
        const s = await joinSolo(sessionId, p.id);
        stackId = s.id; // solos merge into one 4/4 stack
      }

      const fullStack = await db.stacks.get(stackId!);
      expect(fullStack?.playerIds).toHaveLength(4);

      const match = await dispatchStack(sessionId, stackId!);
      expect(match).not.toBeNull();
      expect(match!.playerIds).toHaveLength(4);
      expect(match!.status).toBe('in_play');

      const court1 = await db.courts
        .where('sessionId')
        .equals(sessionId)
        .and((c) => c.courtNumber === 1)
        .first();
      expect(court1?.status).toBe('in_play');
      expect(court1?.activeMatchId).toBe(match!.id);

      const stack = await db.stacks.get(stackId!);
      expect(stack?.status).toBe('dispatched');
    });

    it('returns null for an incomplete stack', async () => {
      const p1 = await getOrCreatePlayer('Solo A', 'beginner');
      const p2 = await getOrCreatePlayer('Solo B', 'beginner');
      await joinSolo(sessionId, p1.id);
      const stack = await joinSolo(sessionId, p2.id);

      const match = await dispatchStack(sessionId, stack.id);
      expect(match).toBeNull();
    });

    it('refuses to double-book players already staged on a court', async () => {
      const players = [];
      for (let i = 1; i <= 4; i++) {
        const p = await getOrCreatePlayer(`S${i}`, 'intermediate');
        players.push(p);
        await joinSolo(sessionId, p.id);
      }
      const stack = await db.stacks
        .where('sessionId')
        .equals(sessionId)
        .and((s) => s.status === 'waiting')
        .first();
      expect(stack?.playerIds).toHaveLength(4);

      const staged = await stageCourt(
        (
          await db.courts
            .where('sessionId')
            .equals(sessionId)
            .and((c) => c.courtNumber === 1)
            .first()
        )!.id
      );
      expect(staged?.status).toBe('staged');

      const match = await dispatchStack(sessionId, stack!.id);
      expect(match).toBeNull();
    });
  });
});
