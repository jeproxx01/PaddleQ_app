import { test, expect } from '@playwright/test';
import { KioskPageObject } from './KioskPageObject';

/**
 * Secondary surfaces (issue #08, items 12–15).
 *
 * - QR self check-in modal and the local-network position page.
 * - The read-only `/show` broadcast screen.
 * - Device-linking join code, QR, and the `/join` hand-off form.
 * - The session recap and `.xlsx` export.
 */

test.describe('secondary surfaces', () => {
  test('QR check-in: modal renders a code and the position page tracks a player', async ({
    page,
  }) => {
    const kiosk = new KioskPageObject(page);
    await kiosk.gotoLanding();
    await kiosk.createSession({ name: 'QR Check-in Test', players: ['Alex', 'Dana', 'Sam', 'Priya'] });
    await kiosk.startLiveSession();
    await kiosk.dismissAllCourtCalls();
    await kiosk.startStagedGames();

    // Queue → Check-In QR modal
    await kiosk.gotoQueue();
    await page.getByRole('button', { name: 'Check-In QR' }).click();
    await expect(
      page.getByRole('heading', { name: 'QR Self Check-In' })
    ).toBeVisible();
    await expect(
      page.getByRole('img', { name: 'QR Code for Player Check-in' })
    ).toBeVisible();
    await page.getByRole('button', { name: 'Close' }).click();

    // The local-network position page tracks a dispatched player
    await kiosk.gotoCheckIn();
    await expect(
      page.getByRole('heading', { name: 'Queue Status' })
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Who are you?' })
    ).toBeVisible();

    await page.getByPlaceholder('Type your name...').fill('Alex');
    await page.getByRole('button', { name: /track/i }).click();
    await expect(page.getByText('Live Match')).toBeVisible();
  });

  test('broadcast: /show renders a read-only live court grid', async ({
    page,
  }) => {
    const kiosk = new KioskPageObject(page);
    await kiosk.gotoLanding();
    await kiosk.createSession({ name: 'Broadcast Test', players: ['Alex', 'Dana', 'Sam', 'Priya'] });
    await kiosk.startLiveSession();
    await kiosk.dismissAllCourtCalls();
    await kiosk.startStagedGames();

    await kiosk.gotoShow();
    await expect(page.getByText('Live Broadcast')).toBeVisible();
    await expect(page.getByTestId('broadcast-court-grid')).toBeVisible();
    await expect(page.getByTestId('broadcast-court-1')).toContainText('In Play');
    // Read-only: no score/organizer actions are rendered on the TV screen
    await expect(
      page.getByRole('button', { name: 'Record Score' })
    ).toHaveCount(0);
  });

  test('device linking: join code, QR, and the /join hand-off form', async ({
    page,
  }) => {
    const kiosk = new KioskPageObject(page);
    await kiosk.gotoLanding();
    await kiosk.createSession({ name: 'Linking Test', players: ['Alex', 'Dana', 'Sam', 'Priya'] });
    await kiosk.startLiveSession();
    await kiosk.dismissAllCourtCalls();

    await kiosk.gotoLinkDevices();
    await expect(
      page.getByRole('heading', { name: 'Device Linking' })
    ).toBeVisible();
    await expect(page.getByText('LAN WebRTC Host Active')).toBeVisible();

    // The local join code is a 6-character alphanumeric token
    const joinCode = page.locator('p.text-4xl');
    await expect(joinCode).toHaveText(/^[A-Z0-9]{6}$/);

    // The /join hand-off form validates the join code
    await page.goto('/join');
    await expect(
      page.getByRole('heading', { name: 'Link to Session' })
    ).toBeVisible();
    await page.getByLabel('Join Code').fill('AB');
    await page.getByRole('button', { name: /join session/i }).click();
    await expect(
      page.getByText(/6-character join code/i)
    ).toBeVisible();
  });

  test('analytics: session recap renders and the .xlsx export downloads', async ({
    page,
  }) => {
    const kiosk = new KioskPageObject(page);
    await kiosk.gotoLanding();
    await kiosk.createSession({ name: 'Recap Export Test', players: ['Alex', 'Dana', 'Sam', 'Priya'] });
    await kiosk.startLiveSession();
    await kiosk.dismissAllCourtCalls();
    await kiosk.startStagedGames();

    await kiosk.recordScore(1, 11, 8, 1);
    await kiosk.gotoSummary();

    await expect(
      page.getByRole('heading', { name: /Session Summary/ })
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: /Player Performance/ })
    ).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Export Recap/ }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.xlsx$/);
  });
});
