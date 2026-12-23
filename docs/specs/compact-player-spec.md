# Compact player: data format and player behaviour

Version 1.16 (XAY) · 23 December 2026 (section 14.1: events on any frame) · 21 December 2026 (section 23.1: over-note hand-back blend) · 20 December 2026 (section 22: release corrected to the app) · 20 December 2026 (section 23: notes played over other notes) · 18 December 2026 (section 22: release) · 9 December 2026 (section 20: noise order) · section 21, room kept for later items, 13 December 2026 · spec writer · roadmap M5.1 · requirements EXP-001, EXP-004, EXP-005, EXP-008, FMT-003, FMT-006, LIC-005, NFR-005, ENG-010, ENG-011, ENG-016, ENG-017.

**Room kept for later items (13 December 2026):** section 21. It reserves codes and bits only; no song data, player or file changes, and the version stays 1.10.

**Name (D0k, 25 November 2026):** from version 1.5 this form is **XAY** ("expanded AY"), file extension `.xay`, when it is saved as a file of its own.

**Changes in 1.15 (21 December 2026):** section 23.1 point 7, the hand-back blend of an over note (3 frames; none over a buzz line). No data, player or file change.

**Changes in 1.14 (20 December 2026):** section 22.2 corrected to the app: the start level is taken before the channel volume; the release frame itself steps down; the whole-length fade rounds up so the note is silent exactly on frame D; the buzz stops where the hold ends; a song sound's release ends at its block's end. Songs with no release are unchanged.

**Changes in 1.13 (20 December 2026):** section 23 rewritten for the corrected FMT-037: over notes are notes in a channel's spare columns, known by their column with no mark stored, exported through the planned-song fitter; no new item; 1.12's `#F4` to `#F7`, waiting places, game save place and release-table ways are withdrawn. Songs that use no spare column are byte for byte as in 1.11.

**Changes in 1.9 (8 December 2026):** section 11, the noise setting at the loop: the exporter writes the base noise so the song's end leaves the noise offset the loop first started with. The player is unchanged; songs whose loop already started on the same offset are byte for byte the same as in 1.8.

**Changes in 1.8 (3 December 2026):** lane sounds (SND-027), section 18. Songs that do not use them are byte for byte the same as in 1.7.

**Changes in 1.7 (2 December 2026):** true tempo (EDT-020): a speed pattern item, section 17. Songs that do not use it are byte for byte the same as in 1.6.

**Changes in 1.5 (XAY):** every saving counts, tried in combination (EXP-008, ADR-0015, 25 November 2026): section 15. Songs that use none of 1.5's items are byte for byte the same as in 1.4. Added the same day: five more memory savings (15.9) and placing the player, song and working memory anywhere (15.10). Added 26 November 2026: larger players always play smaller players' data (15.11).

**Changes in 1.2:** brought up to `pt3-spec.md` version 1.9 and the exact-sound rule (ENG-011): frame rate per machine and note table per target (rule 5, section 8); the song's own volume table (section 9); the points the player must match bit for bit (10.3); the loop that does not settle (section 11); tests for both machines and for the loop (section 12); the "carry on" note for later (section 13).

**Changes in 1.3:** a second, smaller set of the player, the "lite" player, chosen automatically (section 10.4); open point 2 settled.

This is the spec for the **compact player**: the main Spectrum player. It stores a song the way a tracker does (patterns, sounds, effects) in the smallest form we can make, and a Z80 player works out the chip values from it on every frame.

**Why it exists.** D0k's rule (EXP-008): the Spectrum has very little memory, so exported output must be as small as possible. Tracker-style data is far smaller than a recorded stream for most songs.

**Origin.** The data format in this document is our own design. It is not the PT3 format and no existing player or packer was studied to write it. The player built from this spec is 0BSD.

**How this spec relates to the others.**

| Question | Answered by |
|---|---|
| How is the song stored on the Spectrum? | This document |
| What does each value *do* when the song plays (what a slide does each frame, in what order things are applied)? | The app's sequencer. Its rules are written in `pt3-spec.md` sections 6 and 7, and those rules are the app's rules for every song, not only imported ones |
| What if the sequencer's rules are corrected later? | The player follows. The test in section 10 is the judge: the player must produce the same chip values as the app on every frame |
| What about songs this form cannot hold? | `stream-player-spec.md` (the fallback) |

Figures marked **(to measure)** are targets, not measurements.

## 1. Rules for the format

1. **Nothing is stored that the player does not read.** No name, title, author, version, mark or padding (this also satisfies EXP-004).
2. **Nothing unused is stored.** Sounds, ornaments, patterns, notes and volume levels the song never uses are left out, and the rest are renumbered.
3. **Anything identical is stored once.**
4. **Every number of more than one byte is stored low byte first.** Every "offset" is counted from the first byte of the song data.
5. **Release 1 scope:** one chip, three channels, and one Play call for each frame interrupt of the machine: about 50.02 a second on a 128K and 48.83 on a Pentagon (ENG-011). The data does not depend on the rate; the machine sets it. More chips and faster player rates come with later versions of this format.

## 2. Layout of the song data

The parts appear in this order:

| Part | Size | Section |
|---|---|---|
| Header | 15 bytes | 3 |
| Position list | 1 byte per position | 4 |
| Pattern table | 6 bytes per pattern | 4 |
| Sound table | 2 bytes per sound | 6 |
| Ornament table | 2 bytes per ornament | 7 |
| Note table | 2 bytes per note | 8 |
| Volume rows | 16 bytes per row | 9 |
| Tracks, sounds and ornaments | as needed | 5, 6, 7 |

## 3. Header (15 bytes)

| Offset | Size | Field | Meaning |
|---|---|---|---|
| 0 | 1 | Speed | Frames per row at the start of the song |
| 1 | 1 | Position count | 1 to 255 |
| 2 | 1 | Loop position | The position to continue from after the last one. `#FF` = the song ends |
| 3 | 1 | Lowest note | The note number of the first entry in the note table |
| 4 | 1 | Note count | Number of entries in the note table |
| 5 | 2 | Pattern table offset | |
| 7 | 2 | Sound table offset | |
| 9 | 2 | Ornament table offset | |
| 11 | 2 | Note table offset | |
| 13 | 2 | Volume rows offset | |

The position list starts straight after the header.

## 4. Positions and patterns

- **Position list:** one byte per position, the number of the pattern to play.
- **Pattern table:** for each pattern, three offsets (2 bytes each): the track for channel A, for channel B and for channel C.
- A **track** is one channel's part of one pattern. Two patterns, or two channels, that play exactly the same thing point at the same track.
- **A pattern is as long as its channel A track.** When the channel A track reaches its end mark, the pattern is over and the next position starts.
- If the track of channel B or C reaches its end mark earlier, that channel simply has empty rows until the pattern ends. So empty rows at the end of a B or C track are never stored.

## 5. Tracks

A track is a list of items. Each row of the pattern is written as: any number of **setting items**, then exactly one **row item**.

### 5.1 Row items (each one finishes a row)

| Byte | Meaning |
|---|---|
| `#00`–`#5F` | Start note 0 to 95 on this row |
| `#60` | Note off: the channel falls silent on this row |
| `#61` | Empty row: nothing new; whatever is sounding carries on |
| `#62`–`#7F` | A run of empty rows: the byte minus `#60` gives the number (2 to 31) |
| `#FF` | End of the track. This is not a row |

**Spacing.** A track has a spacing value, 0 at the start of every pattern. After every row that holds a note or a note off, that many empty rows follow by themselves, without being stored. Empty-row items are not followed by spacing rows.

### 5.2 Setting items (they apply to the row item that follows)

| Byte | Extra bytes | Meaning |
|---|---|---|
| `#80`–`#9F` | none | Use sound 0 to 31 from now on (numbers after renumbering) |
| `#A0` | none | No ornament from now on |
| `#A1`–`#AF` | none | Use ornament 1 to 15 from now on (entry 0 to 14 of the ornament table) |
| `#B0`–`#BF` | none | Channel volume: use volume row 0 to 15 from now on (section 9) |
| `#C0`–`#CF` | none | Spacing 0 to 15 from now on |
| `#D0` | none | Hardware envelope off for this channel |
| `#D1`–`#DE` | 2: envelope period | Hardware envelope on for this channel with shape 1 to 14 (the byte minus `#D0`). The shape is written to the chip on this row |
| `#E0` | 1: delay; 2: step, signed | Tone slide |
| `#E1` | 1: delay; 2: step | Glide to the note on this row |
| `#E2` | 1: line number | Start the sound at this line |
| `#E3` | 1: step number | Start the ornament at this step |
| `#E4` | 1: frames on; 1: frames off | Switch the channel on and off repeatedly |
| `#E5` | 1: delay; 2: step, signed | Envelope period slide |
| `#E6` | 1: speed | New speed (frames per row) |
| `#E7` | 1: value | Base noise period, 0 to 31 |

Bytes `#E8` to `#EF` are the items of sections 14, 15.2, 17 and 19. `#FE` is kept for longer items (section 21). Bytes `#DF` and `#F4` to `#FD` are not used (`#F0` to `#F3`: section 22).

Rules:

1. Settings last until changed, and carry over from one pattern to the next, except spacing (5.1).
2. Signs and directions: a step is stored in the direction the app's sequencer applies it to the **period**. The exporter converts once; the player adds without interpreting.
3. What each effect does frame by frame, when it stops, and how a new note affects it, are the sequencer's rules (`pt3-spec.md` sections 6 and 7).
4. Where two rows could be written in more than one way (for example a run item or spacing), the exporter picks the shorter and the result must play identically.

## 6. Sounds

- **Sound table:** one offset per sound.
- At that offset:

| Byte | Meaning |
|---|---|
| 0 | Bits 0–5: number of lines minus 1 (so 1 to 64 lines). Bits 6–7: line size: 0 = one byte per line, 1 = two bytes, 2 = four bytes |
| 1 | Loop line: the line to go back to after the last line |
| 2… | The lines, all the same size |

