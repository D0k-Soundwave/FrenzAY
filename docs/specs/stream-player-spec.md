# Stream player: data format and player behaviour

Version 1.7 · 5 December 2026 (brought into line with the built player: Wait and replay order, five banks, Repeat range) · spec writer · roadmap M5.1 · requirements EXP-001, EXP-004, EXP-005, FMT-003, FMT-006, LIC-005, NFR-005.

This is the spec for the **stream player**: a small Z80 player that replays a recorded stream of sound-chip register values, one frame at a time. It can play any song the app can play, because it replays exactly what the app's own engine produced.

**Origin.** The data format and the player design in this document are our own. No existing player or packer was studied to write it. Hardware facts come from `docs/03-hardware-reference.md` and published Spectrum documentation. The player built from this spec is 0BSD.

**Words used here.** "Must" is a rule. Figures marked **(to measure)** are targets, not measurements, and are replaced by measured values when the player exists.

## 1. What it is for

| Use | Why the stream player fits |
|---|---|
| "Play on a Spectrum" (.tap) | Plays every song, including ones with extra parts, automatic clash fixes and anything a tracker-style format cannot hold |
| Game export (assembler source and binary) | Very low and steady processor use per frame |
| Proof that "what you hear is what exports" | The stream is the engine's own output, so the test is a direct comparison |

**Role (D0k, 13 November 2026): this is the fallback player, not the main one.** Exports must be as small as possible (EXP-008), and tracker-style data is smaller for most songs. The main player is specified in `compact-player-spec.md`. The exporter builds both forms where the song allows and keeps the smaller; the stream is used when the compact form cannot hold the song, or when it turns out smaller (very short pieces).

Its cost is size: a stream is larger than tracker-style song data. Section 9 gives the size rules and the report the exporter must show.

## 2. The source: register frames

The exporter starts from the engine's register frames for the whole song (`docs/02-architecture.md`): for each frame, the values of chip registers R0 to R13, where R13 carries either a shape to write or the "do not write" mark.

Before packing, the exporter must mask each value to the bits the chip uses:

| Register | Bits kept |
|---|---|
| R0, R2, R4, R11, R12 | 8 |
| R1, R3, R5 | low 4 |
| R6 | low 5 |
| R7 | low 6 (the two port-direction bits are stored as 0) |
| R8, R9, R10 | low 5 |
| R13 | low 4 |

**Looping songs.** The exporter renders the song from the start, through the loop, and then through the loop a second and a third time.

1. If the second pass of the loop gives the same frames as the first pass, the stream holds the song once, and the loop point is the first frame of the loop.
2. If the second pass differs (for example a slide carries over the loop), the stream holds the first pass, then the second pass of the loop section, and the loop point is the start of that second copy.
3. If the third pass differs from the second, the exporter keeps rule 2 and adds a line to the export report: "The loop does not settle; from the third time round it may sound slightly different from the app."

**Songs that end.** The last frame is followed by the end mark, and the player silences the chip (section 6).

## 3. The stream format

A stream is a header followed by one or more segments of packed frames. All numbers of more than one byte are stored low byte first.

### 3.1 Header (16 bytes)

| Offset | Size | Field | Meaning |
|---|---|---|---|
| 0 | 4 | Mark | The four characters `AYS1`. It does not contain the product name and never will |
| 4 | 1 | Format version | 1 |
| 5 | 1 | Flags | bit 0: 1 = the song loops. Bit 1: kept for extended items (section 15). Other bits 0. A player is never given a stream with a flag it does not hold |
| 6 | 1 | Chips | 1 in this version |
| 7 | 1 | Frames per second | 50 in this version, meaning one Play call per frame interrupt of the machine: about 50.02 a second on a 128K, 48.83 on a Pentagon (ENG-011). The field is a marker for faster player rates later, not an exact rate |
| 8 | 3 | Frame count | Number of frames from the start to the end mark, counted once |
| 11 | 1 | Loop segment | Number of the segment that holds the loop point (0 = first) |
| 12 | 2 | Loop offset | Offset of the loop point from the start of that segment's packed data |
| 14 | 1 | Segment count | 1 to 7 |
| 15 | 1 | Reserved | 0 |

