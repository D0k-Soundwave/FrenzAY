# ADR-0020: Player variants and placement, and what waits

**Status:** Accepted (26 November 2026). Built with roadmap M5.11, step 4.

**Requirements:** EXP-008, EXP-013, FMT-003, FMT-006, NFR-005. `docs/specs/compact-player-spec.md` 15.6 and 15.10; `docs/design/game-export.md` sections 2 and 7.

## Decision

1. **Register writes in a loop** (`LOOPREGS`): 127 bytes smaller, 210 T a frame slower [C]; kept only where the player and data together come out smaller and the slowest frame by the time model stays within 15% of a frame (NFR-005), for the .tap and the game build alike. All 11 test songs take it [M].
2. **A smaller working memory**: the third page is used only up to its last field (the volume rows' addresses, #C0, in the whole player; less without channel volumes or ornaments; #F0 with rows by rule). Start clears only that. The rest of the page is free for the program. The chooser now compares the memory while playing (player, data and working memory) first and the file second, as EXP-008 says.
3. **Any RAM address** (15.10.1): only the ROM (below 16,384) and running past 65,535 are refused; the screen, the system variables, the memory below 32,768 and the paged memory from 49,152 get their amber sentences. Reading: the slower memory below 32,768 is warned of but not yet counted in the slowest frame (the time model and the test core do not model the 128K's contended memory).
4. **The song apart** (`SONG_ADDR`, 15.10.2): two bytes at start + 15 in the game build of either player; Start copies the song's header and keeps its base. Reading: the two bytes and their code (22 bytes in the compact player, 16 in the stream player [M]) are put in only when the song is placed apart or the player or the data is exported alone, so an export that keeps them together is never larger than before.
5. **Player only and song data only** (game-export.md section 2). "These songs" is the player the song itself would get, with the song address. "Any song" is the compact player with every part and every XAY item, which plays the data of any song in the compact form; a song in the stream form needs the stream player, and its data says so. Song data exported alone never uses a layout item (rows by rule, tracks numbered, the header without offsets), so any player of this version can read it. (ADR-0024: the data is marked with its layout and may use the layout items.) The needs sentence names the parts; its "last player" half is not built (the app keeps no record of the last player exported).
6. **The .tap placed in Pro** (15.10.4): the exporter takes a player address and a song address; with the song apart the .tap has two CODE blocks and the player is assembled to find the song. Such a .tap is not packed. The .tap tile has no fields for these yet: there is no board for them.

## Not built in this step

- **The working memory at any byte** (15.10.3). The player reaches each channel's state as a page in H and a field in L; a working memory that does not start on a page boundary needs every such access rewritten (for example through IX, saved and restored around Play). The working memory is still a multiple of 256, and a typed address that is not is refused with `export.game.work-help` as before.
- **The bank build** (15.6, a game-export option): not built.
- **Player state held in its own code** (15.6): not built; it would change the rule that no player code changes itself, and the saving on our builds is a few bytes at most [A]. Built later (ADR-0030): measured 8 to 17 bytes on each test song [M, 27 November 2026], against the "few bytes at most" assumed here.
