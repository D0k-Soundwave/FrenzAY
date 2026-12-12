# YM files from a reference player

Five `.ym` files, one for each fixture song in `tests/golden/fixtures/`. The music is our own and released CC0, as the fixture songs are; these files are too.

| File | Packed | Unpacked | Frames |
|---|---|---|---|
| `effects.ref.ym` | 381 bytes | 1,465 bytes | 84 |
| `envelope-bass.ref.ym` | 266 bytes | 1,663 bytes | 96 |
| `noise-drums.ref.ym` | 315 bytes | 893 bytes | 48 |
| `ornaments.ref.ym` | 266 bytes | 1,659 bytes | 96 |
| `tones.ref.ym` | 264 bytes | 1,655 bytes | 96 |

## How they were made

Each fixture song was exported from the app as a PT3 file (`node scripts/make-capture-files.js`), opened in Ay_Emul 3.0 beta (64-bit, settings as shipped) and saved from its playlist with "Convert to", YM6, on 15 November 2026. The files are exactly as that program wrote them: an LHA archive, method `-lh5-`, header level 0, holding one file named `Ay_Emul.ym`, which is a YM6 register file of one pass of the song.

## What they are for

- **The LHA reader.** These are archives packed by a real program, not by the app's own packer. `tests/unit/formats/lha-edges.test.js` unpacks each, checks the result against the size and hash recorded here when 7-Zip 26.05 gave the same bytes, and repeats the comparison with 7-Zip wherever it is installed.
- **The YM reader**, when it is built: real YM6 files whose register values are known, because the same songs were recorded as register streams at the same time (`tests/golden/fixtures/<name>.psg`).

Do not remake these from the app's own code. If a fixture song changes, record its file again in the reference player.
