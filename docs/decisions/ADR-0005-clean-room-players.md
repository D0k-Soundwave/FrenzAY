# ADR-0005: Clean-room players

**Status:** Accepted (8 Nov 2026)

**Context:** Existing PT3 players are copyright S.V. Bulba with no clear licence; Arkos players are MIT (notice must travel with copies). Exports must carry no conditions.

**Decision:** Rebuild players using existing players as behavioural reference only, through the process in docs/10 (separate spec-writer and implementer sessions, black-box register comparison). Courtesy credit in the About screen. Permission requests to Bulba and Targhan remain optional extras.

**Consequences:** More work than reuse, but full control and 0BSD exports. Requires a Z80 emulator test harness early.