**Short header in exports (EXP-008: nothing is stored that the player does not read).** Inside a .tap, binary or assembler export, the header is cut to 5 bytes: Flags (1), Loop segment (1), Loop offset (2), Segment count (1), followed by the bank bytes. The mark, version, chip count, rate, frame count and reserved byte are left out. The full 16-byte header is used only if a stream is ever saved as a file of its own.

After the header comes one byte per segment: the memory bank that segment is loaded into (section 7). For a single-segment song that sits straight after the player, this byte is `#FF`, meaning "no bank change".

### 3.2 Packed frames

The packed data is a list of items. Each item starts with a control byte.

| Control byte | Name | What follows | Meaning |
|---|---|---|---|
| `#00`–`#3F` | Wait | nothing | This frame writes nothing, and so do the next *n* frames, where *n* is the control byte. So `#00` is one silent-change frame, `#3F` is 64 |
| `#40`–`#7F` | Upper frame | values | One frame that changes only registers R8 to R13. Bits 0 to 5 of the control byte say which: bit 0 = R8, bit 1 = R9, bit 2 = R10, bit 3 = R11, bit 4 = R12, bit 5 = R13. One value byte follows for each set bit, in register order |
| `#80`–`#BF` | Full frame | mask byte, then values | One frame that changes at least one of R0 to R7. Bits 0 to 5 of the control byte mark R8 to R13 as above. The next byte marks R0 to R7 (bit 0 = R0 … bit 7 = R7). Then one value byte for each marked register, in order R0 to R13 |
| `#C0`–`#FC` | Repeat | 2-byte offset | Play again a run of items that appeared earlier in the **same segment**. The offset is from the start of the segment's packed data. The number of frames to replay is the control byte minus `#BF` (so 1 to 61; `#FD` is the Event item, section 13). When that many frames have been played, carry on with the item after this one |
| `#FE` | Next segment | nothing | The data continues at the start of the next segment |
| `#FF` | End | nothing | End of the song |

Rules for the format:

1. **A frame with no changes is never stored as an empty Upper or Full frame.** It is a Wait.
2. **R13 is marked only when the engine's frame says "write R13".** Writing R13 restarts the chip's envelope even when the value is the same, so it is never written otherwise, and it is always written when the engine says so.
3. **Other registers are marked only when their value differs** from the value the chip already holds.
4. **Repeat does not nest.** A run that is replayed must not itself contain a Repeat, a Next segment or an End. A Wait inside a replayed run counts as its number of frames; a replay must not stop part-way through a Wait.
5. **A Repeat must give the right result.** The items are changes, not complete pictures, so the same items can produce different register values depending on what the chip held before. The exporter may use a Repeat only when replaying those items from the current state gives exactly the frames the engine produced. It checks this by running the unpacking rules itself.
6. **The loop point starts with complete information.** The item at the loop point must leave R0 to R12 with correct values whether it is reached from the start of the song or from the end. In practice the exporter makes that item a Full frame that marks every register from R0 to R12 whose value at the end of the song could differ from its value on first arrival.
7. **The loop point is never inside a replayed run** and is always the start of an item.

### 3.3 Starting state

Before the first frame, the chip is taken to hold: R0 to R6 = 0, R7 = `#3F` (all tone and noise off), R8 to R12 = 0. R13 has not been written. Frame 0 is packed as changes from this state. The player's start-up routine puts the chip in this state (section 5).

## 4. Unpacking rules (the reference behaviour)

These rules define what a stream means. The app's own unpacker (used for tests and for "Hear the file") and the Z80 player must both follow them.

