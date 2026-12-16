# 04: Action Command Bar, Universal Search & Global Alert Banner

**What to build:** Add the top Action Command Bar and conditional amber Global Alert Banner to the Command Center so organizers can batch-fill courts, toggle `Auto-fill`, check in roster players, display the self check-in QR, add walk-ins, filter courts and queue in real time via keyboard shortcuts, and resolve unplaceable-player stalls in one tap.

**Blocked by:** 02: Staged & Paused Court Lifecycle (ready to start & Court paused), 03: 65/35 Master-Detail Command Center & Queue Drawer

**Status:** ready-for-agent

- [ ] Action Command Bar renders `Fill all courts` (batch-stages all `Open` courts, skipping `Paused`), `Auto-fill` inline toggle (synced to `session.autoFill`), `Check in` popover (pending `not_here` players + quick walk-in), `Self check-in ●` QR modal, `+ Add player` quick modal, Universal Search input (`F2` / `Ctrl+K`), and right-aligned live capacity counters (`X courts · Y ready · Z resting`).
- [ ] Universal Search (`F2` / `Ctrl+K`) filters the Queue Drawer (`Next games` and `Waiting line`) and highlights matching Court cards in real time.
- [ ] Conditional amber Global Alert Banner appears whenever ready players cannot be auto-placed under active rules (e.g., strict Mixed Doubles lock or incomplete stack), explaining the reason and offering a 1-tap `Assign by hand` button that opens the manual player picker on an open court.
- [ ] Vitest unit tests verify unplaceable-player detection across Mixed Doubles and skill-mixing constraints.