One line is played per frame while the note sounds.

**First byte of every line**

| Bits | Meaning |
|---|---|
| 0–3 | Volume of this line, 0 to 15 |
| 4 | 1 = tone sounds |
| 5 | 1 = noise sounds |
| 6 | 1 = the hardware envelope may sound on this line (if the channel has it on) |
| 7 | 1 = this line's tone offset is added to the running total and stays (only meaningful in four-byte lines; otherwise 0) |

**Second byte (two-byte and four-byte lines)**

| Bits | Meaning |
|---|---|
| 0–4 | Noise or envelope offset, a signed number from −16 to +15. It moves the noise period when noise sounds on this line, and the envelope period when it does not |
| 5 | 1 = that offset is added to the running total and stays |
| 6–7 | Volume slide on this line: 0 = none, 1 = one step down, 2 = one step up |

**Third and fourth bytes (four-byte lines only):** tone offset, a signed 16-bit number added to the note's period on this line.

A sound whose lines never use the second, third or fourth byte is stored with the smaller line size. The exporter always chooses the smallest line size that holds the sound.

## 7. Ornaments

- **Ornament table:** one offset per ornament.
- At that offset: byte 0 = number of steps, byte 1 = loop step, then one signed byte per step: the number of semitones added to the note on that frame. One step is played per frame.

## 8. Note table

- Two bytes per note: the tone period for that note, as the app's sequencer gives it **for the target chosen in the Export dialog** (128K or Pentagon). The two machines have different chip clocks, so a song tuned in the app's own tuning has different periods on each; a song that keeps a PT3 note table (an imported song) has the same periods on both, as PT3 players do.
- Only the notes the song can reach are stored: from the lowest to the highest note number that any note, ornament step or glide can produce, found by the exporter playing the song through. The header gives the lowest note and the count.
- Because the periods come from the app, the player does not need to know which tuning table a song uses.

## 9. Volume rows

- The loudness actually sent to the chip depends on two things: the channel volume and the sound line's volume. The app combines them with a 16-by-16 table: **the one the song uses** (the app's own rule, or the older or newer PT3 table, `pt3-spec.md` 18.2). The rows stored are rows of that table.
- Only the rows for channel volumes the song uses are stored, 16 bytes each. The exporter renumbers them, and the channel volume items in the tracks (`#B0`–`#BF`) carry the new row number.
- A song that only ever uses full channel volume stores one row.
- A channel uses row 0 until a channel volume item says otherwise, so the exporter places the song's starting volume in row 0.

## 10. The player

### 10.1 Entry points

The same as the stream player, so a program can use either without changes:

| Routine | When it is called | What it does |
|---|---|---|
| Start | Once, before playing | Sets the song to its first position and first row, clears every channel's state, and silences the chip |
| Play | Once per frame | Advances the song by one frame and writes the chip registers |
| Stop | Any time | Silences the chip and ends the music until the next Start, in every build (D0k, 20 December 2026); an effect playing carries on (16.2) |

A **finished flag** is readable: 0 while playing, non-zero after a song with no loop has ended.

### 10.2 Rules for the player code

1. **Register writes, order and processor state:** exactly as `stream-player-spec.md` section 5.2, points 1 to 4 and 7. The envelope shape register is written only on a row that sets the envelope.
2. **Same output as the app.** For every song the compact form can hold, the values written to the chip on every frame must equal the app's register frames.
3. **Size target:** player code plus working memory under 1,500 bytes **(to measure)**.
4. **Time target:** longest Play call under 15% of a frame, the limit in NFR-005 **(to measure)**.
5. **Looping keeps state.** When the song goes back to its loop position, nothing is reset: sounds, slides, settings and the frame count within the row all carry over, as `pt3-spec.md` section 15 describes.
6. **Starting state.** After Start, each channel is silent, uses sound 0, no ornament, volume row 0 and spacing 0.
7. **No tables inside the player** for notes or volumes: they are in the song data (sections 8 and 9), trimmed to what the song uses.

### 10.3 Points the player must match bit for bit

Rule 2 above covers them all; they are listed because each has caught an implementation before. Every one is a rule of the app's sequencer, from `pt3-spec.md`:

| Point | Rule | Source |
|---|---|---|
| A channel that is not sounding | Both its mixer bits are clear and its volume is 0 | 17.2 (measured) |
| Top two bits of the mixer register | 0 | 15, reading 8 |
| Tone period | Kept to 12 bits by wrapping | 15, reading 3 |
| Noise offset in a frame where no channel has noise | Stays as last set | 15, reading 4 |
| Which channel's noise offset reaches the chip | The last of A, B, C with noise on that frame | 15, reading 12 |
| A note pushed off the note table by an ornament | Held at the first or last entry stored | 15, reading 6, and section 8 here |
| Order within one row | Envelope, sound, ornament, noise, volume, the note, then the effects | 15 |
| When a speed change takes effect | On the row that carries it | 15, reading 1 |
| Envelope shape register | Written only on a row that sets the envelope; writing it restarts the envelope | 10.2 here |
| Starting state | Silent, full channel volume, the first sound, no ornament | 15 |

### 10.4 Builds

| Build | Used by |
|---|---|
| Program build | .tap export, with the start-and-wait program described in `stream-player-spec.md` section 8 |
| Game build | Assembler source and binary export: Start, Play, Stop and the finished flag only |

**Full and lite player** (version 1.3). Each build exists in two sets:

| Set | Leaves out | Measured size and time [M, 22 November 2026] |
|---|---|---|
| Full | nothing | 1,910 bytes of code; slowest frame of the six real songs 14.41% of a 128K frame |
| Lite | Start the sound at a line (`#E2`), start the ornament at a step (`#E3`), on and off (`#E4`), glide (`#E1`) and envelope period slide (`#E5`) | 1,547 bytes; 13.80% on the songs it plays (4 of the 6 real songs) |

The exporter uses the lite player whenever the song uses none of the five, and the full player otherwise. It plays every song it is given exactly like the full player. The ready check names which was used.

## 11. What the exporter does

In this order:

1. **Check the song fits this form.** It does if every part resolves to plain notes on the three real channels at whole rows, using only the sounds, ornaments and effects in this document. Songs with extra parts are first fitted to three channels by the app; if the fitting needs changes inside a row, the song does not fit.
2. **Throw away what is not used:** sounds, ornaments and patterns that are never played; positions after a point the song can never reach.
3. **Merge what is identical:** patterns, tracks, sounds and ornaments.
4. **Shorten each sound and ornament:** smallest line size; lines after the point where the sound can no longer be heard are cut when the result is identical.
5. **Write each track the shortest way:** choose spacing and run items by trying the alternatives; drop settings that repeat the current value; drop trailing empty rows on channels B and C.
6. **Build the note table and volume rows** from what is left.
7. **Build the stream form as well**, when the song is short enough for that to be quick.
8. **Keep the smaller** of compact (player plus data) and stream (player plus data). If the song does not fit the compact form, use the stream form.

**A loop that does not settle** (`pt3-spec.md` 15, rules 3 and 4): when the second pass of the loop differs from the first, the exporter writes the loop's positions a second time and sets the loop position to the start of that second copy, so the player repeats what the app plays. If the third pass differs too, the report says the loop does not settle, as the app's does.
**The noise setting at the loop** (8 December 2026): the player keeps its noise offset across the loop (section 5, rule 5), so the exporter must make the song's end leave the offset the loop first started with. Where the loop opens on a row with no hiss and the end leaves a different offset, the exporter gives the row of the song's last hiss (or an earlier row of the same pattern, from the loop on, that opens on hiss) the base noise that leaves the loop's first offset in force. If no such row exists the compact form is refused and the stream form is used. Any other register state the loop start depends on is treated the same way.

9. **Report:** the size in bytes, the share of the machine's free memory, which form was used and why.

The compact data must fit in one unbroken block with the player below `#C000`, or in one memory bank. A song too large for that is exported in the stream form, which can span banks.

## 12. Tests the implementation must pass

| Test | What is compared |
|---|---|
| Player against app | The Z80 player's chip writes, frame by frame for the whole song and three passes of the loop, against the app's register frames, **for both the 128K and the Pentagon target**. The envelope shape register is compared as "written or not, and the value if written" |
| The six real PT3 songs | Imported, exported in the compact form, played by the Z80 player: every frame equals the app, which already equals the reference player |
| A loop that does not settle | A test song whose loop differs on its second pass plays as the app plays it |
| Every item | One small song per row item and setting item, each compared the same way |
| Smallest choice | For each test song: no unused sound, ornament, pattern, note or volume row is present in the data; identical tracks appear once |
| Alternative encodings | The same song written with and without spacing and run items plays identically |
| Short channel tracks | A pattern whose B and C tracks end early plays empty rows to the end of the pattern |
| Fallback | A song that needs changes inside a row is exported in the stream form, and the report says why |
| Size and time | Player size, data size for each test song, and longest Play call are recorded and sent to the spec writer |
| Purity | The exported file holds only the player and the song data |

## 13. Open points

