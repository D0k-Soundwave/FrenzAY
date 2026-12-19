# Clean-room log

Record every spec-writing and implementation session for players and format code derived from studying other implementations.

| Date | Session role | Component | Sources consulted | Output |
|---|---|---|---|---|
| 2026-11-12 | Spec writer | PT3 format and playback | Vince Weaver, "How to decode a Vortex Tracker II PT3 File" (10 Sep 2019, public text), read in full via a web summary; spec writer's prior knowledge of reference playback behaviour for parts marked [B]. No tracker or player source code opened. | `docs/specs/pt3-spec.md` v1. Open points listed in its section 13; black-box tests T1–T6 defined, not yet run. |
| 2026-11-12 | Spec writer | PT3 black-box tests | None (definitions written from `pt3-spec.md` only) | `docs/specs/pt3-tests.md` v1: modules T0–T6 defined; not yet made or captured. |
| 2026-11-12 | Spec writer | PT3 test songs | Six PT3 files by Shiru from opengameart.org (CC-BY 3.0); only the fixed header fields were read (title, note table, speed, position count). No source code opened. | `docs/specs/test-songs/pt3/` with `SOURCES.md`; `pt3-tests.md` v2 (lean plan). |
| 2026-11-13 | Spec writer | Stream player (data format and Z80 player behaviour) | Own design. `docs/03-hardware-reference.md` and published Spectrum hardware facts (chip ports, 128K bank port and its system variable, frame lengths). No existing player, packer or tracker source opened. | `docs/specs/stream-player-spec.md` v1. Size and time figures are targets, to be measured. |
| 2026-11-13 | Spec writer | Compact player (own tracker-style data format and Z80 player behaviour) | Own design for the data layout. Playback meaning taken from `pt3-spec.md` sections 6 and 7 (already logged). No existing player, packer or tracker source opened. | `docs/specs/compact-player-spec.md` v1; `stream-player-spec.md` v1.2 (short header in exports). Sizes and times are targets, to be measured. |
| 2026-11-13 | Spec writer | Stream player (timing correction) | Published frame timings: World of Spectrum 128K reference; Z80 and ZX Spectrum emulation guide (zxwanderer). No source code opened. | `stream-player-spec.md` v1.3: Pentagon frame rate 48.83 a second, 2.4% slower than a 128K. |
| 2026-11-14 | Spec writer | PT3 note mapping | The note names the trackers display (public); the implementer's own calculation from note table 1 in the spec. No source code opened. | `pt3-spec.md` v1.1, section 14: map PT3 notes to app notes by name (PT3 note n = MIDI 24 + n); imported songs keep their own note table. |
| 2026-11-14 | Spec writer | PT3 playback readings and looping | The implementer's list of twelve open readings (taken from this spec only); spec writer's prior knowledge of reference playback for points 1 to 4 and 12. No source code opened. | `pt3-spec.md` v1.2, section 15; `compact-player-spec.md` v1.1 (looping keeps state, starting state). |
| 2026-11-14 | Spec writer | PT3 export tuning, reading 13, import repairs | The implementer's findings and calculations (made from this spec only). No source code opened. | `pt3-spec.md` v1.3, section 16; sections 8 and 10 amended. |
| 2026-11-14 | Implementer | LHA archive wrapper | Implementer's prior knowledge of the published LHA layout, set down in `docs/04-file-formats.md`; behaviour checked against 7-Zip as a black box. No source code opened. No spec from the spec writer was needed: a public container format, not a player. | `docs/04-file-formats.md` section "LHA"; `src/formats/lha.js`. |
| 2026-11-15 | Spec writer | PT3 starting line spacing; mixer bits of a silent channel | Black-box recordings from Ay_Emul 3.0 beta (two files converted to register streams) compared with our output by the implementer's tool. No source code opened. | `pt3-spec.md` v1.4: section 17, sections 5, 7 and 10 amended; readings 14 and 15 added. |
| 2026-11-15 | Spec writer | PT3 line spacing across patterns (reading 15) | Black-box recording of a two-pattern probe file from Ay_Emul 3.0 beta, compared with two candidate streams. No source code opened. | `pt3-spec.md` v1.5: reading 15 changed from assumed to measured. |
| 2026-11-15 | Spec writer | PT3 note tables 0 to 3 (both sets) and both volume tables | Black-box recordings of nine probe files from Ay_Emul 3.0 beta, read back by the implementer's tool (`capture-out/measured-tables.txt`). No source code opened; no table copied from any player or document. | `pt3-spec.md` v1.6: section 18; sections 8 and 9 point to it. Tests T1 and T2 answered. |
| 2026-11-15 | Spec writer | PT3 export: file version and table choice | The implementer's three questions (from this spec only). A design decision, not a fact about any player. No source code opened. | `pt3-spec.md` v1.7: section 16.1 amended. |
| 2026-11-15 | Spec writer | PT3 readings 16 and 17; export refusal withdrawn | The implementer's reports (from this spec only). Design decisions about our own song model. No source code opened. | `pt3-spec.md` v1.8: section 19; section 16.1 amended. |
| 2026-11-15 | Spec writer | PT3 version boundaries for the note sets and the volume table | Black-box recordings of three probe files from Ay_Emul 3.0 beta. No source code opened. | `pt3-spec.md` v1.9: section 18 boundary paragraph changed from unmeasured to measured. |
| 2026-11-15 | Spec writer | Pro grid keys (editor behaviour, not a player or format) | The key list in the readme published with Vortex Tracker II, read as carried by the "Vortex Tracker Improved" repository page (readme text only). No source code opened. | `docs/design/pro-grid.md` section 3: approved key list, with each key marked as following Vortex Tracker II or as the app's own. |
| 2026-11-22 | Spec writer | Compact player and stream player, brought up to date before M5 | `pt3-spec.md` v1.9 (our own, already logged) and ENG-011. No player, packer or tracker source opened. | `compact-player-spec.md` v1.2 (rates, note table per target, volume table, bit-for-bit points, loop that does not settle, tests); `stream-player-spec.md` v1.4 (rate wording). |
| 2026-11-22 | Implementer | Stream player (stream-player) and the stream packer | `stream-player-spec.md` v1.4 only. No player, packer or tracker source opened. The test-only Z80 core (Z80.js, MIT) is a processor emulator, not a player. | `src/players/stream.asm` (0BSD), `src/players/stream-bin.js`, `src/formats/stream.js`; readings: a replay counts the frames of a Wait inside it; the loop item marks the registers that differ between the two ways in. |
| 2026-11-22 | Implementer | Compact player (compact-player) and its exporter | `compact-player-spec.md` v1.2, `pt3-spec.md` v1.9 and our own sequencer (`src/core/sequencer.js`). No player, packer or tracker source opened. | `src/players/compact.asm` (0BSD), `src/players/compact-bin.js`, `src/formats/compact.js`, `src/formats/spectrum.js`. Readings: compact note 0 is MIDI 24, so a song with the app's three lowest notes uses the stream form; a setting that changes nothing where a track starts is left out, judged from a play-through; the working memory is three pages at #BD00, outside the file. |
| 2026-11-22 | Implementer | .tap export and the bank loader (bank-loader) | `stream-player-spec.md` v1.4 sections 7 and 8, `compact-player-spec.md` v1.2 section 10.4, `docs/04-file-formats.md` (TAP), published Spectrum facts (BASIC tokens, the ROM tape loader at #0556, the system variable at #5B5C). No player or loader source opened. | `src/players/banks.asm` (0BSD), `src/players/banks-bin.js`, `src/formats/tap.js`. Reading: "then selects the first bank again" is taken as the bank in place before loading, which the program build puts back on its way out. |
| 2026-11-22 | Spec writer | Stream player bank order | Published memory maps of the 128K and +3 (World of Spectrum reference). No player source opened. | `stream-player-spec.md` v1.5: bank 7 not used; five banks at most. |
| 2026-11-22 | Spec writer | Compact player: full and lite sets | The implementer's measurements of our own player (sizes and times, test-only core). No other player's source opened. | `compact-player-spec.md` v1.3: lite player chosen automatically; open point 2 settled. |
| 2026-11-22 | Implementer | Lite compact player (compact-player-lite) | `compact-player-spec.md` v1.3 section 10.4 and our own compact player source. No other player source opened. | `src/players/compact-lite-bin.js` (0BSD), assembled from `src/players/compact.asm` with NO_GLIDE, NO_LINE, NO_STEP, NO_ONOFF and NO_ENVSLIDE defined; chosen in `src/formats/spectrum.js` from the effects the song plays. |
| 2026-11-22 | Implementer | Game build of both players (stream-game, compact-game, compact-lite-game) | `docs/design/game-export.md` section 3, `stream-player-spec.md` v1.5 section 5.3, `compact-player-spec.md` v1.3 section 10.4, and our own player sources. No other player source opened. | `src/players/game-bin.js` (0BSD), assembled from `src/players/stream.asm` and `src/players/compact.asm` with GAME defined: three jumps and the finished flag at the start of the block, working memory at a multiple of 256 outside the file, no program and no memory banks. The block is placed at any address by adding to its 16-bit addresses (`App.players.placeGame`); every such place is checked against a fresh assembly there. |
| 2026-11-23 | Spec writer | Event markers, music volume and fade in both players | Our own design (`docs/design/game-extras.md`), from D0k's request and a list of features seen in other trackers (no player source opened). | `compact-player-spec.md` v1.4 section 14, `stream-player-spec.md` v1.6 section 13 |
| 2026-11-24 | Implementer | Event markers, music volume and fade in both players: the game builds stream-events-game, stream-volume-game, stream-events-volume-game, compact-events-game, compact-volume-game, compact-events-volume-game, compact-lite-events-game, compact-lite-volume-game and compact-lite-events-volume-game | `docs/design/game-extras.md`, `compact-player-spec.md` v1.4 section 14, `stream-player-spec.md` v1.6 section 13, and our own player sources. No other player source opened. | `src/players/stream.asm` and `src/players/compact.asm` (0BSD) with EVENTS and VOLUME, `src/players/game-bin.js`, `src/players/game-asm.js`, `src/formats/stream.js`, `src/formats/compact.js`, `src/formats/game.js`. Readings: Volume now moves at the start of every Play call, before the song's frame, so a Fade speed of 0 takes the new target on the next Play; the frame count starts again whenever Volume now is at the target; a target above 15 is taken as 15; the stream player keeps the stream's three volume values and writes them again when Volume now changes, and Stop clears them; the compact exporter writes #E8 first on its row in channel A's track, and that row is always given a row item. The program builds skip #E8 and #FD with their byte. |
| 2026-11-25 | Spec writer | XAY (compact form 1.5): higher limits, shared endings, shifted copies, sounds from settings, volume rows by rule, packed .tap, player variants | Our own design from D0k's decisions and the implementer's measurements of our own players and data (the size study). No other player, packer or tracker source opened. | `compact-player-spec.md` v1.5 section 15 |
| 2026-11-25 | Spec writer | XAY 1.5 additions: tracks numbered, header without offsets, song sets, scratch bytes, song data in bank 7, placing the player, song and working memory anywhere | Our own design from D0k's decisions of 25 November 2026 and the published 128K memory map. No player, packer or tracker source opened. | `compact-player-spec.md` 15.1 amended (layout byte), 15.7, 15.8 and open point 3 amended, 15.9 and 15.10 added; `stream-player-spec.md` game build row; `docs/design/game-export.md`, `game-extras.md`, help text S.5. |
| 2026-11-26 | Spec writer | XAY 1.5: larger players play smaller players' data; layout marked in the data; later versions read earlier data | Our own design from D0k's decision of 26 November 2026. No player, packer or tracker source opened. | `compact-player-spec.md` 15.11 added; EXP-011 amended. |
| 2026-11-26 | Spec writer | compact-player-spec.md 15.5: near copy token (one distance byte) | Our own design from the implementer's size measurement; no outside source read |
| 2026-11-26 | Spec writer | game-export.md 3: Start safe under a running interrupt; stream-player-spec.md 8 (and the compact .tap program): wait for no key held before the key check | Our own design from the independent check's findings; no outside source read |
| 2026-11-27 | Spec writer | pt3-spec.md 5 and 10: parameters of two effects on one line read last marker first | From our own black-box recording of the reference player's output (a probe file of our own); no player source read |
| 2026-11-27 | Spec writer | compact-player-spec.md 15.5: bank blocks unpacked out of place | Our own design from the implementer's measurement; no outside source read |
| 2026-11-29 | Spec writer | compact-player-spec.md 16: sound effects in game builds (entry point, effect bank, channel lists per row, what the player writes during an effect); proposal for D0k's approval | Our own design from SND-006, VCH-011, EXP-006 and the chip's register layout; no player, effect format or tracker source opened |
| 2026-11-30 | Spec writer | stc-spec.md draft 1: reading compiled Sound Tracker (STC) modules (FMT-014, STC part) | Two published format descriptions only: avray.ru "STC File Format" and RAMSOFT "Sound Tracker 1.1 file format" (st11fmt.txt). No player, tracker or importer source opened. Open readings marked for settling by parsing real files and black-box comparison. | `stc-spec.md` |
| 2026-11-30 | Spec writer | stc-spec.md draft 2: the note table and the parse-test results | The note table copied as published data from avray.ru "STC File Format" (source A); the parse counts from the implementer's run over our 76 STC files. No player, tracker or importer source opened. | `stc-spec.md` sections 7 and 10 |
| 2026-11-30 | Spec writer | compact-player-spec.md 16 approved by D0k (16.2 entry point, 16.5 what the player writes) | No change to the text; no outside source read | |
| 2026-12-02 | Spec writer | compact-player-spec.md 17: true tempo, the speed pattern item; stream-player-spec.md 14: no change needed | Our own design from D0k's requirement EDT-020 (1 December 2026); no outside source read | `compact-player-spec.md` v1.7 section 17; `stream-player-spec.md` section 14 |
| 2026-12-02 | Spec writer | compact-player-spec.md 17: speed pattern up to 64 entries; tempo put back at the loop | Our own design from the implementer's measurement of how many tempos 16 entries can hold; no outside source read | `compact-player-spec.md` v1.7 section 17 |
| 2026-12-02 | Spec writer | compact-player-spec.md 17.2.1: speed runs fitted to the block length | Our own design from D0k's decision and the implementer's measurements; no outside source read | `compact-player-spec.md` v1.7 section 17 |
| 2026-12-02 | Spec writer | Research notes for sample playback (docs/research/sample-playback.md) | Published descriptions only (Furnace manual, CPC wiki, alive.atari.org, Spectrum Computing, Battle of the Bits); no code read | `docs/research/sample-playback.md` |
| 2026-12-03 | Spec writer | compact-player-spec.md 18: lane sounds (XAY 1.8); docs/design/sound-lanes.md | Our own design from D0k's decision of 3 December 2026 (SND-027). The idea of separately looping lanes came from Bitphase's published user documentation and from using its app; no player, tracker or format source read | `compact-player-spec.md` v1.8 section 18 |
| 2026-12-03 | Spec writer | compact-player-spec.md 19: moves (curves on the note or buzz) and pro-grid.md 6 | Our own design from D0k's decision of 3 December 2026 (EDT-021); the idea of effects driven by drawn tables from Bitphase's published user documentation; no source read | `compact-player-spec.md` v1.8 section 19 |
| 2026-12-03 | Implementer | Lane sounds: song model, sequencer, compact exporter, reference player and Z80 lane code | compact-player-spec.md v1.8 section 18 and docs/design/sound-lanes.md only; no player, tracker or format source read | tests/unit/core/sound-lanes.test.js, tests/players/lanes.test.js |


## 5 December 2026: public format reference, and stream spec 1.7

Spec writer session. Wrote the public format reference (NFR-010, M7.5, CC BY 4.0) from our own specs (pt3, stream, compact), docs/04, the ADRs, and published descriptions (Weaver's PT3 text; the GI AY-3-8910/8912 data manual as reproduced on CPCWiki). No third-party player or tracker source opened. Its sections on our own formats were then checked by the implementer against our own code (read only), which found 9 statements to correct and 14 to add; all applied. Stream player spec brought to 1.7 to match the built player (Wait and replay order, five banks, Repeat range).


## 7 December 2026: tape files (.tzx and .csw)

Spec writer session. Wrote docs/specs/tape-files-spec.md v1.0 from two published format descriptions only: the TZX format revision 1.20 and the CSW technical specification revision 2.00 (with 1.01), as mirrored at k1.spdns.de, read 7 December 2026. No program that reads or writes these files was opened; search results that showed third-party source were not opened.

Same day: tape-files-spec.md v1.1, the .csw section marked withdrawn (D0k's decision); nothing new read.

## 8 December 2026: compact player, the noise setting at the loop

Spec writer session. compact-player-spec.md 1.9, section 11: the exporter leaves the loop's first noise offset at the song's end. Written from the implementation's measured fault and fix (its own exporter, its own test song compared frame by frame with the app); nothing outside the project was read.


## 8 December 2026: PT3 as widely as possible (pt3-spec 1.11)

Spec writer session. pt3-spec.md 1.11, section 16.4 and the matching lines of section 10: the table chosen by the smallest largest leftover over both sets, exact buzz periods, a tuning warning instead of a refusal, line splits and sample sharing, moves fitted, the genuine refusals listed. Written from D0k's decision (EXP-012), our own spec and the implementation's measured results on our own songs; no other source read.

## 9 December 2026: the scene's features in our own sounds (scene-features-spec 0.1)

Spec writer session. scene-features-spec.md 0.1 for SND-028: the PT3 features as fields of our sounds and notes, played exactly as pt3-spec sections 6 and 7 describe, and a test matrix over every way of working. Written from our own pt3-spec and our format audit's counts; no other source read.


## 9 December 2026: pt3-spec 1.12

Spec writer session. pt3-spec.md 1.12, section 16.4 step 9: the fitter's order (closest sound, then the scene's way, then size) and the nearest instead of a refusal where PT3 cannot hold a frame. From D0k's decisions and our own measured results; no other source read.


## 9 December 2026: compact player, noise order (compact-player-spec 1.10)

Spec writer session. compact-player-spec.md 1.10, section 20: a song's noise order, one flag and one byte, trimmed out where unused. From our own engine's measured behaviour and the SQT import's needs; no other source read.


## 11 December 2026: outside study of Arkos Tracker 3

Spec writer side, outside study only. Read: Arkos Tracker 3's published website pages (manual, tutorials, features, news; julien-nevo.com/arkostracker) and the author's release announcements on the MSX forum, all fetched 11 December 2026. Not read: any source code or repository file (the ChangeLog, which lives in the source repository, was skipped); the program was not downloaded. Output: a prose description of user-facing features (what each does for the user and how it is used), no code and no data formats. Used as input for three release 1 additions (a sound made from part of a song, saving one sound as a WAV, what is playing here in Pro), whose specs are written from it in our own words.

## 2026-12-11: 1-bit beeper study (owner's exception for reading two listings)

The owner agreed (11 December 2026) that the study of multichannel 1-bit beeper music may read two published listings of one 1987 game's music routine: a public disassembly and the listing printed in a 1987 magazine. This is the reading side of a classic clean room: the study session describes behaviour only, in prose and timing tables; it copies no code, instruction sequence, label, table or data. The implementer never opens either listing and builds only from the resulting spec. Study output: kept outside the repository until reviewed; any spec made from it is logged here when written.

- 2026-12-11, study done: the reading session read the public disassembly (README, engine, macros and note files; not the tune data) and the magazine article's prose (its listing is a hex dump and was not decoded). Its study holds prose and timing totals only, checked by the spec writer for instructions, labels, byte values and data layouts: none found. Kept outside the repository; no spec written from it yet.

## 13 December 2026: XAY reservations and the one-shot buzz spec

Spec session by the design side. The XAY reservations: the common base and the machine part (format-reference.md 8.19); the longer item `#FE` with a kind byte; a second layout byte; the stream form's flag bit 1 (format-reference.md 7.5, stream-player-spec.md section 15); what the file's numbers mean (04-file-formats.md); where sync events, effect slots, the sampled drum track, timed voices and a second chip sit (format-reference.md 8.20, compact-player-spec.md section 21). And one-shot-buzz-spec.md v1 (SND-032, SND-033). Written in prose and tables from the project's own specs and measurements; no other player's or tracker's code read.

## 2026-12-18, spec writer session: pt3-spec.md 1.13
Section 16.4 brought into line with the requirement on saving as PT3 (offer read from the cells' fit; tuning from the note tables reported; any other difference means no PT3; never a nearest file; imported PT3 unaltered). No outside source opened; rules restated from the requirements only.

## 2026-12-18, spec writer session: compact-player-spec.md 1.11
Section 22, release after the note ends (FMT-036, FMT-032): row items `#F0` and `#F1`, the release table behind bit 5 of the second layout byte, the player's rule and tests. Our own design, written from the app's own fade rule; no player, tracker or format source read.

## 2026-12-18, spec writer session: compact-player-spec.md 1.11, exact fades
Section 22 gains `#F2` and `#F3`: a release whose whole length is given in frames, silent exactly that many frames later (FMT-036, D0k's choice of an exact stored length for a fade drawn on the note). Our own design from the app's own rule; no player, tracker or format source read.

## 2026-12-18, spec writer session: SQT and STP sources
Searched for published descriptions of the compiled SQT and STP formats. Read: the SQ-Tracker user manual (command meanings and entry points only). No byte-level description found yet. No player, tracker or decoder source opened.

## 2026-12-18, spec writer session: compact-player-spec.md 1.12
Section 23, coming back after a cut (FMT-037): the over, come back, drop and game-effect way items `#F4` to `#F7`, the ways in the release table, the player's waiting places, cost and tests. Our own design from the app's own rules and the owner's decisions; no player, tracker or format source read.

CH 798, 19 December 2026: STP published page (Echo #03) not used; J14s covers SQT and STP black-box (D0k).
