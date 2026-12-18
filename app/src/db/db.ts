import Dexie, { type EntityTable } from 'dexie';

/**
 * PaddleQ domain model (ADR-0001). All enum values are kebab-case strings;
 * display labels live in `shared/display.ts`.
 */

export const GAME_MODES = [
  'open-play',
  'winner-vs-loser-pools',
  'winner-takes-all-round-robin',
] as const;
export type GameMode = (typeof GAME_MODES)[number];

export const SKILL_LEVELS = [
  'beginner',
  'low-intermediate',
  'intermediate',
  'high-intermediate',
  'advanced',
] as const;
export type SkillLevel = (typeof SKILL_LEVELS)[number];

export type Gender = 'any' | 'male' | 'female';

export type SessionStatus = 'lobby' | 'live' | 'ended';
export type RecordScoresMode = 'winners' | 'winners-and-scores';
export type SkillMixing = 'auto-balance' | 'manual' | 'gender-format';

export interface Session {
  id: string;
  name: string;
  status: SessionStatus;
  courtCount: number;
  gameMode: GameMode;
  recordScores: RecordScoresMode;
  targetScore: number;
  timeLimitMinutes?: number;
  pin: string;
  audioEnabled: boolean;
  autoFill: boolean;
  skillMixing: SkillMixing;
  startedAt: number;
  endedAt?: number;
}

export interface Player {
  id: string;
  name: string;
  skillLevel: SkillLevel;
  gender: Gender;
  gamesPlayed: number;
  wins: number;
  losses: number;
  createdAt: number;
}

export type CheckInState = 'not_here' | 'ready' | 'resting';

export interface SessionPlayer {
  id: string;
  sessionId: string;
  playerId: string;
  checkInState: CheckInState;
  joinedAt: number;
}

export type QueuePool = 'neutral' | 'winners' | 'losers';

export interface Stack {
  id: string;
  sessionId: string;
  entryType: 'solo' | 'pair' | 'foursome';
  playerIds: string[];
  teamLockId?: string;
  teamLockPlayerIds?: [string, string];
  queuedAt: number;
  status: 'waiting' | 'dispatched' | 'cancelled';
  pool?: QueuePool;
}

export interface TournamentTeam {
  id: string;
  sessionId: string;
  name: string;
  playerIds: [string, string];
  totalPoints: number;
  pointsConceded: number;
  wins: number;
  losses: number;
}

export interface TournamentFixture {
  id: string;
  sessionId: string;
  round: number;
  team1Id: string;
  team2Id: string;
  status: 'scheduled' | 'in_play' | 'completed';
  courtId?: string;
  matchId?: string;
  score1?: number;
  score2?: number;
  winnerTeamId?: string;
}

export type CourtStatus = 'open' | 'staged' | 'in_play' | 'paused';

/**
 * A draft foursome held on a `Staged` court: team pairings and Selection
 * Criteria exist, but no Match is created and no timer runs until the
 * organizer confirms with Start game.
 */
export interface StagedAssignment {
  playerIds: string[];
  team1PlayerIds: string[];
  team2PlayerIds: string[];
  selectionReasons: string[];
  stagedAt: number;
  /** Winner Takes All: the scheduled fixture this lineup will start. */
  fixtureId?: string;
  /** Dispatch Audit Trail carried over from candidate evaluation. */
  auditTrail?: DispatchAudit;
}

export interface Court {
  id: string;
  sessionId: string;
  courtNumber: number;
  courtGroupId?: string;
  status: CourtStatus;
  activeMatchId?: string;
  /** Draft lineup on a `Staged` court; absent on every other status. */
  stagedAssignment?: StagedAssignment;
  /** Candidate foursomes already rejected here via Another lineup. */
  rejectedCandidateKeys?: string[];
  updatedAt: number;
}

export type MatchStatus = 'in_play' | 'completed' | 'abandoned';

export interface EvaluatedFoursome {
  playerIds: string[];
  fifoScore: number;
  skillImbalance: number;
  noveltyPenalty: number;
}

export interface DispatchAudit {
  timestamp: number;
  candidatePoolSize: number;
  criteria: string[];
  evaluated: EvaluatedFoursome[];
}

export interface Match {
  id: string;
  sessionId: string;
  courtId: string;
  gameMode: GameMode;
  playerIds: string[];
  team1PlayerIds: string[];
  team2PlayerIds: string[];
  score1?: number;
  score2?: number;
  winningTeam?: 1 | 2;
  consecutiveWins: number;
  selectionReasons: string[];
  mixedDoubles: boolean;
  status: MatchStatus;
  auditTrail?: DispatchAudit;
  startedAt: number;
  completedAt?: number;
}

export type DeviceRole = 'kiosk' | 'scorer' | 'display' | 'checkin';

export interface DeviceLink {
  id: string;
  sessionId: string;
  role: DeviceRole;
  joinedAt: number;
}

export class PaddleQDatabase extends Dexie {
  sessions!: EntityTable<Session, 'id'>;
  players!: EntityTable<Player, 'id'>;
  sessionPlayers!: EntityTable<SessionPlayer, 'id'>;
  stacks!: EntityTable<Stack, 'id'>;
  courts!: EntityTable<Court, 'id'>;
  matches!: EntityTable<Match, 'id'>;
  deviceLinks!: EntityTable<DeviceLink, 'id'>;
  tournamentTeams!: EntityTable<TournamentTeam, 'id'>;
  tournamentFixtures!: EntityTable<TournamentFixture, 'id'>;

  constructor() {
    super('PaddleQDatabase');
    this.version(1).stores({
      sessions: 'id, status, startedAt',
      players: 'id, name, skillLevel',
      stacks: 'id, sessionId, status, queuedAt',
      courts: 'id, sessionId, courtNumber, status',
      matches: 'id, sessionId, courtId, startedAt, completedAt',
    });
    this.version(2).stores({
      sessionPlayers: 'id, sessionId, playerId, checkInState',
      deviceLinks: 'id, sessionId, role',
    });
    this.version(3).stores({
      tournamentTeams: 'id, sessionId',
      tournamentFixtures: 'id, sessionId, round, status',
    });
  }
}

export const db = new PaddleQDatabase();
