# PT3 format and playback: clean-room specification

Version 1.13 · 18 December 2026 (16.4: PT3 offered from the cells' fit; tuning from the note tables only is reported, any other difference means no PT3; never a nearest file; imported PT3 unaltered) · (section 16.4: PT3 as widely as possible; best table by largest leftover, older set allowed, a tuning warning, line splits, sample sharing) · spec writer session · roadmap M2.3 · requirement FMT-001.

For the implementer of `src/formats/pt3.js` and the PT3 path of `src/core/sequencer.js`. Build from this document only. Do not open any existing PT3 player or tracker source. If something here is unclear or seems wrong, ask in the collaboration inbox; do not guess and do not look it up in someone else's code.

This document describes data layouts and behaviour in prose and tables. It contains no code, and its names for things are our own.

**Confidence marks.** Each section is marked:
- **[A]** confirmed against the public format description listed in section 12;
- **[B]** described from the spec writer's knowledge of how reference playback behaves, not re-checked this session. Treat as correct for the first build, and expect corrections from the black-box comparison (section 11).
- **[V]** not known well enough to state. The value must be captured by black-box test before that part is built.

## 1. What a PT3 file is  [A]

A PT3 file (Pro Tracker 3.x; also written by Vortex Tracker II) holds one song for one AY/YM chip: three channels (A, B, C), up to 31 samples (per-frame instrument tables), up to 16 ornaments (per-frame note-offset tables), a set of patterns and a position list saying which pattern plays when. All multi-byte numbers are little-endian unless this document says otherwise. All "pointers" are byte offsets from the start of the file.

Playback is driven by a frame tick (normally 50 a second). On each tick the player may read new pattern lines, then works out the 14 chip register values for that frame.

## 2. Header  [A]

| Offset | Size | Field | Notes |
|---|---|---|---|
| 0x00 | 13 | Signature | The text `ProTracker 3.` Files saved by Vortex Tracker II instead start with the text `Vortex Tracker II 1.0 module: ` (30 characters filling 0x00–0x1D). Accept both on import. |
| 0x0D | 1 | Version character | A digit character. Its value (character minus `0`) is the format sub-version: 3.**x**. If it is not a digit from 0 to 9 (as in the Vortex signature), treat the version as 6. |
| 0x0E | 16 | Text | ` compilation of ` (with the Vortex signature these bytes are part of that signature) |
| 0x1E | 32 | Song name | Text padded with spaces |
| 0x3E | 4 | Text | ` by ` |
| 0x42 | 32 | Author | Text padded with spaces |
| 0x62 | 1 | Padding | A space |
| 0x63 | 1 | Note table number | 0–3 (section 8) |
| 0x64 | 1 | Speed | Frames per pattern line at the start of the song |
| 0x65 | 1 | Number of positions | Count of entries in the position list |
| 0x66 | 1 | Loop position | Index in the position list to continue from when the song ends |
| 0x67 | 2 | Pattern table pointer | |
| 0x69 | 64 | Sample pointers | 32 two-byte pointers, for samples 0–31. Sample 0 is not normally used; unused entries are 0. |
| 0xA9 | 32 | Ornament pointers | 16 two-byte pointers, for ornaments 0–15. Ornament 0 is the "no ornament" table. |
| 0xC9 | varies | Position list | One byte per position, ending with a byte of 0xFF |

Note: the public description gives the sample pointer base one byte later in one place and at 0x69 in its table; 0x69 is correct (64 bytes from 0x69 end exactly where the ornament pointers start at 0xA9).

**Position list.** Each byte is a pattern number multiplied by 3. So the largest pattern number is 84. The byte 0xFF ends the list.

**Pattern table.** Six bytes per pattern: three two-byte pointers, for channel A, B and C in that order. The record for pattern *n* is at pattern table pointer + 6 × *n*. Each pointer leads to that channel's stream of pattern bytes (section 5).

**Recognising a PT3 on import (`isPT3`).** True when the file is at least 0xCA bytes long and starts with either signature text. Further sanity checks before parsing: the pattern table pointer and every non-zero sample and ornament pointer lie inside the file; the position list ends with 0xFF inside the file.

## 3. Samples  [A for layout, B for bit meanings]

At a sample's pointer:

| Byte | Meaning |
|---|---|
| 0 | Loop line: the line to go back to after the last line |
| 1 | Length: number of lines |
| 2… | The lines, 4 bytes each |

One sample line is played per frame while the note sounds. The four bytes of a line:

**Byte 0**

| Bits | Meaning |
|---|---|
| 7 | Volume slide on this line: 1 = change the channel's running volume offset by one step |
| 6 | Volume slide direction: 1 = up, 0 = down (only when bit 7 is 1) |
| 5–1 | A 5-bit signed number (−16 to +15), the "noise or envelope offset". What it applies to depends on byte 1 bit 7 (below). |
| 0 | Envelope mask: 0 = this line lets the hardware envelope sound (if the channel has the envelope switched on), 1 = envelope not used on this line |

**Byte 1**

| Bits | Meaning |
|---|---|
| 7 | Noise mask: 0 = noise sounds on this line, 1 = noise off. Also selects what the 5-bit offset does: noise on → it is a noise-period offset; noise off → it is an envelope-period offset. |
| 6 | Tone offset accumulates: 1 = this line's tone offset is added into the channel's running tone accumulator and stays for later lines |
| 5 | Noise/envelope offset accumulates: 1 = the 5-bit offset is added into the running noise offset (or running envelope offset) and stays for later lines |
| 4 | Tone mask: 0 = tone sounds on this line, 1 = tone off |
| 3–0 | Volume of this line, 0–15 |

**Bytes 2–3:** tone offset, a signed 16-bit number added to the note's tone period on this line.

The public description's bit list for these two bytes is partly different and marks one bit with a question mark. The table above is the reading to build; it is on the comparison list in section 11.

## 4. Ornaments  [A]

At an ornament's pointer: byte 0 = loop step, byte 1 = length, then one signed byte per step. Each step is a number of semitones added to the note on that frame. One step is played per frame.

## 5. Pattern data  [A for the byte table, B for the state changes]

Each channel of a pattern is a stream of bytes. The player reads bytes for a channel until it meets one that ends the line (a note, note-off, or end-of-line byte). Then it reads the parameters of any effects that were named on that line. A byte of 0x00 found where a new line of **channel A** would start means the pattern has ended; the song moves to the next position.

| Byte | Name | Following bytes | What it does |
|---|---|---|---|
| 0x00 | End of pattern | | Only meaningful at the start of a line on channel A |
| 0x01–0x09 | Effect marker | Parameters come later, after the line-ending byte | Marks that effect number (section 6) as present on this line. Remember the order in which markers appear. |
| 0x10 | Envelope off + sample | 1: sample number × 2 | Switch the channel's envelope off; set the sample; ornament step back to 0 |
| 0x11–0x1F | Envelope on + sample | 2: envelope period, **high byte first**; 1: sample number × 2 | Envelope shape = low 4 bits of the command byte. Set the envelope period, switch the channel's envelope on, restart the envelope shape, clear the envelope slide, set the sample, ornament step back to 0 |
| 0x20–0x3F | Noise | | Base noise period = byte − 0x20 (0–31). This is shared by all channels. |
| 0x40–0x4F | Ornament | | Ornament = low 4 bits; ornament step back to 0 |
| 0x50–0xAF | Note | | Note number = byte − 0x50 (0 = C-1 … 95 = B-8). Starts the note (below). **Ends the line.** |
| 0xB0 | Envelope off | | Switch the channel's envelope off; ornament step back to 0 |
| 0xB1 | Line spacing | 1: count | Sets how many lines this channel waits between reading lines: the count is the number of lines each following entry lasts (1 = a new entry on every line). It stays until changed. Before the first one in a song, see section 17. |
| 0xB2–0xBF | Envelope on | 2: envelope period, **high byte first** | Envelope shape = byte − 0xB1 (1–14). As 0x11–0x1F but without changing the sample. |
| 0xC0 | Note off | | Silences the channel (below). **Ends the line.** |
| 0xC1–0xCF | Volume | | Channel volume = low 4 bits (1–15) |
| 0xD0 | End of line | | Nothing changes; the current note carries on. **Ends the line.** |
| 0xD1–0xEF | Sample | | Sample = byte − 0xD0 (1–31) |
| 0xF0–0xFF | Ornament + sample | 1: sample number × 2 | Ornament = low 4 bits; set the sample; switch the channel's envelope off; ornament step back to 0 |

Bytes 0x0A–0x0F are not used.

**Starting a note** (0x50–0xAF). Remember the channel's previous note and its previous tone slide amount (the portamento effect needs them). Then: set the new note; sample line back to 0; ornament step back to 0; clear the running volume offset, the running noise offset, the running envelope offset, the tone accumulator, the tone slide amount and its counter, and the on/off effect; mark the channel as sounding.

**Note off** (0xC0). The same resets as starting a note, but the note is not changed and the channel is marked as not sounding (its volume is forced to 0 until the next note).

**After the line-ending byte.** Read the parameters for each effect marker seen on this line, starting with the last marker and ending with the first (section 6); each effect takes effect as its parameters are read. Then set the channel's wait counter to its line spacing. [M: reference player recording of a two-marker probe, 27 November 2026, all 96 frames equal; the earlier reading in marker order differed on 46. A second probe whose readings all sound different confirmed it on 29 November 2026: 64 of 64 frames equal.]

**Restarting the envelope shape.** Writing the shape register restarts the chip's envelope. The player must write it only on frames where an envelope command was read, never on other frames.

## 6. Effects  [A for the list and parameters, B for the behaviour]

The number stored in the file is not always the number the tracker shows on screen.

| In file | Shown in tracker as | Effect | Parameters, in order |
|---|---|---|---|
| 1 | 1 and 2 | Tone slide (glissando) | 1 byte: delay in frames; 2 bytes: signed step added to the tone period each time. Whether the tracker shows it as 1 or 2 depends on the sign of the step **[V: which sign is which]** |
| 2 | 3 | Portamento: glide from the previous note to this one | 1 byte: delay in frames; 2 bytes: ignored; 2 bytes: step size |
| 3 | 4 | Sample position | 1 byte: sample line to start from |
| 4 | 5 | Ornament position | 1 byte: ornament step to start from |
| 5 | 6 | On/off (the tracker calls it vibrato) | 1 byte: frames to stay on; 1 byte: frames to stay off |
| 8 | 9 and A | Envelope slide | 1 byte: delay in frames; 2 bytes: signed step added to the envelope period each time. Shown as 9 or A depending on the sign **[V]** |
| 9 | B | Speed | 1 byte: new frames-per-line for the whole song |

Markers 6 and 7 have no effect and no parameters.

**Tone slide (1).** Store the delay and the step. Start the slide counter at the delay. Mark the slide as "free" (it never stops by itself). Cancel any on/off effect. Version rule: if the delay is 0 and the version is 7 or later, the counter starts at 1 instead of 0 (so the slide still runs, every frame). In earlier versions a delay of 0 means the slide never advances.

**Portamento (2).** Store the delay; start the counter at the delay. Take the step size as a positive number. Work out the distance: the note-table period of the new note minus the note-table period of the previous note. The channel then goes back to sounding the **previous** note, remembers the new note as the target, and slides. In version 6 and later, the tone slide amount left over from the previous note is kept as the starting point; in earlier versions it starts from 0. If the distance minus the starting slide amount is negative, the step is made negative. Mark the slide as "to a target". Cancel any on/off effect.

**Sample position (3)** and **ornament position (4).** Set the current line or step directly.

**On/off (5).** Store both times. Start the on/off counter at the "on" time. Clear the tone slide counter and slide amount.

**Envelope slide (8).** Store the delay and the step; start the envelope slide counter at the delay. This is song-wide, not per channel.

**Speed (9).** Sets the song's frames-per-line from the next line onwards.

## 7. What happens each frame  [B]

**Step 1: line timing.** The song has a frame countdown. Each frame it goes down by one. When it reaches zero:
1. For channel A: reduce its wait counter by one. If that reaches zero, look at the next byte of its stream. If the byte is 0x00, the pattern has ended: move to the next position (after the last position, go to the loop position), point all three channels at the start of the new pattern's streams, and reset the base noise period to 0. Then read one line for channel A (section 5).
2. The same for channel B and then channel C (without the end-of-pattern check).
3. Set the frame countdown back to the current speed.

At the start of the song the countdown and every wait counter are 1, so the first line is read on the first frame.

**Step 2: each channel in order A, B, C.** If the channel is sounding:

1. **Tone.** Take the current sample line's tone offset and add the channel's tone accumulator. If the line's "accumulates" bit is set, store that sum back as the new accumulator. Work out the note index: the channel's note plus the current ornament step, held within 0–95. The tone period is: note-table value for that index, plus the tone sum, plus the tone slide amount, kept to 12 bits.
2. **Tone slide.** If the slide counter is above zero, reduce it by one. When it reaches zero: add the step to the slide amount and set the counter back to the delay. For a slide "to a target": if the slide amount has reached or passed the distance (in the direction of travel), the channel's note becomes the target note, the slide amount becomes 0 and the counter becomes 0 (the slide is finished).
3. **Volume.** Start from the line's volume. If the line's volume-slide bit is set, move the running volume offset one step up or down, within −15 to +15. Add the running offset to the line's volume and hold the result within 0–15. Then scale by the channel volume using the volume table (section 9).
4. **Envelope flag.** If the line's envelope mask bit is 0 and the channel's envelope is switched on, the channel's volume register gets its "use envelope" bit (value 16) set as well.
5. **Noise or envelope offset.** Take the line's 5-bit signed offset.
   - If noise is off on this line: add it, plus the channel's running envelope offset, to the song's envelope-offset total for this frame. If the "accumulates" bit is set, the sum of the offset and the running envelope offset becomes the new running envelope offset.
   - If noise is on: the frame's noise offset becomes this value plus the channel's running noise offset. If the "accumulates" bit is set, that sum becomes the new running noise offset.
6. **Mixer.** Tone is enabled for the channel when the line's tone mask is 0; noise when the noise mask is 0.
7. **Advance.** Move to the next sample line; after the last, go to the loop line. Move to the next ornament step; after the last, go to the ornament's loop step.

If the channel is not sounding: its volume is 0 and both its mixer bits are clear (tone and noise shown as enabled). Nothing is heard, because the volume is 0. (Changed in version 1.4 from "both off"; measured, see section 17.)

Either way, then handle **on/off**: if the on/off counter is above zero, reduce it by one; when it reaches zero, flip the channel between sounding and not sounding and set the counter to the "on" time if it is now sounding, or the "off" time if it is not.

**Step 3: shared registers.**
- Envelope period register = base envelope period + this frame's envelope-offset total + the envelope slide amount (16 bits).
- Noise period register = (base noise period + this frame's noise offset) kept to 5 bits. When more than one channel has noise on in a frame, the last channel processed (C, then B, then A) sets the offset.
- Envelope slide: if its counter is above zero, reduce it by one; when it reaches zero, set it back to the delay and add the step to the envelope slide amount.
- The envelope-offset total starts from 0 each frame.

**Step 4: output.** The frame's register values are: tone periods for A, B, C (registers 0–5), noise period (6), mixer (7; bit clear = enabled, as on the chip), volumes (8–10), envelope period (11–12), and the envelope shape (13) only when step 1 read an envelope command on this frame.

## 8. Note tables  [A for the structure, V for most values]

A note table is 96 tone periods: 8 octaves of 12 notes, from C-1 (index 0) to B-8 (index 95). The header's table number chooses one of four, and the version chooses between an older and a newer set:

| Table number | Name | Version 3.3 and earlier | Version 3.4 and later |
|---|---|---|---|
| 0 | Pro Tracker | older set | newer set |
| 1 | Sound Tracker | same in both | same in both |
| 2 | ASM / PSC | older set | newer set |
| 3 | "Real" (natural tuning) | older set | newer set |

**All seven tables are now given in full, from measurement, in section 18 (version 1.6). Use those; the rest of this section is kept for the record.**

Known with confidence, table 1 (Sound Tracker), first octave C-1 to B-1, in hex: EF8, E10, D60, C80, BD8, B28, A88, 9F0, 960, 8E0, 858, 7E0. Each higher octave is the octave below halved (whole-number halving, rounding down).

**[V]** The other tables are not stated here because the spec writer cannot vouch for every value from memory, and a wrong table is audible. They are to be captured, not copied: section 11, test T1. Until then build table 1 and the selection logic, and use our own equal-temperament table from `core/tuning.js` as a stand-in for 0, 2 and 3, flagged in the import report.

For export, see section 16 (version 1.3).

## 9. Volume tables  [B, V]

The scaled volume is looked up by channel volume (0–15) and line volume (0–15). There are two tables. **Both are now given in full, from measurement, in section 18 (version 1.6).**

- **Version 3.5 and later:** the result is channel volume × line volume ÷ 15, rounded to the nearest whole number. **[B]**
- **Version 3.4 and earlier:** a slightly different table that is a little quieter at low volumes. **[V]** To be captured by test T2. Until then use the 3.5 rule for all versions and flag pre-3.5 files in the import report.

## 10. Writing a PT3 (export)  [B]

- **Signature and version:** write `ProTracker 3.` and version character `6`, or `3` where section 16.4 chooses the older table set. (Version 6 gives the newer note and volume tables and the newer portamento rule, and is the most widely accepted.)
- **Text fields:** ` compilation of `, the title padded or cut to 32 characters, ` by `, the author padded or cut to 32, then a space. Characters outside printable ASCII become `?`.
- **Limits to check before writing.** Since 25 November 2026 (EXP-012 as narrowed): a song that breaks any limit below, or whose file would not pass the round trip at the end of this section, is **not written as PT3** (after the fitting steps of section 16.4 have been tried); the reasons go to the report and the song is offered as a .tap, .asm or .xay instead. Nothing is approximated to make it fit. (Before that date, failures went to the PT3 compatibility report, EDT-005.)

| Item | Limit |
|---|---|
| Channels | 3. Virtual parts must be flattened by the allocator first. |
| Patterns | 85 (numbers 0–84) |
| Positions | 255 |
| Samples | 31 (numbers 1–31) |
| Ornaments | 15 plus ornament 0 (empty) |
| Sample and ornament length | 64 lines **[V: confirm the largest length other tools accept]** |
| Lines per pattern | 100 **[V: confirm]** |
| Speed | 1–255 |
| File size | 65,535 bytes (pointers are 16-bit) |
| Player rate | 50 Hz only; the file has no field for other rates |
| Chip | One AY or YM; the file does not say which |

- **Layout order:** header; position list and its 0xFF; pattern table; pattern streams; samples; ornaments. Any order works as long as the pointers are right.
- **Pattern streams:** for each line, write only what changed, in this order: effect markers, envelope or sample or ornament commands, noise, volume, line spacing if it changes, then the line-ending byte (note, note-off or 0xD0), then the effect parameters. Use line spacing to skip empty lines. **Every channel's stream in every pattern starts by setting its line spacing (0xB1), before anything else, even when the spacing is 1 (section 17).** End every channel's stream with 0x00. All three channels of a pattern must cover the same number of lines. When a line has two effects with parameters, write the markers in the reverse of the order their parameters are written, so a reader that reads last marker first gets them right.
- **Ornament 0** must exist as a one-step table containing 0, with loop 0.
- **Round trip:** `parsePT3(writePT3(song))` must give the same title, author, speed and positions, and the same register output frame for frame, **for a song whose tuning is a PT3 note table**. For a song in the app's own tuning, everything except the tone periods must match frame for frame, and the tone periods may differ by no more than the leftover error the export reports (section 16).

**Mapping to the song model.** A PT3 sample line maps to one frame of `sample.frames`: tone and noise switches from the masks (inverted), envelope switch from the envelope mask (inverted), volume, the tone offset as `pitch`, the 5-bit offset as `noiseOffset` (or an envelope offset when noise is off), and the accumulate and volume-slide bits kept so the file round-trips. The implementer should propose field names for the envelope offset and the accumulate flags in the architecture document; the present model has no place for them.

## 11. Black-box comparison (required)

The implementation is checked against reference playback without anyone on the implementation side reading reference code. The spec writer prepares the test modules and the expected register captures; the implementer only sees the captures.

| Test | Purpose | How |
|---|---|---|
| T1 | Capture the note tables | Four small modules, one per table number, each playing all 96 notes in turn with a plain sample, saved once as an older and once as a newer version. Play each in a reference player that can log chip registers; the tone periods logged are the table. |
| T2 | Capture the older volume table | A module that plays one note at each of the 15 channel volumes with a sample stepping through all 16 line volumes, saved as an older version. |
| T3 | Sample bit meanings | One sample per bit in section 3, each alone, to confirm masks, accumulation and the 5-bit offset's two uses. |
| T4 | Effects | One pattern per effect in section 6, including delay 0, both signs of the slides, and portamento in versions 5, 6 and 7. |
| T5 | Timing | Line spacing, speed changes mid-pattern, pattern end and loop position, note-off, and the noise reset at pattern change. |
| T6 | Real songs | At least five freely licensed PT3 files, compared frame by frame for their whole length. |

Every difference found is fixed by correcting this document first, then the code. Results go in `docs/specs/CLEAN_ROOM_LOG.md`.

## 12. Sources for this version

- Vince Weaver, "How to decode a Vortex Tracker II PT3 File", 10 September 2019 (public text document), read on 12 November 2026 for sections 1, 2, 4, 5, 6 and 8.
- The spec writer's existing knowledge of how PT3 files behave in reference players, for the parts marked [B]. No tracker or player source code was opened in this session.

## 13. Open points

1. Sign convention of tracker effects 1/2 and 9/A (section 6).
2. Note tables 0, 2 and 3, both sets (T1).
3. The older volume table (T2).
4. Largest sample, ornament and pattern lengths other tools accept (section 10).
5. Confirm the sample bit table against T3, since the public description differs.
6. The TurboSound variant (two modules in one file) is not covered here; it gets its own spec (FMT-017).

## 14. Mapping PT3 notes to the app's notes  [B] (added in version 1.1)

A PT3 note number (0 to 95) says which line of the song's note table to use. The trackers show note 0 as "C-1" and note 95 as "B-8". The app stores notes as MIDI numbers, where 69 is A4.

**Rule: map by the name the tracker shows, not by the pitch that sounds.**

| PT3 note | Tracker shows | App note (MIDI number) |
|---|---|---|
| 0 | C-1 | 24 |
| *n* | | 24 + *n* |
| 45 | A-4 | 69 |
| 95 | B-8 | 119 |

Why by name:

1. **What the composer wrote is what the app shows.** A tune entered as C, E, G in the tracker appears as C, E, G in the piano roll and in notation, whatever note table the song uses.
2. **What the tracker plays is what the app plays.** The imported song keeps its own note table (section 8), and the periods come from that table, not from the app's own tuning. So the sound is unchanged by import, and nothing is retuned silently.
3. **Name and sounding pitch can differ, and that is expected.** Worked from note table 1 and the 128K clock: note 0 has period 3,832, which sounds at 1,773,400 / (16 × 3,832) = 28.9 Hz, close to A♯0 (29.1 Hz), not C1 (32.7 Hz). So a song using table 1 sounds about two semitones below its written names on a 128K. That is how those songs have always sounded. The app shows the written names and may show "sounds as …" in the help card.
4. **Retuning is a separate, visible step.** The tuning optimiser (OPT-001) may offer to move an imported song to the app's own tuning; it reports what changed.

Consequences for the song model:

- A song carries which tuning its periods come from: the app's own tuning for the selected machine, or a named imported table with its 96 periods.
- The app's note range must reach 119 so that every PT3 note can be held. If the range is kept narrower, notes above it are kept and flagged on import, never dropped.
- Export reverses the mapping: app note minus 24, with notes outside 24 to 119 reported and clamped.

Confidence: the names are [A] (the trackers show them). That name-based mapping is the right choice is a design decision. The sounding pitch of each table is confirmed by test T1.

## 15. Readings fixed for now, and looping  [B] (added in version 1.2)

Sections 5 to 9 left twelve points open to two readings. The readings below are the ones to build and test. Each stays [B] until a capture confirms it; if a capture disagrees, this table and the code change together. "Spec writer's recollection" means it also matches what the spec writer remembers of reference playback, which is supporting evidence, not proof.

| # | Point | Reading in force | Note |
|---|---|---|---|
| 1 | When a speed change takes effect | On the line that carries it | Matches the spec writer's recollection. Section 6's "from the next line onwards" is withdrawn |
| 2 | An envelope command "clears the envelope slide" | Both the amount slid so far and the slide itself (it stops) | Matches the spec writer's recollection |
| 3 | Tone period kept to 12 bits | It wraps (low 12 bits kept) | Matches the spec writer's recollection |
| 4 | Noise offset on a frame where no channel has noise on | Stays as last set. Only the envelope total starts from 0 each frame | Matches the spec writer's recollection |
| 5 | Tone slide with delay 0 | Never moves, for files of version 6 and earlier; moves every frame from version 7 | As section 6 |
| 6 | A note pushed off the table by an ornament | Held at the first or last note of the table in use | |
| 7 | Sample or ornament start position past the end | Held at the last line or step | Not known from any source. First thing for a targeted test if a real song depends on it |
| 8 | Top two bits of the mixer register | Written as 0 | Comparisons with a reference player look at the low 6 bits only |
| 9 | On/off effect cancelled during its "off" time | The channel stays silent until the next note | Not known from any source |
| 10 | Starting point of a glide | Version 6 rule: carries on from the slide left by the previous note | As section 6 |
| 11 | A sample line's 5-bit offset | Moves the noise period when noise sounds on that line, the envelope period when it does not; never both | As section 3 |
| 12 | Which channel's noise offset reaches the chip | The last of A, B, C that has noise on in that frame | Matches the spec writer's recollection |

**Order within one line.** A line's items take effect in the order they are stored: envelope command, sample, ornament, noise, volume, then the note, then the effects.

**Starting state.** Before a channel's first command it is silent, at full channel volume, with the first sample and no ornament.

**Looping.** A real player does not reset anything when the song loops: whatever is sounding or sliding carries over the loop point. The app must do the same, because what is heard must be what exports.

1. Sequence the song once from the start, then carry on through the loop a second and a third time, keeping every channel's state across the loop point.
2. If the second pass of the loop gives the same frames as the first, the song loops by returning to the loop point: nothing more is needed.
3. If the second pass differs, live playback and every export use the first pass followed by the second pass of the loop, and loop on that second copy.
4. If the third pass differs from the second, keep rule 3 and report that the loop does not settle.

These are the same rules as `stream-player-spec.md` section 2, so the stream export, the compact player and live playback all agree.

## 16. Export tuning, a thirteenth reading, and import repairs (added in version 1.3)

### 16.1 Which note table an exported file names

A PT3 file does not carry its tone periods. It names one of four note tables and the player supplies the periods. A song written in the app uses the app's own tuning, which matches none of the tables exactly. Version 1 of this spec said to name table 1 always; a song then plays about two semitones (205 cents) low in any PT3 player, because table 1 sounds that much below its note names on a 128K. That breaks "what you hear is what exports", so the rule is replaced.

**Rule.** For a song whose tuning is a PT3 table (an imported song that has not been retuned): name that table and write the notes unchanged. For a song in the app's own tuning:

1. For each note table whose values are known, and for each whole-semitone shift from −12 to +12, work out the average distance in cents between the app's pitch for every note the song uses and the table's pitch for that note moved by the shift.
2. Choose the table and shift with the smallest average distance. If two are equal, prefer the smaller shift.
3. Write every note moved by that shift, and name that table.
4. Report in plain words what was done: the table named, the shift, and the leftover error, for example "Notes are written 2 semitones higher in the PT3 file so that it sounds the same in other players. Largest difference in pitch: 18 cents."
5. If a shifted note falls outside C-1 to B-8, it is reported with the other out-of-range notes.

**While only table 1 is known,** this gives table 1 with a shift of +2 semitones and a leftover error of roughly 5 to 18 cents, as the implementer calculated. When test T1 supplies the other tables, the same rule may choose a table that needs no shift, and nothing else changes.

**Reading such a file back** gives a song tuned to the named table with the shifted notes. It sounds the same; its note names are those in the file. That is correct: it is now a PT3 song.

The user is not asked to choose. The export report shows the result, and the tuning optimiser remains the place to change tuning on purpose.

**Changes in version 1.7 (these override the wording above where they differ).**

- **Which version an exported file carries.** A song that was imported from a PT3 and still uses that file's note table set or volume table is written with **its original version number**, so the file names exactly the tables the song means and nothing moves. A song made in the app, or one that has been retuned, is written as version 3.6.
- **Choosing among tables that fit.** In step 2, consider only the table-and-shift pairs for which every note the song uses stays within C-1 to B-8. Choose the smallest average distance among those. Refuse (step 5) only when no pair fits.
- **Step 5 is withdrawn (version 1.8).** A song must already lie within C-1 to B-8 to be exported, so "not moved" always fits and the tuning step can never refuse.
- With all tables now measured (section 18), the rule has four tables to choose from for an app song (the newer sets, since it is written as 3.6).

### 16.2 Reading 13

| # | Point | Reading in force | Note |
|---|---|---|---|
| 13 | A sample is changed in the middle of a note, with no new note, to one shorter than the line already reached | Playback carries on from the new sample's loop line | Not known from any source. Found by the implementer's tests |

### 16.3 Repairs and mappings on import

These are the rules in force. Each repair is listed in the import report.

| Found in the file | What the app does |
|---|---|
| Sample numbers 1 to 31 | PT3 sample *n* becomes the song's sample *n* − 1. Unused numbers in between become silent samples so that numbers survive a round trip |
| A reference to sample 0 | Uses sample 1; reported |
| Ornament 0 that is not empty | Ornament 0 is treated as empty; reported |
| Envelope shape 15, or 0 | Read as shape 4, or 1: the same shapes on the chip. The song holds shapes 1 to 14 |
| A version 7 tone slide with delay 0 | Read as delay 1 (moves every frame) |
| Speed 0; a loop position past the end; a sample or ornament loop past its end | Repaired to the nearest valid value; reported |

On export, each cell's commands are written separately (envelope, sample, ornament) and never as the combined bytes, so nothing has an effect the song did not ask for. Files may be slightly larger than a tracker would write; this does not apply to our own compact format, which is where size matters.

### 16.4 PT3 as widely as possible (version 1.11, 8 December 2026; EXP-012; overrides 16.1 and section 10 where they differ)

D0k's decisions (EXP-012, 17 December 2026): Save as PT3 is offered for every song whose tracker cells PT3 can hold, whichever view wrote it; whether it fits is read from the cells, never from the view. If PT3 cannot hold it, PT3 is not offered, XAY is the default and the export says why in plain words. No approximated PT3 is ever written.

1. **Choosing the table.** For a song in the app's own tuning, try all four tables in both sets (the older set written as version 3, the newer as 6; table 1 counted once) with every whole-semitone shift that keeps the song within C-1 to B-8. Keep the pair whose **largest** distance in cents from the app's pitch is smallest; ties: smaller average, then smaller shift, then the newer set. The file's version follows the set chosen. A Pro song made of cells uses the older set only if it already uses the older volume table (the version also names the volume table).
2. **Buzz.** A buzz note's envelope period is written exactly; it is never taken from a table.
3. **Tuning from the note tables only.** For the app's own songs, a difference that comes only from PT3's note tables (the tone periods step 1 chose) still gets Save as PT3: the export reports it in cents and warns when any note held for 2 frames or more is more than 50 cents [A: D0k's threshold, EXP-012] from the app's pitch, naming those notes and the largest distance. Any other difference (a level, a noise or buzz value, a frame that does not match) means no PT3. Single-frame pitch kicks do not count towards the warning.
4. **Envelope start between lines, or a sample line longer than 64 frames.** Split the line with PT3's speed effect, finer each time only as needed (envelope starts and every 32 frames; then where a channel starts or switches tone, noise or envelope; then where its volume rises or its tone moves). The file plays exactly; in a tracker it shows extra short lines.
5. **More than 31 samples.** Where a sample's every use plays another sample's later lines, write it as that sample started there (the sample position effect). Still over 31 after that is a genuine limit.
6. **Moves.** A song with moves is fitted like any other: where the frames fit PT3's samples and effects exactly, it is written; otherwise refused with the reason.
7. **Genuine refusals:** more than 85 patterns, 255 positions or 65,535 bytes; more than 31 samples after step 5; another player rate or more than one chip; any frame the round trip finds different.
9. **Closest sound first** (D0k, 9 December 2026): among fits that play every frame exactly, the fitter prefers the scene's way (a note held by one effect or one sample feature beats the same frames spelt line by line; then more kinds of feature), then size. **Never the nearest:** where PT3 cannot hold a frame exactly (more than 31 distinct samples would be needed, or a level, noise or buzz value PT3 cannot express), PT3 is not offered and XAY is the default, with the reason (EXP-012).
10. **An imported PT3 is not altered** (EXP-012): a PT3 file imported and saved as PT3 comes back with the same note table and data, byte for byte when unedited; when edited, only the edited patterns, samples and ornaments change.
8. **Every written file** is read back by our reader, played by our sequencer and compared frame for frame (section 10's round trip, with the tone periods within the reported leftover).

## 17. Findings from the first reference recording (added in version 1.4)

Measured on 15 November 2026 by converting two files to register streams in the reference player (Ay_Emul 3.0 beta, settings as shipped) and comparing them with ours. Black box only; no source opened.

### 17.1 Line spacing before it is first set

| Point | Rule | Basis |
|---|---|---|
| A channel that ends a line before any line spacing has been set in the song | The reference player does not read that channel's next line for a very long time: at least 16 lines, the length of the test | Measured. The same file with spacing 1 set first plays as expected |
| What the writer does | Sets line spacing at the start of every channel's stream in every pattern (section 10). A file we write never depends on the starting value | Rule, follows from the measurement |
| What the reader does with a file that does not set it (reading 14) | Treats the unset spacing as 256 lines. In practice the channel reads nothing more until a later stream sets a spacing | Assumed. The measurement gives only "at least 16". None of the 345 channel streams in the six real test songs relies on it |
| Whether spacing carries over from one pattern to the next (reading 15) | It carries over: a channel keeps its spacing until a 0xB1 changes it, across pattern changes and across the loop | Measured, 15 November 2026: a two-pattern probe file plays in the reference player exactly as it does with spacing carried over (96 frames, none differ), and not as it would with spacing reset |

### 17.2 Mixer bits of a channel that is not sounding

The reference player leaves both mixer bits clear for a channel that is not sounding, with its volume at 0. Measured in three cases: before a channel's first note, and after a note-off on two different channels. Section 7 is changed to match, so that our streams equal a reference player's bit for bit. There is no change in sound.

### 17.3 What the recording method can and cannot show

- The reference player's file marks the start of each frame, where our reader expects the mark at the end. Compare with an offset of one frame until the reader handles both forms.
- It records one pass of the song. It cannot show what happens over the loop point, so the looping rule in section 15 stays unproven by this method.

## 18. Note tables and volume tables, measured in full (added in version 1.6)

Measured on 15 November 2026. Nine probe files (each note table played note by note; each volume pair played once on two channels) were converted to register streams in the reference player (Ay_Emul 3.0 beta, settings as shipped) and read back by the implementer's tool. Every reading was clean. Black box only; no source opened. **These tables replace the rule and the stand-ins in sections 8 and 9.** All values are tone periods in decimal; the rows are octaves 1 to 8.

What the measurements show:

- The reference player does use the version in the header: the older and newer sets differ for tables 0, 2 and 3.
- Table 1 is not "each octave halved". Two entries differ from that rule: B-2 is 1021 (the rule gives 1008) and A#-4 is 266 (the rule gives 267). Use the table as measured.
- The newer volume table equals the rule "channel volume x line volume / 15, to the nearest whole number" on all 240 pairs measured. The older table differs from it on 50 pairs.
- Channel volume 0 cannot be written in a PT3 file (that byte means note-off), so it has no row. If it ever arises in playback, the result is 0.

Measured later the same day with three more probes (version 1.9): a version 3.4 file uses the newer note set (table 0, all 96 entries equal the newer set); a version 3.5 file uses the newer volume table (all 240 pairs equal); table 1 under a version 3.3 header equals table 1 under 3.6 on all 96 entries. So the note sets change at 3.4 and the volume table at 3.5, as sections 8 and 9 say, and table 1 is the same in both.

### 18.1 Note tables

**Table 0 (Pro Tracker), older set, measured with a version 3.3 header**

| Octave | C | C# | D | D# | E | F | F# | G | G# | A | A# | B |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 3105 | 2931 | 2766 | 2611 | 2464 | 2326 | 2195 | 2072 | 1956 | 1846 | 1742 | 1645 |
| 2 | 1552 | 1465 | 1383 | 1305 | 1232 | 1163 | 1097 | 1036 | 978 | 923 | 871 | 822 |
| 3 | 776 | 732 | 691 | 652 | 616 | 581 | 548 | 518 | 489 | 461 | 435 | 411 |
| 4 | 388 | 366 | 345 | 326 | 308 | 290 | 274 | 259 | 244 | 230 | 217 | 205 |
| 5 | 194 | 183 | 172 | 163 | 154 | 145 | 137 | 129 | 122 | 115 | 108 | 102 |
| 6 | 97 | 91 | 86 | 81 | 77 | 72 | 68 | 64 | 61 | 57 | 54 | 51 |
| 7 | 48 | 45 | 43 | 40 | 38 | 36 | 34 | 32 | 30 | 28 | 27 | 25 |
| 8 | 24 | 22 | 21 | 20 | 19 | 18 | 17 | 16 | 15 | 14 | 13 | 12 |

**Table 0 (Pro Tracker), newer set, measured with a version 3.6 header**

| Octave | C | C# | D | D# | E | F | F# | G | G# | A | A# | B |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 3106 | 2931 | 2767 | 2611 | 2465 | 2327 | 2196 | 2073 | 1956 | 1847 | 1743 | 1645 |
| 2 | 1553 | 1466 | 1383 | 1306 | 1232 | 1163 | 1098 | 1036 | 978 | 923 | 871 | 823 |
| 3 | 776 | 733 | 692 | 653 | 616 | 582 | 549 | 518 | 489 | 462 | 436 | 411 |
| 4 | 388 | 366 | 346 | 326 | 308 | 291 | 274 | 259 | 245 | 231 | 218 | 206 |
| 5 | 194 | 183 | 173 | 163 | 154 | 145 | 137 | 130 | 122 | 115 | 109 | 103 |
| 6 | 97 | 92 | 86 | 82 | 77 | 73 | 69 | 65 | 61 | 58 | 54 | 51 |
| 7 | 49 | 46 | 43 | 41 | 39 | 36 | 34 | 32 | 31 | 29 | 27 | 26 |
| 8 | 24 | 23 | 22 | 20 | 19 | 18 | 17 | 16 | 15 | 14 | 13 | 12 |

**Table 1 (Sound Tracker), measured with a version 3.6 header**

| Octave | C | C# | D | D# | E | F | F# | G | G# | A | A# | B |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 3832 | 3600 | 3424 | 3200 | 3032 | 2856 | 2696 | 2544 | 2400 | 2272 | 2136 | 2016 |
| 2 | 1916 | 1800 | 1712 | 1600 | 1516 | 1428 | 1348 | 1272 | 1200 | 1136 | 1068 | 1021 |
| 3 | 958 | 900 | 856 | 800 | 758 | 714 | 674 | 636 | 600 | 568 | 534 | 504 |
| 4 | 479 | 450 | 428 | 400 | 379 | 357 | 337 | 318 | 300 | 284 | 266 | 252 |
| 5 | 239 | 225 | 214 | 200 | 189 | 178 | 168 | 159 | 150 | 142 | 133 | 126 |
| 6 | 119 | 112 | 107 | 100 | 94 | 89 | 84 | 79 | 75 | 71 | 66 | 63 |
| 7 | 59 | 56 | 53 | 50 | 47 | 44 | 42 | 39 | 37 | 35 | 33 | 31 |
| 8 | 29 | 28 | 26 | 25 | 23 | 22 | 21 | 19 | 18 | 17 | 16 | 15 |

**Table 2 (ASM / PSC), older set, version 3.3 header**

| Octave | C | C# | D | D# | E | F | F# | G | G# | A | A# | B |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 3390 | 3200 | 3020 | 2850 | 2690 | 2540 | 2396 | 2262 | 2136 | 2016 | 1902 | 1796 |
| 2 | 1695 | 1600 | 1510 | 1425 | 1345 | 1270 | 1198 | 1131 | 1068 | 1008 | 951 | 898 |
| 3 | 847 | 800 | 755 | 712 | 673 | 635 | 599 | 566 | 534 | 504 | 476 | 449 |
| 4 | 424 | 400 | 377 | 356 | 336 | 317 | 300 | 283 | 267 | 252 | 238 | 224 |
| 5 | 212 | 200 | 189 | 178 | 168 | 159 | 150 | 141 | 133 | 126 | 119 | 112 |
| 6 | 106 | 100 | 94 | 89 | 84 | 80 | 75 | 71 | 67 | 63 | 60 | 56 |
| 7 | 53 | 50 | 47 | 45 | 42 | 40 | 38 | 36 | 34 | 32 | 30 | 29 |
| 8 | 27 | 26 | 25 | 24 | 21 | 20 | 19 | 18 | 17 | 16 | 15 | 14 |

**Table 2 (ASM / PSC), newer set, version 3.6 header**

| Octave | C | C# | D | D# | E | F | F# | G | G# | A | A# | B |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 3344 | 3157 | 2980 | 2812 | 2655 | 2506 | 2365 | 2232 | 2107 | 1989 | 1877 | 1772 |
| 2 | 1672 | 1578 | 1490 | 1406 | 1327 | 1253 | 1182 | 1116 | 1053 | 994 | 939 | 886 |
| 3 | 836 | 789 | 745 | 703 | 664 | 626 | 591 | 558 | 527 | 497 | 469 | 443 |
| 4 | 418 | 395 | 372 | 352 | 332 | 313 | 296 | 279 | 263 | 249 | 235 | 221 |
| 5 | 209 | 197 | 186 | 176 | 166 | 157 | 148 | 140 | 132 | 124 | 117 | 111 |
| 6 | 105 | 99 | 93 | 88 | 83 | 78 | 74 | 70 | 66 | 62 | 59 | 55 |
| 7 | 52 | 49 | 47 | 44 | 41 | 39 | 37 | 35 | 33 | 31 | 29 | 28 |
| 8 | 26 | 25 | 23 | 22 | 21 | 20 | 18 | 17 | 16 | 15 | 14 | 13 |

**Table 3 ("Real"), older set, version 3.3 header**

| Octave | C | C# | D | D# | E | F | F# | G | G# | A | A# | B |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 3290 | 3106 | 2931 | 2767 | 2611 | 2465 | 2327 | 2196 | 2073 | 1956 | 1847 | 1743 |
| 2 | 1645 | 1553 | 1466 | 1383 | 1306 | 1232 | 1163 | 1098 | 1036 | 978 | 923 | 871 |
| 3 | 823 | 776 | 733 | 692 | 653 | 616 | 582 | 549 | 518 | 489 | 462 | 436 |
| 4 | 411 | 388 | 366 | 346 | 326 | 308 | 291 | 275 | 259 | 245 | 231 | 218 |
| 5 | 206 | 194 | 183 | 173 | 163 | 154 | 145 | 137 | 130 | 122 | 115 | 109 |
| 6 | 103 | 97 | 92 | 86 | 82 | 77 | 73 | 69 | 65 | 61 | 58 | 54 |
| 7 | 51 | 49 | 46 | 43 | 41 | 39 | 36 | 34 | 32 | 31 | 29 | 27 |
| 8 | 26 | 24 | 23 | 22 | 20 | 19 | 18 | 17 | 16 | 15 | 14 | 13 |

**Table 3 ("Real"), newer set, version 3.6 header**

| Octave | C | C# | D | D# | E | F | F# | G | G# | A | A# | B |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 3290 | 3106 | 2931 | 2767 | 2611 | 2465 | 2327 | 2196 | 2073 | 1956 | 1847 | 1743 |
| 2 | 1645 | 1553 | 1466 | 1383 | 1306 | 1232 | 1163 | 1098 | 1036 | 978 | 923 | 871 |
| 3 | 823 | 776 | 733 | 692 | 653 | 616 | 582 | 549 | 518 | 489 | 462 | 436 |
| 4 | 411 | 388 | 366 | 346 | 326 | 308 | 291 | 274 | 259 | 245 | 231 | 218 |
| 5 | 206 | 194 | 183 | 173 | 163 | 154 | 145 | 137 | 130 | 122 | 115 | 109 |
| 6 | 103 | 97 | 92 | 86 | 82 | 77 | 73 | 69 | 65 | 61 | 58 | 54 |
| 7 | 51 | 49 | 46 | 43 | 41 | 39 | 36 | 34 | 32 | 31 | 29 | 27 |
| 8 | 26 | 24 | 23 | 22 | 20 | 19 | 18 | 17 | 16 | 15 | 14 | 13 |

### 18.2 Volume tables

Rows are the channel volume (1 to 15); columns are the sample line's volume (0 to 15); the value is what reaches the chip.

**Older table, measured with a version 3.4 header**

| Channel volume | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 |
| 2 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 1 | 1 | 1 | 1 | 2 | 2 | 2 | 2 | 2 |
| 3 | 0 | 0 | 0 | 0 | 1 | 1 | 1 | 1 | 2 | 2 | 2 | 2 | 3 | 3 | 3 | 3 |
| 4 | 0 | 0 | 0 | 0 | 1 | 1 | 1 | 2 | 2 | 2 | 3 | 3 | 3 | 4 | 4 | 4 |
| 5 | 0 | 0 | 0 | 1 | 1 | 1 | 2 | 2 | 3 | 3 | 3 | 4 | 4 | 4 | 5 | 5 |
| 6 | 0 | 0 | 0 | 1 | 1 | 2 | 2 | 3 | 3 | 3 | 4 | 4 | 5 | 5 | 6 | 6 |
| 7 | 0 | 0 | 1 | 1 | 2 | 2 | 3 | 3 | 4 | 4 | 5 | 5 | 6 | 6 | 7 | 7 |
| 8 | 0 | 0 | 1 | 1 | 2 | 2 | 3 | 3 | 4 | 5 | 5 | 6 | 6 | 7 | 7 | 8 |
| 9 | 0 | 0 | 1 | 1 | 2 | 3 | 3 | 4 | 5 | 5 | 6 | 6 | 7 | 8 | 8 | 9 |
| 10 | 0 | 0 | 1 | 2 | 2 | 3 | 4 | 4 | 5 | 6 | 6 | 7 | 8 | 8 | 9 | 10 |
| 11 | 0 | 0 | 1 | 2 | 3 | 3 | 4 | 5 | 6 | 6 | 7 | 8 | 9 | 9 | 10 | 11 |
| 12 | 0 | 0 | 1 | 2 | 3 | 4 | 4 | 5 | 6 | 7 | 8 | 8 | 9 | 10 | 11 | 12 |
| 13 | 0 | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 7 | 8 | 9 | 10 | 11 | 12 | 13 |
| 14 | 0 | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 |
| 15 | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 |

**Newer table, measured with a version 3.6 header**

| Channel volume | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 |
| 2 | 0 | 0 | 0 | 0 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 2 | 2 | 2 | 2 |
| 3 | 0 | 0 | 0 | 1 | 1 | 1 | 1 | 1 | 2 | 2 | 2 | 2 | 2 | 3 | 3 | 3 |
| 4 | 0 | 0 | 1 | 1 | 1 | 1 | 2 | 2 | 2 | 2 | 3 | 3 | 3 | 3 | 4 | 4 |
| 5 | 0 | 0 | 1 | 1 | 1 | 2 | 2 | 2 | 3 | 3 | 3 | 4 | 4 | 4 | 5 | 5 |
| 6 | 0 | 0 | 1 | 1 | 2 | 2 | 2 | 3 | 3 | 4 | 4 | 4 | 5 | 5 | 6 | 6 |
| 7 | 0 | 0 | 1 | 1 | 2 | 2 | 3 | 3 | 4 | 4 | 5 | 5 | 6 | 6 | 7 | 7 |
| 8 | 0 | 1 | 1 | 2 | 2 | 3 | 3 | 4 | 4 | 5 | 5 | 6 | 6 | 7 | 7 | 8 |
| 9 | 0 | 1 | 1 | 2 | 2 | 3 | 4 | 4 | 5 | 5 | 6 | 7 | 7 | 8 | 8 | 9 |
| 10 | 0 | 1 | 1 | 2 | 3 | 3 | 4 | 5 | 5 | 6 | 7 | 7 | 8 | 9 | 9 | 10 |
| 11 | 0 | 1 | 1 | 2 | 3 | 4 | 4 | 5 | 6 | 7 | 7 | 8 | 9 | 10 | 10 | 11 |
| 12 | 0 | 1 | 2 | 2 | 3 | 4 | 5 | 6 | 6 | 7 | 8 | 9 | 10 | 10 | 11 | 12 |
| 13 | 0 | 1 | 2 | 3 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 10 | 11 | 12 | 13 |
| 14 | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 |
| 15 | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 |

## 19. Two readings in the reader that follow from carried-over line spacing (added in version 1.8)

Both were chosen by the implementer when building section 17 and are accepted. They are about how the app holds such a song, not about what a player does.

| # | Point | Reading in force | Basis |
|---|---|---|---|
| 16 | A pattern that depends on the line spacing carried into it, and is reached with two different spacings | It plays two ways, so it is kept as two patterns and the positions point at the right one | Follows from reading 15 (measured). None of the six real test songs needs it |
| 17 | The loop brings a different line spacing than the first pass had | The first way is kept and the import report says so | Assumed. The recording method cannot show the loop point (section 17.3) |

Still open: whether a wait counter left over at the end of one pattern is carried into the next. No real test song depends on it.
