# Machines: the one table every list comes from (ENG-010, ENG-011, ENG-012)

> **Current rule (D0k, 17 December 2026; foundation.md overrides this file where they differ):** The engine supports every chip variation and combination intended for other computers now (AY or YM, clocks, frame rates, stereo layouts, more than one chip, the chip with the beeper), each proved by a test that plays it; only the machines, their settings and their screens are v2 (foundation.md 3.2, ENG-016). See `docs/design/foundation.md`, which overrides this file where they disagree.

Status: **design-side specification, 26 November 2026, from D0k's request that "the music will always transpose and play correctly on each format".** Figures are marked [M] measured, [P] published, [C] computed, [A] assumed.

## 1. The rule

Every machine is one row of one table. The Export dialog's target picker, Settings' Made for and Files to export, the clock and frame-rate presets, the note tables and the players all read from it. Adding a machine is adding its row and its player.

When a song is played for, or exported to, a machine:

1. **Pitch is always right.** Every tone, noise and envelope period is worked out again for that machine's chip clock, so each note sounds at the same pitch as in the app (ENG-011, `pt3-spec.md` 16 for PT3's own tables). Where a period cannot be exact, the export reports the largest difference in cents. Notes that fall outside the chip's period range at that clock move an octave inward and are reported.
2. **Tempo is always right.** The song keeps its tempo in beats a minute on every machine. On machines whose frame rate is within 3% of the song's own [A], the song is re-fitted by the true-tempo rule (EDT-020) for that machine's frame rate, so it keeps its tempo; this holds for songs set by speed only as well as songs with a tempo, as between the 128K and the Pentagon (D0k, 3 December 2026). On a machine further away (a 60 Hz MSX), the exporter by default re-times the song to that frame rate: rows and each sound's lines are spread over the new frames to the nearest frame, and the report says the largest timing difference in milliseconds. Pro can choose "Keep the frames" instead, which plays faster or slower by the ratio of the rates and says so.
3. **The chip is right.** An AY or a YM is used as the machine has (YM's 32-step envelope and its own volume curve).

## 2. The table

| Machine | Release | Chip | Chip clock | Processor | Frame rate | Notes |
|---|---|---|---|---|---|---|
| ZX Spectrum 128K, +2 | 1 (reference, ENG-010) | AY-3-8912 | 1,773,400 Hz [P] | Z80, 3.5469 MHz | 50.02 Hz [C, figures register] | Banks 1, 3, 5, 7 slower to read |
| ZX Spectrum +2A, +3 | 1 (as 128K) | AY-3-8912 | 1,773,400 Hz [P] | Z80, 3.5469 MHz | 50.02 Hz | Slower banks 4 to 7 |
| Pentagon 128 | 1 | AY-3-8910/8912 | 1,750,000 Hz [P] | Z80, 3.5 MHz | 48.83 Hz [C, figures register] | No slow memory |
| ZX Spectrum Next | v2 | 3 x AY (TurboSound), AY or YM each | to be measured on D0k's Next [A] | Z80, 3.5 to 28 MHz | 50 or 60 Hz, by its machine mode | Three chips (ENG-005) |
| Amstrad CPC 464, 664, 6128 | later (ENG-012) | AY-3-8912 | 1,000,000 Hz [P] | Z80, 4 MHz | 50.08 Hz [P] | Sound chip reached through the 8255 interface |
| MSX (1, 2, 2+) | later (ENG-012) | AY-3-8910 or YM2149 compatible | 1,789,772.5 Hz [P] | Z80, 3.58 MHz | 59.94 Hz or 50 Hz, by the machine's TV system | 60 Hz machines use the re-timing of rule 2 |

Sources: CPC chip clock and frame rate from the CPC Wiki and the CPC firmware guide; MSX chip clock from the MSX Red Book and the MSX2 Technical Handbook; Spectrum and Pentagon clocks as already recorded in the figures register. The Next's sound-chip clock is measured with the hardware check of `docs/checklists/hardware.md` (a recorded A4 test tone) before v2. The Atari ST is a possible later machine (D0k, 12 December 2026): its row (YM2149, 2,000,000 Hz) goes into this table as data, not offered to users, and the Convert stage still offers no Atari ST clock; its 68000 processor would need a new player, and whether one is written is decided later. Its 2,000,000 Hz preset stays for YM sound. Release 1 directly addresses the 128K and the Pentagon; the table is built so later machines are added as rows (ENG-016, `docs/research/possible-later-machines.md`).

## 3. What the user sees

- **Made for** (top bar and Settings) lists the machines of the current release from this table.
- The Export dialog's ready check gives, for the machine chosen: the largest pitch difference in cents (often 0), and either "Same tempo" or the timing line of rule 2.
- Help text section AH.

## 4. Tests

- Every test song exported for each release-1 machine: every note's frequency at that machine's clock is within the reported cents of the app's; the tempo in beats a minute matches within one frame per row.
- A song re-timed to 60 Hz (once MSX exists): the largest timing difference reported equals the measured one.
- Adding a machine is adding one row: a test machine added in a test only, with no change elsewhere, appears in every list.
