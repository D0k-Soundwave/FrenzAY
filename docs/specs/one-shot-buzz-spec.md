# The buzz that plays once, level only, and the other ways a song sound holds

Version 1, 13 December 2026, requirements SND-032, SND-033, EXP-008, EXP-011, boards DrawToneMore, DrawToneOnce,
DrawToneMoreYM, DrawWaveRestart, DrawWaveRestartShape, DrawWaveClick, DrawWaveBuzzFree, DrawWaveDrum.

Our own design. It rests on the chip's published data sheets and on published measurements of the chip, named
where used; no player's or tracker's code or text was read. Figures are tagged [M] measured, [P] published,
[C] computed (working shown), [A] assumed.

## 0. Summary

| Way | What a song sound gains | Spectrum player code | Song data |
|---|---|---|---|
| 1. The buzz that plays once (one-shot shapes) | Every one-shot shape, with its length in seconds (Pro: also the chip period); a per-sound switch for a note that loses the buzz | 0 bytes [M] | 0 extra bytes for the same frames [M] |
| 2. Level only | A sound field that asks for it, frame by frame | 0 bytes; compact: 73 T more in its slowest frame [M] | as a square with the same levels [M] |
| 3. Buzz at a free ratio | A marker: a free-ratio sound is not held to the buzz tuning limit | 0 | 0 |
| 4. The buzz started again partway, with or without a new shape | A list of restart frames, each with an optional shape, kept where drawn | compact: 79 bytes and 93 T more in its slowest frame when a restart falls inside a row; otherwise 0 [M] | compact: 3 bytes a restart on a row's first frame, 10 inside a row; stream: 1.5 [M, one example] |
| 5. Tone switched step by step under the buzz | Tone off on chosen buzz frames | 0 bytes; compact: 73 T more in its slowest frame [M] | 21 bytes for 8 notes in the example [M] |
| 6. Copy a sound | The sound matcher may choose a one-shot buzz | 0 | 0 |

A song that uses none of this is byte for byte the same in every export and in its project file (section 8). The
player costs above are paid only by a song that uses the way.
Nothing here changes the XAY format, the compact or stream player, or the version of any export.

## 1. Where the change lives

| Layer | Change |
|---|---|
| Song model (`soundErrors`; `docs/02-architecture.md`, "A sound, as the planner plays it") | Every shape code 0 to 15; new optional fields `buzz.restarts`, `buzz.toneOff`, `buzz.free`, `buzz.strikeAgain`, `levelOnly` |
| Planner | Writes what the fields ask (sections 2.4, 2.5, 3.3, 4.3, 5.3, 6.3) |
| Compact exporter (fitter) | Nothing new: it starts a row on any frame where the shape is written, and a sound line holds tone, hiss and buzz bits per frame [M] |
| Compact, stream and game players | Nothing |
| XAY format | Nothing (stays 1.10) |
| Project file | Layout 11, written only by a song that holds one of the new things (8.2) |
| Sound file (My sounds) | Version 2, written only when a sound in it holds one of the new things; it says what its numbers were written for (8.3) |
| PT3, PSG, YM, VGM, WAV, stems, MIDI, MusicXML, tab | Nothing (8.4) |
| Check my song | Reads the buzz's real level (2.7); may offer to move a restart onto a row start (5.5) |
| Sound matcher (Copy a sound, sound import, How close) | May choose a one-shot buzz (section 7); built last |

## 2. The buzz that plays once

### 2.1 What the user meets

On Draw a wave's "More" page (DrawToneMore, DrawToneOnce, DrawWaveRestart; DrawToneMoreYM on a YM song) the user
picks one of four cards: **Falls once**, **Rises once, then silent**, **Rises once, then holds**, **Falls once,
then loud**, and sets **Takes**, how long the one fall or rise lasts. Each note of the part starts it again: a
pluck, a drum's decay, a swell into a held note. It plays the same in the app, in WAV and on the Spectrum. Where
another part has the chip's one buzz at that moment, the note plays the sound's Lite version (its tone with a
falling level), as every buzz sound does.

