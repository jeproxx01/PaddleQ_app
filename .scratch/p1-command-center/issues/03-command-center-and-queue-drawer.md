# 03: 65/35 Master-Detail Command Center & Queue Drawer

**What to build:** Upgrade the live session workspace (`/sessions/[id]`) into a 65/35 Master-Detail Command Center pairing the 4-state Court Grid on the left with a tabbed Queue Drawer on the right (`Next games` vs. `Waiting line`), while preserving `/sessions/[id]/queue` as the dedicated full-screen Paddle Rack for walk-up players.

**Blocked by:** 02: Staged & Paused Court Lifecycle (ready to start & Court paused)

**Status:** resolved

- [x] `/sessions/[id]` renders a responsive two-column Master-Detail layout (~65% Courts left pane, ~35% Queue Drawer right pane) using Electric Obsidian tokens.
- [x] Right-hand Queue Drawer provides a segmented switcher for `Next games (N)` and `Waiting line (N)`, without any extra `Manual premade` switch.
- [x] In `Open Play` and `Winner vs Loser Pools`, `Next games` previews ranked candidate foursomes (`#1` highlighted, `#2`, `#3`) with Team A vs. Team B pairings, skill-balance readiness notes, and soft repeat-matchup warnings (`⚠ faced before · too few waiting to avoid it`) when the queue is small.
- [x] In `Winner Takes All`, the right-hand drawer displays scheduled Round Robin fixtures instead of QMaster candidate foursomes.
- [x] `/sessions/[id]/queue` continues to function as the dedicated full-screen walk-up Paddle Rack.
- [x] Vitest unit tests verify `Next games` candidate preview ordering and soft repeat-matchup warning flags.

## Comments

### 2026-12-16 — Implemented

65/35 Master-Detail Command Center landed. `/sessions/[id]` now renders a two-column layout (`xl:grid-cols-[65fr_35fr]`): the Court Grid on the left and a new `QueueDrawer` (`features/command-center/QueueDrawer.tsx`) on the right. The drawer offers a `Next games (N)` / `Waiting line (N)` segmented switcher (no `Manual premade` switch) for Open Play and Winner vs Loser Pools, and lists scheduled Round Robin fixtures in Winner Takes All. `/sessions/[id]/queue` remains the full-screen Paddle Rack.

Key implementation notes:

- New `nextGamesService.ts` (`previewNextGames`) re-runs the dispatch engine's composite ranking against the remaining waiting pool to produce mutually-exclusive `#1`/`#2`/`#3` previews, each with Team A vs. Team B pairings, a leading Selection Criteria reason, and repeat-matchup metadata. `hasRepeatMatchup` is derived from partner/opponent novelty penalties; `tooFewWaitingToAvoid` fires when the candidate pool is below `REPEAT_AVOIDANCE_THRESHOLD` (8).
- `findCandidate` in `stagingService.ts` is now exported so future preview/mode code can reuse the same mode-aware candidate selection (open-play / pools / WTA).
- `tournamentService.ts` gained `getScheduledFixtures`, which resolves `scheduled` Round Robin fixtures into team + player names for the drawer.
- The drawer re-renders via a `refreshKey` derived from court status/staged-lineup/stack membership so its previews stay fresh after start/score/disband/swap.

Verification: `npm run check` green (lint, typecheck, 147 Vitest tests incl. 6 new `nextGamesService.test.ts` cases) and `npm run test:e2e` green (17 Playwright tests). The drawer is a `<section>` (not `<aside>`) to avoid a `complementary` role collision with the Option A Sidebar.
