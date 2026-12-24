# Music formats for the AY-3-8912 and YM2149: a reference

Version 1.2 · 15 December 2026

This document describes how music for the AY-3-8912 sound chip (and the Yamaha YM2149, which is compatible with it) is stored and played on the ZX Spectrum 128K and the Pentagon 128. It covers six file formats:

| Format | What it is | Section |
|---|---|---|
| PSG | A recording of the chip's registers, frame by frame | 3 |
| YM | A recording of the chip's registers, usually inside an LHA archive | 4 |
| LHA (`-lh0-` and `-lh5-`) | The archive that wraps YM files | 5 |
| PT3 | The module format of Pro Tracker 3 and Vortex Tracker II | 6 |
| AYS | Our register-stream format for Spectrum players | 7 |
| XAY | Our compact, tracker-style format for Spectrum players | 8 |

It is written for programmers who want to read or write these files, or to build a player for them, and for musicians who want to know what their files hold.

**Licence.** This document is licensed under the Creative Commons Attribution 4.0 International licence (CC BY 4.0). You may copy, share, translate and adapt it, and build software from it, including closed-source software, provided you give credit. The full licence text is at https://creativecommons.org/licenses/by/4.0/.

**How it was written.** Every description here is our own wording. Nothing was taken from the source code of any tracker or player. Where we describe someone else's format, we worked from its published description and from what reference programs do with test files we made ourselves (black-box measurement). The AYS and XAY formats are our own designs.

## 0. How to read this document

### 0.1 Where each rule comes from

Every rule, table and figure is marked with where it comes from:

| Mark | Meaning |
|---|---|
| **[P]** | **Published:** taken from a public description of the format or the hardware. The source is named in section 10. |
| **[M]** | **Measured:** checked by black-box tests. We made test files, played them in a reference player or opened them in an independent program, and compared the results with our own reader or player. The date and the program are given. |
| **[A]** | **Assumed:** our best reading, not yet proved by measurement. Treat it as likely but unproved, and tell us if you find otherwise. |
| **[C]** | **Computed:** worked out from other figures. The working is shown. |
| **[D]** | **Defined by us:** a rule of our own format (AYS and XAY). It is true because we say so, and our players and tests keep to it. |

A section heading may carry one mark for the whole section. A mark on a single row or sentence overrides the section's.

### 0.2 Conventions

- Numbers written `#2A` or `0x2A` are hexadecimal. All other numbers are decimal.
- "Low byte first" means little-endian; "high byte first" means big-endian. Each format says which it uses.
- An **offset** is a count of bytes from a named starting point, usually the first byte of the file or of a data block.
- A **frame** is one tick of the player: normally one interrupt of the machine. On every frame the player works out the chip's 14 register values and writes those that changed.
- Bits are numbered from 0, the least significant.
- Signed numbers are two's complement.

## 1. The chip and the machines

### 1.1 Registers [P]

The chip has 16 registers. Music uses registers 0 to 13; registers 14 and 15 are input and output ports and play no part in sound.

| Register | Bits used | Meaning |
|---|---|---|
| R0, R1 | 8 + 4 | Channel A tone period: R0 is the low 8 bits, the low 4 bits of R1 are the high 4 bits (12 bits in all) |
| R2, R3 | 8 + 4 | Channel B tone period |
| R4, R5 | 8 + 4 | Channel C tone period |
| R6 | 5 | Noise period, shared by all three channels |
| R7 | 6 (+2) | Mixer. Bits 0 to 2: tone off for A, B, C. Bits 3 to 5: noise off for A, B, C. **A bit that is clear lets that sound through.** Bits 6 and 7 set the direction of the two ports and do not affect sound |
| R8, R9, R10 | 5 | Volume of channels A, B, C. Bits 0 to 3: volume 0 to 15. Bit 4: when set, the channel takes its volume from the envelope instead |
| R11, R12 | 8 + 8 | Envelope period: R11 low byte, R12 high byte (16 bits), shared by all channels |
| R13 | 4 | Envelope shape. **Writing this register restarts the envelope**, even when the value written is the one it already holds |

Because writing R13 restarts the envelope, every format in this document needs a way to say "R13 is not written on this frame". Each format's section says how it does that.

On the Spectrum 128K and the Pentagon, a register is chosen by writing its number to port `#FFFD`, and its value is then written to port `#BFFD` [P].

### 1.2 What the periods sound like [P]

| Sound | Frequency |
|---|---|
| Tone | chip clock / (16 × tone period) |
| Noise | chip clock / (16 × noise period) is the rate at which the noise changes |
| Envelope | a repeating sawtooth shape repeats at chip clock / (256 × envelope period); a repeating triangle shape at half that |

A period of 0 behaves as a period of 1 on the chips we know of [A].

### 1.3 Envelope shapes [P]

R13's four bits are, from bit 3 down: Continue, Attack, Alternate, Hold. The sixteen values give eight distinct shapes:

| Values | Shape |
|---|---|
| 0 to 3, 9 | Falls once from loud to silent, then stays silent |
| 4 to 7, 15 | Rises once from silent to loud, then drops to silent and stays |
| 8 | Falls, again and again (falling sawtooth) |
| 10 | Falls then rises, again and again (triangle starting loud) |
| 11 | Falls once, then stays loud |
| 12 | Rises, again and again (rising sawtooth) |
| 13 | Rises once, then stays loud |
| 14 | Rises then falls, again and again (triangle starting silent) |

### 1.4 The machines [P, C]

| | ZX Spectrum 128K (and +2, +3) | Pentagon 128 |
|---|---|---|
| Processor clock | 3,546,900 Hz [P] | 3,500,000 Hz [P] |
| Chip clock | 1,773,450 Hz [C: half the processor clock] | 1,750,000 Hz [C: half the processor clock] |
| T-states a frame | 70,908 [P] | 71,680 [P] |
| Frames a second | 50.0212 [C: 3,546,900 / 70,908] | 48.828 [C: 3,500,000 / 71,680] |

Many files and programs, ours included, use 1,773,400 Hz for the 128K's chip clock; the difference from 1,773,450 Hz is 0.003% and cannot be heard. Every tone period in our files for the 128K is worked out from 1,773,400 Hz.

**The same song runs about 2.4% slower on a Pentagon** [C: 48.828 / 50.0212 = 0.976], because a Spectrum player is called once per frame interrupt. A player that should keep the same tempo on both machines must use a different number of frames per row on each (section 8.13).

**The same tone period sounds about 0.23 semitones lower on a Pentagon** [C: 12 × log2(1,773,450 / 1,750,000) = 0.23], because its chip clock is lower. Formats that store tone periods (PSG, YM, AYS, XAY) must be written for one machine. PT3 names a note table, so its periods are the same on both, and the song's pitch differs.

### 1.5 Port direction bits [M]

The two top bits of R7 decide whether the chip's two ports read or write. On a Spectrum they must be kept as the system expects. All the players and files in this document write them as 0, and comparisons between players look only at the low 6 bits [M: reference player recordings, 15 November 2026].

## 2. Register frames: the common model [D]

Every format here can be turned into, or made from, a list of **register frames**: for each frame, the values of R0 to R13, where R13 holds either a shape to write or the mark "not written". This is how we compare formats and players: two files play the same if they give the same register frames, with R13 compared as "written or not, and the value if written".

Before values are compared or stored, each is cut to the bits the chip uses (section 1.1): R1, R3, R5 and R13 to 4 bits; R6, R8, R9 and R10 to 5 bits; R7 to 6 bits.

### 2.1 Looping [D, A]

A real player does not reset anything when a song goes back to its loop point: a slide, a sound part-way through or an envelope carries on across it. So the second time through the loop may differ from the first. Our rule, used by every exporter and player in this document:

1. Play the song from the start, through the loop, then through the loop a second and a third time, keeping all state across the loop point.
2. If the second pass gives the same frames as the first, the song loops back to the loop point.
3. If the second pass differs, the file holds the first pass, then a second copy of the loop, and loops back to the start of that second copy.
4. If the third pass differs from the second, rule 3 still applies, and the song is reported as "a loop that does not settle". From the third time round it may sound slightly different from the program it was made in.

That a reference PT3 player carries state over the loop point is our understanding of how it behaves [A]: the recording method we used records one pass only, so it cannot show the loop point.

## 3. PSG

A PSG file is a recording of the chip's registers: the writes made on each frame, one frame after another.

### 3.1 Layout [P]

| Offset | Size | Field |
|---|---|---|
| 0 | 4 | The characters `PSG` and the byte `#1A` |
| 4 | 12 | Header bytes. Some writers put a version and a frame rate here; we write zeros and read nothing from them [D] |
| 16 | | The body |

The body is a list of items:

| Byte | Meaning |
|---|---|
| `#00` to `#0F` | A register write: this byte is the register number, the next byte is its value |
| `#FD` | End of the music |
| `#FE` | Followed by one byte n: n × 4 frames in which nothing is written |
| `#FF` | A frame mark |

### 3.2 Where a frame mark falls [M]

Writers do not agree on whether `#FF` ends a frame or starts one.

- **Marks at the end:** the writes before a `#FF` belong to that frame. This is what we write.
- **Marks at the start:** the writes after a `#FF` belong to that frame. Ay_Emul 3.0 beta writes files this way [M: 15 November 2026].

A file whose first body byte is `#FF` has its marks at the start: a file marked at the end has no reason to begin with an empty frame. Read that way, each of the n × 4 frames of a `#FE n` also starts a frame, so writes after it land on the last of them. Both forms then give the same frames. One case cannot be told apart: a file marked at the end whose first frame really is empty is read as marked at the start, and its frames come out one earlier.

### 3.3 Reading and writing [D, M]

- **R13** appears in a frame only when the shape is written. Its absence means "not written".
- Writes to registers 14 and 15 are ports, not sound. We leave them out when reading. Our reader also treats any byte from `#10` to `#FC` as a write to a register that is not sound: it steps over that byte and the next, and reports them.
- A file that ends without `#FD`, or is cut in the middle of a write, is read up to that point.
- **Our writer** writes R0 to R12 in full on the first frame, then only the registers that change, R13 whenever the frame writes it, `#FF` after every frame, and `#FD` at the end. It does not write `#FE`.
- **Size** [M, 14 November 2026]: a held note costs one byte a frame (the frame mark). Five short test songs of 84 to 192 frames came to 345 to 1,173 bytes; six full PT3 songs of about 7,000 to 9,200 frames came to 53 to 83 KB.

PSG has no field for the chip clock, the frame rate or a loop point.

## 4. YM

A YM file is a recording of the chip's registers with a header that carries the clock, the frame rate, a loop frame and three texts. It was made for the Atari ST, whose chip is the YM2149. It is usually stored inside an LHA archive (section 5).

### 4.1 YM5 and YM6 [P, M]

All numbers are **high byte first**.