### 2.2 The four shapes and the codes written

The chip has ten shape codes that make four one-shot shapes (`docs/03-hardware-reference.md`, envelope shapes). A
song sound takes every code; the planner writes one code for each shape:

| Card | Chip codes | Code the planner writes | Why |
|---|---|---|---|
| Falls once | 0, 1, 2, 3, 9 | 9 | The compact form's envelope step writes 0 to 3 as 9; any of 0 to 3 written as stored fails the exact compact fit and sends the export to the stream form [M] |
| Rises once, then silent | 4, 5, 6, 7, 15 | 4 | The same step writes 4 to 7 as 4, and the envelope item holds codes 1 to 14 only; any of 5 to 7 or 15 written as stored sends the export to the stream form [M] |
| Falls once, then loud | 11 | 11 | |
| Rises once, then holds | 13 | 13 | |

The codes in each group make the same sound on the chip [P: the GI AY-3-8910 and Yamaha YM2149 data sheets], so
the planner writes each code's twin that sounds the same, and the song stays in the smallest form. The cards store
9, 4, 11 and 13. A code from another source (a sound kept from an instrument, a sound file) is kept as stored: the
sound keeps the code it was given and reads back as saved; only the register write is mapped.

### 2.3 The length: seconds, and the chip period in Pro

`buzz.shape` takes 0 to 15. A one-shot shape (any code but 8, 10, 12, 14) has its length in `buzz.seconds`: the time
one ramp takes. The buzz period written is `round(clock x seconds / 256)` on the song's machine [P: one ramp is
256 x period / clock seconds, `docs/03-hardware-reference.md`].

- **Simple and Pro** set the length in seconds. The app shows the nearest length the chip can play,
  `round(clock x seconds / 256) x 256 / clock`, not the number typed.
- **Pro** can also type the chip buzz period directly, 1 to 65,535 [P: R11 and R12 hold 16 bits]. A typed period
  is stored as seconds, `period x 256 / clock` on the song's machine, so the two always stay in step: the period
  shown is the period written, and the seconds shown are its length. There is one stored value, `seconds`.
- **Example:** Takes 0.30 s is period 2078 on the 128K [C: 0.30 x 1,773,400 / 256 = 2078.2] and 2051 on the
  Pentagon [C: 0.30 x 1,750,000 / 256 = 2050.8], so the fall lasts the same time on both machines; the 128K's
  nearest length is 0.29997 s [C: 2078 x 256 / 1,773,400 = 0.299971]. One period step is about 0.000144 s on the 128K
  [C: 256 / 1,773,400].
- **Limits on the song's machine:** the longest length is 65,535 periods: 9.460 s on the 128K
  [C: 65,535 x 256 / 1,773,400 = 9.4603] and 9.587 s on the Pentagon [C: 65,535 x 256 / 1,750,000 = 9.5868]; the
  shortest is one period. `soundErrors` refuses `seconds` at or below 0. A length beyond the longest on the song's
  machine (possible only for a sound longer than 9.460 s carried from the Pentagon to the 128K) plays at period
  65,535, and Check my song names the sound.

