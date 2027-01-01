# Figures register

Version 3 · 14 November 2026

Every number in the planning documents that later work depends on, with where it came from. The purpose is to stop invented numbers hardening into rules nobody can explain.

## Tags

| Tag | Meaning |
|---|---|
| **M** | Measured: observed directly on the real thing. Date and method recorded |
| **P** | Published: from a hardware reference, standard or vendor. Source and date recorded |
| **C** | Computed: worked out from M or P figures. The working is shown |
| **A** | Assumed: chosen to make a sentence work. A guess, marked as one |

## Rules

1. A number with no tag counts as A.
2. An A figure must not be treated as a fixed rule. Either measure it, or state the decision as depending on it.
3. When an A figure is measured, the old value is kept in section 9, not quietly replaced.
4. Whoever adds a number to a planning document adds a row here in the same change.

## 1. The A figures that decisions rest on

These are the open items that matter most: guesses that a decision or a release gate rests on.

| Figure | Where | What rests on it | How to settle it |
|---|---|---|---|
| Compact player under 1,500 bytes | `specs/compact-player-spec.md` 10.2 | Whether the compact form really beats the stream form for short songs; EXP-008 | Build the player, read the size (M5.2) |
| Stream player under 300 bytes | `specs/stream-player-spec.md` 5.2 | Same comparison | Build the player, read the size | **Measured 22 November 2026: 365 bytes with its working block [M, test core]; the compact player 1,910 bytes of code against a 1,500 target [M].**
| Stream data 1 to 4 kB per minute | `specs/stream-player-spec.md` 9 | How often the fallback needs memory banks | Pack the 5 fixture songs and 6 PT3 test songs (M2.2 onwards) |
| Longest stream Play call under 2,500 T-states | `specs/stream-player-spec.md` 5.2 | Game-safe claim | Count T-states in the test processor core |
| Game-safe player under 15% of a frame | NFR-005 | The "game-safe" label on exports | Count T-states; then decide whether 15% is the right limit by asking what games can spare | **Measured 22 November 2026, uncontended [M, test core]: compact player slowest frame 14.41% of a 128K frame (Time Up); stream player 2.43%.** Contention is not counted: the reasoning that Play ends before the screen is drawn (10,220 of the first 14,361 T-states) is [A] until measured on a real 128K or a cycle-exact emulator (M7.3). The +2A and +3 slow different banks (4 to 7) from the 128K (1, 3, 5, 7), so their figures may differ.
| Cold start under 3 s | NFR-002 | Release gate | Measure the empty shell in M0, then the full app |
| Start-up size: plan for 2,000,000 bytes, guideline ceiling 4,000,000 (raised by D0k on 1 December 2026 from 1,000,000 and 2,000,000) | NFR-002, NFR-008 | What may load before the first screen; a guideline, not a gate | **Set by D0k, 21 November 2026** (doubled, and "not a hard limit, it's a guideline"). 568,705 used on 21 November 2026 [M]; 2,053,734 used on 11 December 2026 [M, the unit runner's budget note, merge job], 102.7% of the plan and 51.3% of the ceiling [C: 2,053,734 / 2,000,000; / 4,000,000]; the trim is not started. The 3-second cold start is the real need: measure it on a 2018-class laptop |
| The exports sound right to a person | Release gate (principle 2: what you hear is what exports) | Whether the frame-exact proofs miss anything audible | **Listened by D0k, 22 November 2026: the .tap files play well in Spectaculator, set to ACB stereo (the app's default spread, ENG-004).** Real 128K hardware still to come (M7.3) |
| 4 of 5 beginners finish in 15 minutes | BGN-018, design brief | A goal for "beginners first", not a release gate (D0k, 17 December 2026) | Run the first session; adjust the bar from what is seen |
| Sound within 10 seconds of opening | `design/simple-mode.md` rule 4 | First-run design | Time it on the built app |
| Output level: gain 0.376, never distorts but quiet | Engine (M1.3) | How loud the app is beside other programs | D0k decides at M6.2 from real songs: keep, or go louder with a limiter on rare peaks |
| Stereo width for ABC and ACB | **Settled by D0k, 15 November 2026:** the spread set in the song; default ACB (A left, B right, C centre); ABC is A left, B centre, C right; side channels fully apart | How songs sound on headphones | "Fully apart" is how the instruction was read; D0k to say if he wants it narrower once he has listened |
| Autosaves kept: 5 | Platform (M0.3); `design/saving.md` 3 | How far back "Restore your work" can go: 30 to 40 minutes with copies 10 minutes apart [C, corrected 21 November 2026] | Proposed basis, 20 November 2026: one newest copy plus older ones at least 10 minutes apart [A]. Watch what beginners actually restore |
| Undo holds at most 20,000,000 characters of song text | `design/saving.md` 15 (review finding 14) | How much undo a long session keeps, and memory use | Check on a mid-range phone when the phone layout is built; the six test songs are 49,649 to 104,091 characters [M, 21 November 2026] |
| Autosave 2 s after the last change, at least every 10 s while editing | `design/saving.md` 2 | How much work a crash can lose; how often storage is written | Measure the write time on a large song before trusting 2 s; raise it if typing stutters |
| Save-a-file reminder after 15 minutes of work | `design/saving.md` 10 | How soon a beginner hears that browser storage can be cleared | Watch the beginner sessions (BGN-018) |
| A download save counts as saved | `design/saving.md` 6 | The indicator says "Saved" though the page cannot know the file was kept | Nothing measurable in the page; copies are kept so a wrong guess loses nothing |
| Fade-out of 10 s for "Loop once more and fade out" | `design/import-export.md` 8 | How a shared WAV ends | A common fade length; D0k may change it after listening |
| Game export address 32,768 by default | `design/game-export.md` 2 | Where a game's music sits unless the user says otherwise | A common choice; watch what users change it to |
| Slowest frame from the app's time model, plus 150 T-states | `design/game-export.md` 9 | The 15% warning for game exports | Fitted to 407,200 measured frames, never more than 67 T-states under [M, 22 November 2026]; proven on 11 songs only: re-check when new effects or players arrive |
| WAV takes about 2 s for a 2.5-minute song | `design/import-export.md` 8 | Why WAV clipping is reported after export, not live | Measured 21 November 2026 on the build PC in Node; measure in a browser on a 2018-class laptop |
| Edge behaves as Chrome | ADR-0013 | "Sound works from a folder in all four browsers" | Accepted by D0k as the same engine; becomes measured the first time the browser test runs on a PC with Edge |
| Safari on iPhone and iPad | ADR-0013 | Nothing now: Apple devices are not test targets (PLT-002, D0k, 14 November 2026) | Not to be measured. Stays A; looked at only if a user reports a fault |
| Touch layout below about 500 px high is "phone landscape" | `14-responsive-ui.md`, UIX-021 | Which layout a phone on its side gets | Implementer sets it from real device sizes and pins it in the layout test |

## 2. Hardware

| Figure | Value | Tag | Source or working |
|---|---|---|---|
| AY clock, 128K | 1,773,400 Hz | P | `03-hardware-reference.md`; half the 3.5469 MHz processor clock |
| AY clock, Pentagon | 1,750,000 Hz | P | `03-hardware-reference.md` |
| T-states per frame, 128K | 70,908 | P | World of Spectrum 128K reference, read 13 November 2026 |
| T-states per frame, Pentagon | 71,680 | P | Z80 and ZX Spectrum emulation guide (zxwanderer), read 13 November 2026: 224 per line, 320 lines |
| Frame rate, 128K | about 50.02 a second | C | 3,546,900 / 70,908 = 50.02 |
| Frame rate, Pentagon | about 48.83 a second | C | 3,500,000 / 71,680 = 48.83 |
| Output stage low-pass, 128K, +2A/+3 and Pentagon | 10,000 Hz, first order | A | A stand-in (ruled 1 December 2026): the one modelled figure found is the Fuse emulator's TV-speaker model [P: Fuse, sound/tv_filter.h and tv_filter.c, 2026], not a measurement of the machine; no measured response of the 128K's output path is published, and the Pentagon's has no figure at all. Used for playback, the offline render and WAV (`src/core/machines.js`); Copy a sound matches on the chip's own output without it, since the same low-pass is on playback for both |
| Pentagon plays a frame-driven song slower than a 128K by | about 2.4% | C | 1 − 48.83 / 50.02 = 0.024. Corrected: see section 9 |
| Chip register select and data ports | `#FFFD`, `#BFFD` | P | `03-hardware-reference.md` |
| 128K bank port and its system record | `#7FFD`, `#5B5C` | P | Standard 128K documentation; to be confirmed by the player tests |
| Memory bank size | 16,384 bytes | P | 128K design |
| 48K RAM | 49,152 bytes | P | 3 × 16,384 |
| Screen memory | 6,912 bytes | P | 6,144 pixels + 768 attributes |
| Memory used for size percentages | 131,072 bytes | C | 8 banks × 16,384: the 128K, the reference machine (ENG-010) |
| Chip levels, AY and YM (the chip table, `src/core/chips.js`) | 16 fixed levels; 32 output steps each | P | General Instrument AY-3-8910/8912/8913 data sheet (a 4-bit level); the two 32-step tables are ayumi's (Peter Sovietov, MIT, 24 November 2021), moved unchanged from the engine; their origin is not stated (ENG-016) |
| Import loudness curve, both live chips | 3 dB a level, level 15 full | P | Yamaha YM2149 data sheet, September 1992: a fixed level is two envelope steps of 0.841 (about 1.5 dB each); `volume.js`'s curve, moved into the rows unchanged |
| Envelope steps, AY / YM | 16 / 32 | P | GI data sheet ("a 16-state per cycle envelope pattern"); Yamaha YM2149 data sheet (a 5-bit counter) |
| Clock limits, AY-3-8912 / YM2149 | 1 to 2 MHz / 1 to 4 MHz in (at most 2 MHz with /SEL high) | P | GI data sheet; Yamaha YM2149 data sheet page 10. Data only: nothing reads them yet |
| YM2149 shortest write pulse | 300 ns | P | Yamaha YM2149 data sheet page 10. Data only |
| Chip rows not live (8910, 8913, AY8930, YM3439, YM2203 SSG) | as tagged in each row | P or A | Each figure carries its tag in the row; a field with no source is empty and tagged A (no level table for any of them) |

## 2a. Sound from a folder (M0.5)

All measured on 13 November 2026 by the browser test that plays a 440 Hz tone and checks the pitch that arrives. Full table in ADR-0013.

| Figure | Value | Tag | Source or working |
|---|---|---|---|
| Chrome 157, Chromium 158, Brave 157, from a folder | Audio thread from a Blob address refused; from a data address works | M | Build PC (Windows 11): five runs (Chrome, Chromium), three runs (Brave); Chrome also run by hand by D0k |
| Firefox 159, from a folder | Every route works | M | Build PC, five runs. Test tool's build, not a user's installed copy |
| Safari engine (WebKit 27.2, macOS 26.7.2), from a folder | Blob address refused; data address works | M | Hosted Mac, one run. The engine, not the Safari app |
| Every measured browser, from a web address | Every route works | M | Same runs |
| Own fallback (queued buffers) | 440.00 Hz in every browser | M | Same runs |
| Old built-in fallback (ScriptProcessorNode) | Wrong pitch in 2 of 10 results (461 Hz and 410 Hz) | M | Ruled out on this evidence |
| Start time of the chosen method | 4 to 9 ms Chrome and Chromium; about 60 ms Firefox; about 20 ms Safari engine | M | Same runs |
| Sample rate on the build PC | 96,000 a second | M | Read from the audio context. Nothing may assume 44,100 or 48,000 |
| Edge | Same as Chrome | A | Not installed on the build PC. Accepted by D0k as the same engine |
| Safari on iPhone and iPad | Works from a web address | A | Not measured |
| "Safari refuses a data address" | No longer true for WebKit 27.2 | P, then M | 2020 WebKit report 219166, overturned by the measurement above |

## 2c. Engine, live playback and files (M0.3 to M1.4)

All measured by the implementer on 13 November 2026 unless tagged otherwise.

| Figure | Value | Tag | Source or working |
|---|---|---|---|
| Chip emulation against the original ayumi C code | Identical: 19 test scripts, 306,800 values, largest difference 0 | M | Original compiled with gcc 9.4.0 and compared |
| Live output against offline render | Identical: 0 of 88,163 samples different | M | Chrome 157, Chromium 158, Firefox 159, from a folder and from a web address |
| Brave, sound read back by a page from a web address | Altered by up to 0.00046 against a peak of 0.466 (0.1%) | M | A privacy measure in Brave. Does not affect what is heard or exported; exports never read sound back through the browser |
| Live playback start time | 64 to 80 ms | M | Four browsers, both ways of opening |
| A4 on a 128K | period 252, 439.83 Hz, 0.66 cents flat | C | 1,773,400 / (16 × 252); measured 439.82 to 439.84 Hz |
| A4 on a Pentagon | period 249 | C | 1,750,000 / (16 × 249) = 439.3 Hz |
| Pitch error up to A6 | within 14 cents | C | Half a period step at period 63: 1200 × log2(63.5 / 63) = 13.7 |
| Engine speed at 96,000 samples a second | 17 to 27 times real time | M | Firefox 17, Chrome 23, Chromium 25, Brave 26 to 27 |
| Lowest usable sample rate on a 128K | above 27,710 a second | C | Clock / 64 |
| Output gain | 0.376 | C | 1 / (1.5 × 1.774): 1.5 is the most one side receives from three channels; 1.774 is the most the output filter magnifies its input. See section 9 |
| Full-volume tone peak at that gain | about 0.11 of full scale | M | |
| Fallback queue, page in view | 0.13 s | C | 0.1 s (longest a responsive page holds its thread, published RAIL guidance) + 0.02 s buffer + 0.01 s top-up |
| Fallback queue, page hidden | 2.13 s | C | 2 × 1 s (a hidden page's timers may run once a second, published Chrome guidance) + 0.13 |
| Fallback behaviour | No gap after a 60 ms hold-up; gap reported after 600 ms | M | Forced in every browser |
| Storage from a folder | Database works and recovery copies survive a reload in all five browsers tested | M | Chrome 157, Chromium 158, Brave 157, Firefox 159, WebKit 27.2 test build. Safari itself, Edge and private windows unmeasured |
| Saving back into the opened file | Offered by Chrome and Chromium only | M | The real write is covered by unit tests with stand-ins, not in a real browser |
| File-open "cancel" wait | 100 ms | C | Firefox under the test tool reports cancel 19 to 35 ms before delivering the file; 100 ms is about 3 × the longest gap |
| Autosaves kept | 5 | A | See section 1 |
| Unit tests after M1.4 | 234 pass, 5 fail by design (test songs await the sequencer); 12 test files "not built yet" | M | 13 November 2026 |
| Browser checks after M1.4 | 78 pass, 12 skipped (the Windows WebKit build has no audio) | M | 13 November 2026 |
| Commits pushed | 24, all by D0k | M | Reported by the implementer, 14 November 2026 |
| Tests after M2.1 | 274 pass, 0 fail, 5 not built yet, 14 skipped, 2 to do; 32 test files, 11 of them "not built yet" | M | `node tests/run-all.js --allow-not-built`, 14 November 2026. The push check now fails only for a real fault |
| Tests after M2.2 | 344 pass, 0 fail, 5 not built yet, 14 skipped, 2 to do; the sequencer has 70 tests with expected values worked out by hand from the spec | M | Run by the implementer, 14 November 2026. Browser checks: 72 pass in four browsers, three runs |
| Readings of the PT3 spec chosen without proof | 12 | M | Counted by the implementer; listed in `specs/pt3-spec.md` section 15. Each is an assumption until a capture confirms it |
| Tests after M2.3 | 452 pass, 0 fail, 5 not built yet, 14 skipped, 3 to do; 35 test files, 10 "not built yet" | M | Run by the implementer, 14 November 2026 |
| Real PT3 songs read | 6 of 6 load; all 232 channel streams end exactly on their pattern's last line; each plays identically after export and re-import | M | Strong evidence that the PT3 byte table and effect lengths in the spec are right for these files |
| Damaged-file test | 500 copies with random bytes changed, plus a file cut short at every length: each refused or read as a valid song | M | 14 November 2026 |
| Loop behaviour of the six real songs | 2 loop cleanly, 3 carry sound over the loop and settle, 1 never repeats exactly | M | So "does not settle" is not rare |
| PT3 note table 1 against the app's tuning on a 128K | 205 cents lower on average (201 to 218 note by note) | C | Worked out by the implementer from the table and the clock. Not yet heard against a real player |
| Project file sizes | Empty song 1,704 bytes; test songs 1.9 to 3.3 kB; a song at every PT3 limit 3.7 MB | M | 14 November 2026 |
| Largest project file the reader accepts | 64 MB | A | Chosen as more than ten times the largest realistic song. Not derived from a need |
| Readings of the PT3 spec chosen without proof | 13 | M | Was 12; one more found by tests. `specs/pt3-spec.md` sections 15 and 16 |
| Commits pushed | 33, all by D0k | M | 14 November 2026 |
| Commits pushed after M3.2 | 36, all by D0k | M | 14 November 2026 |
| Tests after M3.2 | 580 pass, 0 fail, 5 not recorded yet, 14 skipped, 3 to do; 38 test files, 8 "not built yet" | M | Run by the implementer, 14 November 2026 |
| LHA: largest unpacked size accepted | 2,048 x the stored size | C | 8 bits x 256 bytes per code |
| LHA: flat size limit | 64 MB | A | Same assumption as the project file; no evidence for the number |
| LHA: block count of 0 read as 65,536 | 65,536 | A | A reading without proof; no file seen uses it |
| LHA test archives | 8 files, 24,380 bytes together | M | Made by a test-only packer, accepted by 7-Zip 26.05; none from a real LHA program yet |
| First reference comparison (tones) | 96 frames compared, 96 differ; reference 96 frames, ours 192 | M | 15 November 2026, Ay_Emul 3.0 beta, settings as shipped, no offset. Cause not yet separated into recording effects and real differences |
| Tones against the reference at offset 1 | 95 frames compared, 95 differ: tone C low 89, mixer 95, volume C 28; all other registers agree on all 95 | M | 15 November 2026, run by the implementer |
| Probe (spacing set first) against the reference at offset 1 | 95 compared, 41 differ, all mixer bits of a silent channel; channel C agrees | M | 15 November 2026 |
| Line spacing before it is first set, in the reference player | At least 16 lines | M | Lower bound only |
| Line spacing a reader assumes when unset | 256 lines | A | pt3-spec reading 14; no measurement of the true value |
| Streams that end a first line with no spacing set | 0 of 345 in the six real songs; 2 of 15 in our fixtures | M | 15 November 2026, counted by the implementer |
| Tests after the compare-tool fix | 583 pass, 0 fail; commits 38, all by D0k | M | 15 November 2026 |
| Tests after the line-spacing, mixer and PSG-reader changes | 597 pass, 0 fail; commits 44, all by D0k | M | 15 November 2026, run by the implementer |
| Fixtures against the reference player | 5 of 5 with no differing frame (84, 96, 48, 96, 96 frames compared) | M | 15 November 2026, Ay_Emul 3.0 beta, no offset |
| Real song moonlight against the reference | 4,480 frames compared, 0 differ | M | 15 November 2026 |
| Real song summer against the reference | 4,224 compared, 90 differ, tone C low only | M | 15 November 2026. Cause not yet known |
| Real song timeup against the reference | 4,608 compared, 4 differ, tone C low only | M | 15 November 2026. Cause not yet known |
| Note-table-2 songs against the reference | 3 of 3 differ on every frame in tone registers only | M | Expected: stand-in tuning |
| Reading 15 probe | Identical to "carries over" (96 frames); 42 frames differ from "reset" | M | 15 November 2026 |
| Reference .ym files | 12 files, 228 to 4,269 bytes, LHA method -lh5- | M | Made by Ay_Emul 3.0 beta |
| Tests after the golden test was adopted | 613 pass, 0 fail, 0 not recorded yet | M | 15 November 2026, run by the implementer |
| Golden test | 5 songs, 420 frames, every register matches the reference | M | 15 November 2026 |
| Reference .ym files read by our LHA reader | 12 of 12, same bytes as 7-Zip 26.05 | M | 15 November 2026 |
| Note table 1 measured | 51 of 96 entries seen, 49 equal the halving rule; entry 23 is 1021 (rule 1008), entry 46 is 266 (rule 267) | M | 39,391 readings, no entry with two values |
| Note table 1 unmeasured | 45 of 96 entries | M | Still the rule's values, unproven |
| Note table 2 measured | 69 of 96 entries; 27 missing | M | 63,441 readings from three songs, no entry with two values |
| PT3 note tables measured in full | 7 tables x 96 entries (tables 0, 2, 3 in older and newer sets; table 1) | M | 15 November 2026, probes through Ay_Emul 3.0 beta; values in pt3-spec section 18 |
| Older against newer note sets | Table 0: 45 of 96 differ; table 2: 93 of 96; table 3: 1 of 96 | M | 15 November 2026 |
| PT3 volume tables measured | 2 tables x 240 pairs; newer equals the rule on all 240; older differs on 50 | M | 15 November 2026. Channel volume 0 cannot be written in a file |
| Version at which the note sets and the volume table change | 3.4 and 3.5 | M | 15 November 2026: probes at 3.3, 3.4, 3.6 (notes) and 3.4, 3.5, 3.6 (volume) through Ay_Emul 3.0 beta |
| Tests after the probe tool | 636 pass, 0 fail | M | 15 November 2026, run by the implementer |
| Six real songs against the reference, after the measured tables | 34,921 frames compared, 0 differ (4,480; 4,224; 4,608; 7,680; 7,017; 6,912) | M | 15 November 2026, run by the implementer. One pass each; the loop point is not covered |
| Tests after the measured tables | 675 pass, 0 fail; commits 53, all by D0k, all pushed | M | 15 November 2026 |
| Tests after M3.3 | 757 pass, 0 fail; commits 58, all by D0k, all pushed | M | 15 November 2026, run by the implementer |
| Tests after M3.4 | 858 pass, 0 fail; commits 63, all by D0k, all pushed | M | 15 November 2026, run by the implementer |
| Tests after M3.5 | 889 pass, 0 fail; commits 66, all by D0k, all pushed | M | 15 November 2026, run by the implementer |
| WAV export of six real songs | 138 to 184 seconds; 24.4 to 32.5 MB each; 2.2 to 2.9 seconds to make; loudest sample 0.48 of full scale | M | 15 November 2026, on the build PC outside a browser. Speed in a browser not measured |
| WAV default sample rate | 44,100 a second | P | The CD rate |
| Loop repeats and fade when sharing as sound | Not set | A | To be decided by D0k by ear at the Share stage |
| Level of the centre channel | Full level in both sides, the same as a side channel in its own side | M | D0k's decision, 15 November 2026 (ENG-004) |
| Safe output gain, ACB or ABC at full width | 0.282 | C | 1 / (2 x 1.774): a side can receive 2 channels. Was 0.376 with the centre at half level. 15 November 2026 |
| Safe output gain, mono | 0.188 | C | 1 / (3 x 1.774): three channels share one output |
| Safe output gain at narrower widths | Falls from 0.282 at full width to 0.188 at width 0 | C | The gain follows the width so that nothing clips |
| Listening set | 7 files, 140.5 to 307.2 seconds, 18.3 to 51.7 MB, loudest sample 0.502 to 0.622, none clipped | M | 15 November 2026, run by the implementer. Not yet listened to |
| Tests after the stereo changes | 901 unit tests pass, 0 fail. Browser tests: 180 pass, 170 fail, 106 skipped (160 written ahead for screens not built; 10 a real fault in a test page, since fixed) | M | 15 November 2026. First reported as "180 pass, 0 fail"; corrected by the implementer |
| Tests after the M4.1 frame and pattern grid | Unit: 955 pass, 0 fail. Browser: 326 pass, 140 fail, 110 skipped; all 140 written ahead for things not built | M / C | 15 November 2026. The browser figure is a full run (314 / 152) adjusted for one test rerun on its own; commits 77, all by D0k, all pushed |
| Width below which the project panel folds | 1440 px | A | The boards show it open at 1440 and folded at 1366; nothing between is drawn |
| Tests after the transport part | Unit: 987 pass, 0 fail. Browser: 452 pass, 128 fail, 128 skipped; all 128 written ahead for things not built | M | 15 November 2026, one full run; commits 82, all by D0k, all pushed |
| Bundled fonts | 165,896 bytes in 8 files (Inter, JetBrains Mono, Space Grotesk; Latin only) | M | 15 November 2026. From Fontsource 5.3.0, unchanged; SIL OFL 1.1 read at each font's source |
| Loaded at start-up | 416,578 bytes: scripts 222,034 (31 files), style sheets 28,648, fonts 165,896 | C | Sum of three measured figures, 15 November 2026 |
| Start-up size budget | 1,000,000 bytes, not compressed | A | Set 15 November 2026 to give NFR-002 its number. No measured need behind it; review at M4.13 |
| Frame rate for playing and sound export | The target machine's real rate: 50.02115417 a second (128K), 48.828125 (Pentagon) | C | 3,546,900 / 70,908 and 3,500,000 / 71,680, from the published frame lengths and processor clocks (docs/17). D0k's decision (ENG-011). Was a round 50 |
| A Pentagon song against the same song on a 128K | 1.024433 times as long (2.44% longer) | C | Ratio of the two rates; held by a test for playing, rendering and WAV |
| 128K chip clock | 1,773,400 Hz | P | The figure tools and files for this machine use. Half the processor clock is 1,773,450 [C]; the difference is 0.003% in pitch. Kept at 1,773,400 |
| Frame rate written in a Pentagon .ym | 49 | A | The format holds whole numbers only; 49 is the nearest to 48.83. Decided 15 November 2026; nothing writes one yet |
| Loaded at start-up after undo and transpose | 430,766 bytes (43.1% of the budget): scripts 236,222 in 32 files, style sheets 28,648, fonts 165,896 | M | 15 November 2026, printed by the budget test |
| Tests after undo and transpose | Unit: 1,050 pass, 0 fail. Browser: 536 pass, 128 fail, 128 skipped; all 128 written ahead for screens not built | M | 15 November 2026, one full run; commits 86, all by D0k, all pushed |
| Our -lh5- packer against the reference player's | 1 to 7 bytes larger on the five test songs (264 to 381 bytes); about a tenth larger on three real songs (4,707 v 4,269; 4,140 v 3,787; 3,850 v 3,450) | M | 15 November 2026 |
| Packer settings | 64 places tried per match; blocks of 16,384 codes | A | Not tuned. They affect size only |
| A VGM from the app read by an independent program | 5 of 5 files agree with the PSG of the same song on every frame and register (84, 96, 48, 96, 96 frames); header sample counts right | M | 15 November 2026: a reader written from the published layout, sharing nothing with the app. Not a real player; "opens in a real player" is still an assumption |
| Frame rate assumed for a VGM that states none | 60 if every wait is a sixtieth of a second, else 50 | A | The implementer's rule |
| Our stored-archive .ym files in the reference player | 5 of 5 refused | M | 15 November 2026, Ay_Emul 3.0 beta: "Unsupported YM-file header" |
| The tones song as a .ym, three forms | Stored archive 1,635 bytes (refused); unwrapped 1,603 (opens, identical); compressed 218 (opens, identical) | M | 15 November 2026 |
| Reference .ym files against the PSG recordings of the same songs | 12 files, 35,437 frames, every register equal | M | 15 November 2026 |
| Our unwrapped YM file against the reference player's, five fixtures | Byte for byte the same | M | 15 November 2026 |
| YM4 header layout | As the implementer recalls the published description | A | No YM4 file seen. The reader refuses a file that does not add up |
| Clock and rate assumed for YM2 to YM4 | 2,000,000 Hz, 50 frames a second | P | The Atari ST's chip clock; the files do not state one |
| Tests after M3.1 | 498 pass, 0 fail, 5 not recorded yet, 14 skipped, 3 to do; 37 test files, 9 "not built yet" | M | Run by the implementer, 14 November 2026 |
| PT3 export of an app-tuned song | Table 1, notes +2 semitones; largest leftover 17 to 18 cents on a 128K, 21 cents for A4 on a Pentagon | C | From table 1 and the clocks; checked in tests against an independent calculation. Not yet heard |
| Notes that cannot be exported to PT3 at a shift of +2 | The top 2 of the app's range (A♯8, B8) | C | The export refuses and says why |
| PSG file sizes | A held note costs 1 byte a frame; test songs 345 to 1,173 bytes for 84 to 192 frames; real songs 53 to 83 kB for 6,912 to 9,216 frames | M | 14 November 2026. First real evidence for the stream form's size before packing |
| App note range | 21 to 119 | C | Widened from 116 so every PT3 note (24 to 119) fits |

## 2b. Hosted test machines

| Figure | Value | Tag | Source or working |
|---|---|---|---|
| Free allowance on a private repository | $12 of usage a month | P | GitHub's billing page, read by the implementer 13 November 2026; the page carries no date. Recheck before relying on it |
| Mac test machine | $0.062 a minute | P | Same page |
| Linux test machine | $0.006 a minute | P | Same page |
| Mac time used for the Safari check | about 12 minutes, about $0.74 | M, C | Run times; 12 × 0.062. About 11 of the 12 minutes were a run that hung and was cancelled; a clean run is under a minute |

## 3. Export size and speed

| Figure | Value | Tag | Source or working |
|---|---|---|---|
| Raw register stream | 700 bytes a second, 42,000 a minute | C | 14 registers × 50 frames; × 60 |
| Stream form limit | 98,304 bytes | C | 6 banks × 16,384 |
| Banks usable for stream data | 6 (0, 1, 3, 4, 6, 7) | P | Banks 2 and 5 are fixed in the memory map |
| Stream packed size | 1 to 4 kB a minute | A | Guess from how little changes per frame. See section 1 |
| Stream player size | under 300 bytes | A | Guess. See section 1 |
| Stream longest Play call | under 2,500 T-states | A | Guess. See section 1 |
| 2,500 T-states as a share of a frame | about 3.5% | C | 2,500 / 70,908. Input is A, so this is A in effect |
| Compact player size | under 1,500 bytes | A | Guess. See section 1 |
| Game-safe limit | 15% of a frame = 10,636 T-states | A | 0.15 × 70,908. The 15% is inherited from the first plan with no stated reason |
| Compact header | 15 bytes | C | Sum of the fields in the spec table |
| Stream header in exports | 5 bytes (16 as a separate file) | C | Sum of the fields in the spec table |
| Six PT3 test songs | 3,060 to 6,858 bytes | M | File sizes read on 12 November 2026 (`specs/test-songs/pt3/SOURCES.md`) |
| "4,812 bytes, about 4%" on the Share boards | example | A | Made up for the drawing. Never to be quoted. 4,812 / 131,072 = 3.7% |
| Game-build players with the event and volume parts | stream 280 / +25 events / +202 volume / 507 both; compact 1,911 / +25 / +103 / 2,039; lite compact 1,548 / +25 / +103 / 1,676 bytes | M | sjasmplus 1.24.0, 24 November 2026; base sizes include the 5-byte game block (+10 to +14) |
| Program (.tap) players after the event skip | stream 373, compact 1,918, lite compact 1,555 bytes | M | 24 November 2026; each grew 8 bytes |
| Event marker in song data | 2 bytes, sometimes 3 | C | `#E8` or `#FD` plus the value; 1 more where channel A would skip the row (compact) or a Wait is split (stream) |
| Volume part's cost per frame | compact at most 542 T (0.76%); stream slowest frame 2,820 T stated with both parts (3.98%) | M | Test core, all 11 test songs, 24 November 2026; stated figures include the usual 150 T margin; share = T / 70,908 |
| Player stack use (game builds) | compact 14 bytes, lite compact 12, stream 6 to 8 | M | Every test song played through, 24 November 2026 |
| Packed .tap, compact form, six songs | 2,684 to 4,947 bytes (was 4,463 to 8,342; 32% to 46% smaller) | C from M | Size study, 25 November 2026; own LZ unpacker 49 bytes, up to 322,569 T once |
| Trimmed players | compact 1,281 to 1,814 bytes on the six songs; stream 301 | C from M | Size study; from the assembler listing, M5.9 will measure |
| Shared endings | 36 to 165 bytes a song saved; 15 bytes of code | M | Size study |
| Escapes for 255 sounds and ornaments | 56 bytes of code; 206 T a use | M | Size study |
| Volume rows by rule | 66 of 66 rows in six songs follow (v x l + 7) div 15; saves 128 to 240 bytes a song | M, C | Size study |
| Bank build | 38-byte stub; 198 T a frame; frees 5,151 to 9,030 bytes | M, C | Size study |
| Library sounds as lists against settings | 3,333 against 817 bytes (103 sounds) | C | Size study |
| Sound generator for settings | 150 to 250 bytes, 300 to 600 T a channel | A | Size study estimate; not built in M5.11 step 2 (ADR-0018), so still a guess |
| Bank 7 free above the second screen | 9,472 bytes (56,064 to 65,535) | C | 16,384 - 6,912 (screen bitmap and attributes) |
| Song address in the player | about 10 bytes of code, no time per frame | A | `compact-player-spec.md` 15.10.2; the implementer measures |
| Header without offsets | saves up to 10 bytes less the counts and Start code | C, A | 15.9.2; the implementer measures |
| Tracks numbered | saves 3 x patterns - 2 x tracks bytes, less the player code | C | 15.9.1; pays where patterns share tracks |
| Screen and system variables | screen 16,384 to 23,295; system variables 23,296 to 23,754 | P | Published 128K memory map (the 128K's own variables in the old printer buffer) |
| Microphone from a folder, by hand | Chrome 158: 277,504 samples at 96,000 Hz = 2.89 s, peak 1.282; Firefox 159: 288,000 samples = 3.00 s, peak 0.196; both allowed, captured by the audio worklet started from text, played back to the end | M | D0k, 25 November 2026, RØDE NT1 5th Gen, `tests/folder-run/mic-proof.html` opened from the folder. Edge not tested: not installed |
| PT3 fit under the strict rule (every tone period equal to the app's) | listening pieces 27 of 52; Simple test songs 3 of 8; the full four-part song needs 64 samples on the 128K, 31 on the Pentagon | M | Implementer, M5.10, 25 November 2026. Cause: PT3's note tables do not match the 128K's chip clock, so exact pitches need a sample copy per pitch. pt3-spec section 10's round trip allows the reported tuning difference instead; the figure under that rule is to be measured |
| PT3 fit under D0k's rule (exact apart from PT3's own tuning) | 128K: listening pieces 45 of 52, Simple test songs 3 of 7, the full four-part song 30 samples, leftover pitch 18 to 22 cents; Pentagon: 17 of 52 and 3 of 7 (PT3 table 2 matches it exactly) | M | Implementer, M5.10 re-measure, 25 November 2026. Still refused mostly by buzz sounds (kept at exact pitch, tone and envelope tuned together) and cents-set wobbles and slides (a sample per pitch) |
| PT3 fit with channel volume sharing samples between levels (C1-CF) | Simple test songs on the Pentagon 7 of 7 (before: two blocks played twice refused for 33 samples, sounds chosen for 46); shipped songs: the Rock band starter on the Pentagon fits (before refused for 34 samples) | M | Implementer, ADR-0033, 8 December 2026, `tests/unit/formats/pt3-fit.test.js` and the format audit's export of every shipped song |
| XAY 1.5 .tap sizes, six PT3 songs, 128K | 2,670 to 4,863 bytes (enchanted_woods 4,863, moonlight 2,670, proper_summer 4,195, summer 3,784, timeup 4,384, under_the_sun 3,211); 32 to 43% below the trimmed-player files | M | Implementer, XAY 1.5 build, 26 November 2026 |
| Packed .tap | 29 to 41% smaller; unpacker 47 bytes; at most 256,336 T (3.6 frames) once before the music | M | Same |
| Register writes in a loop | 127 bytes smaller (1,911 to 1,784), 210 T a frame slower; all 11 test songs within 15% | M, C | Same |
| Compact player working memory | 704 bytes (was 768); 670 without channel volumes; 554 also without ornaments; 752 with rows by rule | M | Same |
| Song address apart | +22 bytes compact player; +16 bytes and 7 of working memory stream player | M | Same |
| Song set | four short songs 5,097 bytes apart, 2,335 as a set; moonlight with under_the_sun 8,545 apart, 7,766 as a set (tables not yet shared) | M | Same |
| Scratch bytes lent to the game | 10 bytes of the compact player's working memory | M | Same |
| Combination search time | 271 to 1,238 ms a .tap export on the build PC (32 builds per song) | M | Same |
| Sounds made from settings | at most 11 of 102 library sounds fit 15.3's fields | M | Same |
| Songs with parts held by the compact form (the planner's frames written as cells, every register exact) | Simple test songs 7 of 7 on the 128K and 7 of 7 on the Pentagon; listening pieces 51 of 52 on each (08b: its envelope starts again on every frame, between lines); before, 0 (such songs always went to the stream form) | M | Implementer, ADR-0023, 26 November 2026, `tests/players/planner-compact.test.js` |
| Simple test songs, player and data in bytes, compact / stream, 128K (before: compact none, stream the same) | four parts 2,723 / 1,805; two blocks played twice 3,872 / 4,187 (compact kept); sounds chosen 4,055 / 1,982; buzz lead and bass 3,126 / 1,811; Tune, Bass and Chords 3,303 / 1,768; Tune and Drums 2,034 / 1,087; Tune and Bass 1,735 / 854 | M | `node scripts/measure-planner-compact.js`, 26 November 2026 |
| The same, Pentagon | four parts 2,773 / 1,774; two blocks played twice 3,990 / 4,218 (compact kept); sounds chosen 4,059 / 1,966; buzz lead and bass 3,130 / 1,824; Tune, Bass and Chords 2,944 / 1,697; Tune and Drums 2,082 / 1,055; Tune and Bass 1,783 / 832 | M | Same |
| .tap of the one Simple test song now kept compact | two blocks played twice: 3,351 to 3,081 bytes on the 128K, 3,349 to 3,141 on the Pentagon; every other test song and piece unchanged (stream kept) | M | Same |
| Listening pieces, compact minus stream (player and data) | 38 to 1,634 bytes larger on the 128K, 81 to 1,492 on the Pentagon: the stream form is kept for every piece | M, C | Same; C: each piece's compact size less its stream size |
| Compact fit time | 11 to 76 ms a Simple test song, 21 to 29 ms a listening piece (eight ways, each played through and compared), on the build PC in Node | M | Implementer, 26 November 2026 |
| Planner songs in the compact form | Simple test songs 7 of 7 fit on both machines; listening pieces 51 of 52 (08b's envelope restarts every frame); compact kept only for the two-block song played twice (.tap 3,351 to 3,081 bytes on the 128K, 3,349 to 3,141 on the Pentagon); elsewhere compact is 38 to 1,634 bytes larger, sounds being 58 to 73% of its data | M | Implementer, 26 November 2026 |
| Slower memory on the 128K | banks 1, 3, 5 and 7; 16,384 to 32,767 is bank 5 | P | Published 128K memory map |
| Trimmed players, measured (M5.9; the size study's C figure "compact 1,281 to 1,814, stream 301" above was before) | .tap compact player on the six PT3 songs: enchanted_woods 1,918 to 1,526, moonlight 1,536 to 1,485, proper_summer 1,918 to 1,793, summer 1,536 to 1,519, timeup 1,536 to 1,519, under_the_sun 1,536 to 1,245 bytes; .tap stream player on the five small test songs 373 to 239 to 284; game build of the compact form on all 11 test songs 963 to 1,794 (was 1,529 or 1,911) | M | `node scripts/measure-trimmed.js`, 25 November 2026, the 128K |
| Lite player after M5.9 (its five switches now leave their stubs out too) | program build 1,536 bytes (was 1,555), game build 1,529 (was 1,548) | M | sjasmplus 1.24.0 and the app's assembler, 25 November 2026 |
| Slowest frame, trimmed compact game build | 11 test songs: 5,450 to 10,187 T (7.69% to 14.37% of a 128K frame), was 7,623 to 10,322 T (10.75% to 14.56%); the time model states 5,864 to 10,354 T | M | Test core, 25 November 2026, `scripts/measure-trimmed.js` |
| Time model of a trimmed player | each switch's saving on each step fitted to 3,386,248 measured frames and scaled by 0.88: falls short of a frame by at most 82 T, over by at most 503 T (0.71%) | M | `node scripts/measure-trim-time.js`, 25 November 2026; the margin added on top stays 150 T |
| The app's assembler and the players' sources (loaded with the exporters) | z80asm.js 33,183, player-build.js 8,058, sources.js 43,851 bytes | M | File sizes, 25 November 2026 |
| Code each XAY 1.5 part adds to the whole player | sounds 32 up 38, ornaments 16 up 43, continue at 17, shifted copy 28, rows by rule 40, tracks numbered 35, header without offsets 36 bytes | M | `node scripts/measure-xay.js`, 25 November 2026, program build |
| XAY 1.5 data items on the test songs (player and data, after M5.9) | rows by rule alone: -200 to +47 bytes (pays on 10 of 11); shared endings alone: -157 to 0 (pays on the six PT3 songs); tracks numbered +38 to +82 and the header without offsets +30 (pay on none); no shifted copy found; as chosen: 0 to 279 smaller (enchanted_woods 245, moonlight 233, proper_summer 148, summer 279, timeup 93, under_the_sun 158) | M | `node scripts/measure-xay.js`, 25 November 2026, the 128K |
| Slowest frame with the chosen items | unchanged on 9 of 11 test songs; summer 9,662 to 9,677 T, under_the_sun 8,443 to 8,597 T (11.91% to 12.12%) | M | Test core, 25 November 2026 |
| XAY item times | #E9 274, #EA 295, #EB 166, #EC 193 T an item; shifted copy part 14 T a note and 42 a pattern; tracks numbered 330 T a pattern at most | C | From the Z80 timings of their code; game.js XAY_COST |
| Library sounds 15.3's fields could describe | at most 11 of 102 (volume shape a straight attack then steps of one, and no arpeggio, slide, buzz or glide); 30 with noise on chosen frames, 31 with vibrato in cents | M | Library read, 25 November 2026 (ADR-0018) |
| Packed .tap, measured (the size study's C figure 2,684 to 4,947 above was before, on the untrimmed player) | six PT3 songs, 128K: enchanted_woods 7,705 to 4,864, moonlight 4,160 to 2,671, proper_summer 6,979 to 4,196, summer 6,336 to 3,785, timeup 7,570 to 4,385, under_the_sun 4,541 to 3,212 bytes (29% to 41% smaller); the five short songs 0 to 22 smaller | M | `tests/players/packed-tap.test.js`, 25 November 2026, whole .tap files |
| Unpacker | 47 bytes; at most 256,336 T (3.6 frames of a 128K) once, before the music starts | M | Test core, every test song on both machines, 25 November 2026 |
| Register writes in a loop (15.6; the size study's A figure "about 130 bytes" was before) | 127 bytes smaller (compact game build 1,911 to 1,784); 210 T a frame slower | M, C | sjasmplus and the app's assembler, 26 November 2026; time from the Z80 timings, checked against measured frames |
| Test songs taking the register loop | all 11; slowest frame by the model 6,074 to 10,564 T, under 10,636 (15% of a 128K frame) | M | `node scripts/measure-placement.js`, 26 November 2026 |
| Working memory (was 768 bytes) | whole player 704; without channel volumes 670; without them and ornaments 554; with rows by rule 752 | M | Same script |
| Song address (15.10.2; the spec's A figure "about 10 bytes" was before) | compact game build +22 bytes, stream game build +16 bytes and +7 of working memory; about 36 T a pattern start | M, C | Same script; time from the Z80 timings |
| Song sets (15.9.3) | four short test songs 5,097 bytes with a player each, 2,335 as a set; moonlight and under_the_sun 8,545 apart, 7,766 as a set | M | `tests/players/sets.test.js`, 26 November 2026 |
| Scratch bytes lent to the game (15.9.4) | 10 bytes of the compact player's working memory | M | Source; random bytes over them between every Play call change no frame on four test songs |
| Scratch bytes lent to the game by the one complete player (mixed-player-spec 6.3) | 5 bytes (current state address 2, channel 1, control 1, count 1); the item address and period stay in registers | M | The one complete player's labels, 1 January 2027; earlier mixed builds lent 9 |
| The combination search (15.7) | 8 builds on each PT3 test song (32 before tracks numbered was tried only where it pays alone); every one keeps rows by rule, shared endings and the register loop; a .tap export takes 271 to 554 ms (587 to 1,238 ms with 32 builds) | M | Node 24 on the build PC, 26 November 2026 (the browser not measured) |
| .tap as chosen by the search (whole files) | enchanted_woods 4,863, moonlight 2,670, proper_summer 4,195, summer 3,784, timeup 4,384, under_the_sun 3,211 bytes | M | Same run |
| Sounds started at a line in the .xay file (#E2) | Tune, Bass and Chords 2,255 -> 2,010 bytes (18 notes); four parts, two blocks played twice 2,667 -> 2,655 (6 notes); the other 16 test songs unchanged; all 18 together 41,795 -> 41,538 | M | 26 November 2026, the exporter on the 7 Simple test songs, 6 PT3 songs and 5 fixtures; a sound is replaced only where its stored bytes exceed two bytes a note, and the rewrite is kept only where every frame plays the same and the file comes out smaller |
| The near copy in the packed form (15.5) | packed code blocks 49,706 -> 46,846 bytes, 5.8% smaller, on the 11 test songs on both machines; unpacker 47 -> 53 bytes | M | 26 November 2026, test core and the exporter's own packer, the same code blocks packed by the old and the new search. Whole .tap files on the 128K, the search's choice: enchanted_woods 4,558, moonlight 2,569, proper_summer 3,999, summer 3,585, timeup 4,120, under_the_sun 3,064 (these also carry the 12 bytes the key wait added to the program) |
| Lowest address a .tap may load at (15.10.4) | 24,064 (#5E00), for one CODE load and for two | C | 23,755 where BASIC programs start [P: Spectrum manual, system variables] + 30 or 35 the loader as written (one or two LOAD "" CODE) + 1 the variables' end mark after CLEAR [P: ROM CLEAR #1EB7] + 15 the edit line holding the LOAD that loaded it, with a 10-letter name [C: LOAD, quotes and name 12, ENTER, end mark] + 34 work space LOAD takes for two headers [P: ROM SAVE-ETC #0616 to #061F] + 21 for VAL "address" [C: 6 text + 3 calculator entries x 5] = 23,856 or 23,861, the end of the loader's memory; + 50 the room the ROM's CLEAR insists on [P: ROM CLEAR #1EC9, refuses RAMTOP at or below the work space end + 50] + 3 the GO SUB end mark and error address [P: ROM CLEAR #1EE2 to #1EE6] + 14 the players' deepest stack [M: 26 November 2026, test core] = 23,923 or 23,928; rounded up to the next 256-byte page. ROM figures read 26 November 2026 in the published ROM disassembly. The rounding leaves 136 bytes, which also covers TR-DOS's 112 bytes of variables on a Pentagon [P, recalled, not re-read]. Proved in the test core at 24,064 (loads and plays) and refused at 24,063; the test machine now refuses a CLEAR as the ROM does |
| One-block .tap: the code's place in the program (mixed-player-spec.md 10.2) | 5 bytes after PROG | C | line number 2 + line length 2 + REM 1 [C: spec 10.2 point 3]; the starting line reads it as VAL "PEEK 23635+256*PEEK 23636+5" |
| One-block .tap: work space of VAL "PEEK 23635+256*PEEK 23636+5" | 59 bytes | C | 19 characters (PEEK a token) + ENTER 20, + 4 hidden five-byte numbers with their marks 24 [A: that the ROM's check inserts them in VAL's copy, not read in the ROM], + 3 calculator entries x 5 15 at the deepest [C: PEEK a + 256 x PEEK b + 5] |
| One-block .tap: the margin the program may move by and the one block still be used | 256 bytes | A | the spec's suggestion, not a measurement; TR-DOS's 112 [C from P, spec 10.2 point 4] inside it, Interface 1 unknown. Set from the hand checks on real machines; the rule is conditional on it |
| One-block .tap: the lowest address its code may go to | 23,755 + 256 + the program + 1 + 15 + 34 (with the screen) + 59 + 50 + 3 + the stack (14, 18 with the song bar) | C | the floor above with the margin added, the program's own length, the larger VAL room and no LOAD "" CODE; at the usual #6000 this leaves room for a program of 385 bytes [C: 24,576 - 24,191], less than any mixed player (549 bytes at the least [M: 23 December 2026]), so the one block needs the player placed higher |
| One-block .tap against the two-block .tap | 9 bytes smaller; 6.9 s less loading (8.9 s in a .tzx) | M | tests/players/mixed-one-block.test.js, 24 December 2026, 50 songs on the 128K and the Pentagon at #8000; the seconds C from the ROM's pulse lengths (lead tones 8,063 and 3,223 pulses of 2,168 T, sync 667 and 735 T, 855 T a 0 pulse and 1,710 a 1 pulse, two pulses a bit, at 3,546,900 T a second [P: ROM tape constants, as the spec cites them]) and the .tzx writer's 1,000 ms pause a block. Before: about 10 bytes, less a few for BC [C: spec 10.2 point 8], and about 4.9 s [C: spec, one header's lead tone only] |
| Compact player after twelve savings with no format change (the register writes by OUTI among them) | slowest frame, game build: full 10,351 -> 9,630 T (14.60% -> 13.58% of a 128K frame, 13.43% of a Pentagon frame), lite 9,918 -> 9,196 T (13.99% -> 12.97%; 12.83%); program build: full 10,217 -> 9,624 T, lite 9,784 -> 9,190 T; bytes: game build 1,936 -> 1,902, lite 1,554 -> 1,520; program build 1,930 -> 1,900, lite 1,548 -> 1,518 | M, C | Test core (no contended memory, so the 128K and the Pentagon give the same T-states), every frame of all 11 test songs on both machines and the loop again, 3 December 2026; every frame's chip values the same as before. Shares C: T / 70,908 (128K), T / 71,680 (Pentagon) |
| Time model refitted to that player | the fit falls short of a measured frame by at most 97 T (full) and 117 T (lite); MARGIN kept at 150 | M | `node scripts/measure-game-time.js`, 3 December 2026 (was 65 and 67 T on 22 November 2026) |
| Register writes in a loop, after the writes by OUTI | 103 bytes smaller than unrolled (was 127 on 26 November 2026); still 210 T a frame slower | M, C | sjasmplus and the app's assembler, 3 December 2026; time from the Z80 timings |
| Speed pattern item's player code (#ED) | 74 bytes (was 75 on 2 December 2026) | M | `tests/players/speed-pattern.test.js`, 3 December 2026 |
| Tape files: .tzx (FMT-028) | .tzx = .tap + 10 + 3 a block [C, tape-files-spec.md 2.2] (the .csw rows, its sample rate 44,100 [A] and its zero tool name [A], went with the .csw, D0k, 7 December 2026) | C | Spec v1.1, 7 December 2026 |
| Tape hand-check pack, first starter tune, 128K | .tap 3,455, .tzx 3,477 bytes; about 36 s of tape (the .csw files left the pack with the .csw, 7 December 2026) | M | `node scripts/make-tape-check.js`, 7 December 2026 |
| Whether the .tzx loads on the Next (through its Pi Zero), the MiSTer's Next and Spectrum cores and the emulator | not yet known | - | D0k's hand check of the pack above |

**Settled by D0k on 13 November 2026:** the 128K is the reference machine (ENG-010), so "share of the Spectrum's memory" is a share of a 128K's 131,072 bytes (8 × 16,384, tag C). Section 9 records the basis it replaced.

### Players' time per frame (measured 11 December 2026)

Measured in the test-only Z80 core (`tests/vendor/z80.js`, loaded as `tests/helpers/z80-harness.js` does), T-states counted per instruction, no slowed-memory waits modelled; 24 shipped songs (the demo, the lesson's song, 13 examples, the 9 starters), each played once and its loop once more. Frames: 128K 70,908 T, Pentagon 71,680 T.

| Figure | Value | Tag | Source or working |
|---|---|---|---|
| Compact (XAY) player, trimmed .tap build, per Play call, 128K | 3,869 to 8,655 T (longest: the demo), mean 4,942 | M | Measuring job, 11 December 2026 |
| Same, Pentagon | 3,869 to 8,531 T, mean 4,987 | M | Same |
| Same, longest as a share of a frame | 12.2% (128K), 11.9% (Pentagon) | C | 8,655 / 70,908; 8,531 / 71,680 |
| Compact (XAY) player, trimmed game build | 3,879 to 8,661 T (128K, 12.2%), 3,879 to 8,537 T (Pentagon, 11.9%) | M, C | Same; shares as above |
| Compact (XAY) player, full prebuilt | 5,395 to 9,750 T (128K, 13.8%), 5,395 to 9,612 T (Pentagon, 13.4%) | M, C | Same |
| Stream player | 103 to 1,780 T (longest: Irish washerwoman), mean 644 (128K), 646 (Pentagon); 2.5% | M, C | Same; 1,780 / 70,908 |
| Songs whose Play takes the same time every frame | 0 of 24; each song has at least 11 different Play lengths, spread 2,495 to 3,660 T (compact) and 903 to 1,677 T (stream) within a song | M | Same |
| PT3 player time | not measured: the app has no PT3 player of its own (PT3 is data for other players) | - | Same |
| Waits from slowed memory when Play is called at the interrupt (128K) | 0: the slowest Play, 8,655 T, ends before the first held-up T-state, 14,361 | C | 8,655 < 14,361 [P, section 9 row of 26 November 2026] |

## 4. Sound and tuning

| Figure | Value | Tag | Source or working |
|---|---|---|---|
| Player rate | 50 a second | P | One call per frame interrupt |
| Notes in a table | 96 (8 octaves) | P | PT3 format, `specs/pt3-spec.md` |
| Sound line sizes | 1, 2 or 4 bytes | C | Our own format, `specs/compact-player-spec.md` 6 |
| Tuning warning | error over 15 cents | A | `08-sound-optimisation.md`. No source given; common musical rule of thumb. Tune by ear when the engine exists |
| Tuning search | −50 to +50 cents in 5-cent steps | A | `08-sound-optimisation.md`. Chosen for convenience |
| Lowest usable tone period | 16 | A | `08-sound-optimisation.md` ("poor resolution" below it). To check by listening |
| Sample analysis window | 20 ms | C | One frame at 50 a second = 1/50 s |
| Live against offline render match | correlation over 0.999 across 2 s | A | `11-testing-strategy.md`. Adjust once real output exists |
| Engine speed in tests | faster than 10× real time, 9 channels, 44.1 kHz | A | `11-testing-strategy.md`. The 44.1 kHz is a test setting only; live sound uses whatever rate the browser gives (96,000 measured on the build PC) |
| Allocator random test cases | 500 | A | `11-testing-strategy.md` |
| How close weights | loudness over time 0.4, pitch over time 0.4, tone colour 0.2 | A | Copy a sound, 29 November 2026. Before and after scores measured on the engine test set [M] |
| Copied drum kinds | hiss pitch 4 or under is a hat or cymbal; hi-hat up to 6 frames, open hi-hat up to 18, crash above | A (pitch split C from the Rock kit) | Copy a sound, 29 November 2026 |
| Loudness balance | one loudness step per 3 dB, none within 1.5 dB, never below level 4 | A | M6.2, 29 November 2026. One pass on the test song: spread 23.3 to 3.6 dB [M] |
| Toned kit drum copies | held to 80% close (no-pitch drums 90%) | A | Copy a sound, 29 November 2026; Rock kick copies at 84% [M] |
| Copy a whole song aim | 90% of Tune and Bass notes, 2 of 3 held chord notes | A | M4.28, 29 November 2026; first build: Tune 81 to 88%, Bass 88%, hits 97 to 100%, chords 0 of 12 [M] |
| Quiet part warning | 10 dB under the others | A | Check my song; from 29 November 2026 measured as RMS over sounding frames (M6.2's measure) |
| Largest pitch move after a chip retune | 2.3 cents (128K and Atari ST), 1.7 cents (128K to Pentagon) | M | M6.4 test song, 29 November 2026 |
| Toned kit drums copied | held to 80% close, not the 90% of no-pitch drums | A | Copy a sound, 29 November 2026 (ruled to stand). The Rock kick stops at 84% [M] |
| Copy a whole song aim | 90% of the Tune's and the Bass's notes and of the hits; 2 of 3 notes of each held chord | A | M4.28. Measured 29 November 2026 on the generated bands [M]: Tune 15/16 (94%) with 2 extra at 120 bpm and at 100 bpm 3 semitones up, Bass 8/8 with none extra in both, hits 32/32 and 31/32; held chords 8 of 12, 2 of 3 in every chord, none extra. With held chords (ruled: hits at least 31 of 32; the Bass at 140 and 155 bpm at least 7 of 8 [A]): hits 32/32 and 31/32 with none extra, was 19/32 and 27/32; at 140 and 155 bpm under the held chords and under C, Am, F and G, Bass 8/8 with none extra and hits 32/32, was Bass 7/8, 7/8, 6/8 and 4/8. Before: Tune 81% and 88%, Bass 88% with 15 and 8 extra, chords 0 of 12 |
| Copy a whole song: chord frames | 16,384 samples (0.372 s, bins 2.7 Hz apart) | A (bins C) | M4.28: C3 and C#3, 7.8 Hz apart, three bins apart [C: 44,100 / 16,384] |
| Copy a whole song: a note's own sound | fitted to its harmonics over 5% of its loudest, a quarter of the way up their spread; a chord note's first harmonic at least 0.3 of its loudest in the first four | A | M4.28 |
| Copy a whole song: chord notes | held 2 beats or more, through gaps of 0.3 s; played again under 0.15 of its loudest for 2 frames then a mark | A | M4.28 |
| Copy a whole song: a drum's sound in the Bass | a Bass note under 1.6 steps starting within a step after a hit | A | M4.28. A kick's tail read as a Bass note 0.5 to 1.5 steps long [M, the generated bands] |
| Copy a whole song: a kick's ring | 0.3 s after a kick (and a frame): a Bass note under the note after it, starting and ending in it, is the kick's sound | A | M4.28. The test kick sounds for 0.3 s. Read as a Bass note up to 265 ms, 2.7 steps, at 155 bpm with chords [M, 29 November 2026, the generated bands] |
| Copy a whole song: a hit's sound | how much each band (under 400 Hz, between, over 4 kHz) grows from the 46 ms before the hit to the 46 ms after | A | M4.28. With held chords, hi-hats 0.90 or more over 4 kHz and snares 0.83 or less; false marks grew 1,900 or less against 4,200 or more for true hits, the floor 5% of the loudest [M, 29 November 2026, the generated bands at 120 and 100 bpm] |
| Effects in a project | at most 256; at most 65,535 frames each | C | One byte picks an effect, as a song of a set; a two-byte length |
| Randomise's ranges | 4 to 39 frames, C3 to D#6, slides up to 3 octaves, half tone only, a quarter hiss only, a quarter both, volume 10 to 15 falling to 0 to 3 | A | SND-006 engine, 29 November 2026; to be set by ear with the designer's board |
| Mutate's amount | 0.1 of each setting's range; the length by up to twice that of itself; frames only: pitch up to the amount in octaves, volume up to 1 level | A | SND-006 engine |
| MusicXML dynamics | a note's `dynamics` is a percentage of MIDI velocity 90 | P | MusicXML 4.0, the `dynamics` attribute (read 29 November 2026) |
| MusicXML export: a drum hit's level | soft written as velocity 40 (dynamics 44.44), strong as 120 (133.33), normal as none (90) | A | M4.10. Read back through MIDI import's bands (under 56 soft, 112 and up strong) [A, M4.27], so each level goes round unchanged [M, 29 November 2026, `musicxml.test.js`] |
| MusicXML export: tempo | quarter notes a minute to two decimal places: 50.02 x 60 / (frames a step x steps a quarter) | C | 6 frames a step at 4 steps a quarter on the 128K: 125.05 [C: 50.021 x 60 / 24]. Two places keep the speed exact on the way back: read as 50.021 x 60 / (125.05 x 4) = 6.0001, rounded to 6 [C] |
| MusicXML import: a drum by where it is written | F4 and E4 and D4 kick, C5 snare, G5 hat, A5 crash, F5 ride, E5 high tom, D5 low-mid tom, A4 and B4 low tom | A | M4.10, for a drum note whose instrument gives no General MIDI key; common drum-set writing, not a standard |
| MusicXML: General MIDI keys of the kit's drums | kick 36, rim 37, snare 38, clap 39, noise snare 40, low tom 45, hat 42, open hat 46, zap tom 47, crash 49, high tom 50, ride 51, metal 53, riser 55 | P | General MIDI level 1 percussion key map; for the four drums General MIDI has nothing like, the nearest kind is A. Our own files name the drum itself, so all fourteen go round |
| MusicXML import: a pickup | a first measure shorter than its bar (marked or not) gets rests before it to fill the bar | A | M4.10, ruled 29 November 2026. A first measure that is short only because a file leaves out its rests would be read as a pickup too |
| Notation: the clef split | a staff other than the Tune is in the bass clef when its notes sound below middle C (MIDI 60) for more than half the time they sound | P | Middle C: scientific pitch notation, the note between the treble and bass staves. More than half [A]. M4.9 |
| Notation: the shortest note value | a 32nd; a triplet grid (3, 6 or 12 steps a beat) is written in tuplets of the beat's steps in the time of two thirds of them (3 in 2, 6 in 4, 12 in 8); any other grid (5 steps a beat) is refused | A | M4.9; the spec's list of values (docs/15 section 3) ends at the 32nd. Tuplets ruled 29 November 2026. Before: a triplet grid was refused too |
| Notation: beat groups | the time signature's unit; two eighths in x/8 not divisible by 3; three eighths in 6/8, 9/8, 12/8 | P | Common engraving practice for simple and compound time. Two eighths in 5/8 and 7/8 [A]. M4.9 |
| Notation: drum lines | kick F4, snare C5, hi-hat G5 x; clap D5 x, crash A5 x, open hat G5 circle-x, ride F5 x, high tom E5, low tom A4, rim C5 x, noise snare C5, zap tom D5, riser B5 x, metal F5 diamond | A | M4.9. The first three as the notation spec gives; the rest as the MusicXML export writes them |
| Tab: frets on a neck | 24 | P | A common 24-fret neck; `maxFret` raises it. M4.9 |
| Notation: scores of the songs we ship | 14 songs, 5,585 notes placed, every measure full | M | 29 November 2026, `tests/unit/notation/score.test.js` |
| Notation drawing library, the build used | `vexflow-bravura.js` of VexFlow 5.11.0: 1,019,145 bytes (478,978 compressed with gzip -9), the Bravura font 247,200 bytes and Academico 22,704 + 23,496 bytes of WOFF2 inside | M | 29 November 2026, from the npm package (published 24 November 2026); checksum in `vendor/vexflow/README.md` and held by `tests/licence/vexflow.test.js`. The other classic builds: `vexflow.js` 1,419,362 (781,688), `vexflow-core.js` 627,604 (182,156), the latter with no font, so it cannot draw from a folder |
| Notation group, first use | 73 to 159 ms to load and run (the library included) | M | 29 November 2026, `tests/e2e/load.spec.js`, every desktop browser project, from a folder and from a web address, on the development machine. Under the 0.3 s first-use planning figure [A] |
| Score layout | staff names at least 64 px, 7.5 px a letter; a drag past 4 px is a drag; a Split pane's score shrunk to no less than 0.3; staff names 64 px; staves 92 px apart; 40 px between lines of the score, 36 px over the first; a line's first measure 90 px wider for clef, key and time; a measure at least 300 px; redrawn when the width changes by 24 px or more | A | M4.9, `src/notation/render.js`, `src/ui/notation-view.js`. 92 and 300 read from board desktop-15 (two measures to a line at its 760 px) |
| Tab: capo | at most the 12th fret | A | M4.18, `src/notation/tab.js`. A capo is seldom put higher |
| Tab: strings in a custom tuning | 1 to 8 | A | M4.18. Room for an 8-string guitar |
| Tab: two digits make one fret | when the second is typed within 800 ms of the first, on the same string and place | A | M4.18, `src/ui/tab-view.js`. A quick second key press |
| Tab: fretboard on tablets | frets 0 to 12, markers at 3, 5, 7, 9 and 12 | P | Board tablet-05-tab-fretboard; the usual fret markers |
| Tab layout | 13 px between strings; 2 line spaces kept over a tab staff and 4 under it for the stems and beams; a tab staff 92 px under its notes; 14 px for the string names; 22 px at a line's start for the T, A, B letters (9 px); an 18 px header line over each staff and a 44 px left margin in Tab | A | M4.18 and M4.19, `src/notation/render.js`. 13 px is the drawing library's tab staff [P]; the rest read from board desktop-16-tab by eye |
| Tab chords: notes in a chord | 2 to 8, no two a semitone apart, within 48 semitones | A | M4.19, `src/notation/tab-chords.js`. 8: the most strings a tab has; 48: a 24-fret guitar from E2 to E6; a semitone step is read as a slide, not a chord |
| Tab chords: chord shapes in a song | 15 less the ornaments that are not chords | C | 16 PT3 ornaments [P: `specs/pt3-spec.md`, `src/core/song.js` limits] - the empty one = 15 |
| Tab chords: strum speed | 2 frames a note unless the part sets it, 1 to 8 | A | Ruling of 30 November 2026: a setting of the tab part, kept in `song.tab`; the default is a guess, the range the ruling's. Was tagged P from `design/tab-song-building.md` section 3, "Clean guitar (two frames)", until it was found the library's Clean guitar has no strum of its own; not yet heard |
| Tab slides: time to reach the note | 1 row at the song's speed, one glide step a frame | A | M4.20, `src/notation/tab-entry.js`. A quick slide, under a beat at 4 rows a beat; not yet heard |
| Text tab: a line of tab | at least 4 dashes; a group of 4 to 8 lines | A | M4.21, `src/notation/text-tab.js`. Prose seldom has four dashes; 4 to 8 strings as tab.js allows |
| Text tab: the columns-a-beat guess | the most common bar length over 4 beats; 2 with no bar lines | A | M4.21. Most text tab is in 4/4; two columns a beat with none [A] |
| Text tab: columns a beat asked | 1 to 16 | A | M4.21, `src/ui/tab-view.js`. 16: a 64th note as one column at 4 rows a beat |
| Write in guitar tab: key and kit | E minor, the rock kit, no beat | A | M4.20, `src/ui/start-model.js` buildTabSong; the Rock band starter's key and kit. Tempo 120 is the design's (`design/tab-song-building.md` 5 [P]); at 50.02 frames a second it plays at speed 6, 125 a minute [C: 50.02 x 60 / (6 x 4) = 125.05] |
| Tab chords: power chord | root and fifth, 1 frame each | P | The Band set's Power chord sound, arp 0 7 at speed 1 (`src/presets/sound-library.js`) |
| Tab chords: choosing frets | a fret of stretch weighs as 4 frets of moving the hand; a note left out as 1000 | A | M4.19, `src/notation/tab.js`. Chosen so open chords win at the nut and a chord follows the hand up the neck; not checked against a guitarist |
| Pro piano roll | a row 14 px wide, a semitone 8 px high | A | M4.8, `src/ui/pro-roll.js` |
| Effect room window | 15 frames (0.3 s) | A | VCH-011 planner side. 0.3 s [C: 15 / 50.02] |
| Effect room weights | Tune 3, Bass 2.5, block of cells 2, Drums 1.5, Chords 1, Echo 1; kept until another channel loses 0.5 less | A | VCH-011 planner side. Ruled 29 November 2026: spare the Bass before the Chords. Before: Tune 3, Bass 2, Drums 2, cells 2, Chords 1, Echo 1 [A] |
| Effect room, a doubled voice | its weight halved (0.5) | A | VCH-011 planner side. Ruled 29 November 2026: Thicken's layer, or the same note of the same part on another channel heard louder (as loud: the earlier channel keeps the part) |
| Effect room, a note's level | the level its note started at, held until it ends (the loudest since its start) | A | Ruled 29 November 2026: a fading tune is still the tune. The loudest since the start is this side's reading, so a swelling note counts at its top. Before: each frame's own level. Lullaby [M, 29 November 2026, `effect-room.test.js`]: B on 96% of frames, 3 runs, the Tune never taken; before, A on 77%, B 23%, 103 runs. Demo song unchanged: B throughout |
| Effect room data, demo song | 3,712 frames, 1 run (B throughout: Drums 35%, Chords 27%, the Tune's Thicken voice 21%, silent 17% of frames): 4 bytes as runs, 928 bytes at 2 bits a frame | M | 29 November 2026, `effect-room.test.js`, with the ruled weights and a buzz counted as heard with tone and hiss shut. The 13 examples: 4 to 20 bytes as runs, 240 to 1,248 at 2 bits a frame [M, with the held level and the doubled weight]; before those two rulings 4 to 208 bytes as runs [M]. Before (old weights, a buzz with tone and hiss shut counted silent): C, the Bass, throughout; examples 4 to 396 bytes as runs |

## 4a. Beeper drums, kept for v2 (measured 11 December 2026)

Beeper drums and voices are v2 (ENG-015, D0k, 11 December 2026). These figures are kept for that work. Song: the Game loop starter on the 128K, 1,280 frames (25.6 s), its AY drums taken off and the player rebuilt for it (1,254 bytes); a burst runs in the main loop straight after the interrupt's Play on each kick and snare row (64 hit frames). Burst kinds are our own: a click (square sweep, first half-wave about 86 T), a noise burst (a 16-bit shift register written to the beeper each pass) and a falling thump (square sweep, first half-wave about 198 T).

| Figure | Value | Tag | Source or working |
|---|---|---|---|
| Burst length, call to return, asked 1,000 / 2,000 / 4,000 T | click 960 / 2,055 / 3,897 T; noise 969 / 1,972 / 3,978 T; thump 948 / 1,994 / 4,283 T | M | Measuring job, test-only Z80 core, 11 December 2026 |
| Beeper writes a burst | click 8 / 13 / 19; noise 12 / 25 / 51; thump 4 / 6 / 9 | M | Same |
| Burst length in time | 0.27 to 1.21 ms | C | 948 / 3,546,900 s and 4,283 / 3,546,900 s |
| Busy on a hit frame (Play plus burst) | 7,764 to 12,667 T; worst 17.9% of a 128K frame | M, C | Same; 12,667 / 70,908 |
| Busy on a frame with no hit | 5,318 to 8,295 T | M | Same |
| A beeper loop beside a Play of varying length (3,869 to 8,655 T) | flat by 97 to 225 cents, changing frame to frame | C | 1200 x log2(1 / (1 - X / 70,908)) |
| First held-up T-state, 16K and 48K | 14,335 (14,336 on some pages) | P | World of Spectrum FAQ, 48K reference (v 1.21, 18 September 2005) and Sinclair wiki "Contended memory" (1 January 2018), read 11 December 2026 |
| Worst Play plus longest burst | 12,938 T | C | 8,655 + 4,283 |
| Room before the 48K's held-up time | 1,397 T: a burst started straight after Play at the interrupt ends before any model's held-up time | C | 14,335 - 12,938 |
| Beeper level against the AY at the output | unknown: one restoration article says the 128K +2's AY is "significantly quieter" than the beeper, with no ratio | A | Retrorepairsandrefurbs, 7 July 2021; to be measured on hardware in v2 |
| Equal peak level used in the measured WAVs | the beeper's full swing = one AY channel at volume 15 (0.2069 before the file gain); shared gain 2.94 | A | Measuring job; an assumption until measured on hardware |

## 5. Screen sizes and touch

| Figure | Value | Tag | Source or working |
|---|---|---|---|
| Smallest touch target | 44 × 44 px | P | Apple's interface guidelines and WCAG 2.5.5 use 44 px. Re-check the current wording before quoting |
| Layout widths | desktop 1280 and up, tablet 768 to 1279, phone under 768 | A | `14-responsive-ui.md`. Conventional breakpoints, not derived from the designs |
| Phone landscape height limit | about 500 px | A | See section 1 |
| Reference sizes | 1440×900, 1366×768, 1024×768, 768×1024, 390×844, 844×390, 360×800 | A | Common device sizes chosen for drawing and tests |
| Long-press | 500 ms | A | `14-responsive-ui.md`. Platform defaults vary; check on devices |
| Scopes on phones | 30 updates a second | A | `14-responsive-ui.md` |
| Tablet "Pro" button on boards | 43 px | M | Measured from the drawn board, 13 November 2026. Must be built at 44 |

## 6. Colour and contrast

| Figure | Value | Tag | Source or working |
|---|---|---|---|
| Text contrast needed | 4.5:1 (AA), 7:1 (AAA) | P | WCAG 2.1 |
| Control edge contrast needed | 3:1 | P | WCAG 2.1, non-text contrast |
| Board border #3A3F47 on dark | 1.7:1 | C | Worked out from the two colours with the WCAG formula (`design/tokens.md`) |
| Dark theme text, muted, dim | 12.5, 6.6, 4.8 | C | Same method, `design/tokens.md` |
| Light theme text, muted, dim | 13.3, 6.0, 4.7 | C | Same method, against the darkest surface. All pass 4.5 |
| Light theme lowest part-colour contrast | 4.2:1 | C | Same method. Passes the 3:1 needed for coloured blocks, but **falls short of 4.5 wherever a part colour is used as text** on those surfaces. To check when the light theme is drawn |
| Motion times | 80 ms, 160 ms | A | `design/tokens.md`. Chosen by feel; no board shows motion |
| Project panel width | 236 px | M | Read from the approved desktop boards |

## 7. Beginner experience and content

| Figure | Value | Tag | Source or working |
|---|---|---|---|
| Beats in the library | at least 24 | A | BGN-008 |
| Example songs | at least 4 | A | BGN-014: one per main style |
| Lesson steps | 8 in every Simple lesson (was 6 [A], section 9) | P | `src/presets/lessons.js`, read 11 December 2026: six shared steps, the lesson's skill, Play on a Spectrum [C: 6 + 1 + 1] |
| Simple lessons | 10 (21 until 10 December 2026) | C | 9 styles + Four-chord pop (D0k, 11 December 2026; `design/lessons.md` 10) |
| Style starters on the Start screen | 10, all shown at once | P | 9 styles + Empty (D0k, 11 December 2026; BGN-013) |
| Real instruments | 57 instruments, 29 drums | M | Count of the recipes written in `design/presets/real-instruments.md`. The recipes themselves are untuned |
| Beginner test | 5 people, 4 must finish, 15 minutes | A | See section 1 |
| Stall worth logging | 30 seconds | A | `design/simple-mode.md` 8 |

### More style starters (26 November 2026, `design/presets/more-styles.md`)

Trance, Baroque, Spooky, Fanfare and Funk are no longer starters (D0k, 11 December 2026); their rows below are kept for the sounds, kits and beats, which stay.

| Figure | Value | Tag | Provenance |
|---|---|---|---|
| Trance tempo range | 130 to 140 bpm | P | Mubert, Orphiq, BeatKitchen genre guides, read 26 Nov 2026 |
| Drum and bass tempo range | 160 to 180 bpm | P | Orphiq, BeatKitchen, Soundtrap, read 26 Nov 2026 |
| Lo-fi tempo range | 70 to 90 bpm | P | Mubert, BeatKitchen, read 26 Nov 2026 |
| Reggae tempo range | 60 to 90 bpm | P | Musical U, read 26 Nov 2026 |
| Metal tempo range | 100 to 160 bpm | P | Musical U, read 26 Nov 2026 |
| Funk starter range | 95 to 115 bpm | A | Sources split (about 100; 120 to 125); leaned to the first |
| Blues starter range | 60 to 110 bpm | A | Covers Tuts+ 60 to 90 and Audiotool's 100 centre |
| Italo disco, baroque, spooky, fanfare, ska, sci-fi ranges | see more-styles.md 1 | A | Not in the guides read; set by ear |
| Each starter's default tempo | see more-styles.md 1 | A | Chosen inside its range |
| All new sound and drum values | more-styles.md 2 | A | Starting points, tuned by ear before release |
| Beats in the library | 34 | C | 25 + 9 new |
| New sounds and drums | 9 sounds, 6 drums | C | Sci-fi 6 + 3 others; Sci-fi kit 4 + Lo-fi kit 2 |


### Write tools (Simple slice 7, 26 November 2026)

| Figure | Value | Tag | Provenance |
|---|---|---|---|
| Tap tempo: taps averaged | last 8 | A | Implementer's choice |
| Tap tempo: pause that starts again | 2 s | A | Implementer's choice (30 taps a minute [C: 60,000 / 2,000]) |
| Tempo slider range | 40 to 300 bpm | A | Implementer's choice |
| Metronome click | 1,500 Hz first beat, 1,000 Hz others, 40 ms | A | Implementer's choice |
| Recording delay allowance | none | A | Output delay not measured; D0k's ears decide |
| Start-up size | 915,241 bytes of 1,000,000 | M | Slice 7 review, 26 November 2026 |
| Start-up size | 980,761 bytes, then 902,555 after the Pro grid loads on first use | M | Unit runner, 29 November 2026. Pro grid drawn 34 to 53 ms after the first switch [M] |
| Time to ready | 123 to 197 ms | M | Playwright, five browsers, build PC (not the 2018 reference laptop), 29 November 2026 |

### Start and the first lesson (Simple slice 8, 26 November 2026)

| Figure | Value | Tag | Provenance |
|---|---|---|---|
| Starter tempos, keys and times for the eight older starters | Game loop 150, Demo tune 125, Rock band 120 (E minor), Little orchestra 108 (D), Folk 116 (G, 6/8), Lullaby 72 (C, 3/4), Synthwave 108, Darkwave 120 (E minor) | A | Implementer's choice from the example songs' heads; the twelve new starters use `more-styles.md` section 1 |
| Four starter blocks | four bars each, named Verse 1, Verse 2, Chorus, Ending | A | Implementer's choice (board desktop-23 shows "Verse 1") |
| Style sample length | two bars | A | Implementer's choice |
| Lesson steps | 6 (the board's "step 2 of 6"); the design table's seventh is the closing card. Now 8: see the first Lesson steps row of this section | A (then) | Reading of the board against `simple-mode.md` 6 |
| Lesson thresholds | 3 notes changed, 4 drum hits added | P | `simple-mode.md` 6 steps 2 and 4 ("three notes", "four boxes") |
| Demo tempos | 94, 107, 125, 150, 188 bpm at 8, 7, 6, 5, 4 frames a step | C | `songs.md` 2: 50.02 x 60 / (4 x frames), from the song's own rate |
| New sound, kit and beat values | the design's starting values; Cowbell, Gong, Spoons use a fixed pitch for the design's chord pattern | A | `more-styles.md`, `real-instruments.md` 4.2 and 4.3 |
| Start-up size, scripts and style sheets | 781,208 bytes (fonts not counted) | M | Summed from `index.html`, 26 November 2026 |
| Start group, loaded after the first screen | 124,855 bytes in twelve files | M | Summed from `App.files.onDemand.start`, 26 November 2026 |

### Hand checks (29 November 2026)

| Figure | Value | Tag | Provenance |
|---|---|---|---|
| Lowest .tap address that loads and plays | 24,064 | M | D0k, Spectaculator 128K, 29 November 2026: `lowest-address-24064.tap` loaded, played the tones test song, and a key returned to BASIC with "0 OK, 10:3" (was [C], worked out from BASIC's memory) |

## 8. Project counts

| Figure | Value | Tag | Source or working |
|---|---|---|---|
| Design boards | 70 | M | Counted in `design/canvas/` on 13 November 2026 |
| PT3 test songs | 6 | M | Files in `specs/test-songs/pt3/` |
| Files in the first commit | 252 | M | Counted by the implementer on 13 November 2026 |
| Test results after M0.2 | 24 test files: 7 pass, 3 skipped, 14 "not built yet". 62 tests pass, 0 fail, 14 skipped, 3 to do | M | Run by the implementer on 13 November 2026 |
| Commits pushed to the private repository | 9, all by D0k | M | Reported by the implementer on 13 November 2026 |
| Starting test results, old tooling | 20 test files: 15 failed, 2 passed, 3 skipped. 21 tests: 1 failed, 3 passed, 13 skipped, 4 to do | M | Run by the implementer on 13 November 2026. 14 of the 15 failing files fail by design (nothing is built yet); the other is a path fault in the name test, which is being replaced |
| Build tools present | Node v24.22.1, git 2.56.0 | M | Read by the implementer on 13 November 2026 |
| Test results after M0.1 | 23 test files: 6 pass, 3 skipped, 14 "not built yet" by design. 58 tests: 36 pass, 0 fail, 19 skipped, 3 to do | M | `node tests/run-all.js`, run by the implementer on 13 November 2026 |
| Development tools after M0.1 | Playwright 1.65, ESLint 10.14 | M | `npm view`, read by the implementer on 13 November 2026. Not needed to run the app or the unit tests |
| Start-up size, 11 December 2026 | 2,053,734 bytes, 102.7% of the 2,000,000 plan | M, C | Unit runner's budget note, merge job of 11 December 2026; 2,053,734 / 2,000,000 |
| Unit tests, merge job, 11 December 2026 | 350 files: 6,926 passed, 1 skipped, 0 failed (two whole runs) | M | `npm test`, merge job of 11 December 2026 |
| Browser tests, merge job, 11 December 2026 | day set, whole suite plus smoke, 4 workers: 5,972 passed, 124 failed, 4,341 skipped (38.1 minutes); the fixed specs plus smoke run again: 527 passed, 47 failed | M | Playwright, dot reporter, merge job of 11 December 2026 |
| Unit tests, browser-test fix job, 11 December 2026 | 352 files: 6,936 passed, 1 skipped, 0 failed | M | `npm test`, 11 December 2026 |
| Browser tests, browser-test fix job, 11 December 2026 | day set, 4 workers, @paced left out, the specs of the merge and fix jobs plus smoke (21 files): 1,599 passed, 13 failed; @paced on one worker: 21 passed; sound effects check 134 at 4 sizes x 3 repeats: 23 of 24 | M | Playwright, 11 December 2026 |
| Required PT3 capture modules | about a dozen | A | `specs/pt3-tests.md`: T0 + 8 note-table + 2 volume modules = 11 if the tracker can save old versions |

## 9. Figures that were wrong and have been corrected

| Date | Figure | Was | Now | How it was found |
|---|---|---|---|---|
| 11 Dec 2026 | Lesson steps (section 7, both rows) | 6 [A], read from the board's "step 2 of 6" | 8 in every Simple lesson [P, `src/presets/lessons.js`] | Read from the lessons code for the step-count correction. The Spectrum step (3 December 2026) and the lesson's own skill (8 December 2026) were added after the 6 was written |
| 26 Nov 2026 | First contended T-state on the 128K, used for the slowest-frame check | 14,592 (64 lines x 228) | 14,361 [P: World of Spectrum 128K reference, read 26 November 2026; the +2A/+3 also start at 14,361 with another pattern; the Pentagon has none] | The code and its test used the same wrong figure, so the test only agreed with itself; found by the independent check. No effect on today's songs (slowest compact frame 11,565 T [M]) |
| 13 Nov 2026 | Pentagon runs a song slower than a 128K by | "about 1%" (`specs/stream-player-spec.md` v1 to v1.2, section 8). Written from the frame lengths alone, forgetting the Pentagon's slower processor clock | about 2.4% | Working it out for this register: 3,500,000 / 71,680 against 3,546,900 / 70,908 |
| 13 Nov 2026 | Hosted Mac cost | "2,000 free minutes a month, a Mac counts ten times, a five-minute run uses about 50" (from third-party pages, quoted by the implementer before the run) | $12 of usage a month, a Mac $0.062 a minute (GitHub's own billing page) | The implementer read the primary source before starting the run, but after quoting the third-party figures |
| 14 Nov 2026 | PT3 export tuning | "Always name note table 1" (spec v1): an app-tuned song would play about 205 cents low in PT3 players | Name the nearest known table with the whole-semitone shift that sounds closest; leftover 5 to 18 cents while only table 1 is known | The implementer found the spec's export rule and round-trip rule contradicted each other, and calculated the gap |
| 13 Nov 2026 | Output gain | 0.667 (1 / 1.5, from the channel mix alone) | 0.376 | A test showed a peak of 1.014 of full scale: the chip's output filter overshoots on sharp edges |
| 13 Nov 2026 | Fallback queue length | 0.25 s (chosen only to make the proof page run) | 0.13 s in view, 2.13 s hidden | Worked out from published page-timing guidance and tested with forced hold-ups |
| 13 Nov 2026 | Safari and data addresses | "Safari refuses a data address for audio-thread code" (2020 report, taken as likely still true) | Works in WebKit 27.2 | Measured on a hosted Mac |
| 13 Nov 2026 | Basis for "share of memory" | 42,240 bytes (48K free memory) in the help text, 131,072 on the boards | 131,072 bytes everywhere | D0k: the 128K is the reference machine |
| 13 Nov 2026 | Stream player header | 16 bytes in every export | 5 bytes in exports | D0k's smallest-output rule (EXP-008) |
| 13 Nov 2026 | PT3 capture plan | about 55 modules | about a dozen | D0k questioned the need; plan cut to what cannot be found any other way |
| 15 Nov 2026 | Unwrapped size of the tones song as a YM5 file | 1,604 bytes | 1,603 bytes | The first figure counted the archive's closing byte as data. Found by the implementer, 15 November 2026 |
| 15 Nov 2026 | Most one side can receive after the centre-channel decision | "2 channels' worth" (stated without limit in a message to the implementer) | 2 at full width, rising to 3 at width 0 | The implementer checked the narrower widths; a single gain of 0.282 would have clipped there |
| 15 Nov 2026 | Browser tests after the stereo changes | 180 pass, 0 fail | 180 pass, 170 fail, 106 skipped | The implementer had read only the end of the output; found and corrected by the implementer |
| 24 Nov 2026 | Full compact player stack use | 12 bytes (in the .asm header) | 14 bytes | The stack test played only one song; found by the implementer while measuring the M5.8 builds |
