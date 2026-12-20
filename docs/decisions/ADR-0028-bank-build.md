# ADR-0028: The bank build

**Status:** Accepted (27 November 2026). Built with roadmap M5.11, after ADR-0027.

**Requirements:** EXP-008, EXP-013, NFR-005. `docs/specs/compact-player-spec.md` 15.6 (bank build), `docs/design/game-extras.md` section 1.

## Context

15.6 lists a game-export option that puts the player, its song and its working memory in memory bank 4 or 6, with a small stub left in main memory, so a game keeps nearly all of main memory for itself. The spec gives the idea and the size study's figures; how the stub works is the implementer's.

## Decision

1. **`buildGame(song, { bank, stubAddress, bankBack, ... })`.** With `bank` (4 or 6), the game build is placed at 49,152 or above (the address, default 49,152) with its working memory there too, exactly as an ordinary game build at that address, and a stub is assembled from `src/players/bank-stub.asm` (0BSD) at `stubAddress` (default 32,768), below 49,152. The result is the ordinary one plus `bank`, `bankBack`, `stub` (`address`, `bytes`, `size`, `t`, `bankBack`) and `mainMemory`, and its `entries` are the stub's. Refused, never thrown: another bank (`placeholder.bank-which`), the block or working memory below 49,152 (`placeholder.bank-range`), the stub running to 49,152 (`placeholder.bank-stub-range`), the ROM, and a song apart overlapping the stub.
2. **The stub is called exactly as the player is.** Start, Play and Stop at +0, +3 and +6, the game's bytes from +9 as `game-extras.md` lays them out (and the song address and song number where the build has them). Each entry is a `call` into one routine that works out the player's entry from the return address, keeps the interrupt state (`ld a,i`) and turns interrupts off, pages the bank in, copies in what the game writes (volume target and fade speed, the song address and number), calls the player, copies back what the game reads (finished, event, event count; volume target, fade speed and volume now), puts the game's paging back and turns interrupts back on only if they were on. Only the copies the build's parts need are assembled.
3. **The game's paging is a byte in the stub, `bank_back`.** The 128K cannot read port #7FFD back, so the stub puts back the value in this byte, keeping its screen and ROM bits when it pages the bank in. **Start sets it** from the 128K's own record of the port, the system variable at 23,388, at the moment Start is called (ruled 27 November 2026); a game that pages differently, or overwrites the system variables, writes its own value there after Start. Before the ruling the exporter set it to #10 and the game had to keep it [A: bank 0, normal screen, the 48K BASIC ROM]; #10 is still the byte's value in the file, used only if Play is called before Start. Start costs 26 T more for the copy [C: `ld a,(nn)` 13 + `ld (nn),a` 13]; Play is unchanged.
4. **Time:** the stub's T-states are counted from its instructions and added to the slowest frame; the test-only Z80 core checks the count on every frame. Banks 4 and 6 are never held up on the 128K [P], so only the stub's own place counts for contended memory.

## Measured

[M, 27 November 2026, test-only Z80 core; `tests/players/bank-build.test.js`]

- **The stub:** 73 bytes and 255 T a call for a build without events or the music volume (moonlight); 91 bytes and 345 T with the music volume [M, 20 December 2026, the bank-build test]. Until the interrupt state was read twice, as the players read it (20 December 2026: 5 bytes, 19 T), they were 68 bytes and 236 T, and 86 bytes and 326 T. Before Start read 23,388 it was 62 and 80 bytes; the 6 bytes are the copy. The size study's figures were 38 bytes and 198 T [M, size study]; the difference is the game's bytes mirrored in the stub and the interrupt state kept, which the study's stub did not have.
- **Main memory freed** against the same song as an ordinary game build at 32,768 (block and working memory less the stub), 128K: tones 371, noise-drums 481, envelope-bass 327, ornaments 571, effects 497, enchanted_woods 8,060, moonlight 4,521, proper_summer 7,337, summer 6,691, timeup 7,929, under_the_sun 4,896. The study's figure for its six songs was 5,151 to 9,030 [C, size study], counted with 768 working bytes.
- Every test song, every form that fits, in bank 4 and bank 6, on the 128K and the Pentagon: every frame as the app plays it, the game's paging put back after every call and a marker in the game's bank untouched.

5. **The .asm text and binaries (ruled 27 November 2026, help text AO).** `exportGame(song, { bank, stubAddress, ... })` gives the part for main memory as `asm` and `bin` (the stub) and the block for the bank as `bank: { n, address, asm, bin }`; the Export dialog writes them as `{song}-main.asm` and `.bin` and `{song}-bank4.asm` (or `bank6`) and `.bin`, with `-player` before `-main` for the player only and `{song}-song.bin` beside them for the song apart. Song data only has no bank. Both texts are plain assembler with no ORG, as the ordinary .asm. The main part's labels have the prefix; it names the block's first byte `{prefix}player EQU {address}` (the stub's only reference to the bank, written by the portable writer's new `external` names), so it assembles anywhere below 49,152. The block's labels have the prefix and `bank4_` or `bank6_`, so both parts can be assembled in one project. The main part's header gives the stub's entry points and bytes, the stack (the player's figure plus 4: the interrupt state and the stub's own return, measured), `asm.bank-stack`, `asm.bank-back`, where the block is and the stub's size. The ready check adds `export.bank.frees`: the block and the working memory in the bank, less the stub.
6. **The search takes the working-memory address chosen** (ruled 27 November 2026), in the bank build as in any game build: the layout, and so the size, is the one at that address.

## Consequences

- With the song apart, the block's song address (start + 15) in the .asm text is its own label, as in the ordinary .asm; the stub writes the real address into it on every call, so the bank build plays wherever the song is.