1. Real sizes and times (10.2, and every test song's data size in both forms).
2. Settled in version 1.3: the lite player (10.4).
3. Settled in version 1.5: the header without offsets is an item of section 15.9.2, used where it pays.
4. More than one chip. A Spectrum with two chips is a later version of this form, behind the room of section 21 (a second layout byte, bit 4, and longer items); a one-chip song is unchanged by it. The ZX Spectrum Next has an export format of its own (ENG-016).
5. A "carry on" mark on a note, for hammer-on and pull-off in guitar tab (release 2, `docs/design/tab-song-building.md`): a note that does not restart its sound. It will need one setting item and a branch in the player. Not in version 1.
6. Whether a wait counter left at the end of one pattern carries into the next (`pt3-spec.md` 19, still open). The player follows whatever the sequencer does; a test is added when it is settled.

## 14. Event markers, music volume and fade (version 1.4)

The behaviour a game sees is specified in `docs/design/game-extras.md`; this section says how the compact player and its data provide it.

**Event marker.** Setting item `#E8`, followed by one byte, the event value 1 to 255. It applies to the row item that follows, like other setting items, and may appear in any channel's track; the exporter writes it in the first track that has a row on that row. When the player reaches it, on the frame the row starts, it stores the value in the Event byte (start + 10) and adds one to the Event count byte (start + 11), wrapping from 255 to 0. The value is not a channel setting and does not carry over.

**Volume and fade (game build only).** After the three channel volumes for the frame are known and before R8, R9 and R10 are written, each volume that is not the envelope is lowered by (15 minus Volume now), with 0 as the floor. A channel using the envelope is written unchanged while Volume now is above 0 and written as 0 when Volume now is 0. Volume now moves one step towards Volume target every Fade speed frames, counting the frames with a counter of its own; when Fade speed is 0 it takes the target at once. The rest of the player is unaffected.

**Builds.** The code for event markers is included only when the song holds `#E8`; the code for volume and fade only when the export asks for it. The five bytes at start + 10 to + 14 are present in every game build. The .tap (Showcase) build has neither and its player skips `#E8` with its byte.

### 14.1 Events on any frame (version 1.16, 23 December 2026)

Requirement EXP-009 as amended by D0k on 20 December 2026: an event marker may fire on any frame within
its row, so a program can time its own actions to any frame of the music. Our own design, written from this
spec and the app's own rules; no other player, tracker or format was read for it. Figures are tagged [M]
measured, [P] published, [C] computed (working shown), [A] assumed.

A song that holds no event off a row's first frame is byte for byte as in 1.14, in every export and in its
project file, and its player holds no code for this section (EXP-011).

#### 14.1.1 The rule the app plays (the sequencer's rule; every export matches it frame for frame)

1. An event marker has a value (1 to 255, as today) and a **frame**: 0 for the row's first frame (every event
   today), or a later frame of the same row, counted from the row's first frame as 0.
2. The event fires on that frame: in the frame the sequencer gives it, the program sees the value in Event
   (start + 10) and Event count (start + 11) goes up by one, wrapping from 255 to 0, exactly as section 14 says
   for an event on a row's first frame. Same bytes, same meaning (question 5).
3. **A row shorter than the frame.** A row's length in frames is not fixed by the row: a speed item, a speed
   pattern (section 17) or a later tempo edit can make it shorter than the frame the event names. What then
   happens is question 2; the sequencer and every export follow the one answer.
4. **How many on one row** is question 3. Today the song check allows one event a row.
5. The event is not a channel setting and does not carry over (as section 14).

#### 14.1.2 Data

| Byte | Extra bytes | Meaning |
|---|---|---|
| `#E8` | 1: value | Unchanged (section 14): the event fires on the row's first frame. Used for every event whose frame is 0 |
| `#F8` | 1: value 1 to 255; 1: frame 1 to 255 | **Event later in this row:** the event fires that many frames after the row's first frame |

Rules:

1. Like `#E8`, it is a setting item: it applies to the row item that follows and may appear in any channel's
   track. The exporter writes it where it writes `#E8` today: first on its row, in channel A's track, and the
   row then has a row item of its own (src/formats/compact.js, encodeTrack).
2. An event on frame 0 is always written as `#E8`, never as `#F8` with a frame of 0, so songs whose events are
   all on row starts are unchanged.
3. A frame of 0 in `#F8` is never written. A player meeting one treats it as `#E8` [proposal, so a reader is
   never left with an undefined byte].
4. A shifted copy (`#EC`) plays `#F8` as written in the track it copies, as it does every other item; a
   "continue at" (`#EB`) is unaffected.

**Cost in the song data:**

