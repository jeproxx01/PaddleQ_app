import type { Page, Locator } from '@playwright/test';

/**
 * Page Object Model for the PaddleQ kiosk (tablet viewport).
 *
 * Mirrors the multi-screen journey in the spec: Landing → New Session Wizard
 * → Lobby → Live Courts, plus the Queue, Scorekeeper, and Settings surfaces.
 * Selectors prefer roles and accessible names; `data-testid` is used only
 * where the UI already exposes one (`court-grid`, `court-card-N`,
 * `court-call-modal`).
 */
export class KioskPageObject {
  constructor(readonly page: Page) {}

  // ── Landing ──────────────────────────────────────────────────────────

  async gotoLanding(): Promise<void> {
    await this.page.goto('/');
  }

  /** "Start a session →" / "Start another session →" hero or header CTA. */
  startSessionLink(): Locator {
    return this.page.getByRole('link', { name: /start (a|another) session/i });
  }

  async startNewSession(): Promise<void> {
    await this.startSessionLink().first().click();
    await this.page.waitForURL(/\/sessions\/new/);
  }

  // ── New Session Wizard ──────────────────────────────────────────────

  async fillSessionName(name: string): Promise<void> {
    // The wizard's session-name input is the first textbox on step 1 (the
    // label is not associated, and the input has no placeholder).
    await this.page.getByRole('textbox').first().fill(name);
  }

  async nextStep(): Promise<void> {
    await this.page.getByRole('button', { name: 'Next', exact: true }).click();
  }

  async backStep(): Promise<void> {
    await this.page.getByRole('button', { name: 'Back' }).last().click();
  }

  async selectGameMode(label: string): Promise<void> {
    await this.page.getByRole('button', { name: label, exact: true }).click();
  }

  async addBulkPlayers(names: string[]): Promise<void> {
    await this.page.getByPlaceholder(/one name per line/i).fill(names.join('\n'));
  }

  async finishWizard(): Promise<void> {
    await this.page.getByRole('button', { name: /start session/i }).click();
    await this.page.waitForURL(/\/sessions\/[^/]+\/lobby/);
  }

  // ── Lobby ───────────────────────────────────────────────────────────

  async startLiveSession(): Promise<void> {
    await this.page.getByRole('button', { name: /start session/i }).click();
    await this.page.waitForURL(/\/sessions\/[^/]+$/);
  }

  async addPlayerInLobby(name: string): Promise<void> {
    await this.page.getByPlaceholder('Player name').fill(name);
    await this.page.getByRole('button', { name: 'Add', exact: true }).click();
  }

  // ── Courts Board ────────────────────────────────────────────────────

  courtGrid(): Locator {
    return this.page.getByTestId('court-grid');
  }

  courtCard(courtNumber: number): Locator {
    return this.page.getByTestId(`court-card-${courtNumber}`);
  }

  async recordScoreOnCourt(courtNumber: number): Promise<void> {
    await this.courtCard(courtNumber)
      .getByRole('button', { name: 'Record Score' })
      .click();
  }

  // ── Scorekeeper Modal ───────────────────────────────────────────────

  scorekeeper(): Locator {
    return this.page.getByRole('heading', { name: 'Record Score' }).locator('..');
  }

  async pressKeypadDigit(digit: string): Promise<void> {
    await this.page.getByRole('button', { name: digit, exact: true }).click();
  }

  async selectWinningTeam(team: 1 | 2): Promise<void> {
    await this.page
      .getByRole('button', { name: `Team ${team}` })
      .first()
      .click();
  }

  async confirmScore(): Promise<void> {
    await this.page.getByRole('button', { name: 'Confirm Score' }).click();
  }
}
