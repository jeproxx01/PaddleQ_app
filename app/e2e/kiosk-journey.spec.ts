import { test, expect } from '@playwright/test';
import { KioskPageObject } from './KioskPageObject';

test.describe('Kiosk open-play journey', () => {
  test('Landing → Wizard → Lobby → Live dispatches waiting players to courts', async ({
    page,
  }) => {
    const kiosk = new KioskPageObject(page);

    // Landing
    await kiosk.gotoLanding();
    await expect(page).toHaveTitle(/paddleq|create next app/i);

    // New Session Wizard — step 1 (Details)
    await kiosk.startNewSession();
    await kiosk.fillSessionName('Friday Night Open Play');
    await kiosk.nextStep();

    // Step 2 (Game mode) — keep default Open Play
    await kiosk.nextStep();

    // Step 3 (Players) — bulk add 8 players (2 complete foursomes)
    await kiosk.addBulkPlayers([
      'Alex',
      'Dana',
      'Sam',
      'Priya',
      'Jordan',
      'Riley',
      'Casey',
      'Morgan',
    ]);
    await kiosk.nextStep();

    // Step 4 (Review) — launch into the Lobby
    await kiosk.finishWizard();
    await expect(
      page.getByRole('heading', { name: 'Friday Night Open Play' })
    ).toBeVisible();

    // Lobby → Live
    await kiosk.startLiveSession();

    // Live board: 4 courts, first two auto-dispatched with the two stacks
    await expect(kiosk.courtGrid()).toBeVisible();
    await expect(kiosk.courtCard(1)).toContainText('In Play');
    await expect(kiosk.courtCard(2)).toContainText('In Play');
    await expect(kiosk.courtCard(3)).toContainText('Open');
    await expect(kiosk.courtCard(4)).toContainText('Open');
  });
});