| Offset | Size | Field |
|---|---|---|
| 0 | 4 | `YM5!` or `YM6!` |
| 4 | 8 | `LeOnArD!` |
| 12 | 4 | Number of frames |
| 16 | 4 | Attributes. Bit 0: 1 = the registers are stored interleaved (below) |
| 20 | 2 | Number of digidrums (samples) |
| 22 | 4 | Chip clock in Hz |
| 26 | 2 | Frame rate in Hz |
| 28 | 4 | Loop frame |
| 32 | 2 | Size of additional data, to be skipped |
| 34 | | The additional data, then each digidrum (a 4-byte size, then its bytes) |
| | | Song name, author and comment, each ending with a zero byte |
| | | The register data: 16 bytes a frame |
| end | 4 | `End!` |

**Register data.** Each frame has 16 values: R0 to R13 and two more used for Atari effects. **Interleaved** (attribute bit 0 set) stores all frames' R0, then all frames' R1, and so on; this packs far better. Otherwise the 16 values of each frame are together.

**R13 = `#FF`** means "not written on this frame" [P].

**Effects.** YM6 uses spare bits of some registers and the values of registers 14 and 15 to drive Atari timer effects (digidrums, "SID voice", "sync buzzer"). The Spectrum cannot play them. We leave them out on reading and count the frames that had any [D].

**Checked** [M, 15 November 2026]: five YM6 files saved by Ay_Emul 3.0 beta from our own test songs agree with this table field by field (numbers high byte first, attributes 1, no digidrums, clock 1,773,400, rate 50, three empty texts, interleaved data, `End!`). Their registers equal a register-stream recording of the same songs on every frame (420 frames). A file we wrote from the same texts came out byte for byte the same as the program's, for all five.

### 4.2 Values to cut on reading [D]

Keep only the bits the chip has (section 2): R1, R3, R5 and R13 to 4 bits (R13 unless it is `#FF`); R6, R8, R9 and R10 to 5 bits. Anything in the spare bits belongs to an effect.

### 4.3 Older versions

- **YM2! and YM3!** [P]: the 4-byte mark, then 14 bytes a frame, interleaved, with no header. **YM3b** [P] adds a 4-byte loop frame at the end. These carry no clock or rate; the Atari ST's 2,000,000 Hz and 50 Hz are the values to assume [A]. We have not yet tried a file of these versions.
- **YM4!** [A]: as YM5 but the header has no clock, rate or additional-data fields: frames at 12, attributes at 16, digidrums at 20, loop frame at 22, then the digidrums and texts from 26. We have seen no YM4 file, so our reader accepts one only if it adds up exactly (the register data ends at `End!` and `End!` ends the file).

### 4.4 Our YM writer [D, M]

`YM5!` unless `YM6!` is asked for (with no effects, the two differ only in their mark). Registers 14 and 15 are 0. Interleaved. The clock and rate of the machine the song is for: 1,773,400 Hz and 50 for the 128K, 1,750,000 Hz and 49 for the Pentagon (its 48.83 frames a second, to the nearest whole number). The loop frame is the song's. Texts are empty unless given; characters outside printable 7-bit ASCII are written as `?`. Wrapped in a compressed (`-lh5-`) LHA archive holding one file, named after the file being saved.

We do not write a stored (`-lh0-`) archive: the reference player refused all five of our stored test files ("Unsupported YM-file header"), and opened the same music both bare and compressed [M, 15 November 2026].

**Size** [M, 15 November 2026]: unwrapped, 41 bytes with empty texts, plus the texts, plus 16 bytes a frame. Compressed, five short test songs of 48 to 96 frames came to 217 to 337 bytes, and six real songs of 110,657 to 147,536 bytes unwrapped came to 2,461 to 4,707.

## 5. LHA, as used by YM files

An LHA archive is a list of members, each a header followed by the member's data, ended by a zero byte. YM files use an archive of one member. All numbers are **low byte first**.

### 5.1 Header, level 0 [P]

| Offset | Size | Field |
|---|---|---|
| 0 | 1 | Size of the header from offset 2 on: 22 + the length of the name |
| 1 | 1 | Sum of the header bytes from offset 2 on, modulo 256 |
| 2 | 5 | Method: `-lh0-` (stored as it is) or `-lh5-` (compressed) |
| 7 | 4 | Size as stored |
| 11 | 4 | Size when unpacked |
| 15 | 4 | Time and date, MS-DOS form |
| 19 | 1 | Attribute: `#20`, an ordinary file |
| 20 | 1 | Header level: 0 |
| 21 | 1 | Length of the name, n |
| 22 | n | The name |
| 22 + n | 2 | Check value of the unpacked data: CRC-16 with the reflected polynomial `#A001`, starting from 0 |

**Level 1** has the same fields with level 1, then a system byte and the 2-byte size of the first extra header; the "size as stored" also counts the extra headers. **Level 2** starts with the 2-byte size of the whole header and has no name field: the check value is at offset 21, the system byte at 23 and the size of the first extra header at 24, and the name is kept in an extra header. An extra header is a type byte, its data, and the 2-byte size of the next one (0 = none). Type `#01` is the file name and `#02` a folder [P].

Ay_Emul 3.0 beta saves each .ym as a `-lh5-` archive with a level-0 header holding one file named `Ay_Emul.ym` [M, 15 November 2026, twelve files].

### 5.2 Compressed data, `-lh5-` [P, M]

Bits are read from the most significant end of each byte. The data is a run of blocks; unpacking stops when the unpacked size is reached.

1. **16 bits:** the number of codes in this block. A count of 0 is read as 65,536 [A: no file seen uses it].
2. **The code lengths of the length alphabet** (19 symbols). A 5-bit count n. If n is 0, a 5-bit symbol follows: every code in this table is that symbol and uses no bits. Otherwise n lengths of 3 bits each, where 7 means "7 or more": each further 1 bit adds one, and a 0 bit ends it. After the third length comes a 2-bit count of zero lengths to skip.
3. **The code lengths of the main codes** (510 symbols: the 256 byte values, then match lengths 3 to 256). A 9-bit count n. If n is 0, a 9-bit symbol follows that stands for every code. Otherwise symbols of the length alphabet: 0 = one zero length; 1 = 3 to 18 zero lengths (4 more bits, plus 3); 2 = 20 to 531 zero lengths (9 more bits, plus 20); 3 and up = a code length of the symbol minus 2.
4. **The code lengths of the distance codes** (14 symbols), stored as in step 2 but with a 4-bit count and no skip count.
5. **The codes.** A main code below 256 is that byte. Otherwise it is a match of (code − 256 + 3) bytes, followed by a distance code d. If d is 0 or 1 the distance is d; otherwise d − 1 more bits follow and the distance is 2^(d−1) plus those bits. The match is copied from (distance + 1) bytes back.

The window is 8,192 bytes, and is filled with spaces before the start of the data. Codes are given out in order of length and, within one length, in order of symbol, counting up from 0. No code is longer than 16 bits.

**Checked** [M, 14 and 15 November 2026]: archives from our packer are unpacked correctly by 7-Zip 26.05, an independent program; our reader unpacks twelve archives made by Ay_Emul 3.0 beta to exactly the bytes 7-Zip gives, with correct check values.

### 5.3 Limits worth keeping when reading [D]

Refuse an archive whose header claims an unpacked size more than 2,048 times the stored size [C: a code is at least 1 bit and gives at most 256 bytes, 8 × 256], or more than 64 MB [A], before taking any memory. Refuse a wrong header sum (levels 0 and 1) or a wrong check value.

## 6. PT3

A PT3 file is a module of Pro Tracker 3.x, also written by Vortex Tracker II. It holds one song for one chip: three channels (A, B, C), up to 31 **samples** (a table of values played one line per frame for each note), up to 16 **ornaments** (a table of note offsets played one step per frame), the **patterns**, and a **position list** saying which pattern plays when. A player reads the song and works out the 14 register values on every frame.

All numbers are **low byte first** unless a row says otherwise. Every pointer is an offset from the first byte of the file.

### 6.1 Header [P]

| Offset | Size | Field | Notes |
|---|---|---|---|
| `#00` | 13 | Signature | `ProTracker 3.` Files saved by Vortex Tracker II may instead start with `Vortex Tracker II 1.0 module: ` (30 characters, filling `#00` to `#1D`) |
| `#0D` | 1 | Version | A digit character: the format is 3.x where x is this digit. If it is not a digit (as with the Vortex signature), treat the version as 6 [A] |
| `#0E` | 16 | Text | ` compilation of ` (part of the signature in the Vortex form) |
| `#1E` | 32 | Song name | Padded with spaces |
| `#3E` | 4 | Text | ` by ` |
| `#42` | 32 | Author | Padded with spaces |
| `#62` | 1 | | A space |
| `#63` | 1 | Note table number | 0 to 3 (section 6.8) |
| `#64` | 1 | Speed | Frames per pattern line at the start of the song |
| `#65` | 1 | Number of positions | |
| `#66` | 1 | Loop position | The position to continue from after the last |
| `#67` | 2 | Pattern table pointer | |
| `#69` | 64 | Sample pointers | 32 pointers, samples 0 to 31. Sample 0 is not normally used; unused entries are 0 |
| `#A9` | 32 | Ornament pointers | 16 pointers, ornaments 0 to 15. Ornament 0 means "no ornament" |
| `#C9` | | Position list | One byte a position, ending with `#FF` |

One published description puts the sample pointers one byte later in its text and at `#69` in its table; `#69` is right, because 64 bytes from there end exactly where the ornament pointers begin at `#A9` [C].

**Position list.** Each byte is a pattern number times 3, so the highest pattern number is 84 [P].

**Pattern table.** Six bytes a pattern: pointers to the byte streams of channels A, B and C. The record for pattern n is at the pattern table pointer + 6 × n [P].

**Recognising a file.** At least `#CA` bytes, starting with either signature. Further checks worth making: the pattern table and every non-zero sample and ornament pointer lie inside the file, and the position list ends with `#FF` inside the file [D].

### 6.2 Samples [P for the layout, M for the bits marked]

At a sample's pointer: byte 0 the loop line, byte 1 the number of lines, then the lines, 4 bytes each. One line is played per frame while a note sounds; after the last line, playing goes back to the loop line.

**Byte 0 of a line**

| Bits | Meaning |
|---|---|
| 7 | Volume slide on this line: 1 = move the channel's running volume offset one step |
| 6 | Its direction: 1 = up, 0 = down |
| 5 to 1 | A signed 5-bit number, −16 to +15: the noise or envelope offset (see byte 1, bit 7) |
| 0 | Envelope mask: 0 = the envelope may sound on this line (if the channel has it on); 1 = not |

**Byte 1 of a line**

| Bits | Meaning |
|---|---|
| 7 | Noise mask: 0 = noise sounds on this line. Also chooses what the 5-bit offset moves: the noise period when noise sounds, the envelope period when it does not |
| 6 | Tone offset accumulates: 1 = this line's tone offset is added into the channel's running tone total and stays |
| 5 | The 5-bit offset accumulates: 1 = it is added into the running noise (or envelope) offset and stays |
| 4 | Tone mask: 0 = tone sounds on this line |
| 3 to 0 | Volume of this line, 0 to 15 |

**Bytes 2 and 3:** the tone offset, a signed 16-bit number added to the note's period on this line.

