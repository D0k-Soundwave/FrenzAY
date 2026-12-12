# ADR-0030: Player state held in its own code

**Status:** Accepted (27 November 2026). Built with roadmap M5.11, the last of the deferred items.

**Requirements:** EXP-008, EXP-011, NFR-005. `docs/specs/compact-player-spec.md` 15.6 ("Player state held in its own code, where that saves bytes for the song"), 15.7 and 15.8.

## Context

The compact player keeps its state in its working memory: each channel's in its own 256-byte page, reached as H = the page and L = the field, and 63 bytes of values for the whole song (`W_GLOB`). Every read of one of these values is `LD A,(nn)` (3 bytes, 13 T) or `LD rr,(nn)` (3 or 4 bytes, 16 or 20 T). ADR-0020 left the variant unbuilt, saying the saving would be "a few bytes at most" [A, 25 November 2026]. Measured below: 8 to 17 bytes on each test song, and every test song uses it.

## Decision

1. **A switch, `SELFSTATE`, in `compact.asm`.** With it, 19 of the song-wide values are held as the operand of one instruction that reads them (`LD A,n` or `LD rr,nn` in place of the read from memory): the speed, the row due, the position, the base noise, the envelope slide's delay and step, the shape, the frame's envelope offset, the mixer, the first effect of the row, the sound's header and loop line, the ornament's loop step, the line's two bytes, the lowest note and the last note-table entry, the numbered tracks' table and the song's base address. Every other read and write of each goes to the operand's address. The channel state stays in its pages: its code is shared by the three channels, so it cannot hold one channel's value.
2. **Only values written before they are read after Start.** Start clears the working memory, not the code, so a value that relies on that clear (the envelope period, the envelope slide's amount and count, the frame's noise offset, the row counter, the finished flag) stays in memory. Each moved value is either set by Start or written on every frame, row or sound line before it is read; tests check that Start called again after playing plays the song as the first time.
3. **One holder for each value, assembled wherever the value is used.** A value with two possible holders (the line's second byte: in the volume part or the offset part; the song's base: in the numbered-track or the offset reading of a track) has its holder in the one the build always has, and the other reads it.
4. **The scratch bytes lent to a game (15.9.4) do not move.** They stay at the same place in the working memory; with `SELFSTATE` they hold nothing at all.
5. **Used only where the export comes out smaller.** It never makes a player larger or slower, and it changes nothing the combination search chooses, so the search tries it on the combination it keeps (with the register writes as they are there, and in a loop as well where they are unrolled, within the time limit), and keeps it only where memory then file (or file then memory) is smaller. The ready check lists it as `selfState`. `bestCompact(song, { selfState: false })` leaves it out.
6. **The time model is not lowered.** A frame with `SELFSTATE` is timed as without it, which is an upper bound; the saving is measured below.

## Measured

[M, 27 November 2026, `node scripts/measure-selfstate.js`, 128K, the build the exporter makes]

| Song | .tap player and data | Game build player and data |
|---|---|---|
| tones | 1,080 -> 1,072 | 1,068 -> 1,060 |
| noise-drums | 1,241 -> 1,230 | 1,229 -> 1,218 |
| envelope-bass | 1,150 -> 1,141 | 1,162 -> 1,153 |
| ornaments | 1,168 -> 1,159 | 1,182 -> 1,173 |
| effects | 1,714 -> 1,701 | 1,728 -> 1,715 |
| enchanted_woods | 7,511 -> 7,494 | 7,525 -> 7,508 |
| moonlight | 3,966 -> 3,951 | 3,980 -> 3,965 |
| proper_summer | 6,785 -> 6,768 | 6,799 -> 6,782 |
| summer | 6,142 -> 6,127 | 6,156 -> 6,141 |
| timeup | 7,376 -> 7,361 | 7,390 -> 7,375 |
| under_the_sun | 4,347 -> 4,335 | 4,361 -> 4,349 |

The whole players: full 1,930 -> 1,913 bytes (program build) and 1,936 -> 1,919 (game build); lite 1,548 -> 1,533 and 1,554 -> 1,539. Memory while playing falls by the same bytes; the working memory is unchanged.

Time, the game build run in the test-only Z80 core on the six real PT3 songs twice through [M, 27 November 2026]: the slowest frame 145 to 184 T faster, the average frame 154 to 168 T faster.

## Consequences

- With `SELFSTATE`, Start and Play write into the player's own code. The player must be in RAM (as it always is on the 128K and the Pentagon); a game that keeps the player in ROM, or checks its code for changes, needs a build without it. Was: `selfState: false` in the exporter only. Since 27 November 2026 the .asm row has the Pro tick "Player in read-only memory" (`export.rom-safe`, off by default, `romSafe` in `buildGame`), proven in the test Z80 core: the block's bytes after playing are the bytes exported.
- The song-wide values in the working memory. Was: the 63-byte block kept its size and the moved values' bytes were unused [C: 25 bytes, 19 values, 6 of them two bytes]. Since 27 November 2026 a game build's layout (15.10.3) holds only the values the build keeps there, each at its own place: 25 bytes fewer with `SELFSTATE`, and fewer again without the song address, numbered tracks, layouts or the music volume. Where the memory used ends, each test song's .asm export at 32,768 (`node scripts/measure-work.js`, 128K) [M, 27 November 2026]: tones 34,395 -> 34,382, noise-drums 34,553 -> 34,540, envelope-bass 34,475 -> 34,467, ornaments and effects unchanged, enchanted_woods 40,873 -> 40,830, moonlight 37,335 -> 37,289, proper_summer 40,151 -> 40,105, summer 39,509 -> 39,466, timeup unchanged, under_the_sun 37,717 -> 37,674 (0 to 46 bytes; the working memory's size is set mostly by its three channel pages, so the values save bytes only where they lay last). A `SELFSTATE` build has no scratch bytes for the game (15.9.4): the values that held nothing between calls are in its code, and the working memory is smaller by them instead; a player for read-only memory keeps its 10.
- The time model. Was: not lowered (an upper bound). Since 27 November 2026 it takes the saving counted from the instructions' own T-states only, never from a sampled run [C: LD A,n 7 T for LD A,(nn) 13 T; LD DE,nn 10 T for LD DE,(nn) 20 T]: 6 to 28 T a frame played, 28 to 34 T a sounding channel, 6 to 16 T a pattern started, each only where the read always runs (`selfStateSaving` in `game.js`). The model's slowest frame, game build, 128K [M, 27 November 2026, `node scripts/measure-selfstate.js`]: 78 to 136 T lower on each test song (tones 6,074 -> 5,996, timeup 10,302 -> 10,166). The game-time test still finds every measured frame of every test song, on both machines, at or under the model.
- The row due. Was: one of the 19 values held. Since 3 December 2026 Play takes one path for a frame that starts a row and another for a frame that does not, and keeps no row-due value at all, with or without `SELFSTATE`; 18 values are held, and the whole players are 16 bytes (full) and 14 bytes (lite) smaller with it [M, 3 December 2026]. The time model counts no saving for it. A game build without `SELFSTATE` keeps one byte less of working memory.
