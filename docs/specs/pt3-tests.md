# PT3 black-box tests: module definitions

Version 2 · 12 November 2026 · spec writer · goes with `docs/specs/pt3-spec.md` section 11.

This file defines the PT3 test modules: what each contains and what is read from its capture.

**Status:** the modules are made from these definitions (roadmap M2.3).

**The lean plan:**

1. **Required captures, about a dozen small modules:** T0 (conversion check), T1 (note tables) and T2 (older volume table). These fill the only gaps in the spec that cannot be worked out any other way.
2. **Real songs (T6):** six songs are already in `docs/specs/test-songs/pt3/`. Import each, play it, and compare against a reference player's register log of the same file.
3. **T3, T4 and T5 are a menu, not a to-do list.** Make one of those modules only when a real song shows a difference that it would explain.

Making modules needs a tracker that saves PT3 files, and capturing needs a reference player that can save what it sends to the chip (a register log). Both are Windows programs and have to run on D0k's PC.

## How a capture is made

1. Build the module in a tracker that saves `.pt3` (Vortex Tracker II), exactly as defined below, and save it into `tests/golden/pt3/modules/`.
2. Open it in a reference player that can convert a module to a register log (`.psg`), and save the log into `tests/golden/pt3/captures/` with the same name.
3. The spec writer reads the log and writes the result into the spec. The implementer is given the module and the log, never the reference program's source.

A `.psg` log holds, for every frame, the chip registers that changed (`docs/04-file-formats.md`). Settings for every capture: AY chip, 1.7734 MHz, 50 Hz.

Before T1 is trusted, run **T0**: a module with one note, one plain sample and nothing else, to confirm that the reference player's conversion to a register log works for PT3 files and that frame 1 of the log is the first line of the module.

Naming: `t1-table0-new.pt3`, `t3-noise-accumulate.pt3`, and so on. Each module's title field carries its test name.

## Shared building blocks

- **Plain sample (sample 1):** one line, tone on, noise off, envelope off, volume 15, tone offset 0, looping on itself.
- **Empty ornament (ornament 0).**
- Speed 3 unless stated, so each line is 3 frames and a capture is short.
- Only channel A is used unless stated. Channels B and C hold empty patterns.

## T1: note tables (required)

Purpose: read all 96 tone periods of each table.

| Modules | Content |
|---|---|
| 8 modules: table number 0, 1, 2, 3, each saved once with an older format version (3.3 or earlier) and once with a newer one (3.4 or later) | Two patterns of 48 lines. Line *n* plays note *n* (C-1 upwards, one semitone per line) with the plain sample. |

Read: the tone period for channel A on the first frame of each line. Result: eight lists of 96 numbers for spec section 8. Check: table 1 must match the values already in the spec, and must be identical in the older and newer files.

If the tracker cannot save older format versions, the older set is captured from existing freely licensed older modules instead, and the spec notes how many of the 96 notes were confirmed.

## T2: volume tables (required)

Purpose: read the 16 × 16 volume table for both version sets.

| Modules | Content |
|---|---|
| 2 modules (older, newer) | Sample 2: 16 lines, tone on, volumes 0, 1, 2 … 15, no loop back (loops on its last line). One pattern of 15 lines, speed 16: line *v* plays C-4 with sample 2 at channel volume *v* (1 to 15). |

Read: channel A's volume register on each of the 16 frames of each line. Result: 15 rows of 16 values per version set (row 0 is all zero).

## T3: sample line bits (only if a difference shows up)

Purpose: confirm spec section 3. One module per row; each uses a 4-line looping sample that differs from the plain sample only as stated, played as one long C-4 for 32 frames.

| Module | Sample difference | Expect to read |
|---|---|---|
| `t3-tone-mask` | Lines 2–3 have tone off | Mixer bit for tone A changes on those frames |
| `t3-noise-mask` | Lines 2–3 have noise on | Mixer bit for noise A changes; noise period register is written |
| `t3-env-mask` | Envelope switched on for the note (shape 8, period 100); lines 2–3 have the envelope masked | Volume register bit 4 set on lines 0–1 only |
| `t3-tone-offset` | Line 1 tone offset +10, line 2 −10 | Tone period moves by exactly those amounts and returns |
| `t3-tone-accumulate` | Every line: tone offset +1 with "accumulate" set | Tone period rises by 1 each frame without limit |
| `t3-volume-slide-up` | Volume 0 on all lines; every line slides volume up | Volume register climbs 1 per frame to 15 and stays |
| `t3-volume-slide-down` | Volume 15; every line slides down | Volume falls to 0 and stays |
| `t3-noise-offset` | Noise on; lines carry offsets 0, +1, +2, +3; base noise 10 | Noise period register reads 10, 11, 12, 13, repeating |
| `t3-noise-accumulate` | Noise on; every line offset +1 with "accumulate" set | Noise period climbs by 1 per frame and wraps within 0–31 |
| `t3-env-offset` | Noise off, envelope on (period 100); lines carry offsets 0, +1, +2, +3 | Envelope period reads 100, 101, 102, 103, repeating |
| `t3-env-accumulate` | As above, every line +1 with "accumulate" set | Envelope period climbs by 1 per frame |
| `t3-negative-offset` | Noise on, base 10, every line offset −16 | Shows how the 5-bit number is signed and how the result wraps |
| `t3-loop` | 6 lines with volumes 15, 12, 9, 6, 3, 1; loop line 4 | After the first pass, volume alternates 3, 1 |

