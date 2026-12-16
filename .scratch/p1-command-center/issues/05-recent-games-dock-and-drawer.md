# 05: Floating Recent Games Dock & Upward Slide-Over Drawer

**What to build:** Mount a fixed bottom-center Recent Games dock on the Command Center showing the latest completed match score and court, with a `See all ^` control that opens an upward slide-over drawer right on the Command Center for quick match review, score correction, or undo while keeping the live courts visible behind it.

**Blocked by:** 03: 65/35 Master-Detail Command Center & Queue Drawer

**Status:** ready-for-agent

- [ ] Fixed bottom-center pill dock renders on `/sessions/[id]` with the `Recent games (N)` badge, latest completed match summary (court, players, score, timestamp), and `See all ^` trigger.
- [ ] Tapping `See all ^` (or the dock) opens an upward slide-over drawer over the Command Center without navigating away from the live courts.
- [ ] Inside the slide-over drawer, organizers can inspect recent completed matches and trigger existing score correction or undo flows, updating the Command Center immediately.
