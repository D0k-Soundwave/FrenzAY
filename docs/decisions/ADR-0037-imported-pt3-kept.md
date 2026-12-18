# ADR-0037: An imported PT3 is saved back from the file it came from

- Status: accepted (18 December 2026)
- Requirements: EXP-012 ("An imported PT3 is not altered")
- Builds on: ADR-0035 decision 3; `docs/specs/pt3-spec.md` section 16.4 step 10

## Context

EXP-012 (D0k, 17 December 2026): a PT3 file imported and saved as PT3 comes back unchanged: the same note table and data, byte for byte when it has not been edited, and only the edited parts change when it has. Writing the song again from its cells cannot do that: a tracker's file holds its own encoding (combined commands, its own layout, streams that lean on the line spacing a pattern before them leaves, section 17.1), and the writer spells each command apart (section 16.3). Measured on the six real files in `tests/golden/pt3` [M, 18 December 2026]: written again from the cells, every file plays every frame the same, but 2,749 to 6,265 bytes differ a file.

The song model holds no copy of the file, and this decision does not add one.

## Decision

1. **The file is kept beside the song, not in it.** The import (`src/ui/song-files.js`) hands the file and the song it became to `formats.keepPT3(bytes, song)` once the song is final (its title filled in from the file name where the file had none). The latest 16 files are kept for the session [A: the imports a session holds open; each at most 65,535 bytes].
2. **Which file a song comes from:** a kept file whose note table and volume table the song still has, sharing the most patterns, samples and ornaments with it (the latest on a tie). The parts are compared as the bytes the writer gives them, so a song that has been through the app's own copying compares the same.
3. **Unedited:** the file's own bytes.
4. **Edited:** the file's own bytes, with only the edited patterns, samples and ornaments written again after them and pointed to, and the header's title, author, speed, loop and position list where those were edited (the data after a longer position list moves along, every pointer with it). The result is read back by our reader; every pattern as played, every sample and ornament, the speed and the loop must equal the song's. A pattern that reads differently (a kept stream leaning on the spacing an edited one before it now leaves) is written again too, until it does; failing that the song is written from its cells.
5. **Otherwise as before:** a song whose note table or volume table has changed, or that no kept file matches, is written from its cells or fitted (pt3-spec.md 16.4).

## Consequences

- The six real files come back byte for byte on the Pentagon, the machine a PT3 import is set on; with one pattern edited, only that pattern's three stream pointers change and its streams follow the file's own bytes [M, 18 December 2026, `tests/unit/presets/pt3-shipped.test.js`]. On the 128K the import's speeds are fitted to that machine's rate (EDT-020), so the patterns those speeds change are written again.
- **Limit:** the file is kept for the session only. A song saved in a project file and opened later is written from its cells: the same song and note table, every frame the same, but not the file's own bytes. Keeping the file across sessions needs the file stored with the song or the project, which changes what is stored and is D0k's decision (foundation.md).

## Alternatives considered

- **Writing the tracker's own encoding again from the cells:** not possible in general; a file's layout and combined commands are not in the song.
- **Storing the file in the song:** keeps it across sessions, but changes the song model; not taken without D0k's decision.
