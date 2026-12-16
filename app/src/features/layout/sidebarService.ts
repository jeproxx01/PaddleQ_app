import { db } from '../../db/db';

export interface SidebarCounts {
  activeCourts: number;
  totalCourts: number;
  waitingPlayers: number;
}

/**
 * Returns live active/total court counts and waiting-player counts for the Sidebar badges.
 */
export async function getSidebarCounts(sessionId: string): Promise<SidebarCounts> {
  const [courts, waitingStacks] = await Promise.all([
    db.courts.where('sessionId').equals(sessionId).toArray(),
    db.stacks
      .where('sessionId')
      .equals(sessionId)
      .and((s) => s.status === 'waiting')
      .toArray(),
  ]);

  const activeCourts = courts.filter((c) => c.status === 'in_play').length;
  const waitingPlayers = waitingStacks.reduce((sum, s) => sum + s.playerIds.length, 0);

  return {
    activeCourts,
    totalCourts: courts.length,
    waitingPlayers,
  };
}