The published description's bit list for bytes 0 and 1 differs from this table in places and marks one bit as uncertain. This table is the reading we built; real songs played through it give the same register frames as the reference player (section 6.11), which supports it, but not every bit has been isolated in its own test [A].

### 6.3 Ornaments [P]

At an ornament's pointer: byte 0 the loop step, byte 1 the number of steps, then one signed byte a step, the number of semitones added to the note on that frame. One step a frame.

### 6.4 Pattern data [P for the bytes, M and A for the state]

Each channel of a pattern is a stream of bytes. The player reads a channel's bytes until it meets one that **ends the line** (a note, a note off, or `#D0`). Then it reads the parameters of the effects named on that line (section 6.5). A `#00` where a new line of **channel A** would start means the pattern is over.

| Byte | Following bytes | Meaning |
|---|---|---|
| `#00` | | End of pattern (at the start of a channel A line) |
| `#01` to `#09` | parameters later | Effect marker: this effect is on this line. Its parameters follow the line-ending byte |
| `#10` | 1: sample × 2 | Envelope off; set the sample; ornament to step 0 |
| `#11` to `#1F` | 2: envelope period, **high byte first**; 1: sample × 2 | Envelope shape = the low 4 bits. Set the period, envelope on, write the shape (which restarts it), clear the envelope slide, set the sample, ornament to step 0 |
| `#20` to `#3F` | | Base noise period = byte − `#20` (shared by all channels) |
| `#40` to `#4F` | | Ornament = the low 4 bits; ornament to step 0 |
| `#50` to `#AF` | | **Note** = byte − `#50`, 0 (C-1) to 95 (B-8). Starts the note. **Ends the line** |
| `#B0` | | Envelope off; ornament to step 0 |
| `#B1` | 1: n | **Line spacing:** each following entry of this channel lasts n lines. Stays until changed (section 6.9) |
| `#B2` to `#BF` | 2: envelope period, high byte first | Envelope on with shape = byte − `#B1` (1 to 14). As `#11`–`#1F` without changing the sample |
| `#C0` | | **Note off.** Ends the line |
| `#C1` to `#CF` | | Channel volume = the low 4 bits |
| `#D0` | | **Empty line:** nothing changes. Ends the line |
| `#D1` to `#EF` | | Sample = byte − `#D0` |
| `#F0` to `#FF` | 1: sample × 2 | Ornament = the low 4 bits; set the sample; envelope off; ornament to step 0 |

Bytes `#0A` to `#0F` are not used.

**Starting a note.** Remember the previous note and its leftover tone slide (a glide needs them). Then set the note; sample line 0; ornament step 0; clear the running volume, noise and envelope offsets, the running tone total, the tone slide and its counter, and the on-off effect; the channel sounds.

**Note off.** The same clearing, but the note is kept and the channel stops sounding (its volume is 0 until the next note).

**Order within a line** [A]: envelope command, sample, ornament, noise, volume, then the note, then the effects.

**The effects' parameters are read last marker first** [M]. After the line-ending byte, the parameters of the markers seen on the line are read in the reverse of the order the markers appeared, and each effect takes hold as its parameters are read. A reference player recording of a two-marker test file matched on all 96 frames this way and differed on 46 when read in marker order [M, 27 November 2026]; a second test whose two orders all sound different matched on 64 of 64 frames [M, 29 November 2026].

**Writing the shape register.** R13 is written only on a frame where an envelope command was read.

### 6.5 Effects [P for the list, A for the behaviour unless marked]

The number in the file is not always the number the tracker shows.

| In file | Tracker shows | Effect | Parameters, in order |
|---|---|---|---|
| 1 | 1 or 2 | Tone slide | 1: delay in frames; 2: signed step added to the tone period each time. The tracker shows 1 or 2 by the sign of the step |
| 2 | 3 | Glide to this note from the previous one | 1: delay; 2: not used; 2: step size |
| 3 | 4 | Sample position | 1: the line to start from |
| 4 | 5 | Ornament position | 1: the step to start from |
| 5 | 6 | On-off (the tracker calls it vibrato) | 1: frames on; 1: frames off |
| 8 | 9 or A | Envelope period slide | 1: delay; 2: signed step added to the envelope period each time |
| 9 | B | Speed | 1: frames per line for the whole song |

Markers 6 and 7 have no effect and no parameters.

- **Tone slide.** Keep the delay and step; the counter starts at the delay; the slide never stops by itself; any on-off effect is cancelled. **Delay 0:** in version 3.7 and later the counter starts at 1, so the slide moves every frame; in earlier versions it never moves.
- **Glide.** Keep the delay; the counter starts at it. The step is taken as positive. The distance is the new note's table period minus the previous note's. The channel goes back to sounding the **previous** note and slides towards the new one. From version 3.6 the slide left over from the previous note is the starting point; before that it starts from 0. If the distance minus the starting slide is negative, the step is made negative. Any on-off effect is cancelled.
- **Sample and ornament position** set the current line or step. A position past the end is held at the last line or step [A, not known from any source].
- **On-off.** Keep both times; the counter starts at the on time; the tone slide is cleared.
- **Envelope slide.** Keep the delay and step; the counter starts at the delay. It is for the whole song, not one channel.
- **Speed** takes effect on the line that carries it.

### 6.6 Each frame [A unless marked]

**Step 1, the lines.** The song has a frame countdown, which goes down by one every frame. When it reaches zero:

1. Channel A's wait counter goes down by one. If it reaches zero, look at the next byte of its stream: if it is `#00`, move to the next position (after the last, to the loop position), point all three channels at the new pattern's streams, and set the base noise period to 0; then read one line for channel A.
2. The same for channel B, then channel C, without the end-of-pattern test.
3. Set the countdown back to the speed.

At the start of the song the countdown and every wait counter are 1, so the first line is read on the first frame. A channel's wait counter is set to its line spacing after each line it reads.

**Step 2, each channel in the order A, B, C,** if it is sounding:

1. **Tone.** The line's tone offset plus the running tone total; if the line accumulates, store that sum as the new total. The note index is the note plus the ornament step, held within 0 to 95. The period is the note table's value for that index, plus the tone sum, plus the tone slide, **wrapped to 12 bits**.
2. **Tone slide.** If its counter is above 0, take one off; at 0, add the step to the slide and set the counter back to the delay. For a glide: once the slide has reached or passed the distance in its direction, the note becomes the target, the slide 0 and the counter 0.
3. **Volume.** The line's volume. If the line has a volume slide, move the running volume offset one step, within −15 to +15. Add it to the line's volume and hold the result within 0 to 15. Then look it up with the channel volume in the volume table (section 6.8).
4. **Envelope bit.** If the line's envelope mask is 0 and the channel's envelope is on, set bit 4 of the volume register.
5. **Noise or envelope offset.** If noise is off on this line, add the line's 5-bit offset and the running envelope offset to this frame's envelope total; if the line accumulates, that sum becomes the running envelope offset. If noise is on, this frame's noise offset becomes the line's offset plus the running noise offset; if the line accumulates, that sum becomes the running noise offset.
6. **Mixer.** Tone on when the line's tone mask is 0; noise on when its noise mask is 0.
7. **Move on.** Next sample line, or the loop line after the last; next ornament step, or its loop step after the last.

A channel that is **not sounding** has volume 0, and both of its mixer bits are **clear** (tone and noise shown as on). Nothing is heard, because the volume is 0 [M: reference player recordings in three cases, 15 November 2026].

Then, for every channel, the **on-off effect**: if its counter is above 0, take one off; at 0, switch the channel between sounding and silent, and set the counter to the on time or the off time.

**Step 3, the shared registers.**

