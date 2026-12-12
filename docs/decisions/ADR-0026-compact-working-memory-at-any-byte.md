# ADR-0026: The compact player's working memory at any byte, laid out for each address

**Status:** Accepted (27 November 2026). Built with roadmap M5.11, after ADR-0025.

**Requirements:** EXP-008, EXP-013. `docs/specs/compact-player-spec.md` 15.6 and 15.10.3.

## Context

15.10.3 asks for the working memory at any byte. The stream player already reaches its working memory by whole 16-bit addresses, so it was done first. The compact player reaches each channel's state as H = the channel's page and L = the field, finds the register buffer through channel A's page, found the sound table by setting bit 7 of L, and kept every table at a fixed offset from a multiple of 256. Two ways were weighed: every field reached by a 16-bit address (about a byte and 10 T more an access [A], over about 110 places), or the code kept and the layout worked out for each address. The second was chosen, and the design side agreed.

## Decision

1. **The layout is a set of names the source takes from the exporter.** `compact.asm` takes `W_CH` (channel A's state; B's and C's are 256 and 512 on), `W_GLOB` (the 63 bytes of song state from `pattab` to `layoutnow`), `W_REGS`, `W_SNDS`, `W_ORNS`, `W_ROWT` and `W_END`, each `WORK` plus a number. Every channel field is `CHOFF` plus its offset, `CHOFF` being `W_CH`'s low byte. Left undefined, the names give the layout the player had before, at `WORK` as a multiple of 256. The sound table is now found by adding its low byte instead of setting bit 7 (the same 6 bytes, 1 T quicker), so it may lie anywhere in a page.
2. **`formats.compactLayout(switches, w)`** works out the layout that ends lowest for a working memory starting at `w`: channel A at each place from `w` to `w + 255` that leaves its 42 bytes in its page, then the register buffer in channel A's page, the sound table, the song state, the volume rows' table and the ornament table, each at the lowest free place that does not run over the end of a page. It returns the names, the first byte used and the end. Each compact game build (`buildPlayer` with `game`) is assembled with its layout; `buildGame` and `buildGameSet` take any working-memory address, and left empty start it at the first byte its layout uses after the song.
3. **The builds that work out volume rows at Start keep the old layout**, at the first multiple of 256 from the address chosen: their rows sit at fixed places in the second and third pages, worked out by the code.
4. **The .asm text** writes each working-memory value as `@work` plus a number and each page as `@work/256` plus a number, worked out for the low byte of the address chosen (`z80asm.portable(..., { workLow })`). It assembles to the same block at any address with the same low byte; its header line says so (`placeholder.work-same-low-byte`). The stream player's .asm keeps `asm.work-change` (any address).

## Measured

[M, 27 November 2026, block at 24,576 on the 128K, compact form asked; `tests/players/placement.test.js` and a measuring script]

- **At a multiple of 256** every build with stored volume rows now needs 554 bytes of working memory, two pages and the third channel's 42 bytes, against 704 (670 without channel volumes): 150 bytes saved on 9 of the 11 test songs and 116 on one. The rows-by-rule build keeps 752.
- **Straight after the song** the memory used ends at the song's end plus 554 for every test song whose song ends no more than 214 into its page, and 9 and 27 bytes later for the two that end past that: 0 to 202 bytes saved beyond the first point. Before and after both points, the memory used ends 150 to 352 bytes lower on the 10 songs with stored rows, and the same on the rows-by-rule song.
- Every test song played in the test-only Z80 core with its working memory straight after the song and at 60,001, 49,367 and 33,000, on the 128K and the Pentagon: every frame as the app plays it.

## Consequences

- The working-memory field accepts any address for both forms; a song set takes any byte too.
- The player's code is the same size at every address. The help text's "A multiple of 256 makes the player a little smaller" described the two-build plan of 15.10.3; with one build laid out per address it is no longer so, and the words are for the design side to rule on.
- The rows-by-rule build gains nothing yet; laying its rows out per address would need their places worked out by the exporter and held by the player.
