# 09 Licensing policy

Not legal advice. Re-check licences before adding or updating any dependency.

## Licence set
| Part | Licence |
|---|---|
| App (everything except below) | GPL-3.0-or-later |
| `src/players/**` and anything copied into exported files | 0BSD (our own code only) |
| Music users create | Belongs to the user; no conditions from the tool |
| Anything that becomes part of a user's song: sound presets, drum kits and beats, chord sets, style starters, the demo song and the example songs | CC0 1.0 (no conditions), our own work only. This is what makes "your music is yours, no credit needed" true |
| Planning documents, design boards, mockup images, help text | GPL-3.0-or-later, the same as the app |
| The public format reference (docs/format-reference.md) | CC BY 4.0, so anyone may copy, translate or implement from it, with credit (D0k, 5 December 2026) |
| Test songs by other composers (never shipped inside the app or a user's song) | Each composer's own licence, recorded beside the files |

GPL does not cover a program's output unless the program copies its own code into it. Our only copied code is the 0BSD player, so exported music carries no conditions.

## What the app ships and what users make (LIC-006, LIC-007)
- **LIC-006:** the demo and example songs are written for the project and may arrange public-domain melodies (the composer died more than 70 years ago, or the tune is traditional), taken from old sources only, never from a modern edition, with our own arrangement released as CC0 1.0 (`docs/design/demo-and-examples.md` section 1; D0k, 23 November 2026).
- **LIC-007:** the user decides what to make. The app never judges, blocks or warns about the music a user writes, imports or converts. Only what the app itself ships (demo, examples, presets, beats) excludes music still in copyright (D0k, 23 November 2026).

## Allowed dependency licences (app only)
MIT, MIT-0, 0BSD, BSD-2/3-Clause, ISC, Apache-2.0, Zlib, LGPL-2.1-or-later, LGPL-3.0, MPL-2.0 (file-level), GPL-2.0-or-later, GPL-3.0(-or-later).

## Not allowed
- GPL-2.0-only (incompatible with GPL-3.0).
- Code with no licence or an unclear licence.
- Any third-party code inside exported files (even MIT, whose notice must travel with copies).
- Non-commercial licences (e.g. CC BY-NC) for code or bundled assets.

## Current dependency register
See `THIRD_PARTY_NOTICES.md`. Status at planning time:
| Component | Licence | Status |
|---|---|---|
| ayumi | MIT | OK (port C source ourselves) |
| ayumi JS port (AYSir) | none stated | Do not use |
| aym-js | GPL-2.0 (check "or later") | Do not use unless confirmed |
| Z80.js / z80-emulator | MIT | OK, as a test tool only (never shipped in the app) |
| @tonejs/midi | MIT | OK (MIDI export only, if used; MIDI import is our own reader) |
| pitchy | MIT | OK |
| pitchfinder | GPL-3.0 | OK but prefer pitchy |
| lamejs | LGPL-3.0 | OK |
| ZXTune | LGPL-3.0-only (since 20 May 2025; GPL-3.0 before) | OK to port decoders; ported files keep LGPL-3.0-only in src/formats/zxtune/ with its licence text, compatible with the app's GPL-3.0-or-later |
| Furnace | GPL-2.0-or-later (most) | OK to adapt (check each file) |
| libopenmpt | BSD-3-Clause | OK; WebAssembly needs ADR |
| VexFlow | MIT | OK (notation and tab drawing) |
| Bravura, Petaluma, Noto Music fonts | SIL OFL 1.1 | OK; credit in About |
| Inter, JetBrains Mono, Space Grotesk fonts | SIL OFL 1.1 | OK; in use from M4.1 (`vendor/fonts/`, licence texts beside the files); credit in About |
| alphaTab | MPL-2.0 | OK at file level for Guitar Pro import later (ADR-0010) |
| abcjs | MIT | OK if ABC support is added |
| Bulba PT3 player + ports | copyright S.V. Bulba, no licence found | Reference only via clean room |
| Arkos players | MIT | Reference only via clean room (or 0BSD permission) |
| Arkos Tracker 3 source | unconfirmed | Reference only |

## Mechanics
<!-- REUSE-IgnoreStart -->
1. SPDX header on every file (`// SPDX-License-Identifier: GPL-3.0-or-later` or `0BSD`), plus copyright line.
<!-- REUSE-IgnoreEnd -->
2. Our own `tests/licence/` checks and the SPDX header check run in `npm test` on every push (locally) and in CI when started by hand. Files that cannot carry a header (documents, images, fonts, test data, vendored code) have their licence recorded in `REUSE.toml`, and `tests/licence/reuse.test.js` fails if any committed file is covered by neither. The REUSE lint itself (`.github/workflows/licence-check.yml`) is started by hand before a release (release checklist 3.6).
3. `THIRD_PARTY_NOTICES.md` lists every dependency; CI compares it with `package.json` and the app's `vendor` folder.
4. Credits screen shows notices and full licence texts in both shells.
5. Contributions use DCO sign-off; no CLA. Contributions to `src/players/` are accepted under 0BSD.
6. GPL obligations: public source repo, tagged releases, source link in About, licence + notices in the Windows installer, readable source or source maps on the web.
