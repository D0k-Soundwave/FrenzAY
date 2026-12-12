# ADR-0019: How the packed .tap is laid out and run

**Status:** Accepted (25 November 2026). Built with roadmap M5.11, step 3.

**Requirements:** EXP-008, FMT-003, LIC-005. `docs/specs/compact-player-spec.md` 15.5 and 15.8 test 5.

## Decision

1. **The form is 15.5's, exactly**: literal tokens #00 to #7F, copy tokens #80 to #FE each followed by the distance minus 1 in two bytes, #FF at the end. Since every copy costs three bytes, the exact shortest-path search only needs the longest earlier match at each place, which `src/formats/pack.js` finds in full; a test checks the result against an independent search over every earlier place.
2. **Placement (a reading).** 15.5 says the unpacker "runs from the player's working memory". It runs once, so what matters is that it costs no memory the music needs. The CODE block is the packed bytes followed by the unpacker (47 bytes [M]); it is loaded so that the packed bytes end the in-place margin past the end of the unpacked player and song, which puts the unpacker just above them, where nothing is unpacked and the music never looks. BASIC's CLEAR is unchanged (just below the player); RANDOMIZE USR starts the unpacker, which turns interrupts off, unpacks to the player's address and jumps to the program, whose first EI turns them back on. Both must fit below 49,152; otherwise the block stays unpacked.
3. **Kept only when the whole .tap file comes out smaller** than the unpacked one (both are built and compared).
4. **Bank blocks of a banked stream are not packed in this step.** The first block (the bank loader, its table and the player) is packed like any other; each bank block would need the loader to unpack into its bank, which is not built. Stream data is already packed by its Repeat items.
5. The music starts once the unpacking is done: on the test songs at most 256,336 T (3.6 frames of a 128K) [M].

## Consequences

- The six PT3 test songs' .tap files are 29% to 41% smaller (4,160 to 2,671 bytes for moonlight; 7,705 to 4,864 for enchanted_woods) [M]; the five short songs (stream form) gain nothing or 22 bytes.
- Packing changes the file and its loading time only; the memory the music needs is unchanged.