Each time one frame is due:

1. If a Wait is in progress, count one frame off it and write nothing, then go to step 3 (version 1.7: a Wait inside a replayed run uses up replay frames on each of its frames, as the player does).
2. Otherwise read the control byte at the read position and act on it:
   - **Wait:** if its count is more than 0, remember the count as frames still to wait. Write nothing.
   - **Upper frame or Full frame:** write each marked register with its value, in order R0 to R13.
   - **Repeat:** remember the position after the Repeat item and the number of frames to replay; move the read position to the offset; then carry out this step again from the top for the item found there. This does not use up a frame by itself.
   - **Next segment:** switch to the next segment, set the read position to its start, and carry out this step again.
   - **End:** if the song loops, switch to the loop segment, set the read position to the loop offset and carry out this step again. If it does not loop, silence the chip and mark the song as finished; later calls do nothing.
3. If a replay is in progress, count one frame off it. When it reaches 0, move the read position back to the remembered position.

## 5. The player

### 5.1 Entry points

| Routine | When it is called | What it does |
|---|---|---|
| Start | Once, before playing | Sets the read position to the first segment, clears the wait and replay counters, and puts the chip in the starting state of 3.3 |
| Play | Once per frame interrupt (about 50.02 a second on a 128K, 48.83 on a Pentagon) | Carries out section 4 for one frame |
| Stop | Any time | Silences the chip: R7 = `#3F`, R8, R9 and R10 = 0. Does not move the read position, so Play can carry on afterwards |

A fourth value is readable by the calling program: a **finished flag**, 0 while playing and non-zero after a song without a loop has ended.

### 5.2 Rules for the player code

1. **Register writes:** select the register by writing its number to port `#FFFD`, then write the value to port `#BFFD`.
2. **Order:** within a frame, registers are written in rising order, R13 last.
3. **Processor state:** Play may change the main registers AF, BC, DE and HL only. It must not use the alternate register set, IX or IY, and must not turn interrupts on or off, except around a bank change (section 7).
4. **No self-changing code** in the game-export build, so it can run from ROM. The .tap build may use it.
5. **Memory:** the player keeps its working values (read position, counters, current segment, saved bank) in a small block of its own. Target size of the player code and its working block: under 300 bytes **(to measure)**.
6. **Time:** the longest Play call is a Full frame that writes all 14 registers during a replay that has just begun in a new segment. Target: under 2,500 T-states, about 3.5% of a 128K frame of 70,908 T-states **(to measure)**, well inside the 15% limit of NFR-005. The typical call is far shorter.
7. **Nothing else:** the player contains no text, no name, no version message and no licence wording (EXP-004).

### 5.3 Two builds

| Build | Used by | Differences |
|---|---|---|
| Program build | .tap export | Load address chosen in Pro (default unchanged; `compact-player-spec.md` 15.10.4); includes the small program in section 8 that starts the song and waits for a key |
| Game build | Assembler source and binary export | Only Start, Play, Stop and the finished flag; placed anywhere, with the song address and either working-memory build, exactly as `compact-player-spec.md` 15.10 (25 November 2026); the user's game calls Play from its own frame interrupt; bank changes are left out unless the user asks for a banked song |

## 6. Silence and ending

- When a song without a loop ends, the player silences the chip as Stop does and sets the finished flag.
- The program build then returns to BASIC.
- Leaving the program early (a key press) calls Stop first.

## 7. Long songs and 128K memory banks

A 128K Spectrum has eight 16K memory banks; one of them at a time appears at addresses `#C000` to `#FFFF`. The bank is chosen by writing to port `#7FFD` (bits 0 to 2 = bank number).

