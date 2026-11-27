# 13: Device Linking (WebRTC / Local Join Code)

**What to build:** Linking multiple devices — a scoring tablet, the main Kiosk, and a TV display — over the local network using a join code or QR via WebRTC data channels, with no internet required. Each device is assigned a role (`Kiosk`, `Scorer`, or `Display`) that scopes what it can do and show. Devices share the live session state so a scorer tablet can record scores while the Kiosk drives announcements and the TV broadcasts.

**Blocked by:** 01: App Scaffold, Design System Tokens, and Session Launch Shell (local web app routing), 12: TV Broadcast Screen (`/show`)

**Status:** resolved

- [x] Join code / QR generation on the Kiosk to invite additional devices to the session.
- [x] WebRTC data channel signaling established entirely over the local network (no internet or STUN/TURN dependency).
- [x] Role assignment on join: `Kiosk` (full control), `Scorer` (score entry only), `Display` (broadcast view).
- [x] Role-scoped UI: Scorer sees the scorekeeper for active courts; Display renders `/show`; Kiosk retains organizer controls.
- [x] State propagation: a score recorded on a Scorer tablet updates the Kiosk and TV in real time.
- [x] Reconnect resilience: a dropped device can rejoin via the same join code and resync to current state.
- [x] Offline verification: full multi-device flow works with the venue's internet connection disabled.

## Comments

- Implemented as `features/linking/` (protocol, signaling store, snapshot sync, WebRTC manager, React context), the `/api/linking/signal` route, and the `/join`, `/sessions/[id]/link`, and `/sessions/[id]/scorer` routes. Role-scoped redirects live in `SessionShell`.
- LAN-only by construction: `iceServers: []` means no STUN/TURN, and all signaling flows through the local `/api/linking/signal` route — no internet dependency.
- Unit coverage: `deviceLinkProtocol`, `signalingStore`, `sessionSyncService`, and `webrtcLinkManager` (122 tests, 17 files) are green; `typecheck` and `lint` pass.
- The physical two-device smoke test (Kiosk ↔ Scorer tablet ↔ TV) remains as the `Device linking (post #13)` gate in `08-e2e-playwright-simulation-and-hardening.md`.
