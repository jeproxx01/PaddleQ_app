import { test, expect } from '@playwright/test';
import { KioskPageObject } from './KioskPageObject';

/**
 * Lobby check-in states (issue #08, item 11).
 *
 * Verifies the Not here → Ready → Resting → Not here cycle and the
 * Ready → queue handoff.
 */

test.describe('Lobby check-in', () => {
  test('check-in states cycle and a Ready player enters the queue', async ({
    page,
  }) => {
    const kiosk = new KioskPageObject(page);
    await kiosk.gotoLanding();
    await kiosk.createSession({ name: 'Check-in Test' });

    await kiosk.addPlayerInLobby('Alice');
    const badge = kiosk.checkInBadge('Alice');

    await expect(badge).toHaveText('Not here');

    await badge.click();
    await expect(badge).toHaveText('Ready');
    await expect(page.getByText('Players (1/1 ready)')).toBeVisible();

    await badge.click();
    await expect(badge).toHaveText('Resting');

    await badge.click();
    await expect(badge).toHaveText('Not here');

    // Ready → queue handoff: mark Ready, then confirm the paddle is in the rack
    await badge.click();
    await expect(badge).toHaveText('Ready');

    await kiosk.gotoQueue();
    await expect(
      page.getByTestId('paddle-rack').getByText('Alice', { exact: true })
    ).toBeVisible();
  });
});