1. **Small songs** (player plus stream fits below `#C000`): one segment straight after the player, bank byte `#FF`, no bank changes at all. This form also runs on any machine with the chip at the same ports.
2. **Longer songs:** the stream is cut into segments of at most 16,384 bytes. Each is loaded into its own bank and read at `#C000`. Banks are used in this order: 0, 1, 3, 4, 6. Banks 2 and 5 are not used, because they are always present at `#8000` and `#4000`. **Bank 7 is not used either** (version 1.5): 128 BASIC keeps its editor workspace there, and the +3 keeps its disk workspace there [P: World of Spectrum 128K reference; the 128K and +3 manuals as quoted there]. So the longest stream is five banks, 81,920 bytes; a song that needs more is not exported as a .tap, and the report says so.
3. **Cutting rule:** a segment ends with a Next segment item. A Repeat never points outside its own segment. A frame's item is never split across two segments.
4. **Changing bank:** the player writes the new bank number to port `#7FFD` **and** to the system's own record of that port (the system variable at `#5B5C`), keeping the other bits of that record unchanged, with interrupts off for the two writes if they were on.
5. **In the program build,** the bank that was in place when the program started is put back before returning to BASIC.
6. **In the game build,** Play puts back the bank it found on entry before it returns, so the game's own paging is undisturbed.
7. **Limit:** five banks (point 2) give 81,920 bytes of stream (version 1.7; was "six banks, 98,304", before bank 7 was left out). A song that needs more cannot be exported in this form; the exporter says so and offers the alternatives in section 9.

## 8. The .tap program

The exported .tap holds, in order:

1. A short BASIC loader that makes room, loads the code blocks and starts the program.
2. A code block with the player (program build), the header and, for a small song, the stream.
3. For a longer song: a small loading routine and one code block per segment. The loading routine selects each bank in turn and loads its block to `#C000` using the ROM's tape loading routine, then selects the first bank again.

When started, the program:

1. Calls Start.
2. Waits until no key is held (a key still down from `LOAD ""`, or from an instant-loading setup, is not taken as a press; added 26 November 2026). Then repeats: wait for the next frame interrupt, call Play, check the keyboard. It leaves the loop when a key is pressed or the finished flag is set.
3. Calls Stop, restores the bank and returns to BASIC.

The screen is left as it is. No title, name or message is printed (EXP-004). Loading-screen and title options belong to the export settings, not to this spec.

Timing: the program relies on the machine's normal frame interrupt, so the song plays at the machine's own frame rate: about 50.02 a second on a 128K (3,546,900 / 70,908) and about 48.83 a second on a Pentagon (3,500,000 / 71,680). The same song therefore runs about 2.4% slower on a Pentagon. This matches the app only if the app plays at the selected machine's real frame rate, not a flat 50; the exporter report states the playing speed for the chosen machine. (Version 1.3 correction: earlier versions said "about 1% slower", which was wrong; see `docs/figures-register.md` section 9.)

## 9. Size

The exporter must work out the packed size before saving and show it in plain terms in the export report.

| Situation | What the exporter does |
|---|---|
| Fits below `#C000` with the player | Saves the small form |
| Needs banks | Saves the banked form and says how many banks |
| Needs more than six banks | Does not save; explains, and offers: a shorter loop, or the tracker-style player when that exists |

Expected sizes **(to measure on the five test songs and the six PT3 test songs before these figures are quoted anywhere)**: a typical three-channel tune should pack to somewhere between 1 and 4 kB per minute with Repeat in use. Until measured, the app shows the real figure for the song in hand and no general claim.

The exporter should try, in this order, to keep the stream small:

