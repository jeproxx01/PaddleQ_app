import {
  db,
  type Court,
  type Match,
  type Player,
  type Session,
  type SessionPlayer,
  type Stack,
  type TournamentFixture,
  type TournamentTeam,
} from '../../db/db';

export interface SessionSnapshot {
  session: Session;
  players: Player[];
  sessionPlayers: SessionPlayer[];
  courts: Court[];
  matches: Match[];
  stacks: Stack[];
  tournamentTeams: TournamentTeam[];
  tournamentFixtures: TournamentFixture[];
  timestamp: number;
}

/**
 * Exports all Dexie records belonging to a session into a self-contained snapshot
 * that can be sent over a WebRTC data channel to Scorer and Display devices.
 */
export async function exportSessionSnapshot(
  sessionId: string
): Promise<SessionSnapshot | null> {
  const session = await db.sessions.get(sessionId);
  if (!session) return null;

  const [sessionPlayers, courts, matches, stacks, tournamentTeams, tournamentFixtures] =
    await Promise.all([
      db.sessionPlayers.where('sessionId').equals(sessionId).toArray(),
      db.courts.where('sessionId').equals(sessionId).toArray(),
      db.matches.where('sessionId').equals(sessionId).toArray(),
      db.stacks.where('sessionId').equals(sessionId).toArray(),
      db.tournamentTeams.where('sessionId').equals(sessionId).toArray(),
      db.tournamentFixtures.where('sessionId').equals(sessionId).toArray(),
    ]);

  const playerIds = new Set<string>();
  for (const sp of sessionPlayers) playerIds.add(sp.playerId);
  for (const m of matches) m.playerIds.forEach((id) => playerIds.add(id));
  for (const s of stacks) s.playerIds.forEach((id) => playerIds.add(id));
  for (const t of tournamentTeams) t.playerIds.forEach((id) => playerIds.add(id));

  const players =
    playerIds.size > 0
      ? await db.players.where('id').anyOf(Array.from(playerIds)).toArray()
      : [];

  return {
    session,
    players,
    sessionPlayers,
    courts,
    matches,
    stacks,
    tournamentTeams,
    tournamentFixtures,
    timestamp: Date.now(),
  };
}

/**
 * Atomically applies a Kiosk-authored SessionSnapshot into the local IndexedDB
 * store on a linked Scorer or Display device.
 */
export async function applySessionSnapshot(snapshot: SessionSnapshot): Promise<void> {
  const sessionId = snapshot.session.id;

  await db.transaction(
    'rw',
    [
      db.sessions,
      db.players,
      db.sessionPlayers,
      db.courts,
      db.matches,
      db.stacks,
      db.tournamentTeams,
      db.tournamentFixtures,
    ],
    async () => {
      await db.sessions.put(snapshot.session);
      if (snapshot.players.length > 0) {
        await db.players.bulkPut(snapshot.players);
      }

      const replaceSessionTable = async <T extends { sessionId: string }>(
        table: {
          where: (index: string) => { equals: (val: string) => { delete: () => Promise<number> } };
          bulkPut: (items: T[]) => Promise<unknown>;
        },
        rows: T[]
      ) => {
        await table.where('sessionId').equals(sessionId).delete();
        if (rows.length > 0) {
          await table.bulkPut(rows);
        }
      };

      await replaceSessionTable(db.sessionPlayers, snapshot.sessionPlayers);
      await replaceSessionTable(db.courts, snapshot.courts);
      await replaceSessionTable(db.matches, snapshot.matches);
      await replaceSessionTable(db.stacks, snapshot.stacks);
      await replaceSessionTable(db.tournamentTeams, snapshot.tournamentTeams);
      await replaceSessionTable(db.tournamentFixtures, snapshot.tournamentFixtures);
    }
  );
}
