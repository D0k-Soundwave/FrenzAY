# ADR-0027: Volume rows worked out at Start, laid out for each address

**Status:** Accepted (27 November 2026). Built with roadmap M5.11, after ADR-0026.

**Requirements:** EXP-008, EXP-013. `docs/specs/compact-player-spec.md` 15.4, 15.6 and 15.10.3.

## Context

ADR-0026 laid the compact player's working memory out for each address, but left the build that works out its volume rows at Start (15.4) at the old layout, a multiple of 256 with 752 bytes, because its code put the 16 rows at fixed places in the second and third pages. The design side asked for it to be laid out per address too, where it pays, measured.

## Decision

1. **The rows are written in runs.** Start writes the 16 rows of 16 bytes one after another from `W_RUN0`, and moves to `W_RUN1`, `W_RUN2` and `W_RUN3` when it reaches rows `ROWS_K1`, `ROWS_K2` and `ROWS_K3` (255 for a run not used). A row may cross a page: the player reads an entry by a 16-bit add. Four runs keep the code as small as the old formula (one byte smaller), and the same size at every address, so the search's sizes hold wherever the working memory goes. Left undefined, the names give the places the player had before (rows 0 to 4 and 8 to 12 at #30 of the second and third pages, 5 to 7 and 13 to 15 at #C0), so the program build's memory is unchanged.
2. **`formats.compactLayout`** places this build's tables as for the stored-rows builds (the volume rows' table always, since the rows are reached through it), then the rows in what is left, lowest first, as many whole rows as each free range holds, the last run where all the rows left fit; it keeps the channel place whose layout ends lowest.

## Measured

[M, 27 November 2026, 128K, block at 24,576, compact form asked; `tests/players/placement.test.js` and a measuring script against the commit before]

- **Working memory at a multiple of 256:** 597 bytes for the full build (channel A 43 bytes in, the tables and three rows before and beside it, 13 rows beside channel B), against 752; 567 to 605 for the builds the test songs take, by address.
- **Memory while playing** (block plus working memory; straight after the song, the gap counted): saved per song straight after / at 40,960 / at 60,001: tones 4 / 11 / 10, noise-drums 0 / 11 / 10, enchanted_woods 45 / 45 / 43, moonlight 265 / 155 / 312, proper_summer 67 / 61 / 59, summer 141 / 141 / 139, timeup 41 / 45 / 43, under_the_sun 109 / 109 / 107. Envelope-bass, ornaments and effects keep stored rows: unchanged.
- With the rows now cheaper, 8 of the 11 test songs take rows by rule in a game build (1 before); each plays every frame as the app on the 128K and the Pentagon with its working memory straight after the song and at 60,001, 49,367, 33,000 and 40,960.
- The program build's Start is one byte shorter: the six PT3 songs' .tap bytes change; their data is unchanged.

## Consequences

- The search still sizes the working memory at a multiple of 256 (`buildPlayer`'s default) whatever address the user chose; by address the rows-by-rule build's working memory varies by up to 38 bytes [M: 567 to 605], so at an odd address a choice between stored rows and rows by rule may be a few bytes off the best.
