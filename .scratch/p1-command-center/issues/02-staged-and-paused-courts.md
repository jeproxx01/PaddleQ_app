# 02: Staged & Paused Court Lifecycle (ready to start & Court paused)

**What to build:** Extend the Court state machine to 4 states (`open`, `staged`, `in_play`, `paused`) and separate candidate staging from match start. `Auto-fill` stages candidate foursomes onto `Open` courts in `Staged` (`ready to start`) state so the organizer can review Selection Criteria (`Why these 4?`), swap players, or request `Another lineup` before tapping `Start game` to start the timer and fire the audio call. Organizers can also pause and resume individual courts.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Persisted Court state supports `'open' | 'staged' | 'in_play' | 'paused'`, with `Staged` holding the draft Team A / Team B pairing, Selection Criteria reasons, and rejected candidate history.
- [ ] `Auto-fill` stages candidate foursomes onto `Open` courts as `Staged` (`ready to start`) instead of immediately creating an active match or firing audio.
- [ ] `Staged` court cards display Team A (Electric Cyan) vs. Team B (Electric Volt) with skill badges, tappable `Why these 4?` pill, `Start game` (starts timer at `00:00` and fires audio/visual call), `Change` (player swap modal), `Another lineup` (rejects current candidate and stages next-best foursome), and `···` menu (disband, lock pairs, pause).
- [ ] `Paused` court cards display `Court paused` with a prominent `Resume court` button, and `Auto-fill` skips paused courts completely.
- [ ] `Open` court cards render with a dashed border, a `Fill` button (disabled when `<4` ready players, enabled when `>=4`), and a `Pick / Swap Players` manual override action.
- [ ] Vitest unit tests verify staging vs. starting, `Another lineup` cycling without repeats, and `Paused` court skipping.
