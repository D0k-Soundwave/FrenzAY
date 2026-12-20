# Game exports: assembler source and binary

Status: **design-side specification, 22 November 2026.** D0k agreed the principle on 22 November 2026 (in release 1 the file decides the profile); the details below are the design side's. Requirements: FMT-006, EXP-001, EXP-002 (as changed), EXP-004, EXP-005, EXP-008, NFR-005. Builds on `docs/specs/compact-player-spec.md` (v1.3, section 10.4 "Game build") and `docs/specs/stream-player-spec.md` (v1.5). The format and the player are our own design; no other player was studied for this document.

Figures are marked [M] measured, [P] published, [C] computed, [A] assumed.

## 1. Profiles in release 1

D0k, 22 November 2026: **the file decides.** The Export dialog's "How will it be used?" step is not shown in release 1. It returns in v2, when Showcase can mean a virtual fourth channel and faster player rates, and Game-safe can mean a channel kept free for sound effects.

| File | Profile it implies | Rules |
|---|---|---|
| .tap | Showcase: music to listen to | Memory banks allowed; the program build that starts and plays by itself |
| .asm, and the binary made with it | Game-safe: music inside the user's own program | No memory banks; one block; the game build (Start, Play, Stop, finished flag); a warning above 15% of a frame (NFR-005) |

## 2. What the user gets

On the .asm tile, a details row (shown only when it is ticked):

