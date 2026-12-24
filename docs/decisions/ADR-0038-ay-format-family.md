# ADR-0038: Our AY format family: one shared base and a part for each machine

- Status: proposed (24 December 2026; D0k accepts)
- Requirements: ENG-016 (a common base for every machine format), FMT-016, EXP-008, EXP-017, NFR-011
- Builds on: foundation.md 2.2 and 2.3; `docs/format-reference.md` 8.19 and 8.20; `docs/specs/compact-player-spec.md` 15.1 and 21

## Context

foundation.md 2.2: each machine has its own member of one format family, named by one letter before AY (XAY for the ZX Spectrum; others follow when their machines are addressed), and the members share one framework and stay compatible. `docs/format-reference.md` 8.19 sets the framework out on paper: a five-byte file head (the machine's letter, `AY`, the version, the file layout byte), song data laid out by the base rules, and a machine part (the note table's periods for the machine's clock, the speed pattern for its frame rate, and the rest of 8.19's list).

In the code there was one member and nothing shared: the exporter wrote the three letters `X`, `A`, `Y` as a constant, the reader accepted only that mark, and three writers of other files (WAV, YM, VGM) each typed the 128K's chip clock as their own default although the machine table already holds every clock.

## Decision

1. **The letter is machine data.** Each row of the machine table has `formatLetter`: one capital letter, or null for a machine whose member is not yet named. The Spectrum rows (the 128K, the +2A/+3, the Pentagon) hold `X`. The names of later members are not chosen here: each is settled when its machine is addressed.
2. **One shared base** (`src/formats/ay-family.js`, `formats.ayFamily`), naming no machine:
   - `head(machine, version, layout)` writes the five bytes from the machine's row; every member's exporter writes its head with it;
   - `read(bytes)` reads any member's head: the letter chooses the machine parts that share it, then the version (the versions this app reads) and the layout bits; it gives the song data after the head, or a plain sentence for a damaged file, never a throw. `formats.readXay` is this reader, not a copy;
   - the one song-data writer (`compact.js`, through `exportXay`) is the base's writer for every member; the reader of the song data into a song of cells is built on `read` (the .xay block's later parts).
3. **The machine part is the row.** `part(machine)` gives the row's chip clock and frame rate. The writer already works the note table out for the clock and the speed pattern for the frame rate from the row (through the sequencer's tuning and tempo), so a new member needs its row and nothing else in the base.
4. **The chip clock comes from the machine row everywhere.** `core.machines.clockOf(id)`: a machine's own clock where its row knows it, else the reference machine's (the first listed). The WAV, YM and VGM writers take it when no clock is given (the WAV writer for the machine it is given), a new song takes it, and a YM file that holds no clock is read at the Atari ST row's clock. No writer types a clock of its own.
5. **A test-only member proves the base is shared.** A row added in a test only (letter `T`, a 1 MHz chip at 60 frames a second, the test's own choice [A: formats.md 2.1's example]) writes a song whose head is `TAY`, reads back to that member, and its song data plays every frame as the app plays the song on that machine, with no code outside the test.

## Consequences

- Every export is byte for byte as before: the head is the same five bytes for every Spectrum song, the clocks are the same numbers, and the foundation guard, the .xay record and the readXay users pass unchanged [M: 24 December 2026, the guard tests, `tests/golden/xay-record.test.js` and the readXay users].
- A machine is given its member by giving its row a letter: the exporter writes its head and the reader recognises it. Its player and its other files stay its own work (ENG-016: each machine keeps its own implementation and player).
- There is no labels section: a .xay holds the song from its cells and its identity, and what only Simple uses stays in the project file (foundation.md 2.3).
- The machine byte (file layout bit 3, 21.3) stays unwritten: the 128K and the Pentagon share `X`, and the reader names both as the parts the file may be for. Telling them apart is the song-data reader's work (its note table says the clock).

## Alternatives considered

- **A letter per pipeline rather than per machine row:** simpler for the Spectrum, but a pipeline is how files are made, not what a file is for; the table's rule is that everything about a machine is in its row.
- **The letter written as a constant in each member's exporter:** the way it was; every new member would need code in the base and a second reader.
