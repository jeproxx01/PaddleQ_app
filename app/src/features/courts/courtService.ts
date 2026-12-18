import { db, Court, Player, StagedAssignment } from '../../db/db';

export interface CourtWithMatch extends Court {
  activeMatch?: {
    id: string;
    startedAt: number;
    consecutiveWins: number;
    selectionReasons: string[];
    players: Player[];
    team1: Player[];
    team2: Player[];
  };
  /** Resolved draft lineup of a `Staged` court (players are not yet in play). */
  staged?: {
    assignment: StagedAssignment;
    players: Player[];
    team1: Player[];
    team2: Player[];
  };
}

export async function getCourtsWithMatches(sessionId: string): Promise<CourtWithMatch[]> {
  const courts = (await db.courts.where('sessionId').equals(sessionId).toArray()).sort(
    (a, b) => a.courtNumber - b.courtNumber
  );

  const courtsWithMatches: CourtWithMatch[] = [];

  for (const court of courts) {
    if (court.stagedAssignment) {
      const assignment = court.stagedAssignment;
      const players = await db.players.where('id').anyOf(assignment.playerIds).toArray();
      const playerMap = new Map(players.map((p) => [p.id, p]));
      const resolve = (ids: string[]) =>
        ids.map((id) => playerMap.get(id)).filter((p): p is Player => Boolean(p));

      courtsWithMatches.push({
        ...court,
        staged: {
          assignment,
          players: resolve(assignment.playerIds),
          team1: resolve(assignment.team1PlayerIds),
          team2: resolve(assignment.team2PlayerIds),
        },
      });
      continue;
    }

    if (court.activeMatchId) {
      const match = await db.matches.get(court.activeMatchId);
      if (match) {
        const players = await db.players.where('id').anyOf(match.playerIds).toArray();
        const playerMap = new Map(players.map((p) => [p.id, p]));

        const allPlayers = match.playerIds.map((id) => playerMap.get(id)!).filter(Boolean);
        const team1 = match.team1PlayerIds.map((id) => playerMap.get(id)!).filter(Boolean);
        const team2 = match.team2PlayerIds.map((id) => playerMap.get(id)!).filter(Boolean);

        courtsWithMatches.push({
          ...court,
          activeMatch: {
            id: match.id,
            startedAt: match.startedAt,
            consecutiveWins: match.consecutiveWins,
            selectionReasons: match.selectionReasons,
            players: allPlayers,
            team1,
            team2,
          },
        });
        continue;
      }
    }

    courtsWithMatches.push({ ...court });
  }

  return courtsWithMatches;
}

export async function assignMatchToCourt(courtId: string, matchId: string): Promise<void> {
  await db.courts.update(courtId, {
    status: 'in_play',
    activeMatchId: matchId,
    stagedAssignment: undefined,
    rejectedCandidateKeys: undefined,
    updatedAt: Date.now(),
  });
}

export async function clearCourt(courtId: string): Promise<void> {
  await db.courts.update(courtId, {
    status: 'open',
    activeMatchId: undefined,
    stagedAssignment: undefined,
    rejectedCandidateKeys: undefined,
    updatedAt: Date.now(),
  });
}

/** Every player id currently held on a `Staged` court of this session. */
export async function getStagedPlayerIds(sessionId: string): Promise<Set<string>> {
  const stagedCourts = await db.courts
    .where('sessionId')
    .equals(sessionId)
    .and((c) => c.status === 'staged' && Boolean(c.stagedAssignment))
    .toArray();

  const ids = new Set<string>();
  for (const court of stagedCourts) {
    for (const id of court.stagedAssignment?.playerIds ?? []) ids.add(id);
  }
  return ids;
}

/** Player ids staged on any court *other* than `excludeCourtId`. */
export async function getStagedPlayerIdsExcept(
  sessionId: string,
  excludeCourtId: string
): Promise<Set<string>> {
  const ids = await getStagedPlayerIds(sessionId);
  const own = await db.courts.get(excludeCourtId);
  for (const id of own?.stagedAssignment?.playerIds ?? []) ids.delete(id);
  return ids;
}
