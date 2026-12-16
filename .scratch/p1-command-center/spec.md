# Specification: PaddleQ P1 — Command Center & Option A Sidebar

Status: ready-for-agent

## Problem Statement

While PaddleQ P0 delivers offline-first court management, organizers running live open-play sessions face three major UX bottlenecks:
1. **Unreadable touch navigation:** The 64px left Sidebar relies on 10 icon-only buttons with hover tooltips, which do not work on iPad/Android touchscreens and mix high-frequency play screens with rare setup tools.
2. **Split-attention live operations:** Courts and the waiting Queue live on separate routes, forcing organizers to bounce back and forth to see who is up next, check in walk-ups, or resolve stuck players.
3. **Premature match starts & silent stalls:** `Auto-fill` immediately starts court timers and fires audio calls before players reach the court, courts cannot be individually paused, and when strict rules (e.g., Mixed Doubles) block matchmaking, waiting players stall silently with no explanation.

## Solution

Upgrade the organizer's live workspace (`/sessions/[id]`) into a **Command Center** using the **Electric Obsidian** dark theme, paired with an intuitive **Option A Sidebar**, while keeping `/sessions/[id]/queue` as a dedicated full-screen **Paddle Rack** for walk-up players:

1. **Option A Sidebar:** An 80px compact rail with visible micro-labels for the 4 primary screens (`Courts`, `Queue`, `Players`, `Summary`) plus live count badges, a `More` popover for secondary venue/recap tools (`Lobby`, `Check-In`, `Link Devices`, `Show`, `History`), a PIN-guarded `Settings` action, an `Expand` toggle (208px grouped view), and a 56px bottom tab bar on mobile (`<768px`).
2. **65/35 Master-Detail Command Center (`/sessions/[id]`):** Left pane (65%) displays the 4-state Court Grid; right pane (35%) displays the tabbed **Queue Drawer** (`Next games` vs. `Waiting line`, or scheduled fixtures in `Winner Takes All`).
3. **Action Command Bar & Global Alert Banner:** A top utility row with `Fill all courts`, `Auto-fill` toggle, `Check in` popover, `Self check-in ●` QR modal, `+ Add player`, Universal Search (`F2` / `Ctrl+K`), and live capacity counters — plus a conditional amber alert banner when players cannot be auto-placed, offering a 1-tap `Assign by hand` action.
4. **Four-State Courts & Staging Flow:** Courts support `Open`, `Staged` (`ready to start`), `In Play`, and `Paused` (`Court paused`). `Auto-fill` and `Fill all courts` stage candidate foursomes onto `Open` courts so the organizer can review **Selection Criteria** (`Why these 4?`), swap players, or request `Another lineup` before tapping `Start game` to start the timer and fire audio.
5. **Floating Recent Games Dock:** A fixed bottom-center ticker showing the latest completed score; tapping `See all ^` opens an upward slide-over drawer right on the Command Center for quick review, undo, or score correction.

## User Stories

### Option A Sidebar & Responsive Navigation

1. As an organizer on a tablet, I want visible text micro-labels beneath the primary Sidebar icons (`Courts`, `Queue`, `Players`, `Summary`), so that I never have to guess what an icon means without hover tooltips.
2. As an organizer, I want live count badges on `Courts` (active/total) and `Queue` (waiting players), so that I can gauge venue load from any screen.
3. As an organizer, I want secondary screens (`Lobby`, `Check-In`, `Link Devices`, `Show`, `History`) tucked into a `More` popover, so that the main rail stays uncluttered on 768px-tall tablets.
4. As an organizer, I want an `Expand` toggle on the Sidebar to reveal full labels grouped into *Play*, *Venue & Devices*, and *Recap & Admin* (remembered across reloads), so that I can work in a full-label view on larger screens.
5. As an organizer on a phone (`<768px`), I want the Sidebar to collapse into a 56px bottom tab bar, so that court cards get the full screen width.
6. As a user on `/show` or `/scorer`, I want the chromeless layout preserved without the Sidebar, so that TVs and scorer tablets stay focused.

### Action Command Bar & Universal Search

