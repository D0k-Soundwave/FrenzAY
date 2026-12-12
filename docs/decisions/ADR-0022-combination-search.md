# ADR-0022: The combination search

**Status:** Accepted (26 November 2026). Built with roadmap M5.11, step 6.

**Requirements:** EXP-008, NFR-005. `docs/specs/compact-player-spec.md` 15.7 and 15.8 test 3.

## Decision

1. `formats.bestCompact` tries each data item alone (rows by rule, shared endings, shifted copies, tracks numbered, the header without offsets); an item is a candidate when it is used by the song and makes it smaller alone, or when it interacts with a candidate that does (the header without offsets with tracks numbered). Reading: 15.7 pairs tracks numbered with shared endings and shifted copies because they change the number of tracks; in this version a track that continues or is a copy keeps its number, so they do not, and tracks numbered is tried where it pays alone. The exhaustive test below guards the reading. A song's result is remembered for the next export with the same options (the last 8). Every combination of the candidates is then built, each with the register writes unrolled and in a loop (the loop kept only within 15% of a frame), and the smallest is kept: memory while playing first (player, data and working memory), then the file. `fileFirst` puts the file first (for Pro; the dialog has no control for it yet).
2. **Packing is tried with every data saving** (15.7): for the .tap, a combination's file is the smaller of its packed and unpacked forms, so the search keeps what packs smallest when memory ties.
3. The ready check lists what was kept (`xay-items`, a stand-in until worded). The trimmed player (M5.9) and the working memory are applied to every combination.
4. On the six PT3 test songs the search makes 8 builds; a test builds every combination of all five items independently and checks none is smaller, in either order.

## Consequences

- Export takes longer: each candidate combination is a full build and play-through check of the song (measured times in the figures register).
