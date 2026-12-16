# 01: Option A Sidebar & Responsive Navigation

**What to build:** Replace the 64px icon-only navigation rail with the Option A Sidebar so organizers on touchscreens and laptops can read labels at a glance, see live court/queue counts, tuck secondary setup/recap tools into a `More` popover, expand to a grouped full-label sidebar, and use a compact bottom tab bar on mobile screens (`<768px`) while keeping Broadcast (`/show`) and Scorer (`/scorer`) chromeless.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Default compact rail (`80px` on `>=768px`) renders the 4 primary links (`Courts`, `Queue`, `Players`, `Summary`) with icons and visible 10px micro-labels underneath.
- [ ] `Courts` displays a live active/total badge (e.g., `3/4`) and `Queue` displays the current waiting-player count badge.
- [ ] A `More` button opens a touch-friendly popover containing `Lobby`, `Check-In`, `Link Devices`, `Show`, and `History`.
- [ ] Bottom utility area houses PIN-protected `Settings`, an `Expand` toggle switching to the `208px` grouped view (*Play*, *Venue & Devices*, *Recap & Admin*) persisted in `localStorage`, and `Exit (/)` + live session status indicator.
- [ ] Viewports `<768px` render a 56px bottom tab bar (`Courts`, `Queue`, `Players`, `Summary`, `More`) instead of the left rail.
- [ ] `/show` and `/scorer` remain completely chromeless without the Sidebar, and all existing navigation `href`s and accessible labels remain intact.
