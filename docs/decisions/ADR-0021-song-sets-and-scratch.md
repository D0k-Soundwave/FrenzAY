# ADR-0021: Song sets, scratch bytes and song data in bank 7

**Status:** Accepted (26 November 2026). Built with roadmap M5.11, step 5.

**Requirements:** EXP-008, EXP-013, EDT-013, SND-006. `docs/specs/compact-player-spec.md` 15.9.3 to 15.9.5.

## Decision

1. **A song set** (`formats.buildGameSet(songs, { target, address, work })`): one byte, the number of songs, a two-byte offset to each song's header, then each song's data, every offset counted from the set's first byte; the player (`SONG_ADDR` with `SONG_SET`) reads the song number at start + 17 at Start. A part of the player is left out only where every song of the set leaves it out. Readings: each song keeps its own tables (sound, ornament and note tables and tracks are not yet shared between songs), and each song is in the plain layout; the saving is the one player. A single song is never a set. The app has no subsongs yet (EDT-013), so the set has no place in the Export dialog: it is there for the exporter and its tests.
2. **Scratch bytes** (15.9.4): the ten working-memory bytes from the envelope total to the second line byte (envelope total, mixer, the first effect's address, the sound's header, the loops, the line's two bytes) are each set in Play before they are read, so they hold nothing between calls. The .asm names them `{prefix}scratch` and `{prefix}scratch_size`; the Pro ready check gives them (`export.game.scratch`). The stream player's single such byte is not offered.
3. **Song data in bank 7 above the second screen** (15.9.5) is the song apart (ADR-0020) at 56,064 with bank 7 paged in by the program; the placement tests play every test song from there. Reading: bank 7's slower reads on the 128K are not yet counted in the slowest frame (the test core does not model contended memory), so the paged warning is shown instead.

## Consequences

- Four short test songs: 5,097 bytes with a player each, 2,335 as a set; two PT3 songs: 8,545 and 7,766 [M, 26 November 2026, `tests/players/sets.test.js`].
