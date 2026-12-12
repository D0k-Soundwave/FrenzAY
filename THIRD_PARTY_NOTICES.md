# Third-party notices

Every third-party component used by the app is listed here. CI fails if a dependency is missing. None of these components are included in exported music files.

The About screen's list of components and their licence texts is made from the rows marked "In use" by `node scripts/make-notices-data.js`; a test fails if it is out of date, if a file in `vendor/` belongs to no row, or if a row's files or licence text are missing.

| Component | Author | Licence | Use | Status |
|---|---|---|---|---|
| ayumi | Peter Sovietov | MIT | AY/YM emulation (ported to JS by this project: `src/engine/ayumi.js`, from https://github.com/true-grue/ayumi as of 24 November 2021; the licence text is at the top of that file; its two level tables are kept in the chip table, src/core/chips.js, which credits them) | In use |
| Inter font | The Inter Project Authors (https://github.com/rsms/inter) | SIL OFL 1.1 | Interface text. Four weights, Latin letters, as plain files in `vendor/fonts/inter/` with the licence beside them; details in `vendor/fonts/README.md` | In use |
| JetBrains Mono font | The JetBrains Mono Project Authors (https://github.com/JetBrains/JetBrainsMono) | SIL OFL 1.1 | The pattern grid and numbers. Two weights, Latin letters, in `vendor/fonts/jetbrains-mono/` | In use |
| Space Grotesk font | The Space Grotesk Project Authors (https://github.com/floriankarsten/space-grotesk) | SIL OFL 1.1 | The app's name and headings. Two weights, Latin letters, in `vendor/fonts/space-grotesk/` | In use |
| @tonejs/midi (+ midi-file) | Yotam Mann / Carter Thaxton | MIT | MIDI export (MIDI import uses our own reader) | Planned |
| pitchy | ianprime0509 | MIT | Pitch detection for sample analysis | Planned |
| lamejs | zhuker and contributors | LGPL-3.0 | MP3 export | Planned |
| ZXTune (format decoders, ported) | Vitamin/CAIG (https://github.com/vitamin-caig/zxtune) | LGPL-3.0 | SQT and STP import: the decoders and players of ZXTune for those two formats, ported to JavaScript by this project from the repository at commit 2dfd3aeb38fcf5f3de4342a0385732cac71bcb32 (4 December 2026), in `src/formats/zxtune/`, each file under LGPL-3.0-only with its sources named at its top; the licence text is `LICENSES/LGPL-3.0-only.txt`. The repository has carried LGPL-3.0 since 20 May 2025 (its licence file was added then) | In use |
| Furnace (logic adapted) | tildearrow and contributors | GPL-2.0-or-later | AY quirks, import logic reference | Planned (adapt) |
| VexFlow | Mohit Muthanna Cheppudira and the VexFlow contributors (https://github.com/vexflow/vexflow) | MIT | Drawing notation and tab. Version 5.11.0 (npm registry, 24 November 2026), the classic-script build with the Bravura font built in, `vexflow-bravura.js`, unchanged in `vendor/vexflow/` with its licence and `AUTHORS.md` beside it; never the build that fetches fonts (PLT-019). Loaded with the notation screens only. Sizes, checksum and the choice of build in `vendor/vexflow/README.md`. It bundles @ungap/structured-clone, listed on its own row | In use |
| @ungap/structured-clone (inside VexFlow) | Andrea Giammarchi | ISC | Copying data inside the drawing library, unchanged inside `vendor/vexflow/vexflow-bravura.js`; licence beside it in `vendor/vexflow/ISC-structured-clone.md` | In use |
| Bravura and Academico fonts (inside VexFlow) | Steinberg Media Technologies GmbH | SIL OFL 1.1 | Notation glyphs and the score's text, unchanged inside the VexFlow file; licences beside it in `vendor/vexflow/` | In use |
| Petaluma music font | Steinberg Media Technologies | SIL OFL 1.1 | A second notation style | Planned |
| Noto Music font | Google | SIL OFL 1.1 | Notation glyphs in UI controls | Planned |
| alphaTab (Guitar Pro importer only) | CoderLine and contributors | MPL-2.0 | Guitar Pro import (later, if chosen) | Under review |
| libopenmpt | OpenMPT developers | BSD-3-Clause | Reference playback of MOD/XM/S3M (pending ADR on WebAssembly) | Under review |

## Build and test tools (not distributed)

sjasmplus 1.24.0 (BSD-3-Clause), pasmo 0.5.3 (GPL), Playwright, ESLint, Z80.js (MIT; player tests only), Fuse, ZEsarUX, CSpect, Ay_Emul, ZXTune.

- **sjasmplus 1.24.0** (z00m128 and contributors, BSD-3-Clause): the assembler for the players in `src/players/`. A build tool only: the assembled bytes are kept in the repository, so neither the app nor its main tests need it. Windows release `sjasmplus-1.24.0.win.zip` (28 August 2026) from the project's GitHub releases page, unpacked into `tools/sjasmplus/`, which is not committed; `npm run players` looks for it there, in the `SJASMPLUS` variable or on the path. On GitHub, `.github/workflows/ci.yml` builds it from the source tag `v1.24.0` (commit d379eeac9ad3857fb48fd3a3929175d0a56038ce, checked in the step) so the tests that assemble the players run in full there.
- **pasmo 0.5.3** (Julián Albo, GPL: its README says "use and distribution allowed under the terms of the GPL license" and names no version): a second common Z80 assembler, used only to prove that the .asm export assembles outside sjasmplus to exactly the bytes of the binary export (`tests/players/game-asm.test.js`, docs/design/game-export.md section 4). A test tool only: never run by the app, never in an exported file. Windows build `pasmo-0.5.3.zip` from pasmo.speccy.org (the newest release with a Windows build; 0.5.5 is published as source only), unpacked into `tools/pasmo/`, which is not committed; the tests look for it there, in the `PASMO` variable or on the path, and skip the pasmo half of the proof without it.
- **Z80.js** (Molly Howell, MIT): the Z80 processor core for the player tests, `tests/vendor/z80.js` with its licence in `tests/vendor/z80-LICENSE.md`, unchanged from the project's GitHub repository (DrGoldfire/Z80.js, commit 2207d7c). Test tool only: never loaded by the app, never in an exported file (NFR-008).

## Test data (not distributed with the app)

- Six PT3 songs by Shiru (shiru8bit), CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/): Moonlight, Summer, Time Up, Under the Sun, Enchanted Woods, Proper Summer. Unchanged, in `tests/golden/pt3/` and `docs/specs/test-songs/pt3/` (source pages and checksums in `SOURCES.md` there). Used only to test PT3 import and export; never part of the app or of exported music.

## Courtesy credits (no code used)

- PT3 playback compatible with the Vortex Tracker II player by S.V. Bulba.
- Format knowledge from Vince Weaver (PT3 notes), Arnaud Carré / Leonard (YM format), Project AY, Arkos Tracker by Julien Névo (Targhan).
- Sound Tracker (STC) format knowledge from avray.ru and RAMSOFT.
