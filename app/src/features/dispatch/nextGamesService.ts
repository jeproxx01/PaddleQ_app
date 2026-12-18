import { type Player } from '../../db/db';
import { getStagedPlayerIds } from '../courts/courtService';
import { buildQueueContext, candidateKey, selectBestCandidate } from './dispatchEngine';

/**
 * "Next games" preview for the Queue Drawer (ticket #03).
 *
 * Produces the ranked list of upcoming candidate foursomes that Auto-fill would
 * stage next — the `#1`, `#2`, `#3` … previews shown in the Command Center's
 * right-hand drawer. Each preview re-runs candidate selection against the
 * remaining waiting pool (staged players and already-previewed foursomes are
 * excluded), so the previews are mutually exclusive and always reflect the same
 * composite ranking the dispatch engine uses to actually stage courts.
 */

export interface NextGamePreview {
  playerIds: string[];
  team1: Player[];
  team2: Player[];
  reasons: string[];
  /** Any partner or opponent pair repeated from the last two matches. */
  hasRepeatMatchup: boolean;
  /** The waiting pool is too small to compose an alternative without the repeat. */
  tooFewWaitingToAvoid: boolean;
}

/** Below this many waiting players, a repeat matchup cannot be avoided by choice. */
export const REPEAT_AVOIDANCE_THRESHOLD = 8;
export const DEFAULT_PREVIEW_LIMIT = 3;

export async function previewNextGames(
  sessionId: string,
  limit = DEFAULT_PREVIEW_LIMIT
): Promise<NextGamePreview[]> {
  // Staged players are held on courts, so they are not "next up" anymore.
  const exclude = await getStagedPlayerIds(sessionId);
  const previews: NextGamePreview[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < limit; i++) {
    const ctx = await buildQueueContext(sessionId, exclude);
    const choice = selectBestCandidate(ctx);
    if (!choice) break;

    // Guard against a degenerate pool that keeps yielding the same foursome.
    const key = candidateKey(choice.scored.players.map((p) => p.id));
    if (seen.has(key)) break;
    seen.add(key);

    const scored = choice.scored;
    const hasRepeatMatchup =
      scored.partnerNoveltyPenalty + scored.opponentNoveltyPenalty > 0;

    previews.push({
      playerIds: scored.players.map((p) => p.id),
      team1: scored.team1,
      team2: scored.team2,
      reasons: scored.reasons,
      hasRepeatMatchup,
      tooFewWaitingToAvoid:
        hasRepeatMatchup && choice.candidatePoolSize < REPEAT_AVOIDANCE_THRESHOLD,
    });

    for (const p of scored.players) exclude.add(p.id);
  }

  return previews;
}