- Envelope period = the base period + this frame's envelope total + the envelope slide (16 bits).
- Noise period = (the base noise period + this frame's noise offset), cut to 5 bits. When more than one channel has noise on, the last of A, B, C with noise on sets the offset. On a frame where no channel has noise on, the noise offset stays as last set; only the envelope total starts from 0 each frame.
- Envelope slide: if its counter is above 0, take one off; at 0, set it back to the delay and add the step to the slide.

**Step 4, the output:** tone periods (R0 to R5), noise (R6), mixer (R7, with bits 6 and 7 as 0), volumes (R8 to R10), envelope period (R11, R12), and R13 only on a frame where step 1 read an envelope command.

**Starting state:** every channel silent, at full channel volume (15), with sample 1 and no ornament.

### 6.7 Readings we have chosen [A]

These points are not settled by any published description, or by a measurement yet. They are the readings our player uses; the real songs we have compared (section 6.11) do not contradict any of them.

| Point | Reading |
|---|---|
| An envelope command "clears the envelope slide" | Both the amount slid and the slide itself |
| A note pushed off the table by an ornament | Held at the first or last entry |
| On-off cancelled during its "off" time | The channel stays silent until the next note |
| A sample changed mid-note, with no new note, to one shorter than the line reached | Playing carries on from the new sample's loop line |
| Whether a wait counter left over at the end of a pattern carries into the next | Not settled; no song we have tested depends on it |

### 6.8 Note tables and volume tables [M]

The header's note table number chooses one of four tables, and the version chooses between an older and a newer set: **the note sets change at version 3.4, the volume table at 3.5.** Table 1 is the same in both sets [M].

These tables were measured on 15 November 2026: test files playing every note of each table, and every pair of volumes, were converted to register recordings in Ay_Emul 3.0 beta (settings as shipped), and the values read back. Every reading was clean. Three further test files the same day confirmed where the sets change. Values are tone periods in decimal; rows are octaves 1 to 8 (note numbers 0 to 95).

**Table 0, older set (versions 3.3 and earlier)**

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

**Table 0, newer set (versions 3.4 and later)**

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

**Table 1, both sets**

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

Table 1 is not each octave halved: B-2 is 1021 (halving gives 1008) and A#-4 is 266 (halving gives 267). Use the values as measured.

**Table 2, older set**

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

**Table 2, newer set**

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

**Table 3, older set**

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

**Table 3, newer set:** the same as the older set except G-4, which is 274 (275 in the older set).

**Volume tables.** The value written to the chip is looked up by the channel volume (rows, 1 to 15) and the sample line's volume after its slide (columns, 0 to 15). Channel volume 0 cannot be written in a PT3 file (that byte means note off); if it arises, the result is 0.

**Newer table (versions 3.5 and later):** equals channel volume × line volume / 15, rounded to the nearest whole number, on all 240 pairs [M]. As a rule that a Z80 can use: (v × l + 7) div 15 [C: no product falls exactly half-way].

**Older table (versions 3.4 and earlier),** differing from the rule on 50 pairs [M]:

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

**Note names and pitch.** Trackers show note 0 as C-1 and note 95 as B-8, and note 45 as A-4. The name is not always the pitch heard: with table 1 on a 128K, note 0 has period 3,832, which sounds at 1,773,400 / (16 × 3,832) = 28.9 Hz [C], close to A#0 (29.1 Hz) rather than C1 (32.7 Hz). Songs using table 1 sound about two semitones below their written names on a 128K. That is how they have always sounded.

### 6.9 Line spacing [M]

- **Before any spacing is set**, a channel that ends a line is not read again for a very long time in the reference player: at least 16 lines, the length of our test [M, 15 November 2026]. We treat an unset spacing as 256 lines [A]. None of the 345 channel streams in six real songs we tested depends on it.
- **Spacing carries over** from one pattern to the next, and across the loop: a channel keeps its spacing until a `#B1` changes it [M: a two-pattern test file, 96 of 96 frames equal, 15 November 2026].
- Because of this, a writer should set the spacing at the start of every channel's stream in every pattern, so the file never depends on what came before.

### 6.10 Writing a PT3 [D]

Our writer writes `ProTracker 3.` and version `6`. A song imported from a PT3 whose note table is still exactly that file's is written with the file's own version and table number. A song in our own tuning is written in whichever of the four tables (newer set) is nearest, with every note moved by a whole number of semitones where that fits better, and the export report says so. A channel stream that is byte for byte the same as one already written is not written again: both pattern table entries point at it.

| Limit | Value |
|---|---|
| Channels | 3 |
| Patterns | 85 (0 to 84) [P] |
| Positions | 255 [C: one-byte count] |
| Samples | 31 |
| Ornaments | 15, plus ornament 0, which must be one step of 0 with loop 0 |
| Lines per sample or ornament | 64 [A] |
| Lines per pattern | 100 [A] |
| Speed | 1 to 255 |
| File size | 65,535 bytes [C: 16-bit pointers] |
| Frame rate | The machine's own; the file has no field for it |

For each line: effect markers (in the reverse of the order their parameters are written), then envelope, sample and ornament commands, noise, volume, spacing if it changes, the line-ending byte, then the effect parameters. Every channel stream of every pattern starts with `#B1`, even for spacing 1. Every stream ends with `#00`. The three channels of a pattern cover the same number of lines. We write the separate commands rather than the combined `#F0`–`#FF` and `#10`–`#1F` forms, so nothing has an effect that was not asked for; the files are a little larger than a tracker's.

### 6.11 How this description was checked [M]

Six real songs by other composers were converted to register recordings in Ay_Emul 3.0 beta and compared frame by frame with our reader and player [M, 15 November 2026 and later]. Together with the small test files named in each section, this is the evidence for the [M] marks. The recording method records one pass of a song, so nothing about the loop point is proved by it.

## 7. AYS: the register stream [D]

AYS is our own format for playing a recorded register stream on a Spectrum. It can hold any music the chip can play, because it holds the register frames themselves (section 2), packed. A Z80 player replays it with a short, steady amount of work each frame. All numbers are low byte first.

### 7.1 Header

As a file of its own, an AYS stream starts with 16 bytes:

| Offset | Size | Field |
|---|---|---|
| 0 | 4 | `AYS1` |
| 4 | 1 | Format version: 1 |
| 5 | 1 | Flags. Bit 0: 1 = the song loops. Bit 1: kept for extended items (7.5). Bits 2 to 7 are 0; a reader refuses a stream with a flag it does not know |
| 6 | 1 | Number of chips: 1 |
| 7 | 1 | Frames a second: 50, meaning one frame per interrupt of the machine (section 1.4) |
| 8 | 3 | Number of frames from the start to the end, counted once |
| 11 | 1 | The segment that holds the loop point (0 = the first) |
| 12 | 2 | The loop point's offset from the start of that segment |
| 14 | 1 | Number of segments, 1 to 7 |
| 15 | 1 | 0 |

Then one byte per segment: the 128K memory bank it is loaded into, or `#FF` for "no bank change" (a short song placed straight after the player).

**Inside a Spectrum program** the header is cut to the 5 bytes the player reads: flags, loop segment, loop offset (2 bytes) and segment count, then the bank bytes. In release 1 our program writes AYS streams only inside Spectrum programs (.tap, binary and assembler exports), always with the short header; the 16-byte form is the format's definition for a stream saved on its own.

### 7.2 Packed frames

Each segment is a list of items, each starting with a control byte:

| Control byte | What follows | Meaning |
|---|---|---|
| `#00` to `#3F` | | **Wait:** this frame and the next n frames write nothing, where n is the byte. `#00` is one frame, `#3F` is 64 |
| `#40` to `#7F` | values | **Upper frame:** one frame that writes only some of R8 to R13. Bits 0 to 5 mark R8, R9, R10, R11, R12, R13; one value byte follows for each marked register, in register order |
| `#80` to `#BF` | mask, values | **Full frame:** one frame that writes at least one of R0 to R7. Bits 0 to 5 mark R8 to R13 as above; the next byte marks R0 to R7 (bit 0 = R0); then one value for each marked register, R0 to R13 in order |
| `#C0` to `#FC` | 2: offset | **Repeat:** play again (byte − `#BF`) frames, 1 to 61, from the items at this offset from the start of the same segment; then carry on after this item |
| `#FD` | 1: value 1 to 255 | **Event:** a value for the program that plays the music, belonging to the frame of the next item. Players that do not offer events skip it |
| `#FE` | | **Next segment** |
| `#FF` | | **End** |

**Rules of the format.**

1. A frame with no change is always a Wait, never an empty frame.
2. R13 is marked only on a frame that writes the shape (section 1.1). Every other register is marked only when its value changes.
3. A Repeat never nests: a replayed run holds no Repeat, Next segment, End or Event, and a replay never stops part-way through a Wait.
4. A Repeat replays changes, so the same items can give different values after different earlier values. A writer may use a Repeat only where replaying gives exactly the frames wanted.
5. The item at the loop point is the start of an item, never inside a replayed run, and writes every register from R0 to R12 whose value at the end of the song could differ from its value the first time the loop point is reached.

**Starting state:** R0 to R6 = 0, R7 = `#3F` (all tone and noise off), R8 to R12 = 0, R13 not written. Frame 0 is packed as changes from this state.

### 7.3 Playing it

Each frame:

1. If a Wait is running, count one frame off it and write nothing, then go to step 3.
2. Otherwise read the control byte and act on it. A Wait starts its count. An Upper or Full frame writes its registers in rising order, R13 last. A Repeat remembers where to come back to and how many frames, moves to the offset and reads again without using a frame. Next segment moves to the next segment's start and reads again. An Event hands its value to the program playing the music (or is stepped over) and reads the next item at once, without using a frame. End goes to the loop point and reads again if the song loops; otherwise silences the chip (R7 = `#3F`, R8 to R10 = 0) and stops.
3. If a replay is running, count one frame off it; at 0, go back to the remembered place. This is done on every frame, including the frames of a Wait inside a replayed run, so a replay never runs too far.

### 7.4 Banks on the 128K

A stream that does not fit below `#C000` with its player is cut into segments of at most 16,384 bytes, each loaded into its own bank and read at `#C000`. Banks are used in the order 0, 1, 3, 4, 6. Banks 2 and 5 are always present at `#8000` and `#4000`, and bank 7 holds the 128 BASIC editor's and the +3's disk workspace [P], so they are not used. That gives at most 81,920 bytes [C: 5 × 16,384]. A segment ends with Next segment, no Repeat points outside its own segment, and no frame's item is split.

To change bank, the player writes the bank number (bits 0 to 2) to port `#7FFD` and to the system's copy of that port at `#5B5C`, keeping the copy's other bits, with interrupts off for the two writes.

### 7.5 Room kept for extended items

Every control byte is taken (7.2), so room for later items is kept behind Flags bit 1. A stream without the bit is exactly the stream of 7.2. With the bit set, the Repeat range is `#C0` to `#DF` (1 to 32 frames, byte - `#BF`), and `#E0` to `#FC` are **extended items**: `#FC` is the longer item, followed by a kind byte numbered as XAY's kinds (8.20), and `#E0` to `#FB` are kept for later items of the stream (among them a Repeat that may play Repeats, a short Repeat, selecting a chip and timed voices). No extended item is defined in this version, and our program does not yet set the bit.

## 8. XAY: the compact format [D]

XAY ("expanded AY") is our own format for storing a song the way a tracker does (patterns, sounds, ornaments, effects) in the fewest bytes we can, for a Z80 player that works out the register values every frame. It holds no name, title, author, version or padding inside the song data: everything stored is read by the player.

XAY is the format for the ZX Spectrum 128K and the Pentagon. It is the first machine format built on the common base of section 8.19: how a file is marked, how versions are numbered, how the song data is laid out, how patterns, tracks, sounds and items are written, and how room is kept for later items. Formats for later machines share that base, each with a part for its own machine; they are not described here. The project file is a different, universal format and is never sent to a machine. The room XAY keeps for later items is section 8.20: each reserved code or bit is written only by a song that uses what it is kept for, so a song that uses none of it is byte for byte the same. Every machine format follows the minimise rule: a file holds only the data and player parts that its one song needs.

How each value behaves while the song plays (what a slide does each frame, the order things happen in a row) follows the rules of section 6.5 to 6.7, with the differences this section gives. The rule for every XAY player is that it writes the same register values as the program that made the file, on every frame.

All numbers are low byte first. Every offset counts from the first byte of the song data.

### 8.1 The .xay file

| Offset | Size | Field |
|---|---|---|
| 0 | 3 | `XAY` |
| 3 | 1 | Version (8.19): `#15` for version 1.5 to 1.7; `#18` when the song uses a lane sound or a move (sections 8.10 and 8.12), so that a reader of 1.5 to 1.7 refuses it; `#1A` when the song names a noise order (8.3, layout bit 2), so that a reader of 1.8 refuses it |
| 4 | 1 | Layout: bit 0 tracks numbered (8.4), bit 1 header with counts (8.3), bit 2 a song set (8.15), bit 3 kept for a machine byte (8.20). Bits 4 to 7 are 0. Our program writes song sets only inside game exports, so bit 2 does not appear in a .xay it saves; a reader should still accept it. A reader refuses a file with a bit set that it does not know |
| 5 | | The song data, exactly as the player reads it |

The five bytes are never copied into a Spectrum program; only the song data is.

### 8.2 The parts of the song data

In this order:

| Part | Size |
|---|---|
| Header | 15 bytes in the plain layout (8.3) |
| Position list | 1 byte a position |
| Pattern table | 6 bytes a pattern (or 3 with tracks numbered, then the track table) |
| Sound table | 2 bytes a sound |
| Ornament table | 2 bytes an ornament |
| Note table | 2 bytes a note |
| Volume rows | 16 bytes a row (none when worked out by rule) |
| Tracks, sounds and ornaments | as needed |

A song with sound effects (8.16) also has the effect offsets (2 or 8 bytes) between the header and the position list, and the channel lists and then the effect bank at the end, after the ornaments.

### 8.3 Header

**Plain layout (15 bytes):**

| Offset | Size | Field |
|---|---|---|
| 0 | 1 | Speed: frames per row at the start |
| 1 | 1 | Number of positions, 1 to 255 |
| 2 | 1 | Loop position; `#FF` = the song ends: on that frame and every frame after, the player writes R7 = `#3F` and R8 to R10 = 0, and reads nothing more |
| 3 | 1 | Lowest note: the note number of the note table's first entry, **signed**. Note 0 is C-1; the table may start up to three notes below it, at A-0 (−3, `#FD`) |
| 4 | 1 | Number of notes in the note table. Bit 7 is the **layout mark** (below) |
| 5 | 2 | Pattern table offset |
| 7 | 2 | Sound table offset |
| 9 | 2 | Ornament table offset |
| 11 | 2 | Note table offset |
| 13 | 2 | Volume rows offset; **0 = the rows are worked out by rule** (8.9) |

The position list starts straight after the header.

**What the plain layout does not store.** No count of patterns, sounds, ornaments or volume rows is written; a reader works them out. Patterns: the highest number in the position list, plus 1. Sounds: (ornament table offset - sound table offset) / 2. Ornaments: (note table offset - ornament table offset) / 2. Notes: the count in byte 4 (bits 0 to 6). Volume rows: a reader needs no count, because every row it reads is named by a channel volume item (8.5, 8.9). A track needs no length either: it ends at its own `#FF`.

**The layout mark.** When bit 7 of byte 4 is set, a **layout byte** follows at offset 5 and the rest of the header comes one byte later. Its bits:

| Bit | Meaning |
|---|---|
| 0 | Tracks numbered (8.4) |
| 1 | Header with counts in place of offsets (below) |
| 2 | The song names a noise order (compact player spec section 20, version 1.10): one byte, the order, ends the header |
| 3 | The song carries a sound-effect bank (8.16). Its offset (2 bytes) follows the header |
| 4 | The song carries channel lists for effects. Their offset, length in frames and loop frame (2 bytes each) follow the bank's offset |
| 5 | The channel lists are 2 bits a frame (otherwise runs) |
| 6, 7 | The channel every effect plays on when there are no lists: 0 A, 1 B, 2 C. **3: a second layout byte follows** (below), and the channel, where there is one, is in the second byte |

A song with no mark has the plain layout, with nothing else.

**The second layout byte (8.20).** When bits 6 and 7 of the layout byte are both set, a second layout byte follows straight after it, and the rest of the header comes one byte later again. Its bits:

| Bit | Meaning |
|---|---|
| 0, 1 | The channel every effect plays on when there are no lists: 0 A, 1 B, 2 C (0 when the song has no effect bank) |
| 2 | Kept for the sampled drum track (8.20) |
| 3 | Kept for timed voices (8.20) |
| 4 | Kept for a second chip (8.20) |
| 5, 6 | 0 |
| 7 | Kept: a further layout byte follows, by the same rule |

Bits 2 to 7 are 0 in this version. A song that uses nothing the second byte holds is written without it, with the channel in bits 6 and 7 of the layout byte as before.

**The bytes after the header.** The bytes that layout items add after the header come in the order of their bits: the effect offsets (bits 3 and 4), then the noise order byte (bit 2), then, when they are defined, those of the second layout byte in the order of its bits.

**Header with counts.** The offsets are replaced by counts, and the player works out where each table starts: speed, positions, loop, lowest note, notes (with bit 7 set), the layout byte (and the second layout byte, when there is one), then the counts of patterns, tracks (only when numbered), sounds, ornaments and volume rows, one byte each. A volume row count of 0 means the rows are worked out by rule. The parts then lie in the fixed order of 8.2.

### 8.4 Positions, patterns and tracks

- **Position list:** one byte a position, the pattern number.
- **Pattern table:** for each pattern, three offsets: the tracks of channels A, B and C. **With tracks numbered,** each pattern holds three one-byte track numbers, and a **track table** of one 2-byte offset a track follows. The header's first offset then points at the track table, and the pattern table, which needs no offset, starts straight after the position list.
- A **track** is one channel's part of one pattern. Patterns and channels that play the same thing point at the same track.
- **A pattern lasts as long as its channel A track.** A track for B or C that ends earlier has empty rows (whatever was sounding carries on) until the pattern ends, so trailing empty rows on B and C are never stored.

### 8.5 Tracks

A track is a list of items. Each row is any number of **setting items**, then one **row item**.

**Row items**

| Byte | Meaning |
|---|---|
| `#00` to `#5F` | Start note 0 to 95 |
| `#60` | Note off |
| `#61` | Empty row: nothing new; whatever sounds carries on |
| `#62` to `#7F` | A run of (byte − `#60`) empty rows, 2 to 31 |
| `#FF` | End of the track (not a row) |

**Spacing.** A track has a spacing value, **0 at the start of every pattern** (unlike PT3, where it carries over). After each row that holds a note or a note off, that many empty rows follow without being stored. Empty-row items are not followed by spacing rows.

**Setting items** (they apply to the row item that follows, and last until changed, across patterns, except spacing)

| Byte | Following bytes | Meaning |
|---|---|---|
| `#80` to `#9F` | | Sound 0 to 31 |
| `#A0` | | No ornament |
| `#A1` to `#AF` | | Ornament 1 to 15 (entry 0 to 14 of the ornament table) |
| `#B0` to `#BF` | | Channel volume row 0 to 15 (8.9). When the rows are worked out by rule, the low 4 bits are the channel volume itself |
| `#C0` to `#CF` | | Spacing 0 to 15 |
| `#D0` | | Envelope off for this channel; ornament back to step 0 |
| `#D1` to `#DE` | 2: envelope period | Envelope on with shape (byte − `#D0`), 1 to 14. The shape is written to R13 on this row; the ornament goes back to step 0 and the envelope slide is cleared. The item holds shapes 1 to 14 only: shape 0 and shape 15 have no code, and a buzz that needs another shape is written with the shape that sounds the same on the chip (8.21) |
| `#E0` | 1: delay; 2: step | Tone slide |
| `#E1` | 1: delay; 2: step | Glide to the note on this row |
| `#E2` | 1: line | Start the sound at this line |
| `#E3` | 1: step | Start the ornament at this step |
| `#E4` | 1: frames on; 1: frames off | Switch the channel on and off |
| `#E5` | 1: delay; 2: step | Envelope period slide. Delay 0 stops the slide |
| `#E6` | 1: speed | New speed, frames per row |
| `#E7` | 1: value | Base noise period, 0 to 31 |
| `#E8` | 1: value 1 to 255 | Event: a value for the program that plays the music (8.14) |
| `#E9` | 1: sound | Sound 32 to 255 |
| `#EA` | 1: ornament | Ornament 16 to 255 |
| `#EB` | 2: offset | **Continue at:** the rest of this track is read from that offset, the start of a row in another track |
| `#EC` | 1: shift; 2: offset | **Shifted copy:** the only item of its track. Plays the track at the offset with every note moved by the signed shift, in semitones |
| `#ED` | 1: n, 2 to 64; n bytes | **Speed pattern** (8.13) |
| `#EE` | 1: frames per step and target; 1: sound table entry | **Start a move** (8.12) |
| `#EF` | 1: target | **Stop the move** on that target (0 note, 1 envelope period) |

`#FE` is kept for **longer items** (8.20): it is followed by a kind byte, and no kind is defined in this version. Bytes `#DF` and `#F0` to `#FD` are not used.

**Steps and signs.** Every step is stored in the direction it is added to the **period** (a falling period is a rising pitch). The player adds it without interpreting it.

A shifted copy never points at another shifted copy, and a "continue at" never leads back into the track it came from.

### 8.6 Order and rules within a row

As PT3 (section 6.6), with one difference: XAY has no effect markers. Setting items `#80` to `#DE`, `#E7`, `#E9`, `#EA`, `#ED`, `#EE` and `#EF` take effect as they are read, before the row item. The effect items `#E0` to `#E6` carry their own parameters and take effect after the row item, in the order they are stored. In particular:

| Point | Rule |
|---|---|
| A channel that is not sounding | Both of its mixer bits are clear and its volume is 0 |
| Mixer bits 6 and 7 | 0 |
| Tone period | Wrapped to 12 bits |
| Noise offset on a frame where no channel has noise | Stays as last set |
| Which channel's noise offset reaches the chip | The last of A, B, C with noise on that frame |
| A note pushed off the note table by an ornament | Held at the first or last entry stored |
| Order within one row | Settings as read, the note, then the effect items in stored order |
| A speed change | Takes effect on the row that carries it |
| R13 | Written on a row that sets the envelope, and by a lane sound's shape or restart step (8.10); otherwise never |
| Starting state | Every channel silent, sound 0, no ornament, volume row 0 (channel volume 15) or volume 15 when the rows are by rule, spacing 0. A channel's note and previous note start as A-0 (−3), which matters only to a glide on its first note |
| The base noise period | **Back to 0 whenever a position starts**: the first position, every later one, and the loop position when the song goes back to it. A `#E7` item then sets it again. A reader that never resets it plays the wrong noise from the second pattern on [M: 15 December 2026, 17 files; with the reset all 17 played every frame as the app, without it 2 of the 17 differed] |
| The end of a song that plays once | Loop position `#FF` (8.3). The end is found on the frame on which the next row would have started, after the last frame of the last row: from that frame on, R7 = `#3F` and R8 to R10 = 0, and nothing is read. Before it, every frame is as in any other song |
| The loop | Nothing else is reset: sounds, slides, settings and the frame count within a row carry over |

### 8.7 Sounds

The sound table holds one offset a sound. At that offset:

| Byte | Meaning |
|---|---|
| 0 | Bits 6 and 7: line size: 0 = 1 byte, 1 = 2 bytes, 2 = 4 bytes; **3 = a lane sound** (8.10). Bits 0 to 5: number of lines minus 1 (1 to 64) |
| 1 | Loop line |
| 2 on | The lines, all the same size |

One line is played per frame while the note sounds.

**First byte of a line**

| Bits | Meaning |
|---|---|
| 0 to 3 | Volume, 0 to 15 |
| 4 | 1 = tone sounds |
| 5 | 1 = noise sounds |
| 6 | 1 = the envelope may sound (if the channel has it on) |
| 7 | 1 = the tone offset accumulates (four-byte lines only) |

**Second byte (two- and four-byte lines)**

| Bits | Meaning |
|---|---|
| 0 to 4 | Noise or envelope offset, signed, −16 to +15: it moves the noise period when noise sounds on this line, the envelope period when it does not |
| 5 | 1 = that offset accumulates |
| 6, 7 | Volume slide: 0 none, 1 one step down, 2 one step up |

**Third and fourth bytes (four-byte lines):** the tone offset, a signed 16-bit number added to the note's period.

The masks here are the opposite way round to PT3's: a set bit means "sounds".

### 8.8 Ornaments and the note table

**Ornaments:** the ornament table holds one offset an ornament. At that offset: byte 0 the number of steps, byte 1 the loop step, then one signed byte a step, in semitones.

**Note table:** two bytes a note, the tone period, for the notes from the header's lowest note, as many as its count. The periods are those of the machine the song was made for (section 1.4), so the player needs no tuning tables of its own. Only notes the song can reach are stored, from the lowest to the highest that any note, ornament step or glide produces. The count is at most 99, so bit 7 of its byte is free for the layout mark.

### 8.9 Volume rows

The loudness written to the chip comes from a 16 × 16 table, by channel volume (row) and line volume (column). Only the rows for the channel volumes the song uses are stored, 16 bytes each, and the channel volume items carry the row number. **Row 0 is always channel volume 15;** the other volumes the song uses follow in rising order. A channel uses row 0 until told otherwise.

**Rows by rule.** When the volume rows offset (or count) is 0, nothing is stored: the player builds the rows when the song starts, entry v of row l being (v × l + 7) div 15, the same as PT3's newer table (section 6.8). Channel volume items then name the volume itself, and a channel starts at volume 15.

### 8.10 Lane sounds (version `#18`)

A sound whose first byte has bits 6 and 7 both set is a **lane sound**: up to six separate tables, each with its own length, that play side by side. Bits 0 to 5 of the first byte are the **lane mask**: bit 0 Volume, 1 Switches, 2 Pitch, 3 Noise, 4 Envelope period (buzz), 5 Envelope shape. There is no loop byte. The lanes follow, in mask order, only those whose bit is set.

**One lane**

| Byte | Meaning |
|---|---|
| 0 | Bits 0 to 5: number of steps minus 1. Bit 6: keep (Pitch, Noise and Envelope period only): each step adds into a running total that stays. Bit 7: hold (stays on its last step) instead of loop |
| 1 | Loop step (only when bit 7 is 0) |
| 2 on | The steps |

| Lane | Step | Meaning |
|---|---|---|
| Volume | 1 byte | Bits 0 to 3 volume; bits 4 and 5 slide: 0 none, 1 one step down, 2 one step up |
| Switches | half a byte; two steps a byte, the first in bits 0 to 3 | Bit 0 tone, bit 1 noise, bit 2 envelope may sound, bit 3 restart the envelope |
| Pitch | 2 bytes | Signed offset added to the note's period |
| Noise | 1 byte | Signed offset, −16 to +15 |
| Envelope period | 1 byte | Signed offset added to the envelope period |
| Envelope shape | 1 byte | 0 to 15: write this shape; `#FF`: no write |

**Each frame:** every present lane gives its current step, and an absent lane its default (volume 15 with no slide; tone only; offsets 0; no shape). Together they make one four-byte line (8.7), which is played exactly as a line is. Then, on a channel whose envelope is on, the shape step is written to R13, and a restart writes the current shape again. Each lane then moves on: next step, its loop step after the last, or stays if it holds. A lane that keeps and holds adds nothing more once it is past its last step: its running total stays where it is. At a note's start every lane is at step 0 and every running total is 0.

**Which R13 write wins in a frame.** The shape is decided in the order channel A's row, A's sound, B's row, B's sound, C's row, C's sound. An envelope item or a lane's shape step replaces any shape set earlier in that order; a restart writes the last shape again only if nothing earlier in the frame has set one.

### 8.11 Effects that follow the sequencer

The tone slide (`#E0`), glide (`#E1`), sample and ornament start (`#E2`, `#E3`), on-off (`#E4`) and envelope slide (`#E5`) do what PT3's effects 1, 2, 3, 4, 5 and 8 do (section 6.5), with the step stored as section 8.5 says (a glide's step is stored as a positive number). Unlike PT3, they apply in the order they are stored (8.6).

