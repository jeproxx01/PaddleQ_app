# 02: Staged & Paused Court Lifecycle (ready to start & Court paused)

**What to build:** Extend the Court state machine to 4 states (`open`, `staged`, `in_play`, `paused`) and separate candidate staging from match start. `Auto-fill` stages candidate foursomes onto `Open` courts in `Staged` (`ready to start`) state so the organizer can review Selection Criteria (`Why these 4?`), swap players, or request `Another lineup` before tapping `Start game` to start the timer and fire the audio call. Organizers can also pause and resume individual courts.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Persisted Court state supports `'open' | 'staged' | 'in_play' | 'paused'`, with `Staged` holding the draft Team A / Team B pairing, Selection Criteria reasons, and rejected candidate history.
- [x] `Auto-fill` stages candidate foursomes onto `Open` courts as `Staged` (`ready to start`) instead of immediately creating an active match or firing audio.
- [x] `Staged` court cards display Team A (Electric Cyan) vs. Team B (Electric Volt) with skill badges, tappable `Why these 4?` pill, `Start game` (starts timer at `00:00` and fires audio/visual call), `Change` (player swap modal), `Another lineup` (rejects current candidate and stages next-best foursome), and `···` menu (disband, lock pairs, pause).
- [x] `Paused` court cards display `Court paused` with a prominent `Resume court` button, and `Auto-fill` skips paused courts completely.
- [x] `Open` court cards render with a dashed border, a `Fill` button (disabled when `<4` ready players, enabled when `>=4`), and a `Pick / Swap Players` manual override action.
- [x] Vitest unit tests verify staging vs. starting, `Another lineup` cycling without repeats, and `Paused` court skipping.

## Comments

### 2026-12-16 — Implemented

4-state Court lifecycle landed end-to-end. `Auto-fill` now **stages** candidate foursomes (no match, no timer, no audio) for all modes; the organizer confirms with `Start game` on the courts page, which is the only path that commits the Match, marks stacks dispatched, starts the timer, and fires the audio/visual court call. Paused courts are held out of the auto-fill rotation.

Notable implementation choices:

- Waiting stacks stay `status: 'waiting'` while staged; `startStagedCourt` dispatches them, and staged players are filtered out of the waiting line at read time (so `Disband` restores them for free).
- `Another lineup` stores per-court `rejectedCandidateKeys` (`f:` raw-key / `fixture:` prefix); when no alternative exists the current lineup is kept.
- `Pause` keeps a staged lineup; `Resume` returns to `staged` if an assignment exists, else `open`.
- Auto-fill stages for every game mode: open-play, pools (pair-vs-pair with open-play fallback), and Winner Takes All (staged with `fixtureId`, fixture flips to `in_play` on start).
- Court calls/audio fire only from `Start game`; `calls` removed from `useSessionBoard`. `lookupPlayerStatus` gained a `staged` state reflected on check-in/`/show`/`/scorer`.

New/changed surfaces: `stagingService.ts` (`runAutoFill`, `stageCourt`, `cycleCandidateLineup`, `startStagedCourt`, `disbandStagedCourt`, `pauseCourt`, `resumeCourt`, `lockStagedPairs`, `stageManualFoursome`, `swapStagedPlayer`), refactored `dispatchEngine.ts`, `CourtCard.tsx` (4 states + `···` menu), `PlayerPickModal.tsx`, `courtService.ts`, `db.ts` (`StagedAssignment`, `rejectedCandidateKeys`), and the courts page handlers.

Verification: `npm run check` green (lint, typecheck, 141 Vitest tests) and `npm run test:e2e` green (17 Playwright tests). A `useSessionBoard` refresh no longer flashes the full-board spinner after the initial load (it was unmounting the grid mid-click and causing e2e flakiness); the `startStagedGames` e2e helper now waits for staging to land before confirming.