## T4: effects (only if a difference shows up)

Purpose: confirm spec section 6. Each module is one pattern of 16 lines at speed 6: C-4 on line 0, the effect on line 4 (with a new note E-4 where the effect needs one), nothing else.

| Module | Effect on line 4 | Expect to read |
|---|---|---|
| `t4-slide-1` | Tracker effect 1, delay 1, amount 5 | Direction of the tone period change (settles the sign question), 5 per frame |
| `t4-slide-2` | Tracker effect 2, delay 1, amount 5 | The opposite direction |
| `t4-slide-delay3` | Effect 1, delay 3, amount 5 | A step every 3rd frame |
| `t4-slide-delay0-v6`, `-v7` | Effect 1, delay 0, saved as version 6 and as version 7 | Whether the slide runs (the version rule) |
| `t4-porta-up` | E-4 with tracker effect 3, delay 1, step 4 | Tone period moves from C-4's value to E-4's in steps of 4, then stops exactly on E-4 |
| `t4-porta-down` | A-3 with effect 3 | The same, downwards |
| `t4-porta-chain-v5`, `-v6` | Effect 3 on line 4 and again on line 6 before the first has finished, saved as versions 5 and 6 | Whether the second glide starts from where the first had reached |
| `t4-sample-pos` | E-4 with tracker effect 4, value 3, using the `t3-loop` sample | The note starts at sample line 3 |
| `t4-ornament-pos` | E-4 with effect 5, value 2, ornament 1 = 0, 4, 7, 12 | The note starts on ornament step 2 |
| `t4-onoff` | Tracker effect 6, on 3, off 2 | Volume alternates 3 frames on, 2 frames off; which comes first |
| `t4-env-slide-9`, `-A` | Envelope on (shape 8, period 200) with tracker effect 9, then A: delay 1, amount 3 | Direction and size of the envelope period change |
| `t4-speed` | Tracker effect B, value 2 | From which line the new speed applies |
| `t4-two-effects` | If the tracker allows it: two effects on one line | The order they take effect; otherwise record that it cannot be made |

## T5: timing and structure (only if a difference shows up)

| Module | Content | Expect to read |
|---|---|---|
| `t5-spacing` | Notes on lines 0, 1, 2, 5, 9, 15 of a 16-line pattern | Exact frames of each note start (line spacing) |
| `t5-note-off` | C-4, then a note-off on line 4, then nothing | Volume and mixer after note-off |
| `t5-pattern-end` | Two patterns of 4 lines with different notes, positions 0, 1, 0 | The frame each pattern starts |
| `t5-loop` | Three positions, loop position 1 | Where playback continues after the last position (needs a capture longer than one pass) |
| `t5-noise-reset` | Pattern 0 sets base noise 20 and plays a noise sample; pattern 1 plays the same sample without setting noise | Whether base noise goes back to 0 at the pattern change |
| `t5-env-restart` | Envelope note on line 0; plain notes on lines 4 and 8; envelope note again on line 12 | On which frames the envelope shape register is written |
| `t5-three-channels` | Noise samples on A, B and C at once with different noise offsets | Which channel's offset reaches the noise register |
| `t5-first-frame` | One note on line 0 | That the first register frame already holds the note |

## T6: real songs (required)

Six songs by Shiru (shiru8bit), CC-BY 3.0, are in `docs/specs/test-songs/pt3/` with sources, licence and checksums in `SOURCES.md` there. Three were saved by ProTracker 3.5 with note table 1 and three by Vortex Tracker II with note table 2.

For each: capture the full length with the reference player, then compare the implementer's register stream with the capture frame by frame. The first frame that differs points to the spec section to check, and if needed to one module from T3 to T5.

The table-2 songs also give a head start on T1: every note they play is a confirmed table-2 value once captured.

D0k's own PT3 songs can be added to the same folder at any time; they need no licence entry beyond "D0k, own work".

## What is needed to run these

- Vortex Tracker II and the reference player installed on D0k's PC (both free Windows programs; versions and download pages to be checked at the time).
- About a dozen small modules entered by hand in the tracker for T0 to T2 (fewer if the tracker cannot save older versions), plus six captures of the real songs.
- A folder for the modules and captures, owned by the tests (`tests/golden/pt3/`), which the implementer creates. The implementer copies the six songs there from `docs/specs/test-songs/pt3/` and lists them in `THIRD_PARTY_NOTICES.md`.