| Case | Bytes |
|---|---|
| An event on a row's first frame | 2, as today [C: `#E8` plus the value] |
| An event on a later frame | 3 [C: `#F8`, the value, the frame], as D0k agreed |
| Either, on a row that would otherwise sit inside a run of empty rows (`#62` to `#7F`) | 0 to 2 more [C: one run byte becomes up to three items: the run before, the event row's own row item `#61`, the run after] |
| A row with no event | 0 [C: nothing is written] |

#### 14.1.3 What the player does

The player keeps two bytes of working memory for this: the **wait** (frames still to wait, 0 = none pending)
and the **pending value** [C: one byte each].

1. **Reading the item.** When the row's items are read, on the row's first frame, `#F8` sets the pending value
   and sets the wait to the frame byte. Nothing is written to Event or Event count yet.
2. **The countdown.** At the start of every Play call that plays music, before the rows are read, the player
   looks at the wait. If it is above 0 it takes one off; when that makes it 0 it fires the event: the pending
   value to Event, one added to Event count. So an event read on frame 0 of its row with a frame byte of k fires
   in the Play call that plays frame k of that row [C: the call that reads it sets k; each of the next k calls
   takes one off; the k-th of them reaches 0].
3. **Same Play call as the sound.** The event is handed on in the same Play call that writes that frame's chip
   values, as `#E8` and the stream form's event item already are (stream-player-spec.md section 13). With
   steady chip writes (section 24, draft) both are held back one frame together.
4. **The row's other items.** None of them is changed by a pending event, and a pending event is changed by
   none of them except as question 2 says (a speed item can make the row shorter than the wait). A note, note
   off, release, sound, ornament, effect or move on the same row plays as without the event.
5. **A new row while an event is pending.** This can only happen if question 2 lets a wait run past its row.
   What it does then (the old event fires first, is replaced, or is dropped) is part of question 2.
6. **The loop.** Looping keeps state (10.2 point 5). If a wait can be pending when the song goes back to its
   loop position (question 2), it carries over the loop like any other state, and the sequencer plays it the
   same way (it plays the loop with every state kept).
7. **Start** sets the wait to 0: an event pending before Start never fires.
8. **Stop** sets the wait to 0: Stop ends the music until the next Start in every build, and events
   are the music's. An effect that plays on after Stop hands on no event.
9. **A song with no loop that ends** with a wait still pending: the event never fires (the music has ended).
   Under question 2 answers that keep every event within its row, this cannot happen.
10. **Sound effects** (section 16) neither start nor stop a countdown; events come from the music only.
11. **The .tap (program build)** skips `#F8` and its two bytes, as it skips `#E8` and its one (section 14).

**Builds.** The countdown code is in the player only when the song data holds `#F8` (one more part in the sets
of 15.11.2, beside the event code of section 14); a player built with it also holds the `#E8` code, which
shares the step that hands a value on. Every larger build plays smaller builds' data (15.11.4); the "Any song"
build holds it. A build without it is never given data with `#F8`: the ready check's `export.needs` names it
(15.11.3).

#### 14.1.4 Cost

| Item | Figure |
|---|---|
| Player code | about 15 to 25 bytes [A: D0k's agreed estimate]. A count of the steps 14.1.3 needs (look at the wait, take one off, hand the value on, plus storing two bytes when the item is read) comes to about 20 to 32 bytes if none of it is shared with the `#E8` code [C: rough step count from the byte sizes of the instructions such steps take; not built]. The existing `#E8` code is 25 bytes [M, 24 November 2026, machine guide draft 5.1]; sharing its hand-on step is what keeps the new code near the agreed range |
| Working memory | 2 bytes [C: the wait and the pending value] |
| Time with nothing pending | about 33 T a frame [C: load the wait, test it, branch: 10 + 7 + 4 + 12 T, typical Z80 timings for those steps; to measure] |
| Time in the frame it fires | about 50 to 70 T more [A: to measure] |
| Slowest frame | the ready check's figure includes it (NFR-005); the time model in frame-time.js gains the step |
| Song data | 3 bytes an event off the row's first frame (14.1.2) |

#### 14.1.5 The stream form

No change to the stream player or its data. Its event item `#FD` already belongs to the frame of the next item
(stream-player-spec.md section 13), so an event on any frame is already held. Cost there [C, from the stream
format]: 2 bytes an event; 1 more where the event falls inside a Wait, which is then split in two; a replayed
run (Repeat) never holds an event item, so an event can stop a Repeat from being used and cost more where the
frames around it repeat. The exporter's packer (packStream) already takes events as `{ frame, value }`.

#### 14.1.6 What the exporter does

1. The sequencer gives every event's frame (src/core/sequencer.js gives `events: [{ frame, value }]`; with this
   section, the row's start frame plus the event's frame, by the rule of question 2).
2. The compact exporter writes `#E8` or `#F8` as 14.1.2 says.
3. The exporter already checks that the compact form's events fire on the sequencer's frames, and refuses the
   compact form if they do not (src/formats/compact.js: "its event markers would not fire on their frames").
   That check stays the judge: whatever question 2 decides, an export is exact or goes to the stream form.
4. A song whose later-frame events cannot be held by the rule chosen (question 2) is exported in the stream
   form, and the report says why.

#### 14.1.7 Other exports

| Export | Later-frame events |
|---|---|
| .xay | Held (the song data); the file's version becomes the lowest that reads `#F8` (question 7) |
| .asm and binary (game build) | Held, compact or stream |
| Bank build | Held: the stub passes Event and Event count through as today |
| .tap, .tzx | Skipped, as events are today |
| PT3, PSG, YM, VGM, WAV, stems | Cannot hold events, as today |
| Project file | Stores the frame (question 4) |

#### 14.1.8 What the machine guide must say (EXP-016)

Section 5.2 of the guide, from "Coming in v1" to built, in the same commit as the player:

1. An event may fire on any frame within its row; Event and Event count behave exactly as for a row's first
   frame (or as question 5 decides).
2. The rule for a row shorter than the event's frame (question 2) and how many events a row may hold
   (question 3), in a sentence a coder can test against.
3. Start and Stop cancel a pending event; an event pending at the end of a song with no loop never fires (if
   question 2 allows that case at all).
4. The code and working memory it costs, measured [M], and that it is present only in builds whose song uses it.
5. Section 15.4 (syncing pictures): the event lands in the same Play call as that frame's sound; with steady
   writes (section 24) both one frame later.
6. The .asm header's feature list names it.

#### 14.1.9 Tests

1. **Player against app.** Test songs with events on every frame of rows at speeds 1, 2, 3, 6 and 7, and in a
   speed pattern (6, 6, 6, 7): after every Play call, Event and Event count equal the app's sequence, for the
   whole song and three loop passes, on the 128K and the Pentagon (section 12's test, as game-extras.md asks for
   events today).
2. **Unchanged songs.** Every shipped song and test song whose events are all on row starts: song data, .xay,
   .tap, .tzx, .asm and binary byte for byte as before, and the player holds no `#F8` code.
3. **Encodings.** An event on a later frame of a row inside a run of empty rows; on a row of a track shared by two
   patterns; in a track played through a shifted copy (`#EC`); after a "continue at" (`#EB`): each fires on its
   frame.
4. **Question 2 cases.** A row made shorter than the event's frame by a speed item on the same row, by a speed
   pattern, and by a track shared between two patterns played at different speeds: the rule chosen, the same in
   the app and the player, or the stream form with its reason.
5. **Question 3 cases.** As many events on one row as the answer allows, each on its frame.
6. **The loop.** An event on the last row before the loop and on the loop's first row, three passes.
7. **Start and Stop.** Start called while an event is pending: it never fires. Stop called while one is pending:
   it never fires, and an effect playing on after Stop hands on no event.
8. **A song with no loop.** An event on a later frame of its last row.
9. **Effects.** Events fire on the same frames with and without an effect playing.
10. **Program build.** The .tap skips `#F8` with its bytes: the sound is unchanged.
11. **Nesting (15.11.5).** Each earlier test song's data plays the same in a build with the `#F8` code; the
    "Any song" build plays the new test songs; a build without the code is never given them.
12. **Stream form.** An event inside a Wait and inside frames that would otherwise repeat: it fires on its
    frame.
13. **Size and time.** The code size, the working memory and the slowest frame recorded [M] and sent to the
    design side; the ready check's slowest frame includes the countdown.
14. **Song check and project file.** The new field (question 4) is checked and read back exactly; a project
    without it loads as before.

#### 14.1.10 Settled answers (23 December 2026)

1. **Code:** `#F8`.
2. **A row shorter than the event's frame:** (a) the event fires on the row's last frame, as a late cell does. One rule for the sequencer, the compact player and the stream form.
3. **How many on one row:** one event a row, at any frame (the song check as today).
4. **Stored:** `events[i] = { row, value, frame? }`, `frame` 1 to 255, left out for 0; the editor limits it to the row's length at its speed; the next free project-file layout number.
5. **Same bytes:** a later-frame event uses Event (start + 10) and Event count (start + 11) like a row-start event; a program sees an event when it fires.
6. **The screen** for setting an event's frame waits for its board.
7. **The .xay version byte:** nothing before release 1 is read (FMT-029), so from release 1 the byte is read as one plain version number, 0 to 255, not major and minor halves.


## 15. XAY: version 1.5 (25 November 2026)

**Basis.** D0k's decisions of 25 November 2026 (EXP-008 amended: every saving counts, tried in combination; smallest memory while playing first, then smallest file) and the size study of 25 November 2026 (figures in `docs/figures-register.md`). Our own design. No other player, packer or tracker was studied.

**Rule for everything in this section.** Each item and each player variant below is used for a song only where it makes that song's export smaller, never larger, and only if the sound stays exactly the app's and the slowest frame stays within the game-safe limit (NFR-005). A song that uses none of them is stored exactly as in version 1.4.

### 15.1 The `.xay` file

When the song is saved as a file of its own (not inside a .tap or .asm), the file is the four bytes `X`, `A`, `Y` and the version number (`#15` for 1.5), then one **layout byte**, then the song data of section 2 (or the song set of 15.9.3) exactly as the player reads it. Layout byte: bit 0 = tracks numbered (15.9.1), bit 1 = header without offsets (15.9.2), bit 2 = a song set (15.9.3), bit 3 kept for a machine byte (section 21.3), other bits 0. The version byte is read as major and minor in its two halves (`#15` 1.5, `#18` 1.8, `#1A` 1.10), and a file is given the lowest version whose reader plays everything in it. The five bytes are never copied to the Spectrum: the .tap and .asm carry the song data only, and the player is assembled for the layout the song uses.

### 15.2 New setting items

Bytes `#E9`–`#EC` are taken (`#E8` is the event marker, section 14).

| Byte | Extra bytes | Meaning |
|---|---|---|
| `#E9` | 1: sound number 0 to 255 | Use this sound from now on. Written only for sounds 32 to 255; sounds 0 to 31 keep `#80`–`#9F` |
| `#EA` | 1: ornament number 1 to 255 | Use this ornament from now on. Written only for ornaments 16 to 255; 1 to 15 keep `#A1`–`#AF` |
| `#EB` | 2: offset | **Continue at:** the rest of this track is read from the offset, which must be the start of a row in another track. Lets tracks that end the same store their ending once. The track it continues into ends with its own `#FF` |
| `#EC` | 1: shift, signed; 2: offset | **Shifted copy:** written as the only item of a track. This track plays the track at the offset with every note number moved by the shift (in semitones). Everything else (sounds, ornaments, volumes, effects, events) is played as written there. Every shifted note must exist in the note table |

A shifted copy may not point at another shifted copy, and a "continue at" may not lead back into the track it came from. The exporter checks both.

### 15.3 Sounds made from settings

Not built; if built, it needs a marker of its own: line size 3 is the lane sound (18.1).

A sound table entry whose first byte has bits 6 and 7 both set (line size 3, unused before) is **a sound made from settings** instead of a list of lines. The player builds each frame's line from these values, the same way the app builds the frames of a sound from its settings (`presets/real-instruments.md` section 3, Shape it in `simple-mode.md`):

| Byte | Meaning |
|---|---|
| 0 | Bits 6–7 = 3. Bits 0–5: attack frames (0 to 63) |
| 1 | Loudness at the first frame of the attack, and at its peak (two 4-bit values: low = start, high = peak) |
| 2 | Fall: frames per step down from the peak to the hold level (0 = straight to hold) |
| 3 | Bits 0–3: hold level. Bits 4–7: release, frames per step down after the note ends (0 = cut) |
| 4 | Mixer for every line: bit 4 tone, bit 5 noise, bit 6 envelope may sound (as section 6) |
| 5 | Noise or envelope offset, as section 6's second byte bits 0–4 |
| 6 | Vibrato depth in steps of the note-table period (0 = none). Bits 0–3 depth, bits 4–7 frames per half-cycle |
| 7 | Vibrato start frame; and the bright start: bits 6–7 = 0 none, 1 = +12 semitones for one frame, 2 = for two, 3 = +24 then +12 |

The exporter writes a sound this way **only if** the frames the player would build are exactly the frames the app plays for that sound; otherwise the sound is stored as lines (section 6). Exact rounding and step rules for each field are the app's, written down by the implementer in the ADR that builds this, with a test that compares the player's lines with the app's for every library sound. [A: the study's estimate is 150 to 250 bytes of player code and 300 to 600 T a channel; the code is included only in songs that use such a sound, and only where the size and time rules above are met.]

### 15.4 Volume rows worked out at Start

If the volume rows offset in the header is `#0000`, the song stores no volume rows. At Start the player builds all 16 rows into the unused part of its working memory: row l, entry v = (v × l + 7) div 15, which is v × l / 15 rounded to the nearest whole number (no value falls exactly half-way). The exporter uses this only when every row the song needs equals the rule (every row of all six test songs does [M]). The rows built at Start take no file space and no memory beyond the working memory the player already has.

### 15.5 Packed program files

A .tap's code blocks (and each bank block) may be stored packed and unpacked once into place before the music starts, by an unpacker of our own that runs from the player's working memory, so it costs no memory afterwards. **Packed form:** a list of tokens; the unpacker writes from the destination address upwards.

| Token byte | Follows | Meaning |
|---|---|---|
| `#00`–`#7F` | that many bytes plus one | Copy the next 1 to 128 bytes as they are |
| `#80`–`#BF` | 1: distance minus 1 (1 to 256) | Copy (token minus `#7D`) bytes, 3 to 66, starting that distance back (the near copy, added 26 November 2026) |
| `#C0`–`#FE` | 2: distance minus 1, low byte first (1 to 32,768) | Copy (token minus `#BD`) bytes, 3 to 65, starting that distance back in what has been written so far |
| `#FF` | none | End |

Copies may overlap what they write (a short distance repeats a pattern). A copy longer than its token allows is written as two copies. **The near copy** (26 November 2026, measured 5.7% smaller on the packed blocks of 18 songs [M, 26 November 2026]) is the second copy token, beside the one that takes two distance bytes; the exporter's search uses whichever token is shorter at each step. The exporter chooses the tokens by an exact shortest-path search, packs in place where the margin allows [M: 1 to 2 bytes], and uses the packed form only when the .tap comes out smaller. Packing applies to the .tap (file and loading), not to the memory the music needs while playing. **Bank blocks** are unpacked out of place: each is loaded into main memory past the player and the stream's header and unpacked from there into its bank before the music starts, because a block that fills its bank leaves no margin for unpacking in place (27 November 2026). **Unpacking while playing is not used** (the size study: it makes the stream larger and breaks the time limit for the compact form).

### 15.6 Player variants

The exporter assembles, for each song, the player with only what that song uses (M5.9, every switch the song allows, plus the items of this section it uses), and chooses between these variants wherever the size and time rules allow:

- **Register writes in a loop** instead of unrolled: about 130 bytes smaller [A], about 208 T a frame slower [C]; used only where the song's slowest frame stays within the limit.
- **Player state held in its own code**, where that saves bytes for the song.
- **A smaller working memory**, where the song's needs leave room.
- **Bank build** (a game-export option, after M5.10): player, song and working memory in bank 4 or 6, a 38-byte stub in main memory, about 198 T a frame [M]. Frees 5,151 to 9,030 bytes of main memory on the six test songs [C].

