import { db } from '../../db/db';
import type { Court, DispatchAudit, Match, Player, StagedAssignment } from '../../db/db';
import {
  buildAuditTrail,
  buildQueueContext,
  candidateKey,
  evaluateCandidateFoursomes,
  isMixedDoubles,
  markStacksDispatched,
  REASON_WAITED_LONGEST,
  selectBestCandidate,
} from './dispatchEngine';
import { getStagedPlayerIds, getStagedPlayerIdsExcept } from '../courts/courtService';

/**
 * Court Staging service (P1 ticket #02).
 *
 * Staging places a candidate foursome onto an `Open` court in `Staged`
 * (`ready to start`) state — no Match, no timer, no audio call. The organizer
 * reviews Selection Criteria, swaps players, requests Another lineup, and then
 * confirms with `Start game`, which is the only path that commits the Match,
 * marks the stacks dispatched, and (via the caller) fires the court call.
 *
 * `Paused` courts are held out of the auto-fill rotation entirely.
 */

const MIN_PLAYERS_PER_COURT = 4;
const REASON_MANUAL_PICK = 'Manual pick';

export interface StagedCandidate {
  playerIds: string[];
  team1PlayerIds: string[];
  team2PlayerIds: string[];
  selectionReasons: string[];
  mixedDoubles: boolean;
  fixtureId?: string;
  auditTrail?: DispatchAudit;
}

async function getBusyPlayerIds(sessionId: string, extra: Set<string>): Promise<Set<string>> {
  const activeMatches = (
    await db.matches.where('sessionId').equals(sessionId).toArray()
  ).filter((m) => m.status === 'in_play');

  const busy = new Set(activeMatches.flatMap((m) => m.playerIds));
  for (const id of extra) busy.add(id);
  return busy;
}

/** Winner Takes All: the next scheduled fixture whose teams are all free. */
async function findTournamentCandidate(
  sessionId: string,
  excludePlayerIds: Set<string>,
  rejectedKeys: Set<string>
): Promise<StagedCandidate | null> {
  const fixtures = (
    await db.tournamentFixtures.where('sessionId').equals(sessionId).toArray()
  )
    .filter((f) => f.status === 'scheduled')
    .sort((a, b) => a.round - b.round);

  if (fixtures.length === 0) return null;

  const busyIds = await getBusyPlayerIds(sessionId, excludePlayerIds);

  for (const fixture of fixtures) {
    if (rejectedKeys.has(`fixture:${fixture.id}`)) continue;

    const team1 = await db.tournamentTeams.get(fixture.team1Id);
    const team2 = await db.tournamentTeams.get(fixture.team2Id);
    if (!team1 || !team2) continue;

    const pids = [...team1.playerIds, ...team2.playerIds];
    if (pids.some((id) => busyIds.has(id))) continue;

    return {
      playerIds: pids,
      team1PlayerIds: [...team1.playerIds],
      team2PlayerIds: [...team2.playerIds],
      selectionReasons: [
        `Round ${fixture.round} Tournament Fixture`,
        `${team1.name} vs ${team2.name}`,
      ],
      mixedDoubles: false,
      fixtureId: fixture.id,
    };
  }

  return null;
}

/** Winner vs Loser Pools: the first free pair-vs-pair from a pool. */
async function findPoolCandidate(
  sessionId: string,
  excludePlayerIds: Set<string>,
  rejectedKeys: Set<string>
): Promise<StagedCandidate | null> {
  const waitingStacks = (
    await db.stacks.where('sessionId').equals(sessionId).toArray()
  )
    .filter((s) => s.status === 'waiting')
    .sort((a, b) => a.queuedAt - b.queuedAt);

  const busyIds = await getBusyPlayerIds(sessionId, excludePlayerIds);

  for (const pool of ['winners', 'losers'] as const) {
    const poolStacks = waitingStacks.filter(
      (s) =>
        s.pool === pool &&
        s.playerIds.length === 2 &&
        !s.playerIds.some((id) => busyIds.has(id))
    );

    for (let i = 0; i < poolStacks.length; i++) {
      for (let j = i + 1; j < poolStacks.length; j++) {
        const pids = [...poolStacks[i].playerIds, ...poolStacks[j].playerIds];
        if (rejectedKeys.has(candidateKey(pids))) continue;

        return {
          playerIds: pids,
          team1PlayerIds: [...poolStacks[i].playerIds],
          team2PlayerIds: [...poolStacks[j].playerIds],
          selectionReasons: [
            pool === 'winners' ? 'Winners Pool Match' : 'Losers Pool Match',
            REASON_WAITED_LONGEST,
          ],
          mixedDoubles: false,
        };
      }
    }
  }

  return null;
}

