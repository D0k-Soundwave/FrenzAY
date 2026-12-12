# ADR-0015: Smaller Spectrum exports: a packed .tap and three changes for XAY 1.5

**Status:** Accepted (25 November 2026) (D0k: "little is still a saving, so it should be included.") Every method that makes a song smaller, by however little, is used for that song where it pays, without changing the sound and within the game-safe time limit (EXP-008); the methods are tried in combination and the smallest result is kept (memory while playing first, then file size). The savings are listed in `compact-player-spec.md` section 15, which takes in transposed tracks, sounds stored as settings, the player trimmed to the song and the other savings, and leaves out only unpacking while playing and the one-octave note table.

**Requirements:** EXP-008, EXP-011, FMT-003, FMT-006, NFR-005, LIC-005. Roadmap M5.9 and the compact form's version 1.5 (`docs/specs/compact-player-spec.md`, named XAY from version 1.5).

## Context

D0k asked for a size study before anything is built: smaller players, smarter data, packing, a format with higher limits, and ways of saving memory on the 128K. The study was measured on the six real PT3 songs and the 51 one-chip listening pieces, in the app's own exporter and in the test-only Z80 core, with prototypes assembled by sjasmplus 1.24.0 and run on their own (`scripts/measure-size-study.js`, `scripts/size-study/`). No player and no export was changed. All figures below are from 25 November 2026; tags as in the figures register.

What decided it:

1. **Packing the whole .tap is the largest saving by far.** A simple LZ packing of our own (byte-aligned, chosen exactly by a shortest-path search) makes the compact .tap 32% to 46% smaller (4,463 to 8,342 bytes become 2,684 to 4,947) [M]. The unpacker is 49 bytes [M], runs once from the memory that later becomes the player's working memory, and takes at most 322,569 T-states, about 4.5 frames [C: 322,569 / 70,908], before the music starts. It saves file and tape size, not memory: the song is unpacked whole.
2. **Unpacking while the song plays does not pay.** The stream form unpacked through a 256-byte ring costs at most 4,602 T-states a frame [M] (6.5% of a frame), but without its Repeat items (which a ring cannot serve) the stream packs 22% to 85% larger than it is now [M]. The compact form unpacked a pattern at a time saves up to 1,931 bytes of memory on five songs and loses 71 on one [M], but the frame where a pattern starts then takes 29% to 39% of a frame [M], over NFR-005's 15%.
3. **The six songs' volume rows all follow one rule.** Every stored row (8 to 15 rows a song) equals round(channel volume x line volume / 15) [M]. The player can build them at Start into the unused part of its own working memory: 466 of its 768 bytes are not used [C: 768 - (3 x 41 + 40 + 13 + 64 + 30 + 32)], which holds 27 rows of 16 bytes even in its separate pieces [C], and the player already finds each row through a table of addresses. That saves 128 to 240 bytes of data and of memory a song [C: 16 x rows] for about 21 bytes of code [M] plus a short loop [A].
4. **Higher limits cost nothing where they are not used.** Two new setting items with one extra byte (sound n, ornament n, up to 255) add 56 bytes to the player [M] and 206 T-states each time a sound is chosen that way [M]. With the trimmed player (M5.9) a song within the old limits (32 sounds, 15 ornaments) carries none of it. The six songs use 10 to 14 sounds and 3 to 7 ornaments [M].
5. **Shared track endings save a little.** A jump item into the same items at the end of another track saves 36 to 165 bytes of data a song [M] for 15 bytes of code [M], again only in songs that use it.
6. **Transposed repeats were not found.** No track in the six songs is another track moved by a fixed number of semitones [M]; the 17 bytes of code they need [M] buy nothing on these songs.

## Decision (proposed)

1. **The .tap export packs its code block** (player and song data, and each bank block) with our own packing, and carries our own unpacker, which runs once from the player's working memory and is then overwritten. Binary and .asm exports stay unpacked (a game uses its own loader); a later option may offer the packed block there too.
2. **XAY 1.5 gains three things,** each in the player only when the song uses it (M5.9):
   - **Volume rows by rule:** a song whose volume table follows round(v x l / 15) stores none; the player builds the rows it uses at Start in its working memory.
   - **Sound and ornament numbers up to 255:** a setting item for each, followed by the number, for numbers beyond the present item ranges.
   - **A track that continues elsewhere:** an item followed by an offset, for shared endings.
   The exact item bytes and the header field for "rows by rule" are for the spec writer to choose (`compact-player-spec.md`).
3. **Not adopted now:** unpacking while playing (both forms), transposed tracks, a one-octave note table (it differs from the stored table on 1 to 34 notes of the six songs [M], so the sound would change), sounds stored as settings (the generator was not written; its size is unknown [A]), two 4-bit values per byte (the volume rows are better built by rule; ornaments save 0 to 9 bytes [M]), state held in the player's code, and Start's code reused as working memory (248 bytes [M], but Start runs again in games).
4. **For later, as a game-export option (no format change):** the player and the song in memory bank 4 or 6 with a 38-byte part left in main memory [M], which costs 198 T-states a frame [M] and frees 5,151 to 9,030 bytes of main memory for the six songs [C: player + data + 768 working bytes].

## Consequences

- The packed .tap loads in about half the tape time [C: tape time grows with the bytes] and plays exactly as now: the unpacked bytes are the same bytes [M: every song and piece unpacked in the Z80 core, in place, and compared].
- XAY 1.5 songs within the old limits that follow the volume rule are 128 to 240 bytes smaller in memory and on file; the other two changes help only the songs that need them.
- The exporter gains a packer and a check that the volume table follows the rule; the player gains three small optional parts, each tested against the app frame by frame like the rest.
- Songs written in the app cannot be measured in the compact form until M5.10 (every song to PT3); the trimming, sharing and transposition figures are to be measured again then.