### 8.12 Moves (version `#18`)

A **move** is a curve added to a channel's tone period or to the envelope period, frame by frame, independent of notes. It is stored as a lane sound with only the Pitch lane (mask `#04`, so its first byte is `#C4`), in the sound table after the song's own sounds. A move that no row uses is not stored.

`#EE` starts one: its first byte holds the frames per step minus 1 in bits 0 to 3 (1 to 16 frames) and the target in bit 4 (0 the channel's tone period, 1 the envelope period); its second byte is the move's sound table entry. Each frame, after the sound, ornament and slides are worked out, the move's current step is added to its target (to the tone period only while the channel is sounding; the move steps on every frame either way). Every frames-per-step frames it moves to its next step, its loop step after the last, or stays if it holds. A move on a target replaces any move already on it. New notes, sounds and ornaments do not restart or stop a move; `#EF`, another `#EE` on the same target, or the song going back to its loop position stops it. When two channels have a move on the envelope period, the last of A, B, C wins.

### 8.13 Speed patterns

Where the tempo wanted is not a whole number of frames a row, rows can take two neighbouring speeds in a fixed repeating order, for example 6, 6, 6, 7, so the beat stays true. `#ED` stores that order: a count n (2 to 64), then n speeds (1 to 255). From the row that carries it, the rows take the speeds in turn, and start again after the last.

- It is for the whole song, like a speed change. It carries on across patterns, positions and the loop: the count is never reset. Only a new `#ED` (starting at its own first entry) or an `#E6` (every row then takes that one speed) changes it.
- At the loop, the tempo in force at the loop position is put back: where it differs from the tempo at the end of the song, the loop position's first row carries its own `#E6` or `#ED`.
- The header's speed is the first row's speed; where the first row carries `#ED`, it is the pattern's first entry.
- Because the frame rates differ (section 1.4), a song has a different speed pattern for each machine, and an XAY file is made for one machine.

### 8.14 Events

`#E8` and its value apply to the row that follows. When the player reaches it, on the frame the row starts, it gives the value to the program playing the music (our game build stores it in a byte the game can read and counts how many have arrived). It is not a channel setting and does not carry over.

### 8.15 Song sets

Several songs that share one player can be stored as a **set**: one byte, the number of songs, then one 2-byte offset per song to that song's header, then the songs. Offsets inside each song count from the first byte of the set. Each song has its own header, positions and tables; tracks, sounds, ornaments and volume rows with the same bytes may be stored once and shared. Songs in a set use the header with offsets and no numbered tracks; a song with sound effects carries the layout mark and a layout byte holding only the effect bits (3 to 7). A set holds 2 to 127 songs.

### 8.16 Sound-effect banks

A song may carry a bank of sound effects (layout byte, bit 3). The bank is:

1. One byte: the number of effects, 1 to 255.
2. One 2-byte offset per effect, from the first byte of the bank.
3. Each effect: one byte, its length in frames (1 to 255), then one **frame item** a frame.

A frame item is one byte, then the values its bits ask for:

| Bits | Meaning |
|---|---|
| 0 to 3 | The channel's volume this frame |
| 4 | Tone on |
| 5 | Noise on |
| 6 | A tone period follows: 2 bytes, 12 bits used |
| 7 | A noise period follows: 1 byte, 5 bits used |

A period not given keeps the effect's last one; an effect's first frame gives every period it uses. Effects never use the envelope.

While an effect plays on a channel, that channel's tone period, its mixer bits, and its volume (with the envelope bit off) come from the effect; if the effect has noise on, R6 takes its noise period for all channels. Everything else, and the music itself, carries on underneath, so the channel returns to the music on the frame after the effect ends.

**Channel lists** (layout byte, bit 4) say, for each frame of the song, which channel an effect started on that frame should take. As **runs:** two bytes each, stored **high byte first** (an exception to this section's rule): the first byte holds the channel in bits 6 and 7 and bits 8 to 13 of the run's length minus 1; the second byte holds bits 0 to 7. The list ends with `#FF #FF`. Runs are always cut at the song's loop frame. As **2 bits a frame** (bit 5): 0 A, 1 B, 2 C, four frames a byte, the first frame in the lowest bits. A frame at or past the lists' length reads the entry of the loop frame. An effect keeps the channel it started on until it ends. Without lists, every effect plays on the channel in bits 6 and 7; our writer chooses C unless asked otherwise.

### 8.17 Packed blocks in our .tap files

Our .tap files may store their code blocks packed, unpacked once into place before the music starts. The packed form is a list of tokens, written from the destination address upwards:

| Token | Follows | Meaning |
|---|---|---|
| `#00` to `#7F` | (token + 1) bytes | Copy those 1 to 128 bytes as they are |
| `#80` to `#BF` | 1: distance − 1 | Copy (token − `#7D`) bytes, 3 to 66, from that distance (1 to 256) back |
| `#C0` to `#FE` | 2: distance − 1 | Copy (token − `#BD`) bytes, 3 to 65, from that distance (1 to 32,768) back |
| `#FF` | | End |

A copy may overlap what it is writing, so a short distance repeats a pattern.

### 8.18 Our .tap as a .tzx file

The same tape can also be saved as a .tzx file, for machines and emulators that take it. The blocks that load are the blocks of the .tap, unchanged, in the same order; nothing else goes in.

**.tzx** [P: TZX format, revision 1.20]. All numbers low byte first. The file starts with the text `ZXTape!`, the byte `#1A`, then the revision, 1 and 20. Then each .tap block becomes one standard-speed data block: the byte `#10`, the pause after the block in milliseconds (2 bytes; we write 1000 after every block, the last included [D]), the block's length (2 bytes) and its bytes (flag, data, checksum). So each block is 3 bytes longer than in the .tap, and the file 10 bytes more for its header [C]. We write no other block type [D].

### 8.19 The common base and the machine part

Every machine format of ours is built the same way. What is common is called the **base**; what belongs to one machine is its **machine part**. XAY is the base with the ZX Spectrum and Pentagon part.

**The file head (base).** A machine format's file starts with five bytes: a three-letter mark, the version, and the file layout byte. The mark is one letter for the machine, then `AY`; the letter is what says which machine part the file holds, and it comes from the machine table. XAY's letter is `X`, held in the machine table as each machine's format letter; a reader names the machine parts a file can be for by that letter, and a machine with no letter has no machine format yet. The head is never copied to the machine: only the song data is.

**Versions (base).** The version byte holds the major number in its high four bits and the minor number in its low four bits: `#15` is 1.5, `#18` is 1.8, `#1A` is 1.10. Each machine format counts its own versions. A file is given the lowest version whose reader plays everything in it. A version that changes only what the exporter chooses, and no byte a reader reads, has no number of its own in files (1.9). A reader refuses a version above the one it knows and plays every version below it (compact player spec 15.11.4). After a minor of 15 the major rises.

**The song data (base).** Every rule of 8.2 to 8.9 that does not name a register, a clock or a frame rate is base: offsets from the data's first byte, low byte first, nothing stored that the player does not read; the header, the layout mark and the layout bytes; positions, patterns and tracks; setting items then one row item; the sound and ornament tables; the longer item and its kinds (8.20); larger players play smaller players' data.

**The Spectrum and Pentagon part.** The note table's periods (worked out for the machine's clock, 8.8), the speed pattern (worked out for its frame rate, 8.13), the envelope item's shapes 1 to 14 and when R13 is written (8.5, 8.6), the mixer and noise rules (8.6), sound-effect banks and their channel lists (8.16), song sets inside game exports (8.15), and the packed blocks and tape files of 8.17 and 8.18.

### 8.20 Room kept for later items

Each reserved code or bit below is written only by a song that uses what it is kept for. A song that uses none of them is byte for byte as in version 1.10, and a player built for it holds no code for them. When an item is built, its spec says its bytes and the version it raises the file to.

| Room | Where | Kept for |
|---|---|---|
| Longer item | Setting item `#FE`, then one kind byte. Kinds `#00` to `#7F` are followed by the number of bytes their own definition fixes; kinds `#80` to `#FF` by one length byte n, then n bytes. Like every setting item it applies to the row item that follows, unless its kind says otherwise. No kind is defined in this version; the kinds are part of the base, so every machine format numbers them the same way | Items that need more than one code: starting and stopping a timed voice, selecting a chip, and items not yet known. One-byte items take the other free codes (8.5), never `#FE` |
| Second layout byte | Bits 6 and 7 of the layout byte both set (8.3) | Layout items beyond the first byte |
| The sampled drum track | Second layout byte, bit 2 | A fourth track beside the three channels, played as samples through a channel's level register (ENG-017). A song with the track switched off has no bit, no fourth track, no samples and no sample player |
| Timed voices | Second layout byte, bit 3, and longer items | Register writes timed inside a frame (ENG-014) |
| A second chip | Second layout byte, bit 4, and longer items | A second chip's tracks on a Spectrum with two chips |
| The machine byte | File layout byte, bit 3 (8.1): one byte follows the file head, before the song data | Which machine of the Spectrum family the song data was made for (its clock and frame rate), as the machine table numbers them. Not written in this version |
| Sync events | The event item `#E8` (8.14) | Values the player hands to the program playing the music. No new code is needed |
| Effect slots | None in the song data | Fixed-size places for the program's own code between sample writes: they belong to the player that plays the sampled drum track and its entry block, not to the song data |

### 8.21 What our exporter writes today (15 December 2026)

This section is for anyone writing .xay files by hand or by program. Every row says what our program writes now, so a file made another way can be compared with it. The format itself is unchanged since version 1.10: nothing below needs a reader newer than 1.10.

| Question | What the exporter writes |
|---|---|
| Version byte | `#15`; `#18` only when a lane sound or a move is stored (8.10, 8.12); `#1A` only when the song names a noise order (8.3). Lane sounds are stored as lanes only where that saves more bytes than the player's lane code costs; otherwise the same sound is a list of lines and the version stays `#15` |
| File layout byte | 0 unless a saving applies: numbered tracks and the header with counts are used only where they make the song smaller. All 17 example songs (the 10 styles, the 6 purpose starters and the demo song, exported for the 128K) are plain: version `#15`, layout 0, the 15-byte header [M: 15 December 2026, our exporter] |
| A song set to play once | Loop position `#FF` (8.3, 8.6). Nothing else is added to the song data. The two purpose starters that play once (Jingle and Level complete) are written this way [M: 15 December 2026] |
| A song that loops | The loop position is the number of the first position of the loop. When the loop's second pass would sound different from its first, the loop's positions are written a second time and the loop position points at the second copy |
| The base noise at a loop | The noise offset (not the base period) is kept across the loop, so where the end of the song would leave a different offset from the one the loop first started with, a `#E7` item is written on a row near the end of the song (compact player spec, section 11) |
| A sound given to a note | There is no per-note sound layout. A note plays the sound last chosen on its channel (8.5), so a song that wants a different sound on each note writes a sound item (`#80` to `#9F`, or `#E9` from sound 32) before each of those notes. The exporter drops a sound item that repeats the current sound, merges sounds with the same bytes, and gives the one-byte numbers 0 to 31 to the sounds used most |
| Sound lines | The smallest line size that holds the sound (8.7); lines after the point where the sound can no longer be heard are cut |
| Buzz that plays once | Nothing new in the file. A buzz is an envelope item on a row (shapes 1 to 14), or a lane sound's shape step. The four one-shot shapes are written with one code each: 9 for "falls once" (chip codes 0 to 3 and 9 sound the same), 4 for "rises once, then silent" (4 to 7 and 15), 11 for "falls once, then loud" and 13 for "rises once, then holds" [P: AY-3-8910 and YM2149 data sheets; our one-shot buzz spec, 13 December 2026]. A writer that uses another code of the same group makes a valid file but not the smallest |
| Level only, a buzz at a free ratio, a buzz started again partway, tone switched under the buzz | Nothing new in the file. They are sound lines or lanes: the tone, noise and envelope bits of a line, the envelope shape written by a row's item or by a lane. A restart that falls inside a row is a row of its own, so it costs a few more bytes in the track (3 bytes on a row's first frame, 10 inside a row [M: one example, one-shot buzz spec, 13 December 2026]) |
| Tempo | Speed `#E6` where a row takes a whole number of frames; a speed pattern `#ED` where it does not (8.13). The header's speed is the first row's |
| Events | `#E8` and a value, in the first track that has a row on that row |
| Notes stored | Only the notes the song reaches: from the lowest to the highest that any note, ornament step or glide gives |
| Frames to compare | An answer key is the register values the app plays: 14 values a frame, R0 to R13, with R13 as `#FF` on frames where nothing writes it. A song that loops is compared through one pass to the loop end; a song that plays once, to its end |