**Not used:** the one-octave note table (the stored tables are not exact halvings: it would change the sound), and start-up code reused as working memory (Start is called again to restart in games; in a .tap nothing else needs the memory).

### 15.7 Trying combinations

The exporter tries every combination of the items and variants above that could help the song, and keeps the smallest by EXP-008's order: smallest memory while playing, then smallest file (Pro can put file first). **Combinations that interact and must be tried together:** packing with every data saving (each data saving leaves less for packing to find); shared endings with shifted copies (a track can be one or the other); sounds made from settings with the sound numbers (fewer sounds may need no `#E9`); the loop register writes with anything that adds time per frame (the time limit is shared). Items that do not interact (the volume rule, the trimmed player) are applied whenever they pay. Also tried together (15.9 and 15.10): tracks numbered with shared endings and shifted copies (both change the number of tracks); the header without offsets with tracks numbered (both change the tables the player adds up); a song set with every data saving (sharing is found before packing); the working-memory build (15.10.3) with the address the user chose. The ready check lists what was used.

### 15.8 Tests

1. For every build and variant: the player's chip values equal the app's on every frame of every test song and listening piece (section 12), on both machines.
2. Each new item and variant, broken on purpose, is caught.
3. The chosen combination is never larger than the plain 1.4 export, nor than any single saving on its own, in memory or file, by EXP-008's order.
4. Songs that use none of section 15 are byte for byte the same as in version 1.4.
5. Every packed .tap unpacks to exactly the unpacked blocks, and the unpacker leaves nothing in memory the player or song needs.
6. Tracks numbered, the header without offsets and a song set: each read back by the player gives the same chip values as the plain layout, on every test song; a set of two or more songs gives each song exactly the frames it gives alone.
7. Placement (15.10): every game build, with the song at the address after the player and at a separate address (including bank 7 above the second screen, paged in by the test), and the working memory at a multiple of 256 and at an odd address, gives the app's frames on both machines. The scratch range of 15.9.4 is overwritten with random bytes between every Play call and the frames do not change.

### 15.9 More memory savings (D0k, 25 November 2026)

Each is used under this section's rule: only where it makes the song smaller, sound unchanged, time within the limit. Figures are [A] until the implementer measures them.

1. **Tracks numbered.** The pattern table holds three one-byte track numbers per pattern instead of three two-byte offsets, followed by a track table of one two-byte offset per track. Used only for a song with no more than 256 tracks, and only where 3 x patterns + 2 x tracks is smaller than 6 x patterns, after the extra player code. Pays most where many patterns share tracks.
2. **Header without offsets.** The parts are stored in this fixed order: header, positions, pattern table (and track table if numbered), sound table, ornament table, note table, volume rows, then tracks, sounds and ornaments. The five table offsets are replaced by the counts the player needs to add up where each table starts (patterns, sounds, ornaments, volume rows), worked out once at Start into working memory. Saves up to 10 bytes less the counts and the extra Start code.
3. **A song set.** When several songs are exported together (subsongs, EDT-013, and the sound effects of SND-006 when they use this player), they are one set: one player built for everything any of them uses, one note table covering every note any of them plays, one sound table and one ornament table, and tracks with the same content stored once. Each song keeps its own header, positions and pattern table. Offsets are counted from the first byte of the set. The set begins with one byte, the number of songs, then one two-byte offset per song to its header. The song address (15.10.2) points at the set, and a set export adds one byte at start + 17, the **song number** (0 for the first), which the game writes before calling Start; a single-song export has no such byte. A single song is never stored as a set.
4. **Scratch bytes lent to the game.** The player marks the part of its working memory that holds nothing from one Play call to the next (for example the register buffer). The .asm names the range with two `EQU`s, `{prefix}scratch` and `{prefix}scratch_size`, the ready check gives it, and the game may use those bytes between Play calls (not from an interrupt that can land inside Play). The player is arranged so this range is as large as it can be without costing time.
5. **Bank 7 above the second screen.** The song data (data only, never player code) may be placed in bank 7 from 56,064 to 65,535, the 9,472 bytes above the second screen [C], or anywhere in a bank the game does not use (15.10.2). On the 128K, banks 1, 3, 5 and 7 are slower to read [P]; the time model counts the song's reads at the bank's speed and the ready check's slowest frame includes it. This overrides the "bank 7 not used" rule of `stream-player-spec.md` (version 1.5, bank order) for song data the user places; the stream player's own bank order for a banked .tap is unchanged.

### 15.10 Placing the player and song anywhere (D0k, 25 November 2026)

D0k: the player and song must run wherever in memory the user wants to place them. Song data is already the same at any address (every offset counts from its own first byte). The player, the song and the working memory are placed separately:

1. **Any RAM address.** The block may start at any address from 16,384 up, provided it ends at or below 65,535. Only ROM (below 16,384) and running past 65,535 are refused. Warnings in amber, not refusals: the block or working memory overlaps the screen (16,384 to 23,295) or the system variables (23,296 to 23,754) [P]; part of it lies below 32,768, which is slower on the 128K [P], and the slowest frame is worked out for the address chosen; part of it lies at 49,152 or above, which is paged memory, so the game must have the right bank in when it calls Play.
2. **The song apart from the player.** A two-byte **song address** follows the game extras at start + 15 (`game-extras.md`). The export sets it to the first byte after the player, where the song is when it is placed with the player. The game may write another address there before calling Start: the song (or song set) can then be anywhere, in any bank, and a game can switch songs by writing a new address and calling Start. Start reads it once and the player keeps the song's base in working memory. Cost [A]: about 10 bytes of player code and no time per frame (offsets were already added to a base).
3. **Working memory at any byte.** Two builds of each player: the current one, whose working memory starts at a multiple of 256 (its high byte is patched, smaller code), and a build whose working-memory addresses are full 16-bit values moved like the code addresses. The exporter uses the 256 build when the chosen address is a multiple of 256, and the any-byte build otherwise. With the field left empty, it places the working memory where the total memory used (code, data, gap and working memory) is smallest, which may be straight after the data with the any-byte build.
4. **The .tap.** In Pro, the user may choose the address the .tap loads the player at and, separately, the address it loads the song at (D0k, 25 November 2026: "the player and the song data placed separately if required"), each with the same checks as point 1. When they differ, the .tap carries the song as its own CODE block and the start program sets the song address (point 2) before calling Start. The default is unchanged: the song straight after the player, one block. Banks used by a banked .tap stay at 49,152.

### 15.11 Larger players always play smaller players' data (D0k, 26 November 2026)

D0k: "always select the smallest player for the file, but ensure the larger players will ALWAYS play the data from the smaller players."

1. **The smallest player is always chosen** for each file (15.6, 15.7, EXP-011), as now.
2. **Players nest.** Every build of the compact player is a set of features (the trimmed parts of M5.9, the items of 15.2 to 15.4, the layouts of 15.9.1 and 15.9.2, events, volume and fade). A build whose set contains another build's set must play every song data that the smaller build plays, frame for frame the same. The "Any song" build (game-export.md) contains every set, so it plays every song data of this form.
3. **The data says how it is laid out.** A trimmed player may read only one layout, but a larger player that holds more than one must be able to tell which a song uses. So each layout item of 15.9 (and any later one) is marked in the song data itself, in spare bits of the header where there are any (for example the high bits of a count that never needs them), and only where none is spare by one added header byte. The exporter uses the spare-bit way wherever it can; the implementer records which bits in the ADR. Whatever a song's data uses that a player lacks, the player must not be given it: the ready check's `export.needs` line names it.
4. **Later versions read earlier data.** A player of a later version of this form plays every song data written by an earlier version, frame for frame the same. A format change that would break this is not made; a new item is added beside the old ones instead.
5. **Tests:** every test song exported with its trimmed player; its data, taken out of the file, played by every larger build (each single added feature, every feature, and "Any song") gives the same frames on both machines. When version 1.6 or later exists, every earlier test file's data plays the same in its player.


## 16. Sound effects in game builds (version 1.6, approved by D0k, 30 November 2026)

Requirements: SND-006 (effects and an effect bank), VCH-011 (the planner chooses the channel), EXP-006 (songs and effects with one player). Our own design; no other player or effect format was read for it. Revised 29 November 2026: channel lists per frame, as the engine measured them smaller. The behaviour a game sees is added to `docs/design/game-extras.md` when D0k approves this section.

### 16.1 What a game gets

A game build may carry an **effect bank** beside the song or song set. The game asks for an effect by number; the player plays it on one channel, chosen from the song data at that moment as the channel where the effect does the least harm, and the music carries on around it. When the effect ends, that channel returns to the music on the next frame, with everything the music did meanwhile already in place (the music never stops or waits: its rows, sounds, slides and the frame count go on as if the effect were not there).

### 16.2 Entry point and bytes (approved by D0k, 30 November 2026)

