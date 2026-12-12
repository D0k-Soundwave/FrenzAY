# ADR-0017: Each export's player is assembled in the app, with only what its song uses

**Status:** Accepted (25 November 2026). Built with roadmap M5.9.

**Requirements:** EXP-008, EXP-011, EXP-013, PLT-016, PLT-019, NFR-008, LIC-005. Roadmap M5.9 and M5.11 (`docs/specs/compact-player-spec.md` 10.4, 15.6 and 15.10).

## Context

EXP-011 asks that every Spectrum export carries only the player features its songs use. Until now the app held a handful of players assembled in advance (the compact player whole and without its five rarer effects, the stream player, each in four game builds) and picked one. A player trimmed to each song cannot be held that way: the compact player has about twenty parts a song may not use, and the combinations run into the millions. EXP-013 (placed anywhere) and the variants of 15.6 multiply them again.

The app cannot run the assembler the players are written for (sjasmplus is a build tool, and nothing may be installed or run outside the browser, PLT-016).

## Decision

1. **The app has its own small Z80 assembler** (`src/formats/z80asm.js`, our own code). It reads the part of sjasmplus's language our player sources are written in (labels, local labels, EQU, IFDEF, IFNDEF, ELSE, DEFINE, MACRO without arguments, DUP, ORG, DB, DW, DS) and every documented Z80 instruction. It also writes the plain assembler text of the .asm export (game-export.md section 4), which the build script used to make in advance.
2. **The players' sources go with the app** as `src/players/sources.js` (0BSD), written by `scripts/build-players.js` from `compact.asm`, `stream.asm` and `banks.asm` without their comments. They load with the exporters, never at start-up.
3. **Each part a song may not use is a switch in the source** (`ifndef NO_...`), named and described at the top of each source. The exporter reads the song's data (`formats.compactUses`) and defines every switch whose part the data does not need (`formats.compactSwitches`, `formats.streamSwitches`), then assembles the player at the address the export puts it (`formats.buildPlayer`). A song that needs every part gets exactly the whole player as before, byte for byte.
4. **The assembler is held to sjasmplus.** The build script checks, on every build, that the app's assembler gives sjasmplus's bytes for every standard build and every switch on its own; `tests/players/assembler.test.js` adds hand-worked encodings, the prebuilt players and 120 random combinations of switches, parts and addresses.
5. **The prebuilt players stay** (`*-bin.js`, `game-bin.js`, `game-asm.js`) as the reference builds the tests and the measuring scripts use. The lite player is now the source with its five switches, so it lost its stubs: 1,536 bytes in the .tap instead of 1,555 [M, 25 November 2026].
6. **Time and stack.** A trimmed player is timed by the whole player's model less what each of its switches saves on each step, fitted to measured frames and scaled down so the sum never runs ahead of the player (`GAME_TRIM_COST` in `game.js`, `scripts/measure-trim-time.js`); `tests/players/game-time.test.js` checks it on every frame of every test song. A trimmed player only leaves code out and adds no push or call, so it states the whole build's stack figure, an upper bound.

## Consequences

- Every .tap, .asm and binary carries a player made for its song. On the test songs this saves the sizes given in the figures register (M5.9 rows).
- A part a song does not use cannot cost it anything, so later parts (the XAY 1.5 items) can be added to the player without making other songs' exports larger.
- Placing the player and its working memory at any address (EXP-013) becomes an assembly at that address rather than a table of addresses to move.
- The exporters load 85,092 bytes more on first use (the assembler 33,183, the build 8,058 and the sources 43,851) [M, 25 November 2026, file sizes]; start-up is unchanged.
- Each switch is tested: the trimmed player plays every test song as the app on both machines, and each switch forced on a song that needs its part is caught.