## 9. Worked example

A song of four notes, written by our program as PSG, XAY and AYS, with every byte explained. All three files hold the same music.

### 9.1 The song

| Item | Value |
|---|---|
| Machine | ZX Spectrum 128K (chip clock 1,773,400 Hz, section 1.4) |
| Speed | 6 frames a row |
| Pattern | one, 8 rows; positions: pattern 0; loop to position 0 |
| Channel A | row 0 C-4 with sound 0; row 2 E-4; row 4 G-4; row 6 note off. Rows 1, 3, 5, 7 empty |
| Channels B, C | empty |
| Sound 0 | 2 lines, both tone only, no noise, no envelope: line 0 volume 15, line 1 volume 12; loops on line 1 |

The sound plays volume 15 for one frame, then holds 12 (lines are counted from 0, and it loops on line 1). Each note lasts 12 frames.

The song is 48 frames long (8 rows x 6 frames) and loops to frame 0. The loop settles (the second pass equals the first).

The tone periods are 424 for C-4, 336 for E-4 and 283 for G-4: 1,773,400 / (16 x 424) = 261.4 Hz [C], middle C.

### 9.2 As PSG (109 bytes)

```
0000  50 53 47 1A 00 00 00 00 00 00 00 00 00 00 00 00
0010  00 A8 01 01 02 00 03 00 04 00 05 00 06 00 07 08
0020  08 0F 09 00 0A 00 0B 00 0C 00 FF 08 0C FF FF FF
0030  FF FF FF FF FF FF FF FF 00 50 08 0F FF 08 0C FF
0040  FF FF FF FF FF FF FF FF FF FF 00 1B 08 0F FF 08
0050  0C FF FF FF FF FF FF FF FF FF FF FF 07 00 08 00
0060  FF FF FF FF FF FF FF FF FF FF FF FF FD
```

