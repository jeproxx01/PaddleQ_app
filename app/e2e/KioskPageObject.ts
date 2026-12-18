import type { Page, Locator } from '@playwright/test';

/**
 * Page Object Model for the PaddleQ kiosk (tablet viewport).
 *
 * Mirrors the multi-screen journey in the spec: Landing → New Session Wizard
 * → Lobby → Live Courts, plus the Queue, Scorekeeper, Settings, Check-In,
 * Summary, Device-Linking, and Broadcast (`/show`) surfaces.
 *
 * Selectors prefer roles and accessible names; `data-testid` is used only
 * where the UI already exposes one (`court-grid`, `court-card-N`,
 * `court-call-modal`, `paddle-rack`, `broadcast-court-grid`, etc.).
 */

const COURT_CALL_MODAL = 'court-call-modal';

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
    await this.page
      .getByPlaceholder(/one name per line/i)
      .fill(names.join('\n'));
  }

  /** Toggles the "Enable court audio" switch (wizard step 2). */
  async toggleCourtAudio(): Promise<void> {
    await this.page
      .getByRole('button', { name: /enable court audio/i })
      .click();
  }

  /** Toggles the "Auto-fill courts" switch (wizard step 2). */
  async toggleAutoFill(): Promise<void> {
    await this.page.getByRole('button', { name: /auto-fill courts/i }).click();
  }

  async finishWizard(): Promise<void> {
    await this.page.getByRole('button', { name: /start session/i }).click();
    await this.page.waitForURL(/\/sessions\/[^/]+\/lobby/);
  }

  /**
   * Drives the whole New Session Wizard and lands on the Lobby. Expects to be
   * on the Landing page already (call `gotoLanding()` first, and optionally
   * `installSpeechSpy()` before that).
   */
  async createSession(opts: {
    name?: string;
    gameMode?: string;
    players?: string[];
    autoFill?: boolean;
    courtAudio?: boolean;
  } = {}): Promise<void> {
    await this.startNewSession();
    if (opts.name) await this.fillSessionName(opts.name);
    await this.nextStep(); // Details → Game mode
    if (opts.gameMode) await this.selectGameMode(opts.gameMode);
    if (opts.courtAudio === false) await this.toggleCourtAudio();
    if (opts.autoFill === false) await this.toggleAutoFill();
    await this.nextStep(); // Game mode → Players
    if (opts.players) await this.addBulkPlayers(opts.players);
    await this.nextStep(); // Players → Review
    await this.finishWizard();
  }

  // ── Lobby ───────────────────────────────────────────────────────────

  async startLiveSession(): Promise<void> {
    await this.page.getByRole('button', { name: /start session/i }).click();
    await this.page.waitForURL(/\/sessions\/[^/]+$/);
  }

  /**
   * Confirms every `Staged` court (`Start game`) so the matches go In Play and
   * the audio/visual court call fires. Auto-fill only stages candidates now
   * (P1 #02), so tests that need a running match call this first.
   */
  async startStagedGames(): Promise<void> {
    // Auto-fill stages candidates asynchronously after the board mounts, so wait
    // for the grid to appear and the first `Staged` court to render before we
    // conclude there is nothing to start.
    await this.page.getByTestId('court-grid').waitFor();
    const startButtons = this.page.getByRole('button', { name: 'Start game' });
    await startButtons
      .first()
      .waitFor({ state: 'visible', timeout: 3000 })
      .catch(() => {});

    for (let i = 0; i < 12; i++) {
      if ((await startButtons.count()) === 0) return;
      await startButtons.first().click();
      // Each start mounts a full-screen court-call overlay that blocks taps;
      // wait for it to appear (the start commits asynchronously) then dismiss.
      await this.courtCallModal()
        .first()
        .waitFor({ state: 'visible', timeout: 3000 })
        .catch(() => {});
      await this.dismissAllCourtCalls();
    }
  }

  async addPlayerInLobby(name: string, skill?: string): Promise<void> {
    await this.page.getByPlaceholder('Player name').fill(name);
    if (skill) {
      await this.page.getByRole('combobox').selectOption({ label: skill });
    }
    await this.page.getByRole('button', { name: 'Add', exact: true }).click();
    // Serialize adds: wait until the roster reflects the new player so the
    // next add cannot race the async `setNewName('')` + roster reload.
    await this.page.getByRole('list').getByText(name, { exact: true }).waitFor();
  }

  /** The check-in state badge for a roster player (toggles Not here → Ready → Resting). */
  checkInBadge(playerName: string): Locator {
    return this.page
      .locator('li', { hasText: playerName })
      .getByRole('button', { name: /not here|ready|resting/i });
  }

  // ── Sidebar navigation ──────────────────────────────────────────────

  /** Desktop sidebar nav links/buttons carry a `title` attribute. */
  sidebarNav(label: string): Locator {
    return this.page.getByRole('complementary').getByTitle(label, { exact: true });
  }

  private async clickSecondaryNav(label: string): Promise<void> {
    const item = this.sidebarNav(label);
    if (!(await item.isVisible())) {
      await this.sidebarNav('More').click();
    }
    await item.click();
  }

  async gotoQueue(): Promise<void> {
    await this.sidebarNav('Queue').click();
    await this.page.waitForURL(/\/sessions\/[^/]+\/queue/);
  }

  async gotoShow(): Promise<void> {
    await this.clickSecondaryNav('Show');
    await this.page.waitForURL(/\/sessions\/[^/]+\/show/);
  }

  async gotoCourts(): Promise<void> {
    await this.sidebarNav('Courts').click();
    await this.page.waitForURL(/\/sessions\/[^/]+$/);
  }

  async gotoSettings(): Promise<void> {
    await this.sidebarNav('Settings').click();
    await this.page.waitForURL(/\/sessions\/[^/]+\/settings/);
  }

  async gotoSummary(): Promise<void> {
    await this.sidebarNav('Summary').click();
    await this.page.waitForURL(/\/sessions\/[^/]+\/summary/);
  }

  async gotoCheckIn(): Promise<void> {
    await this.clickSecondaryNav('Check-In');
    await this.page.waitForURL(/\/sessions\/[^/]+\/check-in/);
  }

  async gotoLinkDevices(): Promise<void> {
    await this.clickSecondaryNav('Link Devices');
    await this.page.waitForURL(/\/sessions\/[^/]+\/link/);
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

  /** The scorekeeper modal card (the only `max-w-2xl` surface on the courts page). */
  scorekeeperModal(): Locator {
    return this.page.locator('div.max-w-2xl');
  }

  /** The Big-Pad keypad (the only `grid-cols-5` surface in the modal). */
  keypad(): Locator {
    return this.scorekeeperModal().locator('div.grid-cols-5');
  }

  async pressKeypadDigit(digit: string): Promise<void> {
    await this.keypad().getByRole('button', { name: digit, exact: true }).click();
  }

  /**
   * Records a score on an in-play court. `winnerScore` / `loserScore` are the
   * point totals for the winning and losing teams respectively; `winner` is the
   * winning team (1 or 2).
   */
  async recordScore(
    courtNumber: number,
    winnerScore: number,
    loserScore: number,
    winner: 1 | 2
  ): Promise<void> {
    await this.recordScoreOnCourt(courtNumber);
    await this.scorekeeperModal()
      .getByRole('heading', { name: 'Record Score' })
      .waitFor();
    await this.submitScore(winnerScore, loserScore, winner);
  }

  /**
   * Completes an already-open scorekeeper modal: picks the winning team, keys
   * in both scores, and confirms.
   */
  async submitScore(
    winnerScore: number,
    loserScore: number,
    winner: 1 | 2
  ): Promise<void> {
    const modal = this.scorekeeperModal();

    // Select the winning team (also sets the active score input).
    await modal.getByText(`Team ${winner}`, { exact: true }).click();
    await this.pressScoreDigits(String(winnerScore));

    // Switch to the other team's (empty "—") score box and enter the loser score.
    await modal.getByRole('button', { name: '—', exact: true }).click();
    await this.pressScoreDigits(String(loserScore));

    await modal.getByRole('button', { name: 'Confirm Score' }).click();
    await modal.getByRole('heading', { name: 'Record Score' }).waitFor({
      state: 'hidden',
    });
  }

  private async pressScoreDigits(digits: string): Promise<void> {
    for (const d of digits) {
      await this.pressKeypadDigit(d);
    }
  }

  // ── Court call overlay ──────────────────────────────────────────────

  courtCallModal(): Locator {
    return this.page.getByTestId(COURT_CALL_MODAL);
  }

  /**
   * Dismisses every queued full-screen court-call overlay. The board stacks
   * one overlay per newly-dispatched match, and each overlay otherwise lingers
   * for 10 seconds, blocking touches underneath.
   */
  async dismissAllCourtCalls(): Promise<void> {
    const modal = this.courtCallModal();
    for (let i = 0; i < 12; i++) {
      if ((await modal.count()) === 0) return;
      await modal.first().click({ force: true });
      // Give React a beat to unmount this call and (optionally) mount the next.
      await this.page.waitForTimeout(150);
    }
  }

  // ── Speech spy ──────────────────────────────────────────────────────

  /**
   * Installs a `window.speechSynthesis.speak` spy that records each utterance
   * text into `window.__speechCalls`. Must be called before `gotoLanding`.
   */
  async installSpeechSpy(): Promise<void> {
    await this.page.addInitScript(() => {
      const w = window as unknown as { __speechCalls: string[]; speechSynthesis?: SpeechSynthesis };
      w.__speechCalls = [];
      const synth = w.speechSynthesis;
      if (synth) {
        synth.speak = ((utterance: SpeechSynthesisUtterance | string) => {
          const text =
            typeof utterance === 'string' ? utterance : utterance?.text ?? '';
          w.__speechCalls.push(text);
        }) as typeof synth.speak;
      }
    });
  }

  async speechCalls(): Promise<string[]> {
    return this.page.evaluate(
      () => (window as unknown as { __speechCalls: string[] }).__speechCalls
    );
  }
}
