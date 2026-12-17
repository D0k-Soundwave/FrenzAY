# ADR-0006: ZX Spectrum Next from the start; Russian clone hardware later

**Status:** Accepted (8 Nov 2026)

**Superseded in part (17 December 2026) by foundation.md:** the engine now supports every chip variation intended for other machines, not only the chip count as a setting; machine screens stay v2.

**Release plan (D0k, 13 November 2026):** the ZX Spectrum Next moves to release 1.1 (roadmap M7N). Release 1 targets the 128K/+2/+3 and Pentagon. The engine still takes the chip count as a setting from the start, so the Next needs no rewrite.

**Decision:** First release targets 128K/+2/+3, Pentagon and ZX Spectrum Next (3 chips, AY/YM mode, DMA-driven DAC samples, .nex export). Covox/Specdrum, SounDrive, General Sound, TurboSound FM and SAA1099 come later. Atari ST as a full target (SNDH) is not planned.

**Consequences:** The engine and song model support up to 3 chips from day one; the Next player is part of M5.
