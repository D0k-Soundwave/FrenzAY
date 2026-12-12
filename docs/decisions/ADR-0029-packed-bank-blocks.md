# ADR-0029: Packed bank blocks

**Status:** Accepted (27 November 2026). Built with roadmap M5.11, after ADR-0028.

**Requirements:** EXP-008, FMT-003. `docs/specs/compact-player-spec.md` 15.5 (packed program files: "a .tap's code blocks (and each bank block) may be stored packed").

## Context

A stream too long for one block below 49,152 is loaded into memory banks 0, 1, 3, 4 and 6 by the bank loader (`src/players/banks.asm`), one tape block per bank at #C000. Since ADR-0019 the .tap's code block is packed where that makes the file smaller; the bank blocks were not.

## Decision

1. **Each bank block is packed where it comes out smaller**, in the packed form of 15.5, by the same exact search (`formats.packBytes`).
2. **Out of place, not in place.** A packed bank block is loaded into main memory just past the end of the player and the stream's header, and unpacked from there into its bank at #C000 while the bank is paged in. That memory holds nothing until the music starts (the player is not running, and its own packed code block, if any, is already unpacked). In place, a block that fills its bank could not be packed: its packed bytes must end past where the unpacked ones end, by the in-place margin, which is past the end of the bank. Out of place there is no margin, and every block may be packed. Only where the packed bytes end below 49,152.
3. **The bank loader with `PACKED`.** Each table entry gives the bank, the block's length and where it loads. A block that loads at #C000 is used as it is; one that loads anywhere else is unpacked to #C000. The unpacker is the 15.5 form, written into the loader under `PACKED`. The loader is assembled in the app (`formats.z80asm`) at the prebuilt loader's place; the prebuilt loader (`banks-bin.js`) is unchanged and is used when no bank block is packed.
4. **Kept only when the .tap comes out smaller**: the .tap is made with the bank blocks as they are and with them packed (each with the code block packed or not, as before), and the smallest is kept. `pack: false` packs nothing. The ready check's `packed` note gives the bytes saved against the .tap with nothing packed; `packed.banks` counts the bank blocks packed, and `packed.main` says whether the code block is.

## Measured

[M, 27 November 2026, `node scripts/measure-packed-banks.js`, 128K: each real PT3 test song twice through, the second time a semitone higher, in the stream form]

| Song | Banks | .tap unpacked | .tap as written | Smaller |
|---|---|---|---|---|
| enchanted_woods | 4 | 51,598 | 38,272 | 25.8% |
| moonlight | 3 | 43,389 | 24,546 | 43.4% |
| proper_summer | 4 | 61,798 | 41,750 | 32.4% |
| summer | 4 | 56,723 | 39,702 | 30.0% |
| timeup | 4 | 64,239 | 47,824 | 25.6% |
| under_the_sun | 3 | 42,924 | 31,252 | 27.2% |

Random notes, which leave little to repeat [M, `tests/players/packed-tap.test.js`]: 28,485 -> 27,876 (2 banks) and 42,395 -> 41,514 (3 banks). Unpacking the banks takes 15 to 25 frames before the music starts, once [M, the same test]. Every case plays every frame as the app in the test-only Z80 core and puts the bank back.

## Consequences

- The loader grows by its unpacker and two bytes a bank when any bank block is packed; it still fits in the 256 bytes below the player.
- The music starts up to half a second later [C: 25 frames / 50.02 a second], once, after loading; loading itself is shorter, since the tape holds fewer bytes.
