# LHA test archives

Eight small archives for testing the LHA reader (`src/formats/lha.js`). What is inside each, and how it is packed, is listed in `tests/helpers/lha-cases.js`. The data is our own, made by formula, and released CC0; the archives are too.

| File | Inside | What it covers |
|---|---|---|
| `text-level0.lzh` | One sentence 400 times, 18,000 bytes | Long matches; header level 0 |
| `frames-level1.lzh` | 800 frames shaped like chip registers, 11,200 bytes | Header level 1, with a stored folder |
| `frames-level2.lzh` | The same | Header level 2, with a stored folder |
| `zeros-level0.lzh` | 70,000 zero bytes | A block with a single distance code; data longer than the window |
| `random-small-blocks.lzh` | 6,000 random bytes | Literal bytes only; many blocks |
| `text-long-code-lengths.lzh` | The sentence again | Code lengths of 7 and more in the length alphabet |
| `one-byte.lzh` | One byte | A block with a single main code |
| `stored-level2.lzh` | Two bytes | Method `-lh0-` under a level-2 header |

## How they were made, and why that is enough

They are made with `node scripts/make-lha-fixtures.js`: the data is compressed by the app's own packer (`src/formats/lha.js`), and `tests/helpers/lha-pack.js` adds the header forms the app does not write itself (levels 1 and 2, a stored folder name) and the unusual block forms. A test checks that the kept files are exactly what that makes today. The packer was first written for the tests and later moved into the app; the files did not change.

The packer and the reader have the same author, so their agreeing proves little by itself. Each archive was therefore also unpacked with an independent program, 7-Zip 26.05, on 14 November 2026: every one tested as sound and gave exactly the bytes that went in. `tests/unit/formats/lha-edges.test.js` repeats that comparison whenever 7-Zip is installed.

Archives made by a real program are in `tests/fixtures/ym/` (see the README there): five .ym files saved by a reference player. The reader unpacks each to the same bytes 7-Zip does.

If the list changes, remake the files, check each new one with an independent program, and only then commit.