/** Open Play (and pools fallback): the top-ranked foursome from the queue. */
async function findOpenPlayCandidate(
  sessionId: string,
  excludePlayerIds: Set<string>,
  rejectedKeys: Set<string>
): Promise<StagedCandidate | null> {
  const ctx = await buildQueueContext(sessionId, excludePlayerIds);
  const choice = selectBestCandidate(ctx, rejectedKeys);
  if (!choice) return null;

  const selectionReasons = [REASON_WAITED_LONGEST, ...choice.scored.reasons];
  return {
    playerIds: choice.scored.players.map((p) => p.id),
    team1PlayerIds: choice.scored.team1.map((p) => p.id),
    team2PlayerIds: choice.scored.team2.map((p) => p.id),
    selectionReasons,
    mixedDoubles: isMixedDoubles(choice.scored.players),
    auditTrail: buildAuditTrail(choice, selectionReasons),
  };
}

export async function findCandidate(
  sessionId: string,
  excludePlayerIds: Set<string>,
  rejectedKeys: Set<string>
): Promise<StagedCandidate | null> {
  const session = await db.sessions.get(sessionId);
  if (!session) return null;

  if (session.gameMode === 'winner-takes-all-round-robin') {
    return findTournamentCandidate(sessionId, excludePlayerIds, rejectedKeys);
  }

  if (session.gameMode === 'winner-vs-loser-pools') {
    const poolCandidate = await findPoolCandidate(sessionId, excludePlayerIds, rejectedKeys);
    if (poolCandidate) return poolCandidate;
  }

  return findOpenPlayCandidate(sessionId, excludePlayerIds, rejectedKeys);
}

async function applyStagedAssignment(
  court: Court,
  candidate: StagedCandidate,
  rejectedCandidateKeys: string[]
): Promise<Court> {
  const now = Date.now();
  const assignment: StagedAssignment = {
    playerIds: candidate.playerIds,
    team1PlayerIds: candidate.team1PlayerIds,
    team2PlayerIds: candidate.team2PlayerIds,
    selectionReasons: candidate.selectionReasons,
    stagedAt: now,
    fixtureId: candidate.fixtureId,
    auditTrail: candidate.auditTrail,
  };

  await db.courts.update(court.id, {
    status: 'staged',
    stagedAssignment: assignment,
    rejectedCandidateKeys,
    updatedAt: now,
  });

  return (await db.courts.get(court.id)) ?? { ...court, status: 'staged', stagedAssignment: assignment };
}

/**
 * Stages the best available candidate onto every `Open` court of the session —
 * the Auto-fill / Fill all courts behaviour. Paused, Staged, and In Play courts
 * are skipped, and each staging round excludes players already staged elsewhere
 * so no player is ever held on two courts at once.
 */
export async function runAutoFill(sessionId: string): Promise<Court[]> {
  const session = await db.sessions.get(sessionId);
  if (!session) return [];

  const openCourts = (await db.courts.where('sessionId').equals(sessionId).toArray())
    .filter((c) => c.status === 'open')
    .sort((a, b) => a.courtNumber - b.courtNumber);

  const staged: Court[] = [];
  for (const court of openCourts) {
    const next = await stageCourt(court.id);
    if (next) staged.push(next);
  }
  return staged;
}

/** Stages the best available candidate onto one `Open` court (`Fill` button). */
export async function stageCourt(courtId: string): Promise<Court | null> {
  const court = await db.courts.get(courtId);
  if (!court || court.status !== 'open') return null;

  const excludePlayerIds = await getStagedPlayerIdsExcept(court.sessionId, courtId);
  const candidate = await findCandidate(
    court.sessionId,
    excludePlayerIds,
    new Set(court.rejectedCandidateKeys ?? [])
  );
  if (!candidate) return null;

  return applyStagedAssignment(court, candidate, []);
}

/**
 * Rejects the current candidate and stages the next-best valid foursome
 * (`Another lineup`). Rejected lineups are remembered per court so cycling
 * never repeats one; when no alternative exists the current lineup is kept.
 */
export async function cycleCandidateLineup(courtId: string): Promise<Court | null> {
  const court = await db.courts.get(courtId);
  const current = court?.stagedAssignment;
  if (!court || court.status !== 'staged' || !current) return null;

  const rejected = new Set(court.rejectedCandidateKeys ?? []);
  rejected.add(candidateKey(current.playerIds));
  if (current.fixtureId) rejected.add(`fixture:${current.fixtureId}`);

  const excludePlayerIds = await getStagedPlayerIdsExcept(court.sessionId, courtId);
  const next = await findCandidate(court.sessionId, excludePlayerIds, rejected);
  if (!next) return court;

  return applyStagedAssignment(court, next, [...rejected]);
}

