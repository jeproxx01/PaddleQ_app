# 06: P1 Command Center E2E Verification & Hardening

**What to build:** Update and expand the Playwright end-to-end test suite to verify the full P1 Command Center and Option A Sidebar workflows end to end in Chromium, ensuring all new states, interactions, and reload persistence work cleanly with zero React hydration or console errors.

**Blocked by:** 01: Option A Sidebar & Responsive Navigation, 04: Action Command Bar, Universal Search & Global Alert Banner, 05: Floating Recent Games Dock & Upward Slide-Over Drawer

**Status:** ready-for-agent

- [ ] Playwright tests cover Option A Sidebar navigation (`Courts`, `Queue`, `Players`, `Summary`, `More` popover, `Expand` toggle persistence) and verify `/show` and `/scorer` remain chromeless.
- [ ] Playwright tests cover the Command Center 65/35 layout, Action Command Bar (`Fill all courts`, `Auto-fill` toggle, `Check in`, `+ Add player`, `Ctrl+K` / `F2` Universal Search), and `Staged` → `Another lineup` → `Start game` → `In Play` → `Record Score`.
- [ ] Playwright tests cover `Paused` (`Court paused`) → `Resume court` and confirm `Auto-fill` skips paused courts.
- [ ] Playwright tests cover the Global Alert Banner (`Assign by hand`) for unplaceable players, `Next games` soft repeat warnings, and the Floating Recent Games dock + upward slide-over drawer.
- [ ] Full `npm run check` (`lint`, `typecheck`, Vitest) and `npm run test:e2e` pass with zero React hydration or nested-element console warnings.
