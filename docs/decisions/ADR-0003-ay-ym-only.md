# ADR-0003: The chip engine is AY and YM; the beeper is a source beside the chip

**Status:** Accepted (8 Nov 2026); rule restated 17 December 2026 (D0k)

**Context:** The first rule kept the beeper out entirely. Beeper (1-bit) music written for the beeper alone needs a Z80 emulation for every engine, per-engine editors and engines under assorted licences: roughly a second product. But a 128K or Pentagon song can use the beeper beside the AY, and the engine mixes every sound source of a machine (`docs/design/foundation.md` section 3.2).

**Decision:**
1. The chip engine is the AY-3-8912 and the YM2149 (chip type per song). The engine also supports the beeper as a sound source beside the chip, each source through its own level control (ARC-001, ENG-016).
2. Beeper drums and held beeper voices are written and played in release 1, on every ZX model, alongside the AY (ENG-015, as the requirements now stand); the beeper's levels are made by pulse width (EDT-021). They are not the sampled drums of ENG-017, which play through the AY chip.
3. Music for machines that have only the beeper (the 48K) is out of scope: no editor, engine or export for beeper-only songs.

**Consequences:** One chip engine and one song model; the beeper adds a source, not a second product. The processor time a beeper part takes is measured and shown, and game exports report it. The song model stays chip-agnostic enough that other PSG-like chips can be added later (ENG-016).
