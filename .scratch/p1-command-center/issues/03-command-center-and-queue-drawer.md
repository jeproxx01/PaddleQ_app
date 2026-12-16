# 03: 65/35 Master-Detail Command Center & Queue Drawer

**What to build:** Upgrade the live session workspace (`/sessions/[id]`) into a 65/35 Master-Detail Command Center pairing the 4-state Court Grid on the left with a tabbed Queue Drawer on the right (`Next games` vs. `Waiting line`), while preserving `/sessions/[id]/queue` as the dedicated full-screen Paddle Rack for walk-up players.

**Blocked by:** 02: Staged & Paused Court Lifecycle (ready to start & Court paused)

**Status:** ready-for-agent

- [ ] `/sessions/[id]` renders a responsive two-column Master-Detail layout (~65% Courts left pane, ~35% Queue Drawer right pane) using Electric Obsidian tokens.
- [ ] Right-hand Queue Drawer provides a segmented switcher for `Next games (N)` and `Waiting line (N)`, without any extra `Manual premade` switch.
- [ ] In `Open Play` and `Winner vs Loser Pools`, `Next games` previews ranked candidate foursomes (`#1` highlighted, `#2`, `#3`) with Team A vs. Team B pairings, skill-balance readiness notes, and soft repeat-matchup warnings (`⚠ faced before · too few waiting to avoid it`) when the queue is small.
- [ ] In `Winner Takes All`, the right-hand drawer displays scheduled Round Robin fixtures instead of QMaster candidate foursomes.
- [ ] `/sessions/[id]/queue` continues to function as the dedicated full-screen walk-up Paddle Rack.
- [ ] Vitest unit tests verify `Next games` candidate preview ordering and soft repeat-matchup warning flags.