/**
 * Confirms a `Staged` lineup: creates the Match (timer starts at 00:00),
 * frees the court into `In Play`, marks the players' stacks dispatched, and
 * resolves the Winner Takes All fixture when one is staged.
 *
 * The caller fires the audio call and on-screen court-call flash.
 */
export async function startStagedCourt(courtId: string): Promise<Match | null> {
  const court = await db.courts.get(courtId);
  const assignment = court?.stagedAssignment;
  if (!court || court.status !== 'staged' || !assignment) return null;

  const session = await db.sessions.get(court.sessionId);
  if (!session) return null;

  const players = await db.players.where('id').anyOf(assignment.playerIds).toArray();
  if (players.length !== assignment.playerIds.length) return null;

  const now = Date.now();
  const match: Match = {
    id: crypto.randomUUID(),
    sessionId: session.id,
    courtId: court.id,
    gameMode: session.gameMode,
    playerIds: [...assignment.playerIds],
    team1PlayerIds: [...assignment.team1PlayerIds],
    team2PlayerIds: [...assignment.team2PlayerIds],
    consecutiveWins: 0,
    selectionReasons: [...assignment.selectionReasons],
    mixedDoubles: assignment.fixtureId ? false : isMixedDoubles(players),
    status: 'in_play',
    auditTrail: assignment.auditTrail,
    startedAt: now,
  };

  await db.matches.add(match);
  await db.courts.update(court.id, {
    status: 'in_play',
    activeMatchId: match.id,
    stagedAssignment: undefined,
    rejectedCandidateKeys: undefined,
    updatedAt: now,
  });

  if (assignment.fixtureId) {
    await db.tournamentFixtures.update(assignment.fixtureId, {
      status: 'in_play',
      courtId: court.id,
      matchId: match.id,
    });
  }

  await markStacksDispatched(session.id, match.playerIds);
  await Promise.all(
    players.map((p) => db.players.update(p.id, { gamesPlayed: (p.gamesPlayed ?? 0) + 1 }))
  );

  return match;
}

/** Disbands a `Staged` lineup; its players return to the visible waiting line. */
export async function disbandStagedCourt(courtId: string): Promise<void> {
  const court = await db.courts.get(courtId);
  if (!court || court.status !== 'staged') return;

  await db.courts.update(courtId, {
    status: 'open',
    stagedAssignment: undefined,
    rejectedCandidateKeys: undefined,
    updatedAt: Date.now(),
  });
}

/** Holds an `Open` or `Staged` court out of the auto-fill rotation. */
export async function pauseCourt(courtId: string): Promise<void> {
  const court = await db.courts.get(courtId);
  if (!court || (court.status !== 'open' && court.status !== 'staged')) return;

  await db.courts.update(courtId, { status: 'paused', updatedAt: Date.now() });
}

/** Returns a `Paused` court to `Staged` (lineup retained) or `Open`. */
export async function resumeCourt(courtId: string): Promise<void> {
  const court = await db.courts.get(courtId);
  if (!court || court.status !== 'paused') return;

  await db.courts.update(courtId, {
    status: court.stagedAssignment ? 'staged' : 'open',
    updatedAt: Date.now(),
  });
}

/**
 * Locks the staged pairings (`···` → Lock pairs): each staged team whose two
 * partners already share a waiting Stack becomes a Team Lock. Returns the
 * number of pairs locked.
 */
export async function lockStagedPairs(courtId: string): Promise<number> {
  const court = await db.courts.get(courtId);
  const assignment = court?.stagedAssignment;
  if (!court || court.status !== 'staged' || !assignment) return 0;

  const waitingStacks = (
    await db.stacks.where('sessionId').equals(court.sessionId).toArray()
  ).filter((s) => s.status === 'waiting');

  let locked = 0;
  for (const teamIds of [assignment.team1PlayerIds, assignment.team2PlayerIds]) {
    if (teamIds.length !== 2) continue;

    const stack = waitingStacks.find(
      (s) => !s.teamLockId && teamIds.every((id) => s.playerIds.includes(id))
    );
    if (!stack) continue;

    await db.stacks.update(stack.id, {
      teamLockId: crypto.randomUUID(),
      teamLockPlayerIds: [teamIds[0], teamIds[1]] as [string, string],
    });
    locked++;
  }

  return locked;
}

