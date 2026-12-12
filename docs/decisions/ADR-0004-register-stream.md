# ADR-0004: Register stream as the common currency

**Status:** Accepted (8 Nov 2026)

**Context:** We need identical results across live playback, offline render, register-stream exports and Spectrum players.

**Decision:** The sequencer converts a song into per-frame register values (14 bytes per chip per tick). The engine, .psg/.ym/.vgm exporters and golden/player tests all use this stream. Spectrum players are verified by comparing their captured port writes against it.

**Consequences:** One definitive behaviour; testable end to end; conversions between formats reduce to stream operations where possible.
