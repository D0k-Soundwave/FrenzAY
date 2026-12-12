# ADR-0009: One responsive UI for desktop, tablet and phone

**Status:** Accepted

**Context:** The owner wants the tool to scale across computers, tablets and phones. A tracker designed for keyboard and mouse does not work as-is on touch screens, and mobile browsers block audio until the user taps.

**Decision:**
1. Keep one codebase and one component set. Three layout classes (desktop, tablet, phone) chosen by a tested function, `layoutFor()` in `src/ui/layout.js`. See `docs/14-responsive-ui.md`.
2. Touch layouts use 44 px minimum targets, long-press for context menus, drawers and sheets instead of docked panels, a touch keyboard (tablet) or note pad (phone), and a Simple view by default.
3. Ship order: desktop browser and tablet browser in release 1; phone browser in release 2. No desktop or store apps (ADR-0012).
4. Phones use the engine's cheaper resampling path for live playback; exports are always full quality.

**Consequences:**
- Every UI component needs a touch variant and must pass the responsive e2e tests in three Playwright projects.
- Mockups exist for every layout class (`docs/design/mockups/`).
- Store apps need no UI rewrite, only shell packaging.
