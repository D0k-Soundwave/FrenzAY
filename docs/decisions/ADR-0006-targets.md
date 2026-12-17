# ADR-0006: Targets: 128K and Pentagon in v1; the engine ready for every machine

**Status:** Accepted (8 Nov 2026); rule restated 17 December 2026 (D0k, foundation.md)

**Decision:** v1 targets the ZX Spectrum 128K/+2/+3 and the Pentagon. The ZX Spectrum Next is v2, and so are the Russian clone machines and other hardware (Covox/Specdrum, SounDrive, General Sound, TurboSound FM, SAA1099). Atari ST as a full target (SNDH) is not planned. The engine supports every chip variation and combination intended for those machines now (chip type, clocks and frame rates, stereo layouts, more than one chip, the chip with the beeper and other sound sources), each proved by a test that plays it (`docs/design/foundation.md` section 3.2); the machines themselves, their settings and their screens are added in v2.

**Consequences:** The engine and song model support more than one chip from the start, so the Next needs no rewrite. Each later machine gets its own export format and player (ENG-016). A 128K or Pentagon song never grows or slows because of it.
