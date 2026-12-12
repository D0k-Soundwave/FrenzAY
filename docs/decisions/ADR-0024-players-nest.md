# ADR-0024: Larger players always play smaller players' data; the data says its layout

**Status:** Accepted (26 November 2026). Built with roadmap M5.11, as the first of the deferred items.

**Requirements:** EXP-008, EXP-011 (amended 26 November 2026), EXP-012, FMT-003. `docs/specs/compact-player-spec.md` 15.11.

## Context

Each file still gets the smallest player made for its song (ADR-0017). Until now a player built with a layout item (tracks numbered, the header without offsets, rows by rule) read only that layout, and a player without it only the plain one, so song data exported on its own used no layout item (ADR-0020, point 5). 15.11 asks that every larger build plays every smaller build's data, that the "Any song" build plays every song data of the form, and that each layout item is marked in the data itself: in spare header bits where there are any, else in one added header byte.

## Decision

1. **Where the mark is.** The first five header bytes are the same in every layout (speed, positions, loop, lowest note, note count); only they can carry a mark that is read before the layout is known. Of them only the note count has a spare bit: the note table holds at most 99 notes (MIDI 21 to 119; a table tuning holds exactly 96), so its high bit is never needed. The speed (1 to 255), the position count (1 to 255), the loop position (0 to 254, or #FF) and the lowest note (signed; -24 to 127 with a table tuning) use all their bits. One spare bit cannot name two items in four combinations, so:
   - **the note count's high bit set** means a **layout byte** follows the note count, at offset 5: bit 0 tracks numbered, bit 1 the header without offsets (the bits of the .xay file's layout byte, 15.1); bits 2 to 7 are 0, kept for later layouts (15.11 point 4). The rest of the header follows one byte later than in the unmarked header.
   - **rows by rule** was marked already: a volume rows offset of 0 in the header with offsets, a volume row count of 0 in the header without (ADR-0018). It takes no bit.
   - **the plain layout is unmarked**, so every song that uses no layout item is byte for byte as before.
   A song with tracks numbered or the header without offsets is one byte larger than before. The search (ADR-0022) counts that byte, so a layout item is still kept only where it pays. On the 11 test songs no export uses either (rows by rule and shared endings are what pay [M, 26 November 2026]), so no export changed.
2. **A player for one layout reads it without a test.** A build with `NUMBERED` or `COUNTS` and no `LAYOUTS` reads the marked header at places fixed when it is assembled; a build with neither reads the unmarked one. No player made for a single song carries code to tell layouts apart, so no export's player grew.
3. **A player that holds more than one layout** has the new switch `LAYOUTS` (`compact.asm`). It reads the song's header through the copy the song address already keeps (`LAYOUTS` implies `SONG_ADDR`). At Start it reads the mark, keeps the layout byte in the working memory (with bit 2 set when the rows are by rule), lays the copy out as the plain header or as the header without offsets with a track count, and finds the positions after the song's own header. Each place where a layout changes the reading (the tables at Start, the volume rows, each channel's first row, each pattern start) tests the byte and takes the way the song uses. Cost: at most 72 T a pattern start [C: 13 + 4 + 7 + 12 for the test and jump, 3 x 12 after the numbered tracks], nothing on other frames (`XAY_COST.parts.LAYOUTS` in the time model). Size [M, 26 November 2026, game build with events]: the "Any song" build is 2,427 bytes, against 2,073 for the old one without layouts (+354: the counts, numbered and rule ways, 99, and `LAYOUTS` with the plain ways beside them, 255); its working memory 752 bytes, was 704 (the rows by rule).
4. **Which builds hold more than one layout.** `formats.compactSwitchesFor(usesList, options)` makes one player for several songs' data, or for one song and a part it may be given: a part is left out only where every one leaves it out, an item is in where any uses it, and `LAYOUTS` is added when they differ in a layout. The "Any song" build is `formats.COMPACT_ANY_PARTS`: the song address, every item, every layout and `LAYOUTS`.
5. **Song data exported alone may now use the layout items** (this replaces ADR-0020 point 5). Its needs line names each one it uses, so a player without it is not given the data: `volume-rule`, `numbered-tracks`, `header-counts`, worded for now with the words of help text AF's `export.item.rule`, `.numbered` and `.counts`.
6. **The reference player reads the mark.** `playCompact(data, count, hook, cost)` and `compactUses(data)` take the layout from the data. `playCompact`'s fifth argument, when given, is read in place of the layout byte: only tests use it, to misread on purpose.
7. **Song sets stay in the plain layout** (ADR-0021): a set's songs are moved by adding to their offsets, which only the unmarked header with offsets allows; a marked song in a set is refused.

## Tests

`tests/players/nesting.test.js` (15.11 point 5): on both machines, for 13 songs (the five fixtures, the six PT3 test songs, a song made to use every layout and one with 40 sounds), the data of the song's own export is played by its player with each single part added (each effect, each kind of line, each item and each layout the data lacks), and by the "Any song" build; and the data in every layout, forced, by the "Any song" build. The builds with one part added play the first 700 frames, which cover Start and the first pattern starts, where the layouts are read; "Any song" plays once through every position. With `LAYOUTS` taken out of the "Any song" build, 27 of the 57 tests fail. Point 4 (later versions) has nothing to test until version 1.6 exists.

## Consequences

- Any larger player made by the app plays the data of any smaller one, and "Any song" plays every song data of the form.
- A later layout adds a bit to the layout byte; data without it is unchanged.