| Offset | Bytes | Meaning (section 3) |
|---|---|---|
| `#00` | `50 53 47 1A` | `PSG` and `#1A` (3.1) |
| `#04` | 12 x `00` | Header bytes: our writer writes zeros (3.1) |
| `#10` | `00 A8` `01 01` `02 00` `03 00` `04 00` `05 00` `06 00` `07 08` `08 0F` `09 00` `0A 00` `0B 00` `0C 00` | Frame 0: our writer writes R0 to R12 in full on the first frame (3.3). R0 = `#A8`, R1 = 1 (period 424, C-4); R7 = `#08` (tone A on; noise A off; B and C, not sounding, have both bits clear, section 8.6); R8 = 15 (line 0) |
| `#2A` | `FF` | Frame mark: marks at the end (3.2), so the writes before it are frame 0 |
| `#2B` | `08 0C FF` | Frame 1: R8 = 12 (the sound has reached line 1, its loop line) |
| `#2E` | 10 x `FF` | Frames 2 to 11: nothing changes; a held note costs one byte a frame. Our writer does not use `#FE` (3.3) |
| `#38` | `00 50 08 0F FF` | Frame 12, row 2: E-4. R0 = `#50` (period `#150` = 336; R1 stays 1, so it is not written); R8 = 15 (the new note starts the sound at line 0) |
| `#3D` | `08 0C FF` | Frame 13: R8 = 12 |
| `#40` | 10 x `FF` | Frames 14 to 23 |
| `#4A` | `00 1B 08 0F FF` | Frame 24, row 4: G-4. R0 = `#1B` (period `#11B` = 283); R8 = 15 |
| `#4F` | `08 0C FF` | Frame 25: R8 = 12 |
| `#52` | 10 x `FF` | Frames 26 to 35 |
| `#5C` | `07 00 08 00 FF` | Frame 36, row 6: note off. R7 = 0 (a channel not sounding has both mixer bits clear), R8 = 0. R0 and R1 keep G-4's period |
| `#61` | 11 x `FF` | Frames 37 to 47 |
| `#6C` | `FD` | End of the music. PSG has no loop field (3.3): the file holds the 48 frames once |

R13 never appears: the song writes no envelope shape.

### 9.3 As XAY (72 bytes)

```
0000  58 41 59 15 00 06 01 00 24 08 10 00 16 00 18 00
0010  18 00 28 00 00 38 00 3E 00 3E 00 3F 00 A8 01 90
0020  01 79 01 64 01 50 01 3D 01 2C 01 1B 01 00 01 02
0030  03 04 05 06 07 08 09 0A 0B 0C 0D 0E 0F C1 24 28
0040  2B 60 FF FF 01 01 1F 1C
```

The song data starts at file offset 5; every offset inside it counts from there (section 8). The "Data" column gives that offset.