/** All waiting players that are not held on a Staged court. */
async function getAvailableWaitingPlayers(sessionId: string): Promise<Player[]> {
  const staged = await getStagedPlayerIds(sessionId);
  const waitingStacks = (
    await db.stacks.where('sessionId').equals(sessionId).toArray()
  ).filter((s) => s.status === 'waiting');

  const ids = Array.from(
    new Set(waitingStacks.flatMap((s) => s.playerIds)).values()
  ).filter((id) => !staged.has(id));
  if (ids.length === 0) return [];

  const players = await db.players.where('id').anyOf(ids).toArray();
  return players;
}

async function findTeamLockPairs(sessionId: string, playerIds: string[]): Promise<[string, string][]> {
  const waitingStacks = (
    await db.stacks.where('sessionId').equals(sessionId).toArray()
  ).filter((s) => s.status === 'waiting');

  const locks: [string, string][] = [];
  for (const stack of waitingStacks) {
    const lock =
      stack.teamLockPlayerIds ??
      (stack.teamLockId
        ? ([stack.playerIds[0], stack.playerIds[1]] as [string, string])
        : undefined);
    if (lock && lock.every((id) => playerIds.includes(id))) locks.push(lock);
  }
  return locks;
}

/**
 * Manual override (`Pick / Swap Players`): stages exactly the four chosen
 * waiting players onto an `Open` court with balanced teams.
 */
export async function stageManualFoursome(
  courtId: string,
  playerIds: string[]
): Promise<Court | null> {
  const court = await db.courts.get(courtId);
  if (!court || court.status !== 'open') return null;
  if (playerIds.length !== MIN_PLAYERS_PER_COURT || new Set(playerIds).size !== MIN_PLAYERS_PER_COURT) {
    return null;
  }

  const available = await getAvailableWaitingPlayers(court.sessionId);
  const availableIds = new Set(available.map((p) => p.id));
  if (playerIds.some((id) => !availableIds.has(id))) return null;

  const four = playerIds.map((id) => available.find((p) => p.id === id)!);
  const teamLockPairs = await findTeamLockPairs(court.sessionId, playerIds);
  const evaluation = evaluateCandidateFoursomes(four, [], teamLockPairs);

  return applyStagedAssignment(
    court,
    {
      playerIds: [...playerIds],
      team1PlayerIds: evaluation.team1.map((p) => p.id),
      team2PlayerIds: evaluation.team2.map((p) => p.id),
      selectionReasons: [REASON_MANUAL_PICK, ...evaluation.reasons],
      mixedDoubles: isMixedDoubles(four),
    },
    []
  );
}

/**
 * Swaps one staged player for a waiting player (`Change`), then rebalances the
 * teams while honouring Team Locks. The replaced player returns to the queue.
 */
export async function swapStagedPlayer(
  courtId: string,
  outPlayerId: string,
  inPlayerId: string
): Promise<Court | null> {
  const court = await db.courts.get(courtId);
  const assignment = court?.stagedAssignment;
  if (!court || court.status !== 'staged' || !assignment) return null;
  if (!assignment.playerIds.includes(outPlayerId) || outPlayerId === inPlayerId) return null;

  const available = await getAvailableWaitingPlayers(court.sessionId);
  const incoming = available.find((p) => p.id === inPlayerId);
  if (!incoming) return null;

  const nextPlayerIds = assignment.playerIds.map((id) => (id === outPlayerId ? inPlayerId : id));
  const nextPlayers = await db.players.where('id').anyOf(nextPlayerIds).toArray();
  const four = nextPlayerIds
    .map((id) => nextPlayers.find((p) => p.id === id))
    .filter((p): p is Player => Boolean(p));
  if (four.length !== MIN_PLAYERS_PER_COURT) return null;

  const teamLockPairs = await findTeamLockPairs(court.sessionId, nextPlayerIds);
  const evaluation = evaluateCandidateFoursomes(four, [], teamLockPairs);

  const now = Date.now();
  await db.courts.update(courtId, {
    stagedAssignment: {
      ...assignment,
      playerIds: nextPlayerIds,
      team1PlayerIds: evaluation.team1.map((p) => p.id),
      team2PlayerIds: evaluation.team2.map((p) => p.id),
      selectionReasons: [REASON_MANUAL_PICK, ...evaluation.reasons],
      stagedAt: now,
    },
    updatedAt: now,
  });

  return (await db.courts.get(courtId)) ?? null;
}
