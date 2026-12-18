import { test, expect } from '@playwright/test';
import { KioskPageObject } from './KioskPageObject';

/**
 * Offline reliability & race safety (issue #08, items 7 & 8).
 *
 * - Reload: full session state (courts, matches, timers) survives a page
 *   reload because it persists in IndexedDB.
 * - Race safety: rapid multi-touch on Record Score opens exactly one
 *   scorekeeper and completes a single match.
 */

test.describe('offline reliability', () => {
  test('reload: courts and matches restore from IndexedDB without state loss', async ({
    page,
  }) => {
    const kiosk = new KioskPageObject(page);
    await kiosk.gotoLanding();
    await kiosk.createSession({
      name: 'Offline Reload Test',
      players: ['Alex', 'Dana', 'Sam', 'Priya', 'Jordan', 'Riley', 'Casey', 'Morgan'],
    });
    await kiosk.startLiveSession();
    await kiosk.dismissAllCourtCalls();
    await kiosk.startStagedGames();

    await expect(kiosk.courtCard(1)).toContainText('In Play');
    await expect(kiosk.courtCard(2)).toContainText('In Play');

    await page.reload();

    // The same session restores: name, courts, and running timers all persist.
    await expect(
      page.getByRole('heading', { name: 'Offline Reload Test' })
    ).toBeVisible();
    await expect(kiosk.courtCard(1)).toContainText('In Play');
    await expect(kiosk.courtCard(2)).toContainText('In Play');
    // A running match timer is present (monospace "MM:SS").
    await expect(kiosk.courtCard(1).getByText(/\d{2}:\d{2}/)).toBeVisible();
  });

  test('race safety: rapid Record Score taps open one scorekeeper and score once', async ({
    page,
  }) => {
    const kiosk = new KioskPageObject(page);
    await kiosk.gotoLanding();
    await kiosk.createSession({
      name: 'Race Safety Test',
      players: ['Alex', 'Dana', 'Sam', 'Priya'],
    });
    await kiosk.startLiveSession();
    await kiosk.dismissAllCourtCalls();
    await kiosk.startStagedGames();

    await expect(kiosk.courtCard(1)).toContainText('In Play');

    // Rapid multi-touch on the court's Record Score action
    await kiosk
      .courtCard(1)
      .getByRole('button', { name: 'Record Score' })
      .click({ clickCount: 3 });

    // Exactly one scorekeeper modal opens (no stacked duplicates)
    await expect(
      page.getByRole('heading', { name: 'Record Score' })
    ).toHaveCount(1);

    await kiosk.submitScore(11, 8, 1);

    // The match completes and the court frees (no waiting players to re-fill)
    await expect(kiosk.courtCard(1)).toContainText('Open');
  });
});
