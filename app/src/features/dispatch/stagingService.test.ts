import { describe, it, expect, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';
import { db } from '../../db/db';
import { startSession } from '../session/sessionService';
import { getOrCreatePlayer, joinSolo, getReadyPlayerCount, getWaitingStacksWithPlayers } from '../queue/queueService';
import {
  cycleCandidateLineup,
  disbandStagedCourt,
  lockStagedPairs,
  pauseCourt,
  resumeCourt,
  runAutoFill,
  stageManualFoursome,
  startStagedCourt,
  swapStagedPlayer,
} from './stagingService';

describe('stagingService', () => {
  let sessionId: string;

  beforeEach(async () => {
    await db.delete();
    await db.open();
    const session = await startSession({ courtCount: 1 });
    sessionId = session.id;
  });

  async function joinFour(prefix: string) {
    const players = [];
    for (let i = 1; i <= 4; i++) {
      const p = await getOrCreatePlayer(`${prefix}${i}`, 'intermediate');
      players.push(p);
      await joinSolo(sessionId, p.id);
    }
    return players;
  }

  async function getCourt(courtNumber: number) {
    const court = await db.courts
      .where('sessionId')
      .equals(sessionId)
      .and((c) => c.courtNumber === courtNumber)
      .first();
    expect(court).toBeDefined();
    return court!;
  }

  describe('Staging vs. starting', () => {
    it('stages a candidate without creating a match or starting a timer', async () => {
      await joinFour('S');

      const staged = await runAutoFill(sessionId);
      expect(staged).toHaveLength(1);
      expect(staged[0].status).toBe('staged');
      expect(staged[0].activeMatchId).toBeUndefined();

      const assignment = staged[0].stagedAssignment!;
      expect(assignment.playerIds).toHaveLength(4);
      expect(assignment.selectionReasons).toContain('Waited longest');
      expect(assignment.auditTrail?.candidatePoolSize).toBe(4);

      // No Match exists and no stack has left the queue yet.
      expect(await db.matches.count()).toBe(0);
      const waiting = await db.stacks
        .where('sessionId')
        .equals(sessionId)
        .and((s) => s.status === 'waiting')
        .toArray();
      expect(waiting).toHaveLength(1);
      expect(waiting[0].playerIds).toHaveLength(4);
    });

    it('startStagedCourt commits the match, dispatches the stacks, and starts the clock', async () => {
      const players = await joinFour('T');
      await runAutoFill(sessionId);
      const court = await getCourt(1);

      const match = await startStagedCourt(court.id);
      expect(match).not.toBeNull();
      expect(match!.status).toBe('in_play');
      expect(match!.playerIds).toHaveLength(4);
      expect(match!.startedAt).toBeGreaterThan(0);

      const started = await getCourt(1);
      expect(started.status).toBe('in_play');
      expect(started.activeMatchId).toBe(match!.id);
      expect(started.stagedAssignment).toBeUndefined();

      const stacks = await db.stacks.where('sessionId').equals(sessionId).toArray();
      expect(stacks.every((s) => s.status === 'dispatched')).toBe(true);

      for (const p of players) {
        const stored = await db.players.get(p.id);
        expect(stored?.gamesPlayed).toBe(1);
      }
    });

    it('refuses to start a court that is not staged', async () => {
      const court = await getCourt(1);
      expect(await startStagedCourt(court.id)).toBeNull();
    });
  });

  describe('Another lineup', () => {
    it('cycles to a different foursome without ever repeating a rejected lineup', async () => {
      for (let i = 1; i <= 8; i++) {
        const p = await getOrCreatePlayer(`C${i}`, 'intermediate');
        await joinSolo(sessionId, p.id);
      }

      await runAutoFill(sessionId);
      const court = await getCourt(1);
      const seen = new Set<string>([court.stagedAssignment!.playerIds.slice().sort().join('|')]);

      for (let i = 0; i < 5; i++) {
        const next = await cycleCandidateLineup(court.id);
        expect(next).not.toBeNull();
        const key = next!.stagedAssignment!.playerIds.slice().sort().join('|');
        expect(seen.has(key)).toBe(false);
        seen.add(key);
        expect(next!.stagedAssignment!.playerIds).toHaveLength(4);
      }
    });

    it('keeps the current lineup when no alternative foursome exists', async () => {
      await joinFour('Only');
      await runAutoFill(sessionId);
      const court = await getCourt(1);
      const before = court.stagedAssignment!.playerIds.slice().sort();

      const next = await cycleCandidateLineup(court.id);
      expect(next).not.toBeNull();
      expect(next!.stagedAssignment!.playerIds.slice().sort()).toEqual(before);
    });
  });

  describe('Paused courts', () => {
    it('skips paused courts during Auto-fill and resumes back into rotation', async () => {
      const session = await startSession({ courtCount: 2 });
      sessionId = session.id;
      for (let i = 1; i <= 8; i++) {
        const p = await getOrCreatePlayer(`P${i}`, 'intermediate');
        await joinSolo(sessionId, p.id);
      }

      const court1 = await getCourt(1);
      await pauseCourt(court1.id);

      const staged = await runAutoFill(sessionId);
      expect(staged).toHaveLength(1);
      expect(staged[0].courtNumber).toBe(2);

      const paused = await getCourt(1);
      expect(paused.status).toBe('paused');
      expect(paused.stagedAssignment).toBeUndefined();

      await resumeCourt(paused.id);
      expect((await getCourt(1)).status).toBe('open');

      const restaged = await runAutoFill(sessionId);
      expect(restaged.map((c) => c.courtNumber)).toEqual([1]);
    });

    it('pauses a Staged court with its lineup intact and resumes it as Staged', async () => {
      await joinFour('P');
      await runAutoFill(sessionId);

      const court = await getCourt(1);
      await pauseCourt(court.id);
      const paused = await getCourt(1);
      expect(paused.status).toBe('paused');
      expect(paused.stagedAssignment).toBeDefined();

      await resumeCourt(paused.id);
      const resumed = await getCourt(1);
      expect(resumed.status).toBe('staged');
      expect(resumed.stagedAssignment?.playerIds).toEqual(paused.stagedAssignment?.playerIds);
    });

    it('does not restage a court that is already staged', async () => {
      await joinFour('R');
      await runAutoFill(sessionId);
      const first = await getCourt(1);

      const again = await runAutoFill(sessionId);
      expect(again).toHaveLength(0);
      expect((await getCourt(1)).stagedAssignment?.stagedAt).toBe(
        first.stagedAssignment!.stagedAt
      );
    });
  });

  describe('Queue integration', () => {
    it('hides staged players from the waiting line and restores them on disband', async () => {
      await joinFour('Q');
      expect(await getReadyPlayerCount(sessionId)).toBe(4);

      await runAutoFill(sessionId);
      // Players are staged, not waiting — nothing left to fill a court with.
      expect(await getReadyPlayerCount(sessionId)).toBe(0);

      const court = await getCourt(1);
      await disbandStagedCourt(court.id);

      const disbanded = await getCourt(1);
      expect(disbanded.status).toBe('open');
      expect(disbanded.stagedAssignment).toBeUndefined();
      expect(await getReadyPlayerCount(sessionId)).toBe(4);
    });
  });

  describe('Manual pick and swap', () => {
    it('stages exactly the four chosen waiting players', async () => {
      const players = [];
      for (let i = 1; i <= 6; i++) {
        const p = await getOrCreatePlayer(`M${i}`, 'intermediate');
        players.push(p);
        await joinSolo(sessionId, p.id);
      }

      const court = await getCourt(1);
      const chosen = [players[0].id, players[1].id, players[2].id, players[3].id];
      const staged = await stageManualFoursome(court.id, chosen);

      expect(staged?.status).toBe('staged');
      expect(staged?.stagedAssignment?.playerIds.slice().sort()).toEqual(chosen.slice().sort());
      expect(staged?.stagedAssignment?.selectionReasons).toContain('Manual pick');
      expect(await getReadyPlayerCount(sessionId)).toBe(2);
    });

    it('rejects a manual pick containing players staged on another court', async () => {
      const session = await startSession({ courtCount: 2 });
      sessionId = session.id;
      const players = [];
      for (let i = 1; i <= 4; i++) {
        const p = await getOrCreatePlayer(`X${i}`, 'intermediate');
        players.push(p);
        await joinSolo(sessionId, p.id);
      }

      const court1 = await getCourt(1);
      const court2 = await getCourt(2);
      await stageManualFoursome(court1.id, players.map((p) => p.id));

      const conflict = await stageManualFoursome(court2.id, players.map((p) => p.id));
      expect(conflict).toBeNull();
    });

    it('swaps a staged player for a waiting player and rebalances the teams', async () => {
      const players = [];
      for (let i = 1; i <= 6; i++) {
        const p = await getOrCreatePlayer(`W${i}`, 'intermediate');
        players.push(p);
        await joinSolo(sessionId, p.id);
      }

      const court = await getCourt(1);
      await stageManualFoursome(court.id, players.slice(0, 4).map((p) => p.id));

      const outgoing = players[0];
      const incoming = players[5];
      const swapped = await swapStagedPlayer(court.id, outgoing.id, incoming.id);

      expect(swapped).not.toBeNull();
      const ids = swapped!.stagedAssignment!.playerIds;
      expect(ids).not.toContain(outgoing.id);
      expect(ids).toContain(incoming.id);
      expect(ids).toHaveLength(4);

      const teams = [
        ...swapped!.stagedAssignment!.team1PlayerIds,
        ...swapped!.stagedAssignment!.team2PlayerIds,
      ].sort();
      expect(teams).toEqual(ids.slice().sort());

      // The replaced player is back on the visible waiting line while the
      // incoming player is held on the court: 6 players, 4 staged, 2 free.
      expect(await getReadyPlayerCount(sessionId)).toBe(2);
      const visible = await getWaitingStacksWithPlayers(sessionId);
      const visibleIds = visible.flatMap((s) => s.playerIds);
      expect(visibleIds).toContain(outgoing.id);
      expect(visibleIds).not.toContain(incoming.id);
    });
  });

  describe('Lock pairs', () => {
    it('locks a staged team whose partners share a waiting stack', async () => {
      await joinFour('L');
      await runAutoFill(sessionId);
      const court = await getCourt(1);

      const locked = await lockStagedPairs(court.id);
      expect(locked).toBeGreaterThanOrEqual(1);

      const stacks = await db.stacks.where('sessionId').equals(sessionId).toArray();
      const lock = stacks.find((s) => s.teamLockId);
      expect(lock).toBeDefined();

      const teams = [
        court.stagedAssignment!.team1PlayerIds.slice().sort(),
        court.stagedAssignment!.team2PlayerIds.slice().sort(),
      ];
      const lockedPair = lock!.teamLockPlayerIds!.slice().sort();
      expect(teams.some((team) => team.join('|') === lockedPair.join('|'))).toBe(true);
    });
  });

  describe('Game modes', () => {
    it('stages a Winner vs Loser Pools pair-vs-pair with pool reasons', async () => {
      const session = await startSession({ courtCount: 1, gameMode: 'winner-vs-loser-pools' });
      sessionId = session.id;

      const [w1, w2, w3, w4] = await Promise.all([
        getOrCreatePlayer('W1', 'intermediate'),
        getOrCreatePlayer('W2', 'intermediate'),
        getOrCreatePlayer('W3', 'intermediate'),
        getOrCreatePlayer('W4', 'intermediate'),
      ]);

      const now = Date.now();
      await db.stacks.bulkAdd([
        {
          id: 'stack-w1',
          sessionId,
          entryType: 'pair',
          playerIds: [w1.id, w2.id],
          pool: 'winners',
          queuedAt: now,
          status: 'waiting',
        },
        {
          id: 'stack-w2',
          sessionId,
          entryType: 'pair',
          playerIds: [w3.id, w4.id],
          pool: 'winners',
          queuedAt: now + 1,
          status: 'waiting',
        },
      ]);

      const staged = await runAutoFill(sessionId);
      expect(staged).toHaveLength(1);
      expect(staged[0].status).toBe('staged');
      expect(staged[0].stagedAssignment?.selectionReasons).toContain('Winners Pool Match');
      expect(await db.matches.count()).toBe(0);

      const match = await startStagedCourt(staged[0].id);
      expect(match).not.toBeNull();
      expect(match!.team1PlayerIds).toEqual([w1.id, w2.id]);
      expect(match!.team2PlayerIds).toEqual([w3.id, w4.id]);
    });

    it('stages the next scheduled Winner Takes All fixture and starts it on confirm', async () => {
      const session = await startSession({
        courtCount: 1,
        gameMode: 'winner-takes-all-round-robin',
      });
      sessionId = session.id;

      const [p1, p2, p3, p4] = await Promise.all([
        getOrCreatePlayer('T1A', 'intermediate'),
        getOrCreatePlayer('T1B', 'intermediate'),
        getOrCreatePlayer('T2A', 'intermediate'),
        getOrCreatePlayer('T2B', 'intermediate'),
      ]);

      await db.tournamentTeams.bulkAdd([
        { id: 'team-1', sessionId, name: 'Team 1', playerIds: [p1.id, p2.id], totalPoints: 0, pointsConceded: 0, wins: 0, losses: 0 },
        { id: 'team-2', sessionId, name: 'Team 2', playerIds: [p3.id, p4.id], totalPoints: 0, pointsConceded: 0, wins: 0, losses: 0 },
      ]);
      await db.tournamentFixtures.add({
        id: 'fix-1',
        sessionId,
        round: 1,
        team1Id: 'team-1',
        team2Id: 'team-2',
        status: 'scheduled',
      });

      const staged = await runAutoFill(sessionId);
      expect(staged).toHaveLength(1);
      expect(staged[0].stagedAssignment?.fixtureId).toBe('fix-1');
      expect((await db.tournamentFixtures.get('fix-1'))?.status).toBe('scheduled');

      const match = await startStagedCourt(staged[0].id);
      expect(match).not.toBeNull();

      const fixture = await db.tournamentFixtures.get('fix-1');
      expect(fixture?.status).toBe('in_play');
      expect(fixture?.matchId).toBe(match!.id);
      expect(fixture?.courtId).toBe(staged[0].id);
    });
  });
});