7. As an organizer, I want a `Fill all courts` button in the Action Command Bar, so that I can stage candidate foursomes onto every `Open` court (skipping `Paused` courts) in one tap.
8. As an organizer, I want an `Auto-fill` toggle in the Action Command Bar synced to the session setting, so that I can switch between automatic staging and manual-only dispatch mid-session.
9. As an organizer, I want a `Check in` button that opens a floating popover of `not_here` roster players plus a quick walk-in input, so that I can mark arriving players `Ready` without leaving the Command Center.
10. As an organizer, I want a `Self check-in ●` button that opens the session's local QR code in a modal, so that walk-up players can scan to check their queue status without navigating away.
11. As an organizer, I want a `+ Add player` button in the Command Bar, so that I can register a new player in 3 seconds from the live board.
12. As an organizer, I want a Universal Search bar (`F2` / `Ctrl+K`) that filters the Queue Drawer (`Next games` and `Waiting line`) and highlights matching Court cards in real time, so that I can locate any player instantly.
13. As an organizer, I want right-aligned live capacity counters (`X courts · Y ready · Z resting`) in the Command Bar, so that I always see venue capacity at a glance.

### Global Alert Banner

14. As an organizer, I want an amber Global Alert Banner to appear whenever waiting players cannot be auto-placed (e.g., due to Mixed Doubles gender locks or incomplete stacks), so that players never sit stuck silently.
15. As an organizer, I want a 1-tap `Assign by hand` button right on the alert banner, so that I can immediately open the manual player picker on an open court and resolve the stall.

### Four-State Courts & Staging Workflow

16. As an organizer, I want `Auto-fill` and `Fill` actions to place candidate foursomes into a `Staged` (`ready to start`) state rather than immediately starting the clock, so that timers and audio calls don't fire before players walk onto the court.
17. As an organizer, I want a `Staged` court card to show Team A (Cyan accent) vs Team B (Volt accent) with skill badges, the `Why these 4?` Selection Criteria pill, `Start game`, `Change`, `Another lineup`, and a `···` menu (disband, lock pairs, pause), so that I have full control before play begins.
18. As an organizer, I want tapping `Another lineup` on a `Staged` court to reject the current candidate foursome and stage the next-best valid foursome from the queue without manual editing, so that I can resolve social preferences in one tap.
19. As an organizer, I want tapping `Start game` on a `Staged` court to transition it to `In Play`, start the elapsed timer at `00:00`, and trigger the Web Speech audio call and visual flash, so that match timing is accurate.
20. As an organizer, I want to pause any `Open` or `Staged` court into a `Paused` (`Court paused`) state and resume it via `Resume court`, so that wet, damaged, or reserved courts are skipped by `Auto-fill` and `Fill all courts`.
21. As an organizer, I want `Open` court cards to show a dashed border with `Fill` (disabled when `<4` ready players) and `Pick / Swap Players` actions, so that manual matchups are always one tap away without cluttering the Queue Drawer.

### Queue Drawer (Right 35% Pane)

22. As an organizer in `Open Play` or `Winner vs Loser Pools`, I want the right-hand Queue Drawer to offer `Next games (N)` and `Waiting line (N)` tabs, so that I can see both upcoming composed foursomes and raw waiting stacks.
23. As an organizer, I want each card in `Next games` to show a sequential badge (`#1`, `#2`, `#3`), Team A vs Team B pairings, a skill-balance readiness note, and soft repeat-matchup warnings (`⚠ faced before · too few waiting to avoid it`), so that I can explain unavoidable rematches to players.
24. As an organizer in `Winner Takes All`, I want the right-hand Queue Drawer to display scheduled Round Robin fixtures instead of QMaster candidate foursomes, so that tournament play follows the bracketed draw cleanly.
25. As a walk-up player at a locked Kiosk, I want `/sessions/[id]/queue` to remain available as a full-screen Paddle Rack, so that self-service stacking stays simple and unobstructed.

### Floating Recent Games Dock

26. As an organizer, I want a fixed bottom-center Recent Games ticker showing the latest completed match score and court, so that I can verify recent results without leaving the Command Center.
27. As an organizer, I want tapping `See all ^` on the Recent Games dock to open an upward slide-over drawer right on the Command Center, so that I can inspect recent matches, undo a score, or correct a score while keeping the live courts visible behind it.

## Implementation Decisions