| Choice | Values | Default |
|---|---|---|
| Also make a binary | on or off | on |
| Address | where the player starts, any RAM address from 16,384 (25 November 2026), in decimal or hex (`#8000`, `$8000`, `0x8000`) | 32,768 (`#8000`) [A: the usual place for a 128K program's music] |
| Song address | where the song is: straight after the player, or any RAM address (the song is then a separate block) | straight after the player |
| Working memory | where the player keeps its working memory: any address not overlapping the code or data (25 November 2026; a multiple of 256 gives the smaller build) | where the total memory used is smallest (`compact-player-spec.md` 15.10.3) [C] |
| What to export (25 November 2026, D0k) | **Player and song** (one block, or two when the song address is set); **Player only**; **Song data only** | Player and song |
| Player built for (Player only) | **These songs** (only the features the chosen songs use: smallest) or **Any song** (every feature: plays any song this version of the app exports) | These songs |
| Label prefix (.asm only) | letters, digits and `_`, starting with a letter, up to 8 characters | `music_` |

Files written:
- **`{name}.asm`**: one assembler source file holding the player and the song (section 4).
- **`{name}.bin`** (when "Also make a binary" is on): the same, assembled at the chosen address (section 5).
- **`{name}-song.bin`** only when the song address is not straight after the player: the song data on its own, for the game to load at that address.
- No other file. The entry points are in the ready check and at the top of the .asm file.

**Player only and song data only** (D0k, 25 November 2026: "export the player code on its own to be loaded into demos at any address, as certain banks are switched and code placement can be vital; the song exportable with just the data, and the code told where the data is"):
- **Player only** writes `{name}-player.asm` (no `ORG`, assembles wherever it is included) and `{name}-player.bin` assembled at the chosen address, with the working memory at its own address. The block is the usual three jumps, flag and control bytes, including the song address at start + 15 (`game-extras.md`), which the program writes before Start. Its header comment lists the features the player has.
- **Song data only** writes `{name}-song.bin` (the song data, or the song set, exactly as the player reads it; it works at any address, every offset being counted from its own first byte) and `{name}-song.asm` (the same as `DEFB` lines with one label, `{prefix}song`). Its header comment lists the player features the song needs.
- **Matching them:** a player built for "These songs" plays exactly those songs and any other whose needs are within its features; "Any song" plays every song. When song data is exported on its own, the ready check names the features it needs and says whether the last player exported for this project has them (`export.game.needs`). Nothing is stored in the data to check this on the Spectrum (EXP-008: no bytes the player does not read).
- Any number of songs can share one player: export the player once, each song's data wherever it suits, and write each song's address before Start.

## 3. How a game uses it

The same three entry points for both forms, always at the start of the block:

| Address | Entry | What to do |
|---|---|---|
| start + 0 | Start | Call once before playing. It sets the song to the beginning and silences the chip. It is safe to call while the game's interrupt keeps calling Play: Start turns interrupts off on entry and back on at the end only if they were on when it was called, so Play never runs on a half-made start (added 26 November 2026, from the independent check) |
| start + 3 | Play | Call once every frame, from the game's interrupt routine or after `HALT` |
| start + 6 | Stop | Call to silence the chip and end the music until the next Start, in every build (D0k, 20 December 2026). Play may still be called; in a build with effects it plays an effect that is running or called later, over silence |
| start + 9 | Finished flag (one byte) | Read it: 0 while playing, not 0 after a song with no loop has ended |

The first nine bytes are three jumps. This fixes the addresses whatever the player inside, so a game written against one export works with the next.

Play changes AF, BC, DE and HL only, and leaves the alternate registers, IX, IY and the interrupt setting as they were (`stream-player-spec.md` 5.2, point 3, which the compact player follows). Its stack use is at most the figure stated in the .asm header [M, by the implementer]. It never touches the memory paging port.

## 4. The .asm file

- **Plain Z80 assembler that common assemblers accept:** standard mnemonics; labels ending in a colon; `EQU`, `DEFB`, `DEFW`; every number in decimal, so no hex notation can clash between assemblers; no macros, no local labels, no conditional assembly, no `ORG`. It assembles wherever the user's own source includes it.
- **Every label begins with the prefix**, so it cannot clash with the game's own names. The four entry points are `{prefix}start`, `{prefix}play`, `{prefix}stop`, `{prefix}finished`, and the working memory is one `EQU`, `{prefix}work`, that the user may change.
- **The header comment** says, in plain words: the song's name, the machine and timing it was made for, the four entry points, the registers Play changes, the stack it uses, the working memory and its size, the total size, and the slowest frame as a share of a frame. **Nothing else:** no product name, credit, licence text, date or link (EXP-004). Comments inside the player are kept to what a user needs to change the working-memory address.
- **Proof:** the implementer assembles every test song's .asm with sjasmplus and with at least one other common assembler, and each must give exactly the bytes of the .bin at the same address [M].

## 5. The binary

- The block assembled at the chosen address: the three jumps, the flag, the player, the song data.
- The working memory is not in the file.
- The ready check gives the address range of the player, the song and the working memory. **Refused** (the export waits until they fit): any of them in ROM (below 16,384), running past 65,535, or overlapping each other. **Amber warnings only** (25 November 2026, D0k: the player and song go wherever the user wants): overlapping the screen (16,384 to 23,295) or the system variables (23,296 to 23,754) [P]; lying below 32,768, slower on the 128K, with the slowest frame worked out for that address; lying at 49,152 or above, paged memory, so the game must have that bank in when it calls Play. The scratch range the game may borrow between Play calls is listed (`compact-player-spec.md` 15.9.4).

## 6. Which player

- The exporter keeps the smallest of: compact lite, compact full and stream, exactly as for .tap, but **without memory banks**: a stream form that would need banks is not offered for a game.
- If no form fits below the working memory, the ready check says so (`export.game-too-big`) and nothing is written.
- **Time:** the ready check prints the slowest frame. Above 15% of a frame it adds the amber `export.game-slow` and still lets the user export: it is a guideline (NFR-005). The stream player is far quicker (2.75% at most [M]) but far bigger; the user can choose it with the "Player" choice in the details row: Smallest (default) or Quickest.

## 7. Tests

- Every test song: .asm assembled by two assemblers equals the .bin byte for byte.
- The .bin, loaded at three different addresses and run by the test-only core, calling Start then Play once a frame: every frame equals the app.
- Play leaves the alternate registers, IX, IY and interrupts unchanged, and never writes port #7FFD.
- The header comment holds nothing from the forbidden list (no product name, no licence text).
- Overlapping, ROM and past-the-end addresses are refused with the right sentence; screen, system, slow and paged addresses give their warning and still export.
- The .bin and the song .bin placed at different addresses, with the song address written by the test, play the app's frames.
- Player only, at three addresses, with song data only at three other addresses (one in a paged bank), for every test song: the app's frames. The "Any song" player plays every test song; a "These songs" player plays its songs, and the ready check flags a song that needs a feature it lacks.

## 8. Wording

Help text section S.5.

## 9. Settled at the first review (22 November 2026)

- **The finished flag inside the block**, so the block runs from RAM only: accepted. Spectrum games run from RAM.
- **Working memory** is the size the chosen player needs: 768 bytes for the compact players, 10 for the stream player. The ready check and the .asm header give the real figure; section 2's "768" is the compact figure.
- **Quickest falls back** to the quickest player that fits when the stream will not, and says so (`export.game.quickest-fallback`).
- **Simple view** shows the .asm tile without its details row and uses the defaults; the row is for Pro view.
- **The empty working-memory field** shows the address it will use, in muted text, so the user sees what "empty" means.
- **The slowest frame** comes from a time model in the app (there is no processor core in the app), fitted to 407,200 measured frames, never more than 67 T-states below a measured frame, stated with a 150 T-state margin [C, measured basis]. Proven on the 11 test songs only.
- **Default address 32,768** stays an assumption [A].
