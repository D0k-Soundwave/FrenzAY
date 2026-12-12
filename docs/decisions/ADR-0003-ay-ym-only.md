# ADR-0003: AY + YM only; no beeper

**Status:** Accepted (8 Nov 2026)

**Context:** Beeper (1-bit) music needs Z80 emulation for every engine, per-engine editors and engines under assorted licences: roughly a second product.

**Decision:** Support AY-3-8912 and YM2149 only (with chip mode per song). Beeper is out of scope.

**Consequences:** Simpler engine and editor. The song model stays chip-agnostic enough that other PSG-like targets could be added later.
