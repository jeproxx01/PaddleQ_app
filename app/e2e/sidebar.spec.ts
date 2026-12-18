import { test, expect } from '@playwright/test';
import { KioskPageObject } from './KioskPageObject';

const TEN_PLAYERS = Array.from({ length: 10 }, (_, i) => `Player ${i + 1}`);

test.describe('Option A Sidebar & Responsive Navigation', () => {
  test('compact 80px rail shows primary labels, live count badges, and More popover', async ({
    page,
  }) => {
    const kiosk = new KioskPageObject(page);
    await kiosk.gotoLanding();
    await kiosk.createSession({ name: 'Sidebar Test', players: TEN_PLAYERS });
    await kiosk.startLiveSession();
    await kiosk.dismissAllCourtCalls();
    await kiosk.startStagedGames();

    const sidebar = page.getByRole('complementary');
    await expect(sidebar).toBeVisible();
    const box = await sidebar.boundingBox();
    expect(box?.width).toBe(80);

    // 4 primary links with visible micro-labels
    for (const label of ['Courts', 'Queue', 'Players', 'Summary']) {
      await expect(sidebar.getByText(label, { exact: true })).toBeVisible();
    }

    // 10 players on 4 courts -> 2 active courts (2/4) and 2 waiting players
    await expect(sidebar.getByTestId('sidebar-courts-badge')).toHaveText('2/4');
    await expect(sidebar.getByTestId('sidebar-queue-badge')).toHaveText('2');

    // More popover opens and lists secondary routes
    await kiosk.sidebarNav('More').click();
    const moreMenu = page.getByRole('menu', { name: 'More navigation' });
    await expect(moreMenu).toBeVisible();
    for (const label of ['Lobby', 'Check-In', 'Link Devices', 'Show', 'History']) {
      await expect(moreMenu.getByRole('menuitem', { name: label })).toBeVisible();
    }

    await moreMenu.getByRole('menuitem', { name: 'History' }).click();
    await page.waitForURL(/\/sessions\/[^/]+\/history/);
    await expect(moreMenu).toHaveCount(0);
  });

  test('expand toggle switches to 208px grouped view and persists across reloads', async ({
    page,
  }) => {
    const kiosk = new KioskPageObject(page);
    await kiosk.gotoLanding();
    await kiosk.createSession({ name: 'Expand Sidebar Test', players: TEN_PLAYERS });
    await kiosk.startLiveSession();
    await kiosk.dismissAllCourtCalls();

    const sidebar = page.getByRole('complementary');
    await page.getByRole('button', { name: 'Expand sidebar' }).click();

    await expect(sidebar).toHaveAttribute('data-expanded', 'true');
    await expect
      .poll(async () => (await sidebar.boundingBox())?.width)
      .toBe(208);

    await expect(sidebar.getByText('Play', { exact: true })).toBeVisible();
    await expect(sidebar.getByText('Venue & Devices', { exact: true })).toBeVisible();
    await expect(sidebar.getByText('Recap & Admin', { exact: true })).toBeVisible();

    await page.reload();
    await expect(sidebar).toHaveAttribute('data-expanded', 'true');
    await expect
      .poll(async () => (await sidebar.boundingBox())?.width)
      .toBe(208);
  });

  test('mobile (<768px) renders 56px bottom tab bar instead of left rail, while /show and /scorer stay chromeless', async ({
    page,
  }) => {
    const kiosk = new KioskPageObject(page);
    await kiosk.gotoLanding();
    await kiosk.createSession({ name: 'Mobile Nav Test', players: TEN_PLAYERS });
    await kiosk.startLiveSession();
    await kiosk.dismissAllCourtCalls();

    const sessionUrl = page.url();

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole('complementary')).toBeHidden();

    const bottomBar = page.getByTestId('mobile-bottom-bar');
    await expect(bottomBar).toBeVisible();
    const barBox = await bottomBar.boundingBox();
    expect(barBox?.height).toBe(56);

    for (const label of ['Courts', 'Queue', 'Players', 'Summary', 'More']) {
      await expect(bottomBar.getByText(label, { exact: true })).toBeVisible();
    }

    // /show and /scorer remain chromeless
    await page.goto(`${sessionUrl}/show`);
    await expect(page.getByText('Live Broadcast')).toBeVisible();
    await expect(page.getByRole('complementary')).toHaveCount(0);
    await expect(page.getByTestId('mobile-bottom-bar')).toHaveCount(0);

    await page.goto(`${sessionUrl}/scorer`);
    await expect(page.getByRole('complementary')).toHaveCount(0);
    await expect(page.getByTestId('mobile-bottom-bar')).toHaveCount(0);
  });
});