- **Court State Machine Extension:** Extend the persisted Court model's status from `'open' | 'in_play'` to `'open' | 'staged' | 'in_play' | 'paused'`. A `Staged` court holds a draft candidate assignment (team pairings, Selection Criteria reasons, and rejected-candidate history for `Another lineup`) without creating an active match or starting a timer until `Start game` is confirmed.
- **Staging vs. Dispatch Separation:** Refactor the dispatch engine so candidate evaluation (`evaluateCandidateFoursomes`) can preview upcoming `Next games` (with repeat-opponent/partner soft-warning metadata) and stage courts (`stageCourt` / `fillAllOpenCourts` / `cycleCandidateLineup`), while `startStagedCourt` commits the active match, updates stack statuses, and emits the court call.
- **Unplaceable Player Detection:** Expose a pure evaluation helper that compares `ready` waiting players against active `skillMixing` / `gender-format` rules and returns the count and reason for unplaceable players, driving the Global Alert Banner.
- **Manual Matchups Without `Manual premade` Switch:** Omit any extra `Manual premade` toggle from the Queue Drawer; manual foursome composition is handled via the `Pick / Swap Players` modal on `Open` and `Staged` courts (and from the alert banner's `Assign by hand` shortcut).
- **Command Center & Paddle Rack Split:** `/sessions/[id]` hosts the 65/35 Master-Detail Command Center; `/sessions/[id]/queue` remains the dedicated full-screen Paddle Rack.
- **Option A Sidebar Architecture:** Refactor the session navigation shell and sidebar to support 80px compact rail (4 primary items with micro-labels + live counts + `More` popover), 208px expanded grouped mode (persisted via `localStorage`), and `<768px` mobile bottom bar, while preserving existing `href` targets and accessible labels for E2E compatibility.
- **Upward Slide-Over Recent Games Drawer:** Mount a fixed bottom-center dock on the Command Center that reads the latest completed matches and opens an upward slide-over panel reusing the existing score-correction and undo flows.
- **Electric Obsidian Palette:** Translate all Command Center surfaces strictly to existing Electric Obsidian tokens (`bg-obsidian-dark`, `bg-card-surface`, `border-card-border`, `volt` for primary CTAs & Team B, `cyan` for Team A & search/focus, `tangerine` for `ready to start`, `Court paused`, and soft warnings).

## Testing Decisions

- **Good test standard:** Test external behavior and persisted IndexedDB state transitions rather than internal React state or helper internals.
- **Unit / Service Seam (Vitest + `fake-indexeddb`):**
  - Extend dispatch and court service tests (following prior art in the existing dispatch and court unit suites) to cover: staging onto `Open` courts, `Another lineup` cycling without repeating rejected foursomes, `Start game` timer/match creation, `Pause`/`Resume` skipping during `Auto-fill` and `Fill all courts`, `Next games` preview generation with soft repeat warnings, and unplaceable-player alert detection.
- **End-to-End UI Seam (Playwright against the Kiosk browser session):**
  - Update and extend the existing Playwright E2E suite (prior art in the kiosk journey, game modes, and secondary surfaces specs) to verify:
    - Option A Sidebar navigation (`Courts`, `Queue`, `Players`, `Summary`, `More` popover, and `Expand` toggle).
    - Command Center 65/35 layout, Action Command Bar (`Fill all courts`, `Auto-fill` toggle, `Check in`, `+ Add player`, `Ctrl+K` / `F2` Universal Search).
    - `Staged` (`ready to start`) → `Another lineup` → `Start game` → `In Play` → `Record Score` → Recent Games dock + upward slide-over drawer.
    - `Paused` (`Court paused`) → `Resume court` and `Auto-fill` skipping paused courts.
    - Global Alert Banner appearing for unplaceable players and `Assign by hand` opening the picker.
    - Zero React hydration or nested-element console warnings.

## Out of Scope

- Adding a `Manual premade` toggle in the Queue Drawer or changing `Session.skillMixing` semantics.
- Cloud sync, multi-venue accounts, or PWA service-worker packaging (handled separately).
- Redesigning `/sessions/[id]/show` or `/sessions/[id]/scorer` layouts beyond reflecting staged/paused court states cleanly where applicable.

## Further Notes

- Domain terms `Court`, `Staging`, `Dispatch`, `Sidebar`, and `Command Center` have already been updated in `GLOSSARY.md`.
- Visual reference and change-log tracker: `docs/PickleQ-P1-Command-Center-PRD.pdf`.