Checks `soundErrors` adds for a one-shot shape: `seconds` is required; `ratio`, `detune`, `sweep`, `drift`, `gate`,
`gateSweep`, `atNote` and `endLow` are refused (each is about a repeating pitch or a cycle's end). The Lite version
stays required, as for every buzz.

**Code 13** is held to none of these checks, so songs saved before still open (2.6): a code 13 sound without
`seconds` is allowed and keeps its ratio and its other fields, and its buzz follows the note as before; with
`seconds`, its length is set in seconds as for every one-shot.

### 2.4 How the planner plays it

1. **Start:** at the note's first buzz frame (frame `from`, 0 by default) the shape is written.
2. **Level:** the channel plays the buzz (R8 = `10`) on every buzz frame: the volume line is not heard under the
   buzz, and the part's loudness does not scale it (the chip cannot scale the envelope). The Lite version carries
   the loudness for a note that loses the buzz.
3. **Losing the buzz:** section 2.5.
4. **The tuning limit** does not apply: a buzz set in seconds has no note to follow.
5. **The end:** when the note ends the buzz frames end; a "Falls once, then loud" or "Rises once, then holds" note
   that outlasts its ramp holds the top (level 15) until the note ends.

### 2.5 A note that loses the buzz: the "struck again" switch

Another part may take the chip's one buzz partway through a one-shot note, and give it back before the note ends.
Each sound has a switch, `buzz.strikeAgain`:

| Switch | What the note does from the frame it loses the buzz |
|---|---|
| **Off** (the default) | It carries on in its Lite version to the note's end. It is never struck twice: the buzz is not started again for it, and its restart markers (section 5) after that frame are not played |
| **On** | It plays its Lite version while the buzz is elsewhere, and is struck again when the buzz comes back: the shape is written on that frame and the ramp starts from its first step |

The switch is read only for a note whose shape in force is a one-shot shape. A note whose shape in force is a
repeating shape (8, 10, 12, 14) is started again when the buzz comes back, as every repeating buzz is.

**What absent means.** Absent is Off, except on a sound whose shape is 13, where absent is On: that is what a
code 13 sound has always done, so every saved song keeps its frames. The cards and the switch write the field
explicitly on every code 13 sound they make or change. A sound that does not use the switch holds no field and
costs nothing in the song.

The switch's words and its place on the boards are the design side's (`placeholder.draw.strikeAgain` until then).

### 2.6 Songs saved before

Every saved song holds only shapes 8, 10, 12, 13 or 14 (the check refused the others), so it loads and plays the same
frames: the planner writes those codes as before, a code 13 sound without `seconds` is allowed and follows the note as
before (2.3), and a code 13 sound without the switch is struck again as before (2.5).

### 2.7 Check my song: the buzz's real level

`levelOf` (`src/optimise/check.js`) counts every buzz frame as level 15. For a one-shot that has fallen to 0 that
overstates the level, so the too-loud and quiet-part rules can be wrong for it. Rule: for a one-shot, a frame after
its ramp counts at the level the shape holds (0 or 15), and a frame inside it at the mean the ramp passes through in
that frame, from the envelope model `src/optimise/balance.js` uses. Repeating shapes are counted as before.

### 2.8 Cost on each Spectrum player

| Player | Code bytes | T-states |
|---|---|---|
| Compact (every build) | 0: the envelope item `#D1` to `#DE` holds 1 to 14 [P: compact player spec 5.2; M] | 0 more in the slowest frame: a frame that writes the shape already exists at every buzz note's start [M, the Z80 core, 128K and Pentagon alike]. A frame that writes the shape takes 35 T more than one that does not [C: write path 53 T against skip path 18 T, from the player's instruction times] |
| Stream (and its game build) | 0 | 46 T more on a frame that writes R13 [C: 90 T against 44 T, from the player's instruction times] |

Song data: the same frames take the same bytes whichever one-shot code is written: 100 bytes for 8 notes, codes 1 to
14 alike [M, 12 December 2026, the app's exporter].

### 2.9 Tests

1. `soundErrors` takes each code 0 to 15 with `seconds`; refuses a one-shot other than 13 without `seconds`, with
   `seconds` at or below 0, and with `ratio`, `detune`, `sweep`, `drift`, `gate`, `atNote` or `endLow`; takes a code
   13 sound without `seconds` and with its ratio.
2. For each card's code, at three notes, on the 128K and the Pentagon: R13 written on the note's first frame only;
   0 to 3 written as 9, 4 to 7 and 15 as 4; R11-R12 = `round(clock x seconds / 256)`; R8 = `10` on every buzz frame.
3. A period typed in Pro (2078 on the 128K) is stored as seconds and gives back exactly 2078 when written; the
   seconds shown equal 2078 x 256 / 1,773,400; the same sound on the Pentagon writes 2051.
4. A length past the longest on the song's machine writes 65,535 and Check my song names the sound.
5. The compact form is chosen and its player model plays every register of every frame the planner made, for each
   code; the Z80 compact player in the test emulator gives the same frames.
6. The stream form, PSG, YM and VGM give back the same frames; WAV from those frames equals live playback's render.
7. **Switch off:** a one-shot that loses the buzz to the Bass on frame 5 of a 12-frame note plays its Lite version
   on frames 5 to 11; R13 is not written again for it, even where the Bass lets go on frame 8, and a restart marker
   on frame 9 is not played.
8. **Switch on:** the same note is struck again on frame 8: R13 written, period from `seconds`, Lite version on
   frames 5 to 7 only.
9. A code 13 sound without the field is struck again (as before); with `strikeAgain: false` it is not.
10. Every shipped song, starter, lesson and example: the same frames on both machines as before (the guard).
11. Check my song: a "Falls once" note of 1 s with a 0.2 s fall is not counted as level 15 after the fall.

## 3. Level only

### 3.1 What the user meets

The **Level only (no tone, no hiss)** card (DrawToneMore) and its board DrawWaveClick: the Loudness strip is the
sound. Each jump in the drawn level is a click or a thump; a level held still is silence. It can be a whole sound
(a click) or the first steps of a sound before the square or hiss come in (the thump at the start of a drum).

### 3.2 The song data

A new optional sound field `levelOnly`, written like `toneOff` and `noise`: `{ all: true }` or `{ frames: [ages] }`.
On those frames the sound asks for no tone and no hiss and plays its volume line's level as a steady level. Hiss
listed for the same frame wins over `levelOnly` (the frame is hiss); a buzz playing on that frame wins (the buzz is
the level). `soundErrors` checks the frames as it checks `toneOff`. No Lite version is needed (there is no buzz).

### 3.3 How the planner plays it

The rule "a channel with neither tone, noise nor buzz is silent" stays for every frame that did not ask for level
only. Two cases stay silent, so saved songs sound the same:

1. A sound with `toneOff` and no hiss on a frame, with no `levelOnly`: silent.
2. A frame whose hiss was lost to another part (the one noise generator): silent, even when the sound has
   `levelOnly` on another frame. A level-only frame is one the sound asked for, never one the planner made by
   taking hiss away.

On a level-only frame the channel's mixer bits are both off and R8 is the frame's level after the part's loudness,
as for a square. Thicken adds no layer on a level-only frame (there is no pitch to set apart). The Echo plays it as
any frame.

### 3.4 What is heard

The chip puts out the level itself as a constant; only its changes are heard [P: published measurements of the
chip's output with both mixer bits off; the Yamaha data sheet's "nothing is output" is contradicted by them]. The
engine renders the same, and every export comes from the engine's frames. How loud a click is on a real 128K
depends on its output path, which no source measured [A]; it changes no frame, and is a listening check for the
hand checks.

### 3.5 Cost

Players: 0 code bytes: a compact sound line with tone, hiss and buzz bits 0 and a volume is level only [P: compact
player spec section 6]; the stream form writes R7 and R8 as for any frame. Song data for 8 notes: level only 229
bytes compact and 88 stream, against a square with the same levels at 229 and 89; level only on the first 2 frames
of each note, then the square, 256 and 98 [M, 12 December 2026, the app's exporter]. T-states: level only adds 73 T
to the compact player's slowest frame; the stream player's slowest frame is not slower [M, 13 December 2026, the Z80
core, against a square with the same levels, 128K and Pentagon alike]. Only a song that uses level only pays it.

### 3.6 Tests

1. A sound with `levelOnly: { all: true }` and volume `F8|0`: the channel's R7 bits both off; R8 `0F`, `08`, then `00`.
2. `levelOnly` on frames 0-1, then the square: R7 changes on frame 2.
3. A sound with `toneOff` and no `levelOnly`: silent on every frame without hiss.
4. Two parts with hiss on the same frame, the one losing it has `levelOnly` on other frames: the losing frame is
   silent, not a click.
5. Compact form chosen, its player model and the Z80 player give the same frames; WAV equals live playback.
6. Every shipped song: frames unchanged.

## 4. The buzz at a free ratio

### 4.1 What the user meets

DrawWaveBuzzFree: "The buzz sits" offers **Bell** and **Metal** (Simple) and **Free** with a typed ratio (Pro); the
line on Buzz pitch drags to any distance below the note. A bell or metal sound: the square heard through a buzz at
an unrelated rate.

### 4.2 The song data

`buzz.ratio` takes any number above 0, as it does now. Bell, Metal and Free also write `buzz.free: true`. Bell's and
Metal's starting ratios are set by listening [A: not chosen; 2.20 on the board is an illustration].

### 4.3 The tuning limit

The buzz tuning limit (30 cents from note x ratio, `core.BUZZ_TUNING_CENTS`) sends a note to its Lite version when
the whole-number buzz period misses the asked pitch. **A sound marked `buzz.free` is not held to it and plays its
buzz on every note; every other sound keeps the limit**, whatever its ratio, so saved songs sound the same. The
ratio played is the one the whole-number period gives (2.19 for 2.20 at C-4 [C: 58 x 16 / 424 = 2.189]), and Pro
shows it.

Without the marker, ratio 2.2 plays the Lite version on 9 of 49 notes from C-2 to C-6 [M, 12 December 2026, saw
down with the square, 128K]; with it, on none.

### 4.4 Cost and tests

Players and data: 0 (the frames are those of any buzz). Tests: ratio 2.2 with `buzz.free` at every note C-2 to C-6
plays the buzz (R8 `10`); the same sound without the marker gives today's frames, Lite version on the same 9 notes;
a free-marked sound at ratio 2 plays the buzz on every note too; compact, Z80 and stream equal the planner's frames.

## 5. The buzz started again partway, with or without a new shape

### 5.1 What the user meets

DrawWaveRestart: markers on the sound's picture ("Start the buzz again"), each a handle, added, dragged and dragged
off; on DrawWaveRestartShape a chosen marker can also play a different shape ("Same shape / Rises, then holds /
Falls, then loud"; Pro "Same / Env 13 / Env 11 / Env 4"). A plucked note struck again inside itself, a saw that
turns into a held top, a fall that becomes a swell.

### 5.2 The song data

A new optional `buzz.restarts`: a list of `{ at, shape }`, `at` a frame of the sound counted from the note's start
(as `from` and `until` are), rising, each at or after `from` and before `until`; `shape` optional, any code 0 to 15
(absent: the shape in force). `restartEvery` may not be held with `restarts` (one or the other). A one-shot shape at
a restart takes the sound's `seconds` for its length; a repeating shape keeps following the note.

### 5.3 How the planner plays it

1. On each restart frame the shape is written (the restart's own, else the shape in force), so the chip starts the
   envelope again from its first step [P: writing the shape register restarts the envelope even with the same code,
   published measurements of the chip; neither data sheet says it].
2. From a restart with a new shape on, that shape is the note's shape in force.
3. The period follows the shape in force: a repeating shape's from the note (halved for a triangle), a one-shot's
   from `seconds`.
4. A restart frame on which the part has lost the buzz is not written; the Lite version plays, and 2.5 decides the
   rest of the note.
5. 0 to 3 are written as 9, and 4 to 7 and 15 as 4, at a restart too.

### 5.4 Kept where drawn

**The export never moves a restart to save bytes:** what plays in the app is what the Spectrum plays. Markers sit on
whole frames; Simple shows them in seconds, Pro in frames.

### 5.5 Check my song may offer the saving

Where a restart falls inside a row in the compact form, Check my song may list it with the bytes that moving it onto
the row's first frame would save (7 bytes a restart in the measured example [C: 10 - 3]) and with the plain fact
that the sound changes. Moving it is the user's choice, one undoable step, and the sound is then played and exported
from its new place. The words are the design side's (`placeholder.check.restartOnRow` until then).

### 5.6 Cost

Players: a restart on a row's first frame costs 0 code bytes and nothing in the slowest frame. A restart inside a
row adds 79 bytes and 93 T in the slowest frame to the compact player: the fitter starts a row there with a speed
change, and the trimmed compact player keeps its speed-change code (EXP-011) [M, 13 December 2026, the Z80 core,
128K and Pentagon alike]. The stream player: 0 code bytes and nothing in the slowest frame [M, the same]. A restart
frame writes R13, 35 T more (compact) or 46 T more (stream) than a frame that does not (2.8). Only a song that
uses restarts inside a row pays the compact cost.

Song data on 8 notes [M, 12 December 2026, the app's exporter]: compact, 3 bytes a restart on a row's first frame
[C: (124 - 100) / 8] and 10 bytes a restart inside a row [C: (180 - 100) / 8], where the fitter starts a row there and
writes the speed change; a new shape at a restart costs nothing more than the restart; stream, 1.5 bytes a restart
[C: (39 - 27) / 8]. The bytes are spent only by a song that uses restarts.

### 5.7 Songs saved before

Saved songs have no `restarts`, so nothing changes. `soundErrors` also checks `restartEvery`: true or false. A
file of layout 10 or older holding any other value there is read as false; from layout 11 such a value is refused.

### 5.8 Tests

1. Restarts at frames 14 and 26 of a "Falls once" 40-frame note: R13 written at 0, 14 and 26 only; with shape 13 at
   26: R13 `09`, `09`, `0D`.
2. A repeating saw with a restart: R13 at the restart frame, the period unchanged.
3. A restart on a frame where the Bass holds the buzz: not written; Lite version that frame.
4. Compact form, Z80 compact player, stream form: every register of every frame equal on both machines, restarts on
   a row's first frame and inside a row; the exported restart frames equal the drawn ones.
5. Check my song lists a restart inside a row with its saving; accepting it moves the marker, and undo puts it back.
6. `restartEvery` sounds: frames unchanged.

## 6. Tone switched step by step under the buzz

### 6.1 What the user meets

DrawWaveDrum: a **Square** strip ("on or off, step by step"; Pro: Tone, mixer on / off) and off steps on the Hiss
strip, one click a block; the ready-made **Drum hit** shape (two steps of hiss alone, then the square falling). Over
a buzz card, the same Square strip switches the square under the buzz.

### 6.2 The song data

- Without a buzz: nothing new. `toneOff: { frames }` and `noise: { period, frames }` switch the tone and the hiss
  frame by frame, and the chip drum plays [M]. The Hiss strip's per-step roughness is `noiseBuzzOffsets`.
- Under a buzz: a new optional `buzz.toneOff`: `{ all: true }` or `{ frames: [ages] }`, read only while the buzz plays
  and only when `buzz.tone` is true: on those frames the square is off and the buzz plays alone. The sound's own
  `toneOff` keeps its meaning (frames without the buzz) and is not read under the buzz.

### 6.3 How the planner plays it

On a buzz frame listed in `buzz.toneOff`, the channel's tone bit is off. Hiss under the buzz follows `noise`.

### 6.4 Cost

Players: 0 code bytes: the sound line's tone bit is per frame [P: compact player spec section 6]. Data: saw x2 with
the square, the square off on frames 0-1 of each of 8 notes: 270 bytes compact against 249, 88 stream against 63
[M, 12 December 2026, the app's exporter]. T-states: tone off under the buzz adds 73 T to the compact player's
slowest frame, and nothing to the stream player's [M, 13 December 2026, the Z80 core, 128K and Pentagon alike]. Only
a song that uses it pays it.

### 6.5 Tests

1. `buzz.toneOff: { frames: [0, 1] }` with `buzz.tone: true`: R7's tone bit off on frames 0-1, on after; R8 `10`
   throughout.
2. A sound with `toneOff` frames and a buzz with tone: frames unchanged.
3. The Drum hit preset (no buzz): R7 `37 37 3E ...`.
4. Compact, Z80 and stream equal the planner's frames on both machines.

## 7. Copy a sound learns the buzz that plays once

**Built last in this work, with a listening round.** The sound matcher (Copy a sound, sound import, How close) may
choose a one-shot buzz (any of the four shapes, with a length in seconds) as a candidate. It chooses one **only when
it is at least as close as the drawn shape**, by the matcher's own closeness measure; otherwise it keeps what it
chooses now. Nothing it chose before changes where no one-shot is at least as close.

Tests: on a set of recorded decays (plucks, drum decays, swells), the one-shot is chosen only where its closeness is
at least the drawn shape's; where it is chosen, the frames it gives are a valid sound of section 2 and play the same
in every export; every candidate the matcher chose before for the shipped examples is unchanged where no one-shot
scores at least as well. The listening round (D0k's marks on the chosen sounds against the drawn ones) comes before
the job is merged.

## 8. Songs saved before, and the smallest output

### 8.1 Smallest Spectrum output first (EXP-008)

A song that uses none of the new things writes exactly the same frames, so every export of it is byte for byte the
same: the players have no new code to trim (EXP-011), the XAY format does not change, and the project file stays at
the layout it needs today. A test holds this for every shipped song and the test songs: same frames, same .xay, .tap
and .asm bytes, same project file text.

### 8.2 The project file

A song is written in **layout 11** when any of its sounds (part sounds, the counter line's sound, Lite versions and
ranges included) holds: a buzz shape outside 8, 10, 12, 13, 14; `buzz.restarts`; `buzz.toneOff`; `buzz.free`;
`buzz.strikeAgain`; or `levelOnly`. Every other song is written as before (layout 3 to 10), so an older app still
opens it. An app from before layout 11 refuses a layout 11 file as a newer layout. Layout 10 and older files open
unchanged. `docs/04-file-formats.md` gains the layout 11 paragraph when this is built.

### 8.3 Sound files and My sounds

A sound file holding a sound with any of the new things is written as **version 2**; every other file stays
version 1, readable by older apps, which refuse version 2 as "a newer sound file". Version 2 also says what its
numbers were written for: `writtenFor: { machine, clock, rate }`, the song's `target` fields at saving. A file
without it (every version 1 file) is read as written for the ZX Spectrum 128K at the standard rate.

Keeping an instrument as a song sound: its list of shapes widens to every code, so an instrument with a one-shot
keeps its buzz, with `seconds` from the instrument's period (`period x 256 / clock`). An instrument whose sample
lines switch the tone under the envelope gives `buzz.toneOff`.

### 8.4 Each export and import

| Format | Effect |
|---|---|
| XAY (compact form) | None. Shapes 1 to 14 already; of the one-shot codes only 4, 9, 11 and 13 are written (2.2). A later one-byte saving item for "the same buzz again" would take a free code, never the longer-item code `#FE` (compact player spec 21) |
| .tap, .tzx, .asm, game binary | None |
| Stream form | None |
| PT3 | None: songs with Simple parts are not offered PT3 (EXP-012) |
| PSG, YM, VGM | None: R13 written when it is written, any code |
| WAV, stems, Save a sound as a WAV | None: the engine plays all 16 codes and level only |
| MIDI, MusicXML, tab | None: notes only |
| Imports (PT3, STC, SQT, STP, MOD, MIDI, MusicXML, PSG, YM, VGM) | None: they make cells and instruments, which take every shape |
| Copy a sound, sound import, How close | Section 7 |
| Sound file | Version 2 when needed (8.3) |
| Project file | Layout 11 when needed (8.2) |

On a YM song every one of these plays with the YM's 32-step envelope; pitch, length and codes do not differ [P: the
Yamaha YM2149 data sheet, the same ramp time].

## 9. Figures register

| Figure | Tag | Source or working |
|---|---|---|
| Song sound shapes accepted before this spec: 8, 10, 12, 13, 14 | M | `soundErrors` over codes 0 to 15, 12 December 2026 |
| Buzz tuning limit 30 cents | P | `src/core/tuning.js` |
| Lite version on 9 of 49 notes at ratio 2.2 without the marker | M | the planner, C-2 to C-6, saw down with the square, 128K, 12 December 2026 |
| Ratio 2.20 played 2.19 at C-4 | C | 58 x 16 / 424 = 2.189 |
| Bell 2.20 | A | the board's illustration; not chosen |
| Takes 0.30 s = period 2078 (128K), 2051 (Pentagon) | C | 0.30 x 1,773,400 / 256 = 2078.2; 0.30 x 1,750,000 / 256 = 2050.8 |
| Nearest length at period 2078 on the 128K: 0.29997 s | C | 2078 x 256 / 1,773,400 = 0.299971 |
| One period step on the 128K: 0.000144 s | C | 256 / 1,773,400 |
| Longest one-shot: 9.460 s (128K), 9.587 s (Pentagon) | C | 65,535 x 256 / 1,773,400; 65,535 x 256 / 1,750,000 |
| 128K clock 1,773,400 Hz as the engine holds it | P | `src/core/tuning.js` (the research gives 1,773,450; a product decision, not this spec's) |
| Compact data 100 bytes for 8 one-shot notes, codes 1 to 14 alike | M | the app's exporter, 12 December 2026 |
| One-shot codes written as stored other than 4, 9, 11, 13 fail the exact compact fit | M | the app's exporter, 13 December 2026 |
| Restart: 3 bytes on a row start, 10 inside a row (compact); 1.5 (stream) | M, C | the same; (124 - 100) / 8, (180 - 100) / 8, (39 - 27) / 8 |
| Moving a restart onto a row start saves 7 bytes | C | 10 - 3 |
| Level only: 229 compact, 88 stream (square 229, 89) | M | the app's exporter, 12 December 2026 |
| Square off under the buzz on 2 frames: 270 against 249 compact, 88 against 63 stream | M | the same |
| Restart inside a row: compact player 79 bytes and 93 T more in its slowest frame; stream 0, 0 | M | the Z80 core against the same song without it, 128K and Pentagon alike, 13 December 2026 |
| Level only: compact player 73 T more in its slowest frame, 0 bytes; stream not slower | M | the same, against a square with the same levels |
| Tone off under the buzz: compact player 73 T more in its slowest frame, 0 bytes; stream 0, 0 | M | the same |
| One-shot shape, strike again, restart on a row's first frame, free ratio: 0 bytes, 0 T in the slowest frame, both players | M | the same |
| Compact R13 write 35 T more than a skip | C | 53 - 18 |
| Stream R13 write 46 T more than a skip | C | 90 - 44 |
| Library and part defaults: ratios 1 (62 sounds), 2 (6), 1.5 (1); shapes 8 (22), 10 (19), 12 (20), 13 (1), 14 (7) | M | 302 sounds walked, 12 December 2026 |
| How loud a level-only click is on a real 128K | A | not measured by any source |
| A version 1 sound file was written for the 128K at the standard rate | A | not checked against saved files; ruled 13 December 2026: read as the 128K, and the import report says which machine such a file was read as |

A-tagged figures that carry weight: the click's loudness on a 128K (no frame depends on it; the Level only card's
usefulness does), Bell's and Metal's ratios (no saved frame depends on them; set by listening), and what a version
1 sound file was written for (it decides how such a file is read on a Pentagon song).