| Address | Size | Name | Read or write | Meaning |
|---|---|---|---|---|
| start + 18 | 3 | Effect | call | Plays the effect whose number is in register A (1 to the bank's count). A = 0 stops the effect now playing. Any other register is kept as `game-export.md` 3 requires of Start and Stop. Safe under a running interrupt in the same way as Start (`game-export.md` 3) |
| start + 21 | 1 | Effect now | read | The number of the effect playing, 0 when none. Start and Stop set it to 0 |
| start + 22 | 1 | Effect channel | read | 0, 1 or 2 for A, B or C while an effect plays; undefined when none |

These follow Song number (start + 17), present or not: in a single-song build start + 17 is kept as one spare byte so the addresses are the same in every effect build [A]. A build with no effect bank has none of these bytes.

### 16.3 The effect bank

1. One header byte: the number of effects, 1 to 255.
2. A table of two-byte offsets, one per effect, each counted from the first byte of the bank (low byte first), so the bank plays at any address like the song (15.10).
3. Each effect: one byte, its length in frames (1 to 255), then one frame item per frame.
4. A **frame item** is one byte, then the values its bits ask for:

| Bits | Meaning |
|---|---|
| 0 to 3 | The channel's volume this frame, 0 to 15 |
| 4 | Tone on |
| 5 | Hiss (noise) on |
| 6 | A new tone period follows: two bytes, low byte first, 12 bits used |
| 7 | A new hiss period follows: one byte, 5 bits used |

A period not given keeps the effect's last one; the first frame of every effect gives every period it uses. Effects never use the hardware envelope.

5. Effects with the same frames from some frame to their end share those frames (as 15.1's shared endings), where that saves bytes. The exporter chooses.

### 16.4 Which channel (VCH-011)

1. The engine works out, for every frame of every song, the channel an effect may take with the least harm (the planner's data, built for M4.25).
2. The exporter stores it in the smaller of two forms, marked in the header (15.11.3): **runs** (two bytes each: the channel in the top 2 bits, the run's length less one in frames in the other 14; ended by #FF #FF), counted over the song's frames from its first frame; or **2 bits a frame** (0 A, 1 B, 2 C; four frames a byte, first frame in the lowest bits). Measured on the demo song: 4 bytes as runs against 928 at 2 bits a frame; the examples 4 to 396 bytes as runs [M, 29 November 2026]. At the song's loop the player goes back to the run (or byte) holding the loop frame, whose place the header gives.
3. When the game calls Effect, the player reads the entry for the frame playing at that moment and keeps that channel until the effect ends (an effect never moves channel).
4. A song with no lists (data from before 1.6, or an export that left them out to save bytes) plays every effect on the channel named in the header's effect-channel bits: channel C unless the user chose another in the export [A]. Where the header's flags have no spare bit, the exporter always writes the lists.

### 16.5 What the player writes while an effect plays (approved by D0k, 30 November 2026)

For the effect's channel, on each frame of the effect, after the music's values for the frame are worked out and before any register is written:

1. The channel's tone period registers take the effect's tone period.
2. The mixer's tone and hiss bits for that channel take the effect's bits for the frame.
3. If the effect has hiss on this frame, the shared hiss period register (R6) takes the effect's hiss period, for every channel: the music's hiss on the other two channels uses the effect's hiss period while the effect plays [C: the chip has one hiss period].
4. The channel's volume register takes the effect's volume, with the envelope bit off, so a music buzz on that channel is silent until the effect ends. The envelope period and shape registers are left to the music.
5. The music volume and fade of section 14 do not lower the effect: a game that ducks the music hears its effects at their own level.
6. **One effect at a time.** Calling Effect while one plays stops the old one at once and starts the new one, on a newly chosen channel.
7. After the effect's last frame, Effect now becomes 0 and the next frame writes the music's own values for that channel.

### 16.6 Builds, size and time

- The effect code is built in only when the export carries an effect bank. It nests by 15.11: every larger build plays the effect data of a smaller one.
- Targets [A], to measure: effect code under 150 bytes; extra time under 600 T a frame while an effect plays, and under 40 T when none plays; the longest Play call with an effect still within NFR-005.
- The ready check reports the bank's size, the channel lists' size and the effect code's size apart.

### 16.7 Tests

1. Every effect of a test bank, started on every row of a test song: the frames written equal the app's frames for the song with the effect mixed in by these rules, on both machines.
2. The channel chosen equals the channel list's entry for the frame at the call, in both forms and across the loop.
3. An effect started while another plays: the new one's first frame follows the old one's last written frame with no frame of music between.
4. Start mid-effect: no effect values written after it. Stop mid-effect: the effect carries on over silence to its end, then the silence is written back and nothing more (D0k, 20 December 2026). After a song with no loop has ended, Effect still plays.
5. The music's own frames, with the effect channel taken out, are the same with and without effects.
6. The data of a 1.5 song plays the same in a 1.6 effect build (15.11.4).

## 17. True tempo: the speed pattern (version 1.7, 2 December 2026)

Requirement EDT-020 (D0k, 1 December 2026): every song plays at the tempo asked for. Where a tempo is not a whole number of frames a row, rows take two neighbouring speeds in a fixed repeating order (for example 6, 6, 6, 7) so the beat stays true. This section says how the compact form stores that order. It is our own design; no outside source was read.

### 17.1 The new setting item

| Byte | Extra bytes | Meaning |
|---|---|---|
| `#ED` | 1: count n, 2 to 64; then n bytes: the speeds, each 1 to 255 | **Speed pattern:** from the row that carries it, the rows take these speeds in turn, one entry a row, starting with the first, and start again at the first after the last |

Rules:

1. **When it takes effect:** on the row that carries it, the same as `#E6` (10.3).
2. **It is global,** like a speed change: it may be written in any track. Where more than one track sets a speed or a speed pattern on the same row, the last one read wins, in the order A, B, C. The exporter writes it in one track only.
3. **It runs on across pattern ends, positions and the loop:** the count of rows is never reset by a new pattern or by looping, so the beat stays true through the whole song and its repeats. Only a new `#ED` (which starts again at its own first entry) or an `#E6` (which ends the pattern: every row then takes that one speed) changes it. **At the loop** (2 December 2026), the tempo in force at the loop position is put back: where the speed or pattern in force at the song's end differs from the one at the loop position's first row, the exporter writes that row's `#E6` or `#ED` there, and the sequencer does the same.
4. **The header's speed** (offset 0) is the speed of the song's first row. Where the first row carries an `#ED`, the header holds its first entry.
5. **The player's work per row:** when a row's frame countdown runs out, the next row's speed is the next entry of the pattern. The countdown, the order within a row and every other rule of 10.3 are unchanged.
6. **The app's sequencer does the same,** row for row, in Simple and Pro, live, in WAV and in stems (rule 6 of the project: what you hear is what exports). The player test (section 12) is the judge, as for every other item: the same chip values as the app on every frame, over at least two passes of the longest speed pattern in the song and over the loop.

### 17.2 What the exporter writes

1. **Which speeds:** the speeds and their order come from the sequencer (EDT-020), a run of 64 or fewer whose length divides the song's block length (the greatest common divisor of the lengths of the blocks it plays), so every block and the loop start at the same place in the run: the shortest such run within 0.1% [A] of the tempo, else the shortest within 0.25% [A], else the closest such run (D0k, 2 December 2026). Blocks then stay shared and one `#ED` serves the whole song, worked out for the frame rate of the machine the export is for: about 50.02 frames a second on the 128K and about 48.83 on the Pentagon (stream-player-spec.md, timing). The same song therefore has a different pattern for each machine, and the exporter report states the machine it was made for.
2. **A tempo that is a whole number of frames a row** is written exactly as in 1.6: `#E6` where the speed changes, and no `#ED`. Songs without a speed pattern are byte for byte unchanged.
3. **Otherwise** the exporter writes whichever is shorter for the song, and both must play identically: one `#ED` (2 + n bytes) on the row where the tempo starts, or `#E6` on each row where the speed changes. A tempo change later in the song writes a new `#ED` or an `#E6` on its row.
4. **Player code:** the code that reads `#ED` is part of the player only when the song uses it (15.6), in the full, lite and game builds alike. The implementer measures and reports its size in bytes and its cost in T states on the slowest frame [to measure]; the ready check's slowest frame includes it.
5. **The ready check** shows one line with the bytes the tempo costs (the `#ED` items plus the player code), and only when it costs any (EDT-020).

### 17.3 Builds and earlier data

`#ED` is one more feature in the sets of 15.11.2. The exporter picks a build whose set includes every item the song uses, so a build without `#ED` never meets it; the "Any song" build includes it. Every build that includes it plays all earlier data unchanged (15.11.4), and the nesting tests of 15.11.5 cover it.

### 17.4 Tests

1. Each of the 14 shipped songs exports byte for byte as in 1.6 when its tempo is a whole number of frames a row.
2. A song at 120 beats a minute, 4 rows a beat, on the 128K: the frames per row average to the tempo with an error under 0.1% over a bar [A]; the player matches the app on every frame for 3 passes of the pattern and over the loop.
3. The same song exported for the Pentagon gets its own pattern and also matches the app on every frame at that machine's frame rate.
4. A pattern set in one position carries on unbroken into the next position and across the loop.
5. `#E6` after an `#ED` ends the pattern on the row that carries it.
6. Where `#E6` on every changing row is shorter than one `#ED`, the exporter writes `#E6`, and both forms give the same chip values.


## 18. Lane sounds (version 1.8, 3 December 2026)

Requirement SND-027 (D0k, 3 December 2026, release 1); design `docs/design/sound-lanes.md`. Our own design. The idea of sounds made of separately looping lanes was taken from a tracker's published user documentation; no player, tracker or format source was read. Songs with no lane sound are byte for byte the same as in 1.7.

### 18.1 Marking a lane sound

In the sound's first byte (section 6), bits 6–7 = 3 (unused until now) marks a **lane sound**. Bits 0–5 are then the **lane mask**: bit 0 Volume, 1 Switches, 2 Pitch, 3 Noise, 4 Buzz, 5 Buzz shape. There is no loop byte; the lanes follow straight after, in mask order, only those whose bit is 1.

### 18.2 One lane

| Byte | Meaning |
|---|---|
| 0 | Bits 0–5: number of steps minus 1 (1 to 64). Bit 6: keep (Pitch, Noise, Buzz only; 0 for the others). Bit 7: hold (1 = stays on its last step; 0 = loops) |
| 1 | Loop step (present only when bit 7 is 0) |
| 2… | The steps |

Steps by lane:

| Lane | Step size | Meaning |
|---|---|---|
| Volume | 1 byte | Bits 0–3 volume 0–15; bits 4–5 slide: 0 none, 1 one step down, 2 one step up; bits 6–7 0 |
| Switches | half a byte, two steps a byte, first step in bits 0–3 (an odd count leaves bits 4–7 of the last byte 0) | Bit 0 tone, bit 1 noise, bit 2 buzz may sound, bit 3 buzz restart |
| Pitch | 2 bytes, low first | Signed offset added to the note's period |
| Noise | 1 byte | Signed offset, −16 to +15 |
| Buzz | 1 byte | Signed offset added to the buzz period, −128 to +127 |
| Buzz shape | 1 byte | 0–15: write this shape; `#FF`: no write |

### 18.3 What the player does each frame

1. At a note's start every lane's step counter is 0 and the keep totals are 0.
2. Each frame it reads each present lane's current step; an absent lane gives its default (Volume 15 with no slide; Switches tone only; offsets 0; no shape).
3. Those values form one line with exactly the fields of a four-byte line (section 6), keep marks taken from the lanes' keep bits, and the line is applied exactly as section 10 applies a sound line.
4. Buzz shape, then buzz restart, are applied after the note's own buzz settings, only on a channel whose buzz is on: a shape value is written to the shape register; a restart writes the current shape again.
5. Each lane then moves on: next step; after its last, to its loop step, or stays if it holds. A held step adds no keep total again.

### 18.4 The exporter

- A lane sound whose frames repeat within 64 lines and uses no shape or restart step is written as a table sound (section 6) when that is no larger; otherwise as a lane sound.
- Lanes equal to their default are left out of the mask.
- The lane code (about the size of the sound-line code, to measure) is in the player only when the song has a lane sound (EXP-011). The slowest frame stays within NFR-005 for Game-safe exports; the implementer measures the worst case: three channels with six lanes each.

### 18.5 Tests

- Every lane alone and in combination, loop and hold, keep on and off, odd switch counts, shape and restart: the player's chip values equal the app's on every frame (section 10's test).
- A table sound turned into lanes and back gives the same frames.
- A song with no lane sound is byte for byte the same as in 1.7.

## 19. Moves: curves on the note or the buzz (version 1.8, 3 December 2026)

Requirement EDT-021 (D0k, 3 December 2026, release 1); design `docs/design/pro-grid.md` section 6. Our own design; the idea of effects that follow a drawn table came from a tracker's published user documentation; no player, tracker or format source was read. Songs with no move are byte for byte the same as without this section.

### 19.1 Where a move is stored

A move is stored as a **lane sound** (section 18) whose mask holds only the Pitch lane (mask `#04`), in the sound table, so it needs no table of its own. The exporter renumbers moves into the sound table after the song's sounds; a move used by no row is not stored. Vibrato is written as a move: a 16-step curve the exporter makes from the depth (the app's curve, so the frames are the same).

### 19.2 Setting items

| Byte | Extra bytes | Meaning |
|---|---|---|
| `#EE` | 1: bits 0–3 frames per step minus 1 (1 to 16), bit 4 target (0 note, 1 buzz), bits 5–7 0; 1: sound table entry of the move | **Start a move** on this channel's note or buzz from this row |
| `#EF` | 1: target (0 note, 1 buzz) | **Stop the move** on that target |

### 19.3 What the player does each frame

1. A move on a target replaces any move already on that target of the channel. It starts at step 0; a frame counter counts the frames per step.
2. Each frame, after the sound, ornament, slides and follow-the-note are worked out, the move's current step is added to the tone period (note target) or the envelope period (buzz target; on channels sharing the one buzz, the last channel in A, B, C order that has a buzz move wins, and the exporter warns where two do).
3. When the frame counter reaches frames per step, the move goes to its next step, its loop step after the last, or stays on the last if it holds.
4. New notes, sounds and ornaments do not restart or stop a move. `#EF`, another `#EE` on the same target, or the song's loop back to its loop position (moves reset there) stop it.

### 19.4 Tests

Each effect on note and buzz, every frames-per-step, loop and hold, replacement and stop, two channels with buzz moves, and the loop: the player's chip values equal the app's on every frame (section 10). The move code is in the player only when the song uses a move (EXP-011); the slowest frame stays within NFR-005.

## 20. Noise order (version 1.10, 9 December 2026)

A song may name its **noise order**: the order in which the three channels set the chip's one noise period in a frame where more than one channel asks for noise; the last channel in the order wins. The default order is A, B, C (C wins), which every song had before. An imported SQT song names C, B, A (A wins), as its own player does.

- **Data:** a song whose order is not the default carries the layout mark, bit 2 of the layout byte (15.11.3), and one byte, the last of the header: the order, as the index of one of the six orders of A, B, C (0 = A B C, the default, never written; 1 = A C B; 2 = B A C; 3 = B C A; 4 = C A B; 5 = C B A).
- **Player:** each frame, where two or more channels ask for noise, the noise period written to register 6 is the one from the channel last in the song's order. Nothing else changes.
- **Trimmed player (EXP-011):** the code for this is included only in a player whose songs name a non-default order; every other player is byte for byte as before.
- **Larger players play smaller players' data:** a player with the code plays a song without the flag in the default order.
- **Tests:** the exporter writes the byte only where the order changes a frame; the compact form of an imported SQT song plays every frame as the app, on both machines, in the Z80 core.

## 21. Room kept for later items (13 December 2026)

Requirements ENG-016 (a common base for every machine format, room for more than one chip and for timed events), ENG-017 (the sampled drum track, switchable), ENG-014 (timer effects), EXP-008 and EXP-011. Our own design. The format reference, section 8.20, has the same table for readers of the files.

**Rule.** Each code and bit below is written only by a song that uses what it is kept for, and only once the section that builds it exists. A song that uses none of them is byte for byte as in 1.10, and its player holds no code for them (EXP-011). Each later item raises the version (15.1) to the lowest a reader must know to play it.

### 21.1 The longer item

| Byte | Extra bytes | Meaning |
|---|---|---|
| `#FE` | 1: kind; then the kind's bytes | **Longer item.** Kinds `#00` to `#7F` are followed by the number of bytes their own definition fixes; kinds `#80` to `#FF` by one length byte n, then n bytes. It applies to the row item that follows, unless its kind says otherwise. No kind is defined in 1.10 |

One-byte items take the other free codes (`#DF`, `#F0` to `#FD`), never `#FE`. The kinds belong to the common base: every machine format numbers them the same way, and the stream form's longer item uses the same numbers.

### 21.2 The second layout byte

The layout byte's bits 6 and 7 hold the effect channel as 0, 1 or 2 (16.4). The value 3 means **a second layout byte follows** straight after the first; the rest of the header comes one byte later. In the second byte:

| Bit | Meaning |
|---|---|
| 0, 1 | The effect channel (16.4) when bits 6 and 7 of the first byte carry the mark; 0 when the song has no effect bank |
| 2 | Kept for the sampled drum track (21.3) |
| 3 | Kept for timed voices (21.3) |
| 4 | Kept for a second chip (21.3) |
| 5 | The release table (section 22) |
| 6 | 0 |
| 7 | Kept: a further layout byte follows, by the same rule |

A song that needs none of bits 2 to 7 is written without the second byte. The header's added bytes come in the order of their bits: the effect offsets, the noise order byte, then those of the second byte. In a song set (15.9.3) the second byte follows the same rule.

### 21.3 Where each later item sits

| Item | Song data | Player |
|---|---|---|
| Sync events | The event item `#E8` (section 14): one value a row for the program playing the music. Nothing new | Game builds store it as section 14 says; how a stand-alone build for demos hands it on is the player's, not the data's |
| Effect slots | Nothing in the song data | Fixed-size places between sample writes, in the player that plays the sampled drum track; their count and size are set at export and given in its entry block |
| The sampled drum track (ENG-017) | Second layout byte, bit 2: each pattern has a fourth track, and the header's added bytes give where the samples are. The fourth track's items, the sample table and the rates are specified when the track is built | A part of the player, present only when the bit is set. A song with the track switched off has no bit, no fourth track, no samples and no sample code |
| Timed voices (ENG-014, v2) | Second layout byte, bit 3, and longer item kinds to start and stop a voice | The player that owns the frame (ENG-014) |
| A second chip (v2) | Second layout byte, bit 4: each pattern has three more tracks, and longer item kinds where a row needs to name the chip | The channel code run for the second chip, as a switched part |
| The machine byte | In the .xay file head only (15.1: file layout bit 3, then one byte): which Spectrum-family machine the data was made for. Never in the song data | None |

### 21.4 Tests (when the first reserved item is built)

1. Every shipped song and test song: the same song data, .xay, .tap, .tzx and .asm bytes as before, on both machines.
2. A song using the second layout byte with an effect bank and no lists: the effect channel read from bits 0 and 1 of the second byte gives the same frames as the same song with it in bits 6 and 7 of the first.
3. A reader of 1.10 given a file with a reserved bit or a later version refuses it with its reason.

## 22. Release after the note ends (version 1.11, 18 December 2026)

Requirement FMT-036 (D0k, 18 December 2026), with FMT-032. Our own design. Songs that use no release are byte for byte as in 1.10, and their player holds no code for it (EXP-011).

### 22.1 Data

| Byte | Extra bytes | Meaning |
|---|---|---|
| `#F0` | none | Row item: **release** the note at its sound's release length |
| `#F1` | 1: bits 0-3 frames a step, 1 to 15; bits 4-7 0 | Row item: **release** the note at this length, for this note only |
| `#F2` | 1: whole fade in frames, 1 to 255 | Row item: **release** the note so it is silent exactly this many frames later, for this note only (a fade drawn on the note) |
| `#F3` | 2: whole fade in frames, 256 to 65,535, low byte first | As `#F2`, for a longer fade |

**Release table.** Bit 5 of the second layout byte (21.2) marks it; the header's added bytes gain its 2-byte offset, after those of bits 0 to 4. One byte a sound, in sound-table order: bits 0-3 frames a step (0 = no release: `#F0` then cuts as a note off does); bits 4-7 0, kept. A song whose releases all carry their own length (`#F1`) has no table.

### 22.2 What the player does

1. On `#F0` or `#F1` the release's **start level** L is the level the channel's sound gave on the frame before the release, taken before the channel volume (section 9) scales it. The fade works on that sound level; the channel volume then scales the faded level on each frame, as it does for a held note.
2. **The release frame itself steps down.** The first step is taken on the release frame (the level is L minus 1 there, for n from 1 to 15), then one more step every n frames, never below 0. The sound's pitch, switches and noise lanes move on as before. **The buzz lane plays only while the note is held:** it stops where the note's hold ends, and the level falls from there.
3. At 0 the channel is as after a note off. A new note, a note off or another release ends the release.
4. A release length of 0 (from the table) cuts at once, as a note off.
5. On `#F2` or `#F3` with D frames, count the release frame as frame 1. On frame k (k from 1 to D) the level, before the channel volume, is the start level L times (D minus k), divided by D, **rounded up** (the smallest whole number not below it); from frame D it is 0. The note is therefore silent on exactly frame D, whatever L is, and never before it (rounding down would go silent early). Example [C: L 15, D 1,000]: frame 1 is ceil(15 x 999 / 1,000) = ceil(14.985) = 15; frame 67 is ceil(15 x 933 / 1,000) = ceil(13.995) = 14; frames 934 to 999 are level 1 (frame 934: 15 x 66 / 1,000 = 0.99, rounded up 1); frame 1,000 is 0. With D equal to L the frames are those of a release of 1 frame a step (L minus k). The player keeps a per-channel count of frames left and a running remainder (2 bytes a channel), and holds this code only in songs that use `#F2` or `#F3`.
6. **A song sound's release ends at its block's end.** The app stops a song sound's fade where its block ends; the exporter ends the release there, so a player that carries a release across blocks gets the note's end written for it. An instrument's note keeps its release into the next block, as the note does.

### 22.3 Tests

- Every library sound with a release, released at each frame of its attack and sustain, with and without `#F1`: the player's chip values equal the app's on every frame (section 10's test), on the 128K and the Pentagon.
- A song with no release is byte for byte as in 1.10, and its player holds no release code.
- `#F2` and `#F3`: for every start level 1 to 15 and lengths 1, 2, 14, 15, 16, 37, 255, 256 and 1,000 frames, the player's volume on every frame equals the app's, and the channel is silent on exactly frame D, on the 128K and the Pentagon.

## 23. Notes played over other notes (version 1.13, 20 December 2026)

Requirement FMT-037 (D0k, 18 to 20 December 2026; storage CH 809, no mark stored CH 810, sound CH 811), EDT-022, with FMT-036 and EXP-008. Our own design, written from the app's own rules; no player, tracker or format source was read. Songs that use no spare column are byte for byte as in 1.11, and their player holds nothing for it (EXP-011).

### 23.1 The rule the app plays (the sequencer's rule; every export matches it frame for frame)

1. A channel has its line and up to four **spare columns**. A note in a spare column is an **over note**, known by its column; no mark is stored (CH 810). Each column has its own full channel state and runs every frame as if alone: sound lines or lanes, ornament, slides, keep totals, moves, on-and-off, releases, the notes that fall due.
2. The over note is heard over the line, newest spare note first (CH 811). Each frame, the sounding spare column whose note started latest wins the channel (two on the same frame: the rightmost); with none sounding, the line. Sounding is a level above 0 or the buzz on, so a silent frame inside an over note lets what is under it through on that frame, the line when no other spare note sounds.
3. Each column keeps its own settings and moves. Noise is the heard column's. Every column's buzz settings reach the chip when read, the hidden line's included, so the line is exact when it comes back (CH 811).
4. At the loop, state is kept (10.2 point 5) except moves, which reset (19.3 point 4) in every column.
5. Drum hits keep their own rules. A game sound effect covers the channel as 16.1 says, and the music, every column included, runs on underneath it: no rule here.
6. An over note stays on its channel in every export. The offer to move a clash to a free channel is the app's edit of the song, made by the user's choice; the player never moves a note.
7. **The hand-back blend** (D0k, 21 December 2026, CH 839, chosen by ear from the listening page). When an over note's written length ends and the channel goes back to what is under it (not a silent frame inside the note), the hand-back takes 3 frames. On the k-th of those frames (k = 1, 2, 3) the over note's level is its last held level times (4 - k) / 4 and the line's level is its own level that frame times k / 4, both rounded as the release fades round (22.2); the louder of the two is heard, with its own pitch, noise and mixer bits (a tie goes to the line). After the 3 frames the line plays as itself. The over note's own release is not played. If the line under it has the buzz on at the hand-back, there is no blend: the hand-back is as before (D0k's picks on the buzz rows). Over a silent line the over note fades out over the same 3 frames. Nothing is stored for it; the exporter writes the heard frames as 23.2 says, so the player holds no code for it [M: size study of 21 December 2026, 0 player bytes, the seven listening-page songs 2 bytes smaller together].

### 23.2 How the exporter writes it

1. **The planned-song fitter.** A song with any note in a spare column is fitted as a planned song (ADR-0023; the exporter's check `compactNeedsFit` already sends such songs there): the fitter plays the song through the app's sequencer and writes what the channel plays as cells of three channels, each note's heard frames as sound lines, and is used only where every register of every frame, the loop frame and the event markers equal the app's. The player sees ordinary notes; it does not know that columns exist.
2. **Where it does not fit**, the stream form is used (section 11 point 8). Either way the export is exact.
3. **The loop.** The fitter's check includes the loop frame. A loop that does not settle (every column's vibrato age, keep totals and held notes go on growing, so a second pass may differ from the first) follows section 11: the loop's positions written a second time, and the report says so if the third pass differs too. The copies are not certain to end; no rule here promises they do.
4. **Size first (EXP-008).** The exporter keeps the smaller of compact and stream, as for any song (section 11 point 8).

### 23.3 Data

No new item. Bytes `#F4` to `#F7` stay unused (1.12's over, resume, drop and way items are withdrawn); the release table's bits 4-7 stay 0 (22.1).

### 23.4 What the player does

Nothing new. Over notes and the line underneath have been written by the exporter as the notes the channel plays.

### 23.5 Cost

| Item | Figure |
|---|---|
| Player code | 0 bytes new [C: no new item] |
| Working memory | 0 bytes new [C: no new item] |
| Data | The fitter's sound lines for the heard frames: a hand-back that cannot share a sound with an earlier note gets a sound of its own (ADR-0023 consequences: "a wobble whose phase differs from note to note gives each note a sound of its own") [A until measured; J6d measures it on the test songs of 23.8] |
| Time | As any song of cells [C: no new item] |
| Game build | Nothing new [C: 16.1 already runs the music under an effect] |

### 23.6 A later option, not in 1.13: a resume item

Kept only as a measured option: added to the spec, with an ADR, only if a measured export of the 23.8 test songs comes out smaller with it than through the fitter (EXP-008), counting the player code it adds. Its shape, from revision 1 of this section, with the review's corrections:

1. A setting item (one of the free bytes `#F4` to `#F7`) before a row item's note: the note begins part-way through, at given positions (sound line or each lane's step, ornament step, release state, slide or glide reached, keep totals, running counters), and optionally after the over note's release.
2. **An exact fade needs its total length** (22.2 point 5 gives frame k's level as L x (D - k) / D): the item must carry D (2 bytes) as well as the frames left, not the frames left alone.
3. It cannot hold a one-form sound's vibrato age or a buzz sweep's place; songs with one-form sounds keep the fitter's route, where a hand-back is a new note starting part-way into its sound with `#E2` (start line).
4. Data a hand-back, every flag set [C]: 2 (item and flags) + 21 for the positions (1 + 1 + 2 + 3 + 5 + 4 + 4 with D + 1) + the setting items that differ (0 to about 6 [A]) + 1 for the note = up to 30 with a table sound; 35 with six lanes [C: 5 more lane bytes]. (An earlier draft gave "2 to 26": it left out the setting items and the note, and had no D.)
5. Player code about 150 to 270 bytes [A: never built], working memory 2 bytes a channel for the after-release wait [C: one data pointer]. The working-memory saving against 1.12 given in revision 1 (110 bytes) is dropped: it was computed from 1.12's own A figures for something never built.

### 23.7 Other channels and later machines

1. **The beeper `b1`** (ENG-015): the same rule (23.1) on its one channel; the beeper's export path takes it when it is written (J10c).
2. Later machines' channels (more chips, the Next) take the same rule (ENG-016).
3. **The stream form** (`stream-player-spec.md`) records the chip's frames, so it holds over notes with no change.

### 23.8 PT3 export

As for extra columns today: PT3 only where the result is exact (EXP-012); otherwise the ready check says so, as for any feature PT3 cannot hold.

### 23.9 Tests

1. For library sounds as the line, an over note covering it from frames of its attack, sustain and release, for 1, 2, 7, 64 and 300 frames: the export's chip values equal the app's on every frame, 128K and Pentagon.
2. An over note with a silent frame inside it (the line is heard on that frame). Line notes falling due while hidden (one, several, the last ending before the hand-back); the line silent at the hand-back; the line mid-release at the hand-back (stepped and exact fades); an over note with a release tail.
3. Four stacked over notes, newest heard, each lower one heard again in time; two in one spare column with and without a gap; a tie on the same frame.
4. Lanes looping at different lengths, with keep totals; slides and glides part-way; on-and-off part-way; each column's own move (an over note's vibrato effect does not carry onto the line); buzz set by the hidden line while a plain over note sounds, and while a buzzed one sounds.
5. An over note across a block boundary; a block at two places; the loop with an over note across it, for three loop passes, moves reset at the loop in every column.
6. A game build: an effect over an over note, over a hand-back and ending on a hand-back frame.
7. A song that does not fit the fitter goes to the stream form and is exact.
8. A song with no spare-column note is byte for byte as in 1.11.
9. The measured data size of the test songs, recorded for 23.6.
