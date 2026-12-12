# Sound Tracker (STC) compiled module: reading specification

Status: **version 2, 30 November 2026, spec writer** (with the note table and the parse results). Brought forward by D0k on 30 November 2026 (FMT-014, STC part) so the instruments of STC songs (scene authors' songs and the top-rated STC songs) can be taken into the preset harvest. Written from two published format descriptions only; no player, tracker or importer source was read. Figures are tagged [P] published, [M] measured, [C] computed, [A] assumed.

Sources [P]:
- avray.ru, "STC File Format (Sound Tracker)", updated 7 December 2015 (called **A** below).
- RAMSOFT, "Sound Tracker 1.1 file format" (st11fmt.txt), compiled-song part (called **R** below).

Where A and R disagree, or neither says, the reading is marked **[A] to verify**. Section 8 says how each is settled: by parsing the 77 real files we hold (they must all parse cleanly under the reading chosen), and by a black-box comparison with a reference player's output, as for PT3.

## 1. Scope

1. **Read** a compiled STC file into the song model: samples, ornaments, positions with their transposition, patterns, notes, the delay (speed).
2. **Play** it through our engine as closely as the published descriptions allow, so the instrument harvest and an import both sound right.
3. Not in scope: writing STC; the uncompiled Sound Tracker editor format; STP, SQT and the other formats of FMT-022.

## 2. Byte order and addresses

- Two-byte values are **low byte first** [A to verify: the Spectrum's Z80 stores words low byte first; neither source states it].
- The three pointers in the header are **offsets from the first byte of the file** [P: R says every offset is added to the start address; A calls them addresses]. If a file's pointers only make sense as absolute addresses, the reader tries subtracting a load address that makes every pointer land inside the file [A to verify: whether any real file needs this].

## 3. Header [P: A and R agree]

| Offset | Size | Field |
|---|---|---|
| 0 | 1 | Delay: frames (50 a second on the 128K) per row |
| 1 | 2 | Offset of the positions list |
| 3 | 2 | Offset of the ornaments |
| 5 | 2 | Offset of the patterns table |
| 7 | 18 | Text, usually "SONG BY ST COMPILE" or a title (A) |
| 25 | 2 | Total length in bytes, may be wrong (A): ignored |
| 27 | 99 × n | Samples, n = 1 to 16 |

## 4. Samples [P: A and R agree on layout]

Each sample is 99 bytes:

| Offset | Size | Field |
|---|---|---|
| 0 | 1 | Sample number. Samples may be stored in any order: the number, not the place, says which it is (A) |
| 1 | 96 | 32 lines of 3 bytes |
| 97 | 1 | Repeat position |
| 98 | 1 | Repeat length |

A line's three bytes:

| Byte | Bits | Meaning |
|---|---|---|
| 1st | 0–3 | Volume, 0 to 15 |
| 1st | 4–7 | Top four bits of a 12-bit pitch shift |
| 2nd | 0–4 | Noise (hiss) period, 0 to 31 |
| 2nd | 5 | Direction of the pitch shift: 1 = up in pitch number... see below |
| 2nd | 6 | Tone off when 1 (A: "tone mask, 0 = enabled") |
| 2nd | 7 | Noise off when 1 (A: "noise mask, 0 = enabled") |
| 3rd | 0–7 | Low eight bits of the pitch shift |

**Pitch shift:** a 12-bit value (top four bits from the 1st byte, low eight from the 3rd) applied to the note's **tone period**. A names bit 5 "1 = plus, 0 = minus"; R calls it the addition's sign. Read as: bit 5 set, the shift is **added** to the period; clear, it is **subtracted** [A to verify: whether "plus" means the period or the pitch; adding to the period lowers the pitch].

**Repeat:** A: the repeat position is shared by the sample and the ornament; if it is 0 the channel goes silent at the end of the sample; if the repeat length is longer than the lines left, play starts again from line 0. Reading for playback [A to verify]: a note plays lines 0 to 31, one line a frame; then, if the repeat position is not 0, it plays from line (repeat position − 1) for (repeat length) lines, again and again. Whether the repeat position counts from 0 or 1, and whether the first pass plays all 32 lines or stops at the end of the loop, is settled by section 8.

## 5. Ornaments [P]

Each ornament is 33 bytes: the ornament number, then 32 signed values in semitones (two's complement [A to verify]: R says negative values are kept as one's complement in the uncompiled editor format; the compiled form is assumed two's complement), one for each line, stepping with the sample's lines and repeating with the sample's repeat (A). Ornament 0 is the empty ornament (R).

## 6. Positions and patterns [P, with one disagreement]

**Positions list:** one byte, the number of positions **less one** [A to verify: A says "count"; R says "song length in patterns"; parse both ways on the 77 files], then two bytes for each position. A gives the two bytes as **transposition, then pattern number**; R gives **pattern number, then "pattern height"** (R's "height" is the transposition in the editor's terms). Reading: **pattern number first, then transposition (signed semitones)** [A to verify against the files: the reading under which every pattern number exists in the patterns table wins].

**Patterns table:** seven bytes per pattern: the pattern number, then the offsets of the channel A, B and C data (two bytes each). Up to 32 patterns (A). The table ends at a pattern number byte of 255 [A to verify].

## 7. Channel data [P: A and R agree except where noted]

Read byte by byte for each channel:

| Byte | Meaning |
|---|---|
| 0x00–0x5F | A note, 0 = the lowest C (R: "00 = C-1"), in semitones. It plays and ends the row |
| 0x60–0x6F | Choose sample (byte − 0x60); there is no sample 0 (A) |
| 0x70–0x7F | Choose ornament (byte − 0x70); also turns the envelope off (A); ornament 0 turns the ornament off |
| 0x80 | Rest: the channel goes silent; ends the row |
| 0x81 | Empty row: nothing changes; ends the row |
| 0x82 | Turns off both envelope and ornament (A); R: "selects ornament 0" |
| 0x83–0x8E | Envelope shape (byte − 0x80, so 3 to 14); the next byte is the envelope period's low byte; also turns the ornament off (A) |
| 0x8F–0xA0 | Not used (A) |
| 0xA1–0xE0 | Rows to skip after each following note: byte − 0xA1 (R); A gives the range as 0xA1–0xFE without a mapping. Reading: R's, the value stays in force until another such byte [A to verify] |
| 0xFF | End of this channel's data |

The note plays with the position's transposition added. A sample or ornament chosen applies to the next note and those after it.

**Note table:** A publishes the Sound Tracker period table (96 values from 0xEF8 down to 0x00F) [P]. The reader uses it as published data, tagged [P], with notes 0 to 95 as its index. The engine plays the periods as given; nothing is retuned.

**The note table [P: A]**, tone periods for notes 0 to 95, twelve to a row, starting at note 0 (C-1):

| Notes | Periods (hexadecimal) |
|---|---|
| 0–11 | EF8 E10 D60 C80 BD8 B28 A88 9F0 960 8E0 858 7E0 |
| 12–23 | 77C 708 6B0 640 5EC 594 544 4F8 4B0 470 42C 3F0 |
| 24–35 | 3BE 384 358 320 2F6 2CA 2A2 27C 258 238 216 1F8 |
| 36–47 | 1DF 1C2 1AC 190 17B 165 151 13E 12C 11C 10B 0FC |
| 48–59 | 0EF 0E1 0D6 0C8 0BD 0B2 0A8 09F 096 08E 085 07E |
| 60–71 | 077 070 06B 064 05E 059 054 04F 04B 047 042 03F |
| 72–83 | 03B 038 035 032 02F 02C 02A 027 025 023 021 01F |
| 84–95 | 01D 01C 01A 019 017 016 015 013 012 011 010 00F |

**Envelope:** while the envelope is on, the channel's volume register takes the envelope (the chip's mode bit) and the shape and period are written when the envelope byte is read [A to verify: whether the line's volume still matters while the envelope is on].

**Speed:** the header's delay is frames per row for the whole song [P: A "global delay, in interrupts"]. STC has no speed change in the pattern data.

## 8. Settling the open points

1. **Parse test:** every one of the 77 STC files in `capture-out/scene-songs/` must parse with no offset outside the file, every pattern number found, every channel ending at 0xFF. Each open point of sections 2, 6 and 7 is decided by which reading makes all files parse; report the counts for each reading.
2. **Black-box comparison:** for three files (one from a prolific author, one from another, one top-rated), the register frames our engine produces are compared with a reference player's output recorded by D0k (Ay_Emul's conversion to PSG, as for PT3 probe 2). The sample repeat, the pitch-shift direction, the envelope and the volume under the envelope are settled there. Until then, those readings are [A] and the import report says the song may differ slightly.
3. Record the results here and in `CLEAN_ROOM_LOG.md`.

## 9. What the instrument harvest takes

For each sample: its 32 lines, repeat position and length, the ornament it is used with most, and how it is used (channel, notes, rows), exactly as for PT3, with the provenance from `provenance.tsv`.

## 10. Results of the parse test (8.1), 30 November 2026

76 STC files (not 77: 1 of D0k's, 50 of one scene author's, 25 top-rated) [M]. All 76 parse cleanly under this spec's readings: little-endian words; offsets from the file's start; positions count less one; pattern number first, then transposition; skip bytes 0xA1 to 0xE0 meaning byte − 0xA1, kept until changed. Every alternative reading parses 0 of 76 [M], except three the files cannot decide: absolute addresses (no file needs them), skip bytes above 0xE0 (no file uses one), and whether a skip carries between patterns (every channel sets its skip before its first row). The readings of 8.2 (repeat, pitch-shift direction, envelope, two's-complement ornaments) remain [A] until the black-box comparison.
