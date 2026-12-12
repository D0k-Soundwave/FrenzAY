# ADR-0002: GPL-3.0-or-later app, 0BSD players, user owns music

**Status:** Accepted (8 Nov 2026)

**Context:** The project must be entirely free and open source, give attribution to all upstream work, and leave music fully playable without restriction.

**Decision:** The app is GPL-3.0-or-later. Everything copied into exported files is our own code under 0BSD (no notice required). Third-party code stays inside the app only. Attribution lives in THIRD_PARTY_NOTICES.md and the About screen.

**Consequences:** MIT player code (e.g. Arkos) cannot be embedded in exports without 0BSD permission, so players are written via clean room (ADR-0005). GPL-2.0-only code cannot be used.

**Amended 14 November 2026 (D0k):** anything that becomes part of a user's song (presets, kits, beats, chord sets, style starters, demo and example songs) is CC0 1.0, not CC BY 4.0, so that exported and saved music carries no condition of any kind. Planning documents, design boards, mockup images and help text are GPL-3.0-or-later like the app. See LIC-006 and `docs/09-licensing.md`.
