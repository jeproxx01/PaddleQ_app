import { test, expect } from '@playwright/test';
import { KioskPageObject } from './KioskPageObject';

/**
 * Game-mode coverage (issue #08, items 5 & 6).
 *
 * - Winner/Winner vs Loser/Loser: winning and losing pairs route into
 *   separate pool stacks (verified with auto-fill off so the pools stay
 *   visible in the queue).
 * - Winner Takes All: Seeded High-Low pairing keeps two Advanced players on
 *   different teams, fixtures dispatch, and the leaderboard sums points.
 */

test.describe('game modes', () => {
  test('Winner vs Loser Pools: winners and losers route to separate pools', async ({
    page,
  }) => {
    const kiosk = new KioskPageObject(page);
    await kiosk.gotoLanding();
    await kiosk.createSession({
      name: 'Pools Night',
      gameMode: 'Winner/Winner vs Loser/Loser',
      autoFill: false,
      players: ['Alex', 'Dana', 'Sam', 'Priya'],
    });
    await kiosk.startLiveSession();

    // No auto-dispatch (auto-fill off) — manually start the foursome
    await kiosk.gotoQueue();
    await page.getByRole('button', { name: 'Start Game' }).click();
    await kiosk.dismissAllCourtCalls();

    await kiosk.gotoCourts();
    await expect(kiosk.courtCard(1)).toContainText('In Play');

    // Team 1 wins → winning pair → Winners Pool, losing pair → Losers Pool
    await kiosk.recordScore(1, 11, 8, 1);

    await kiosk.gotoQueue();
    await expect(page.getByText('Winners', { exact: true })).toBeVisible();
    await expect(page.getByText('Losers', { exact: true })).toBeVisible();
  });

  test('Winner Takes All: seeded teams, fixtures dispatch, leaderboard scores', async ({
    page,
  }) => {
    const kiosk = new KioskPageObject(page);
    await kiosk.gotoLanding();
    await kiosk.createSession({
      name: 'Championship',
      gameMode: 'Winner Takes All (Round Robin)',
    });

    // Tournament teams are seeded from the Lobby roster (Ready players).
    await kiosk.addPlayerInLobby('Ava', 'Advanced');
    await kiosk.addPlayerInLobby('Bea', 'Advanced');
    await kiosk.addPlayerInLobby('Cal', 'Beginner');
    await kiosk.addPlayerInLobby('Dee', 'Beginner');
    for (const name of ['Ava', 'Bea', 'Cal', 'Dee']) {
      const badge = kiosk.checkInBadge(name);
      await expect(badge).toHaveText('Not here');
      await badge.click();
      await expect(badge).toHaveText('Ready');
    }
    await expect(page.getByText('Players (4/4 ready)')).toBeVisible();

    await kiosk.startLiveSession();
    await kiosk.dismissAllCourtCalls();

    // Leaderboard renders and the first round-robin fixture stages on Court 1
    await expect(
      page.getByText('Winner Takes All — Live Leaderboard')
    ).toBeVisible();
    await expect(kiosk.courtCard(1)).toContainText('Ready to start');

    // Confirm the staged fixture → the match goes In Play
    await kiosk.startStagedGames();
    await expect(kiosk.courtCard(1)).toContainText('In Play');

    // High-Low seeding: the two Advanced players must never be teammates
    const teamCells = await page.locator('tbody tr td:nth-child(2)').allTextContents();
    expect(teamCells).toHaveLength(2);
    const avaTeam = teamCells.find((t) => t.includes('Ava'));
    const beaTeam = teamCells.find((t) => t.includes('Bea'));
    expect(avaTeam).toBeDefined();
    expect(beaTeam).toBeDefined();
    expect(avaTeam).not.toBe(beaTeam);
    expect(avaTeam).not.toContain('Bea');
    expect(beaTeam).not.toContain('Ava');

    // Complete the fixture → leaderboard sums points and the tournament closes
    await kiosk.recordScore(1, 11, 8, 1);
    await expect(page.getByText('Prize Winner Announced')).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByText('1 / 1 Matches Done')).toBeVisible();
  });
});