| File | Data | Bytes | Meaning (section 8) |
|---|---|---|---|
| `#00` | | `58 41 59` | `XAY` (8.1) |
| `#03` | | `15` | Version `#15`: no lane sound and no move (8.1) |
| `#04` | | `00` | Layout: tracks not numbered, header with offsets, not a set (8.1) |
| `#05` | `#00` | `06` | Header, plain layout (8.3). Speed: 6 frames a row |
| `#06` | `#01` | `01` | Number of positions: 1 |
| `#07` | `#02` | `00` | Loop position: 0 |
| `#08` | `#03` | `24` | Lowest note: 36 = C-4 (note 0 is C-1). Only the notes the song reaches are stored (8.8) |
| `#09` | `#04` | `08` | Number of notes: 8 (C-4 to G-4). Bit 7 clear: no layout mark, so the plain layout |
| `#0A` | `#05` | `10 00` | Pattern table at `#0010` |
| `#0C` | `#07` | `16 00` | Sound table at `#0016` |
| `#0E` | `#09` | `18 00` | Ornament table at `#0018`. It is empty: it ends where the note table starts |
| `#10` | `#0B` | `18 00` | Note table at `#0018` |
| `#12` | `#0D` | `28 00` | Volume rows at `#0028` (not 0, so the rows are stored, 8.9) |
| `#14` | `#0F` | `00` | Position list (8.4): position 0 plays pattern 0 |
| `#15` | `#10` | `38 00` `3E 00` `3E 00` | Pattern table, pattern 0: channel A's track at `#0038`; B and C share the track at `#003E` (8.4) |
| `#1B` | `#16` | `3F 00` | Sound table: sound 0 at `#003F` (8.7) |
| `#1D` | `#18` | `A8 01` `90 01` `79 01` `64 01` `50 01` `3D 01` `2C 01` `1B 01` | Note table (8.8): periods 424, 400, 377, 356, 336, 317, 300, 283 for C-4, C#-4, D-4, D#-4, E-4, F-4, F#-4, G-4, the 128K's own (1.4) |
| `#2D` | `#28` | `00 01 02 ... 0F` | Volume row 0 (8.9): channel volume 15, entries 0 to 15 for line volumes 0 to 15. Row 0 is always channel volume 15; the song uses no other |
| `#3D` | `#38` | `C1` | Channel A's track (8.5). Setting item: spacing 1, so one empty row follows each note or note off |
| `#3E` | `#39` | `24` | Row 0: start note 36 (C-4) [row 1 empty by the spacing] |
| `#3F` | `#3A` | `28` | Row 2: start note 40 (E-4) [row 3 empty] |
| `#40` | `#3B` | `2B` | Row 4: start note 43 (G-4) [row 5 empty] |
| `#41` | `#3C` | `60` | Row 6: note off [row 7 empty] |
| `#42` | `#3D` | `FF` | End of the track. Channel A's track has ended, so the pattern ends (8.4); the next position is past the last, so the song goes to loop position 0 |
| `#43` | `#3E` | `FF` | The track of channels B and C: empty at once. Trailing empty rows are never stored (8.4) |
| `#44` | `#3F` | `01` | Sound 0 (8.7): bits 6-7 = 0, one-byte lines; bits 0-5 = 1, two lines |
| `#45` | `#40` | `01` | Loop line 1 |
| `#46` | `#41` | `1F` | Line 0: volume 15, bit 4 tone sounds; noise, envelope and accumulate bits clear |
| `#47` | `#42` | `1C` | Line 1: volume 12, tone sounds |

Notes for the reader:

- No item sets the sound: sound 0 is the starting sound (8.6), and the writer leaves out a setting that would change nothing.
- No channel volume item: a channel starts on volume row 0, which is channel volume 15.
- The writer stored the volume row here rather than using rows by rule (8.9); it chooses whichever makes the data and its player smaller together. A reader must handle both forms.

### 9.4 As AYS, with the full 16-byte header (46 bytes)

```
0000  41 59 53 31 01 01 01 32 30 00 00 00 00 00 01 00
0010  FF 81 83 A8 01 08 0F 41 0C 09 81 01 50 0F 41 0C
0020  09 81 01 1B 0F 41 0C 09 81 80 00 00 0A FF
```

Our program writes AYS streams only inside Spectrum programs (7.1). This is the same segment with the full header, as a stream saved on its own would be. Inside a .tap the segment follows the 5-byte short header `01 00 00 00 01` and the bank byte `FF`.

| File | Segment | Bytes | Meaning (section 7) |
|---|---|---|---|
| `#00` | | `41 59 53 31` | `AYS1` (7.1) |
| `#04` | | `01` | Format version 1 |
| `#05` | | `01` | Flags: bit 0, the song loops |
| `#06` | | `01` | One chip |
| `#07` | | `32` | 50: one frame per interrupt |
| `#08` | | `30 00 00` | 48 frames from the start to the end |
| `#0B` | | `00` | The loop point is in segment 0 |
| `#0C` | | `00 00` | at offset 0 of that segment |
| `#0E` | | `01` | One segment |
| `#0F` | | `00` | 0 |
| `#10` | | `FF` | The segment's bank byte: `#FF`, no bank change (7.1) |
| `#11` | `#00` | `81 83 A8 01 08 0F` | Frame 0, the loop point. Full frame (7.2): control `#81` marks R8; mask `#83` marks R0, R1, R7; values R0 = `#A8`, R1 = 1, R7 = `#08`, R8 = 15. R2 to R6 and R9 to R12 are not marked: they equal the starting state (7.2) and are the same at the end of the song as here (rule 5). R1 is marked because it changes from the starting state |
| `#17` | `#06` | `41 0C` | Frame 1. Upper frame: bit 0, R8 = 12 |
| `#19` | `#08` | `09` | Wait: this frame and 9 more, frames 2 to 11 |
| `#1A` | `#09` | `81 01 50 0F` | Frame 12. Full frame: R8 marked; mask `#01`, R0. R0 = `#50`, R8 = 15 |
| `#1E` | `#0D` | `41 0C` | Frame 13: R8 = 12 |
| `#20` | `#0F` | `09` | Frames 14 to 23 |
| `#21` | `#10` | `81 01 1B 0F` | Frame 24: R0 = `#1B`, R8 = 15 |
| `#25` | `#14` | `41 0C` | Frame 25: R8 = 12 |
| `#27` | `#16` | `09` | Frames 26 to 35 |
| `#28` | `#17` | `81 80 00 00` | Frame 36, the note off. Full frame: R8 marked; mask `#80`, R7. R7 = 0, R8 = 0 |
| `#2C` | `#1B` | `0A` | Wait: frames 37 to 47 (11 frames) |
| `#2D` | `#1C` | `FF` | End: the song loops, so play goes on at segment 0, offset 0 (7.3) |

No Repeat was used: the only runs that come back (`41 0C 09`, 3 bytes) are no longer than the 3-byte Repeat item, and the packer uses a Repeat only where it saves bytes.

### 9.5 The register frames

All three files give these frames [M, 5 December 2026: our XAY and AYS readers over 96 frames, twice through the song; our PSG reader over all 48]. Frame 48 is frame 0 again. Values in hex; R13 "-" = not written.

| Frame | R0 | R1 | R2 | R3 | R4 | R5 | R6 | R7 | R8 | R9 | R10 | R11 | R12 | R13 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | A8 | 01 | 00 | 00 | 00 | 00 | 00 | 08 | 0F | 00 | 00 | 00 | 00 | - |
| 1 | A8 | 01 | 00 | 00 | 00 | 00 | 00 | 08 | 0C | 00 | 00 | 00 | 00 | - |
| 2 | A8 | 01 | 00 | 00 | 00 | 00 | 00 | 08 | 0C | 00 | 00 | 00 | 00 | - |
| 3 | A8 | 01 | 00 | 00 | 00 | 00 | 00 | 08 | 0C | 00 | 00 | 00 | 00 | - |
| 4 | A8 | 01 | 00 | 00 | 00 | 00 | 00 | 08 | 0C | 00 | 00 | 00 | 00 | - |
| 5 | A8 | 01 | 00 | 00 | 00 | 00 | 00 | 08 | 0C | 00 | 00 | 00 | 00 | - |
| 6 | A8 | 01 | 00 | 00 | 00 | 00 | 00 | 08 | 0C | 00 | 00 | 00 | 00 | - |
| 7 | A8 | 01 | 00 | 00 | 00 | 00 | 00 | 08 | 0C | 00 | 00 | 00 | 00 | - |
| 8 | A8 | 01 | 00 | 00 | 00 | 00 | 00 | 08 | 0C | 00 | 00 | 00 | 00 | - |
| 9 | A8 | 01 | 00 | 00 | 00 | 00 | 00 | 08 | 0C | 00 | 00 | 00 | 00 | - |
| 10 | A8 | 01 | 00 | 00 | 00 | 00 | 00 | 08 | 0C | 00 | 00 | 00 | 00 | - |
| 11 | A8 | 01 | 00 | 00 | 00 | 00 | 00 | 08 | 0C | 00 | 00 | 00 | 00 | - |

The frames after them, for the rest of the song:

| Frame | R0 | R1 | R2 to R6 | R7 | R8 | R9 to R12 | R13 | What happens |
|---|---|---|---|---|---|---|---|---|
| 12 | 50 | 01 | 00 | 08 | 0F | 00 | - | Row 2: E-4, sound back to line 0 |
| 13 to 23 | 50 | 01 | 00 | 08 | 0C | 00 | - | Line 1, held |
| 24 | 1B | 01 | 00 | 08 | 0F | 00 | - | Row 4: G-4 |
| 25 to 35 | 1B | 01 | 00 | 08 | 0C | 00 | - | |
| 36 to 47 | 1B | 01 | 00 | 00 | 00 | 00 | - | Row 6: note off. Volume 0, both of A's mixer bits clear, period kept |
| 48 | A8 | 01 | 00 | 08 | 0F | 00 | - | The loop: frame 0 again |

Why R7 is `#08` and not `#3E`: channels B and C are not sounding, so both of their mixer bits are clear (sections 6.6 and 8.6); channel A has tone on (bit 0 clear) and noise off (bit 3 set). Nothing is heard from B and C because their volumes are 0.

## 10. Sources

**Published descriptions read for this document:**

- Vince Weaver, "How to decode a Vortex Tracker II PT3 File", 10 September 2019, a public text document: for the PT3 header, samples, ornaments, pattern bytes, effects and the shape of the note tables (section 6). Read on 12 November 2026.
- The published layouts of the PSG and YM formats and of LHA archives, as commonly documented: sections 3, 4 and 5.
- World of Spectrum's 128K technical reference, quoting the ZX Spectrum 128K and +3 manuals: the sound chip ports, memory paging through port `#7FFD` and its copy at `#5B5C`, and the use of bank 7 (sections 1 and 7).
- The TZX format description, revision 1.20, and the CSW technical specification, revision 2.00 (which also describes version 1.01), as mirrored at k1.spdns.de: for the .tzx file (section 8.18). Read on 7 December 2026. No program that reads or writes these files was opened.
- The General Instrument AY-3-8910/8912/8913 data manual, as reproduced on the CPCWiki page "Datasheet AY-8913": the registers, the envelope period (the input clock counted down by 256, then by the 16-bit envelope period) and the envelope shapes (section 1). The manual numbers the registers in octal, so its R15 is R13 here.

**Programs used for measurement (black box only; no source code was read):**

- Ay_Emul 3.0 beta, settings as shipped: register recordings of our test files and of six real PT3 songs; YM files and LHA archives it saved.
- 7-Zip 26.05: an independent check of the LHA archives we write.

**Our own work:** the AYS and XAY formats (sections 7 and 8), every reading marked [A], and every [M] measurement, made between 12 November and 5 December 2026.

If you find a rule here that a real file or player contradicts, please tell us, with the file if you can. We will correct this document first and our software after it.

## 11. Changes

| Version | Date | Change |
|---|---|---|
| 1.0 | 5 December 2026 | First published version |
| 1.1 | 7 December 2026 | Section 8.18: our .tap as a .tzx file |
| 1.2 | 15 December 2026 | Section 8 brought up to XAY 1.10 as the app writes it today. Added: the base noise period returns to 0 whenever a position starts (8.6); the end of a song that plays once (8.6); what the plain layout leaves for a reader to work out (8.3); the shapes the envelope item holds (8.5); section 8.21, what our exporter writes (version and layout choices, play once, the buzz that plays once and the other ways a sound holds, a sound given to a note, the answer-key frames). The second layout byte and the longer item (8.20, 13 December) were in the text but not in this table. The XAY version stays 1.10: no byte a reader reads changed |