1. Longest possible Waits.
2. Repeats of whole bars or patterns (the song's own structure is the best guide to where repeated runs are).
3. Shorter Repeats found by search, if time allows. The search must never make export take noticeably long; a simple search limited to pattern starts is enough for version 1.

## 10. Tests the implementation must pass

| Test | What is compared |
|---|---|
| Round trip in the app | Pack the engine's frames, unpack with section 4, compare with the original frames: every register in every frame, with R13 compared as "written or not, and the value if written" |
| Player against app | Run the Z80 player in the test processor core for the whole song, record every write to ports `#FFFD` and `#BFFD` per frame, and compare with the app's unpacked frames in the same way |
| Loop | Run the player for three passes of the loop and compare with the engine's first, second and third pass as section 2 describes |
| Bank changes | A song long enough for three segments: the right bank is selected at each change, the system's record at `#5B5C` matches, and the starting bank is restored on exit |
| Repeat safety | A stream built by hand in which a replayed run follows different earlier values: the packer must refuse to use the Repeat |
| Processor state | After Play, the alternate registers, IX, IY and the interrupt setting are unchanged |
| Time and size | Longest Play call and player size recorded, and checked against 5.2 once real figures replace the targets |
| Purity | The exported file contains only the player, the header and the stream: no name, text or licence wording |

## 11. Not in version 1

| Item | When |
|---|---|
| More than one chip (ZX Spectrum Next, two-chip boards) | Release 1.1: the Chips field and a per-chip frame layout are added as format version 2 |
| Player rates above 50 a second | Later: the Frames per second field is already there |
| Sample playback | Later |

## 12. Open points

1. Settled by D0k on 13 November 2026: smallest output comes first, so the compact tracker-style player is the main player and this one is the fallback.
2. The real size and time figures (5.2 and 9).
3. Whether the game build should offer a version that never changes bank, for games that manage all eight banks themselves. Proposed: yes, as the default, with banked songs as an option.

## 13. Event markers, music volume and fade (version 1.6)

The behaviour a game sees is specified in `docs/design/game-extras.md`.

**Event item `#FD`.** One value byte follows (1 to 255). It belongs to the frame of the next item: the player stores the value in the Event byte (start + 10) and adds one to the Event count byte (start + 11, wrapping) in the same Play call that plays that frame. Repeat ranges are now `#C0`–`#FC` (1 to 61 frames), and a replayed run never holds an Event item. The .tap (Showcase) build skips the Event item and its byte.

**Volume and fade (game build only).** As `compact-player-spec.md` section 14: the values for R8, R9 and R10 are kept as the stream gives them, and the values actually written are lowered by (15 minus Volume now) with 0 as the floor; a value with the envelope bit set is written unchanged while Volume now is above 0 and as 0 when it is 0. Because the stream only writes registers that change, the player keeps the three stream values and rewrites R8 to R10 on any frame where Volume now changes.

**Builds.** Event code only when the stream holds `#FD`; volume and fade code only when the export asks for it; the five bytes always present in the game build.

## 14. True tempo (2 December 2026)

No change to the stream player or its data. The stream stores the chip values of every frame, so a song with a speed pattern (EDT-020, `compact-player-spec.md` section 17) is recorded with its rows already at their true lengths, for the machine the export is for. Songs whose tempo is a whole number of frames a row are byte for byte unchanged.

## 15. Room kept for extended items (13 December 2026)

Requirements ENG-016, ENG-014, EXP-008. Our own design. Every control byte is taken (3.2 and 13), so the room for later items is kept behind **Flags bit 1**, and the range is cut once, here.

- **Without the bit** the stream is exactly sections 3 and 13. Our program does not set the bit in this version, so every stream is byte for byte as before.
- **With the bit** the Repeat range is `#C0` to `#DF`: the control byte minus `#BF` gives 1 to 32 frames. A longer run is written as two Repeats.
- **Extended items** `#E0` to `#FC`: `#FC` is the **longer item**, followed by a kind byte numbered as the compact form's kinds (compact player spec 21.1); `#E0` to `#FB` are kept for later items of the stream: a Repeat that may play Repeats, a short Repeat with a one-byte distance, selecting a chip, timed voices. Each is defined by the section that builds it.
- `#FD` (Event), `#FE` (Next segment) and `#FF` (End) are unchanged.
- **Player:** the code that reads extended items is in the player only for a stream with the bit set (EXP-011).
