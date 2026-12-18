import { test, expect } from '@playwright/test';
import { KioskPageObject } from './KioskPageObject';

/**
 * Core open-play journey and kiosk UI verification (issue #08).
 *
 * Covers: the multi-screen workflow + sidebar routes, the dispatch lifecycle
 * (score → next stack), the Web Speech API announcement spy, the 10-second
 * court-call flash, and the ≥56px touch-target audit.
 */

const FOURSOME = ['Alex', 'Dana', 'Sam', 'Priya'];
const EIGHT = [...FOURSOME, 'Jordan', 'Riley', 'Casey', 'Morgan'];

test.describe('Kiosk open-play journey', () => {
  test('workflow: Landing → Wizard → Lobby → Live, sidebar routes render', async ({
    page,
  }) => {
    const kiosk = new KioskPageObject(page);
    await kiosk.gotoLanding();
    await expect(page).toHaveTitle(/paddleq|create next app/i);

    await kiosk.createSession({ name: 'Friday Night Open Play', players: EIGHT });

    await expect(
      page.getByRole('heading', { name: 'Friday Night Open Play' })
    ).toBeVisible();

    await kiosk.startLiveSession();
    await kiosk.dismissAllCourtCalls();

    // 2 complete foursomes → Courts 1 & 2 stage a candidate (ready to start),
    // Courts 3 & 4 stay open
    await expect(kiosk.courtGrid()).toBeVisible();
    await expect(kiosk.courtCard(1)).toContainText('Ready to start');
    await expect(kiosk.courtCard(2)).toContainText('Ready to start');
    await expect(kiosk.courtCard(3)).toContainText('Open');
    await expect(kiosk.courtCard(4)).toContainText('Open');

    // Start game confirms the staged lineups → In Play
    await kiosk.startStagedGames();
    await expect(kiosk.courtCard(1)).toContainText('In Play');
    await expect(kiosk.courtCard(2)).toContainText('In Play');

    // Sidebar routes render (Show is visited last — it drops the sidebar)
    await kiosk.gotoQueue();
    await expect(
      page.getByRole('heading', { name: 'Paddle Queue Rack' })
    ).toBeVisible();

    await kiosk.gotoSummary();
    await expect(
      page.getByRole('heading', { name: /Session Summary/ })
    ).toBeVisible();

    await kiosk.gotoSettings();
    await expect(
      page.getByRole('heading', { name: /Organizer Settings/ })
    ).toBeVisible();

    await kiosk.gotoShow();
    await expect(page.getByText('Live Broadcast')).toBeVisible();
  });

  test('dispatch lifecycle: a recorded score frees the court and the next stack dispatches', async ({
    page,
  }) => {
    const kiosk = new KioskPageObject(page);
    await kiosk.gotoLanding();

    const players = Array.from({ length: 20 }, (_, i) => `Player ${i + 1}`);
    await kiosk.createSession({ name: 'Open Play Lifecycle', players });

    await kiosk.startLiveSession();
    await kiosk.dismissAllCourtCalls();
    await kiosk.startStagedGames();

    // 20 players = 5 foursomes → 4 courts fill, 4 players remain waiting
    await expect(kiosk.courtCard(1)).toContainText('In Play');
    await expect(kiosk.courtCard(4)).toContainText('In Play');
    await expect(page.getByText('Queue (4 waiting)')).toBeVisible();

    // Record 11–8 (Team 1 wins) → Court 1 frees → Auto-fill stages the next
    // waiting foursome as "ready to start"
    await kiosk.recordScore(1, 11, 8, 1);
    await kiosk.dismissAllCourtCalls();

    await expect(kiosk.courtCard(1)).toContainText('Ready to start');
    await expect(page.getByText('Queue (0 waiting)')).toBeVisible();

    // Confirming the staged lineup puts the next stack In Play
    await kiosk.startStagedGames();
    await expect(kiosk.courtCard(1)).toContainText('In Play');
    await expect(page.getByText('Queue (0 waiting)')).toBeVisible();
  });

  test('speech: dispatch announces the court call via window.speechSynthesis.speak', async ({
    page,
  }) => {
    const kiosk = new KioskPageObject(page);
    await kiosk.installSpeechSpy();
    await kiosk.gotoLanding();

    await kiosk.createSession({ name: 'Audio Test', players: FOURSOME });
    await kiosk.startLiveSession();
    await kiosk.startStagedGames();

    await expect
      .poll(async () => (await kiosk.speechCalls()).length)
      .toBeGreaterThan(0);

    const calls = await kiosk.speechCalls();
    expect(
      calls.some((t) => t.includes('Court 1') && t.includes('Alex'))
    ).toBe(true);
  });

  test('court call: the full-screen 10-second callout appears and dismisses', async ({
    page,
  }) => {
    const kiosk = new KioskPageObject(page);
    await kiosk.gotoLanding();
    await kiosk.createSession({ name: 'Court Call Test', players: FOURSOME });
    await kiosk.startLiveSession();

    // Auto-fill only stages the foursome; Start game fires the court call.
    await page.getByRole('button', { name: 'Start game' }).click();

    const modal = kiosk.courtCallModal();
    await expect(modal).toBeVisible();
    await expect(modal).toContainText('Court 1');
    await expect(modal).toContainText('Alex');

    // Tap to dismiss
    await modal.click();
    await expect(modal).toHaveCount(0);
  });

  test('touch targets: primary queue actions are ≥56px tall', async ({
    page,
  }) => {
    const kiosk = new KioskPageObject(page);
    await kiosk.gotoLanding();
    await kiosk.createSession({ name: 'Touch Target Audit', players: FOURSOME });
    await kiosk.startLiveSession();
    await kiosk.dismissAllCourtCalls();

    await kiosk.gotoQueue();
    for (const label of ['Check-In QR', '+ Join Solo', '+ Join Pair', '+ Join 4-Stack']) {
      const box = await page.getByRole('button', { name: label }).boundingBox();
      expect(box, `button "${label}" should be visible`).not.toBeNull();
      expect(
        box!.height,
        `button "${label}" should be at least 56px tall`
      ).toBeGreaterThanOrEqual(56);
    }
  });
});
