# Mixed player: data form and player behaviour

Draft 0.4, 23 December 2026. Spec writer session. Requirements EXP-017 (one form for every Spectrum song, D0k
23 December 2026, with his rulings of the same day), EXP-008, EXP-009, EXP-006, EXP-011, SND-006, NFR-005,
NFR-008, NFR-011, FMT-040, LIC-005. Promoted to docs/specs 23 December 2026 at 0.3; the build follows it.

**Changes in 0.4** (the item map settled for the build part that follows the first build, by the design
side's ruling of 23 December 2026 under the clear-winner storage rule: these are export bytes only, never
loaded back, and nothing is heard differently). One change of the stored form, made before later parts add
hand-built data in these codes: **the channel frame item's two mixer bits sit three apart, as channel A's
bits stand in R7**, so a channel's share of R7 is one mask and R7 is built with two doublings; the 12-byte
mixer table goes (4.2, 6.4). **Calls are read from bits** (`#80` to `#FF`: a near bit, a pitch bit, a 5-bit
count with 0 for the long form, which gains a near long form); **End and Next segment become the frame codes
`#7F` and `#7E`** that 4.6 kept (4.1, 4.6, 9.5, 12.2). **Waits reach 48 frames** (`#00` to `#2F`) and the
sixteen codes freed are **the one-byte volume item** (`#30` to `#3F`: this volume, the tone and mixer bits as
they are) (4.1, 4.2). **Tone form 6**: a signed offset from the running base, the period of the sub-stream's
last note form, with no note byte (5.1 point 6); never the first tone after the loop item, after a bank cut,
at a sub-stream's or an effect's start before a note form, and never in an effect of changeable pitch (4.5,
9.4, 12.1). The packer compares results with that running base (4.4 point 7), and packs each song with calls
across channels and with each channel's own sub-stream only, keeping the smaller (4.4 point 6). **Each
sub-stream is assembled for its own deepest nesting** (4.4 point 4, 6.3); **a raw build holds no pitch
bytes** (6.3). **Stop and a song's end write the three volumes, then R7 last**, through the step every Play
call ends with (4.5.5, 6.2, 6.5). A song whose own tuning the 12-value rule cannot give keeps its table in
full and is never retuned: decided (5.3). The program build drops the game block's three jumps and five bytes
(6.1, 10.1). The first build's measurements replace the prototype's where the text depends on them (5.3 way
(b), 6.3), and open questions 1 to 3 are answered (16). Tests 2, 4, 5, 7, 8, 9, 11, 15 and 18 extended (15);
open questions 4 and 14 to 18 (16); the figures register (17). Still open and D0k's: the note form that
writes an unchanged tone byte (16 question 14), steady chip writes' 0.4% (question 4), the held beeper voice
against the song bar (question 15), and a stored "compact" or "stream" choice at retirement (question 16).

**Changes in 0.3** (the cold review of draft 0.2, 23 December 2026). An effect still playing after Stop or after
the song's end hands back silence: Stop and the song's End set the music's mixer bits off and the volume copies
to 0 (4.5.5, 6.2, 12.4.3). The music's tone, volume and R6 are always kept in their copies in an effect build,
so a hand-back never writes a stale value (12.4.2). The effect's mixer bits have their own byte; the shared
reader knows when it reads an effect (End, call base, mixer byte: 12.4.1). Offsets inside a bank segment count
from `#C000` (9.2); a banked looping song pages the loop segment in on A's End and B, C and shared store no End
there (4.5.4, 9.6). Every path back to BASIC after the 128K check passes returns 0, so "Needs a 128K" never
prints on a 128K; the check marks banks 0 and 1; the two-block line given (9.9). The 12-value rule as measured:
each entry rounded once from a 16-bit value (5.3). Exporter and preview pick an effect's notes by one rule,
ties included (5.1.1). Channel lists per song, stepped every frame (12.2). Figures corrected: the one-block
.tap saves about 10 bytes, not 25 (10.2.8); a 25-frame volume-only effect is 56 bytes, not 31 (12.2); the
effect code 150 to 250 bytes, not 75 to 110, with the reader's own effect work listed (12.5); the 128K check 45
to 58 bytes (9.9.3); scratch 5 bytes (9 before the one complete player, 6.3); stack 10 bytes; the headroom with way (b) 16.3% (14). Tests 2, 4, 5, 9,
11, 16 and 17 extended, 16 and 17 with the test-core additions they need (15).

**Changes in 0.2.** D0k's rulings (EXP-017, 23 December 2026) and the design side's applied: default build Small
(13); game effects in the same form with the same one player, started at a pitch (12, replacing the two options);
the one-BASIC-block .tap found through PROG and USR (10.2); "Needs a 128K" on a 48K for banked songs (9.9); the
frame-time figure from an exact path-time model (14); events replayable inside calls (7.4); the layout byte
dropped from a single-song export (3.1). The 12-value note table recorded as EXP-017's rule (5.3).

**Origin.** Our own design. Written from our own specs (`stream-player-spec.md` 1.7, `compact-player-spec.md`
1.15, `game-export.md`, `game-extras.md`, `tape-files-spec.md`, `scene-features-spec.md`), our one-form study (22 December 2026) and its prototypes (ours), and the cold review of that study. Published facts about the Spectrum's system variables and the
USR call are cited where used (10.2). No other player, tracker, packer, loader or decoder was read. The player
built from this spec is 0BSD. Prose and tables only.

**Tags.** [M] measured (date and method given, or the study's or review's measurement as named); [P]
published (source and date); [C] computed, working shown; [A] assumed. A figure tagged [A] is never a
constraint here: where a rule depends on one, the rule says it is conditional. "Memory" is memory while
playing: player + song data + working memory, as EXP-008 ranks it.

**Status of the rulings this draft rests on.**

| Point | Status |
|---|---|
| One mixed form replaces the compact and stream players for every Spectrum export (.tap, .tzx, .asm, binary) | Decided, D0k 23 December 2026 (EXP-017) |
| .xay unchanged: the song from the cells; the player's data is made at export | Decided (EXP-017) |
| Write order inside a frame: sub-stream order, R7 last | Ruled by the design side |
| One shared player for the songs of a game | Decided (EXP-017) |
| Default build Small; Quick one choice away in Export | Decided, D0k 23 December 2026 (EXP-017) (section 13) |
| Game effects: stored once in the same form, one player, the game passes a pitch shift | Decided, D0k 23 December 2026 (EXP-017) (section 12) |
| The note table built from 12 values | Decided (EXP-017) (5.3) |
| .tap in one BASIC block through PROG, only if it loads on every machine named; else the two-block .tap stays | Decided, D0k 23 December 2026 (EXP-017) (10.2) |
| A banked song on a 48K prints "Needs a 128K" instead of playing | Decided, D0k 23 December 2026 (EXP-017) (9.9) |
| Frame-time figure: an exact path-time model, tested against the Z80 core on every frame; NFR-008 stands | Ruled by the design side (section 14) |
| Events may be replayed inside calls | Ruled by the design side (7.4) |
| Layout byte dropped from a single-song export, kept in set builds | Ruled by the design side (3.1) |
| The item map settled before the later build parts: mixer bits as in R7, calls from bits, End and Next segment as frame codes, each sub-stream its own depth, no pitch bytes in a raw build, the volume item, tone form 6 and Waits of at most 48 frames | Ruled by the design side, 23 December 2026 (4.1 to 4.6, 5.1, 6.3) |
| Stop and a song's end: the volumes first, R7 last | Ruled by the design side, 23 December 2026 (6.2, 6.5) |
| Effects of changeable pitch never use tone form 6 | Ruled by the design side, 23 December 2026 (12.1) |
| A song whose tuning the 12-value rule cannot give keeps its table in full; never retuned | Ruled by the design side, 23 December 2026 (5.3) |
| The program (.tap) build has no game block (jumps and five bytes) | Ruled by the design side, 23 December 2026 (6.1, 10.1) |

## 1. What it is, in one paragraph

The exporter plays the song through the engine (the same frames as live playback, WAV and stems: absolute
rule 7), and writes those chip values as four **sub-streams**: one for each tone channel (A, B, C) and one
for the registers the channels share (noise period R6, buzz period R11 and R12, buzz shape R13). Each
sub-stream stores only changes, waits over frames with no change, and replays its own earlier runs through
**calls** that may hold calls. A channel's tone may be stored as a **note** of the song's own note table where
that is how the value came about, so a call can replay a run **at another pitch**. The player reads one item
(or carries on one wait) per sub-stream per frame, writes what changed, and writes R7 last. Nothing about
sounds, ornaments or effects is worked out on the Spectrum: it was worked out at export. A game effect is
stored the same way and played by the same reader, at the pitch the game asks for (section 12).

## 2. The source: register frames

1. The exporter starts from the engine's register frames for the whole song, for the export's target (128K or
   Pentagon), exactly as `stream-player-spec.md` section 2: values masked to the bits the chip uses (that
   section's table), R13 carrying a shape or the "do not write" mark.
2. **Looping songs:** rendered from the start, through the loop, and through the loop a second and third time;
   held once if pass 2 equals pass 1, else pass 1 plus pass 2 with the loop at pass 2's start; the report line
   when pass 3 differs (`stream-player-spec.md` section 2, rules 1 to 3, unchanged).
3. **Starting state** before frame 0: R0 to R6 = 0, R7 = `#3F`, R8 to R12 = 0, R13 not written
   (`stream-player-spec.md` 3.3). Frame 0 is written as changes from it.
4. **True tempo, scene features, notes over notes, release, lane sounds, moves, long instruments:** all are
   already in the frames. This form needs nothing for any of them.
5. **FMT-040 (instruments up to 256 steps, 255 instruments, ornaments up to 255 steps): nothing is needed
   here.** The form holds frames, not instruments, so instrument length does not exist in it. A song
   instrument used as a game effect is also recorded as frames at export (section 12), so FMT-040's lengths
   reach the Spectrum only as the effect's length in frames.

## 3. Song data layout

All numbers of more than one byte are low byte first. Every offset is counted from the first byte of the song
data (or of the song set, section 11), except inside a bank segment, where it counts from the segment's first
byte at `#C000` (9.2), and inside the effect bank, where it counts from the bank's first byte (12.2).

| Part | Size | Notes |
|---|---|---|
| Layout byte | 1, only where kept (3.1) | Section 3.1 |
| Sub-stream table | 16 | Four times, in the order A, B, C, shared: start offset (2), loop offset (2). A song that does not loop has no loop offsets: 8 bytes |
| Bank table | 1 + 1 per segment, only in a banked song | Section 9 |
| Note table | only in a song with the note part | Section 5 |
| Sub-stream A, B, C, shared | as needed | Section 4 |

### 3.1 Layout byte

| Bit | Meaning when set |
|---|---|
| 0 | The song loops (the loop offsets are present) |
| 1 | The note part: a note table follows and channel items may use the note forms |
| 2 | The note table is the 12-value form (5.3); clear: stored in full |
| 3 | Banked (section 9) |
| 4 | Event items may appear (section 7) |
| 5 to 7 | 0. Kept for later items (section 4.6) |

**Where it is kept (ruled by the design side).** A single-song export carries no layout byte: its player is
assembled for that one song, so every one of these facts is fixed in the player's code. The byte is kept in a
**set build** (section 11), where one player must tell the songs' layouts apart. Reading for the design side
to confirm: "Any song", "Player only" and "Song data only" (`game-export.md` 2) are set-type builds for this
purpose, because there the song data meets its player later and the player cannot know the layout, so those
keep it too (compact spec 15.11.3 gives the same reason). Saving: 1 byte a single-song export [C].

## 4. The sub-streams

### 4.1 Item codes

Each item starts with a control byte. Channel and shared sub-streams use the same codes, except that the
frame item's bits mean different things (4.2, 4.3), the volume item is a channel item only, and the shared
sub-stream never holds a call at a pitch. **This map is settled (design side, 23 December 2026)**: later parts
use the codes 4.6 keeps and change none of these.

| Control byte | Name | Follows | Meaning |
|---|---|---|---|
| `#00`-`#2F` | Wait | nothing | This frame and the next *n* frames change nothing in this sub-stream (*n* = the control byte; `#00` is one frame, `#2F` is 48) |
| `#30`-`#3F` | Volume item | nothing | Channel sub-streams only: this channel's volume register (R8, R9 or R10) becomes the control byte minus `#30` (0 to 15, the buzz bit 0); the tone and the mixer bits are as they are (4.2) |
| `#40`-`#7D` | Frame | values | One frame's changes for this sub-stream (4.2, 4.3); the kept codes of 4.6 are never written |
| `#7E` | Next segment | nothing | Banked songs only, sub-stream A only (section 9) |
| `#7F` | End | nothing | Section 4.5; in an effect, the effect's end (section 12) |
| `#80`-`#FF` | Call | as the bits say | Bits 0 to 4: the count of items replayed, 1 to 31; 0 is the **long form**, a count byte (1 to 255) follows. Bit 5: **at a pitch**, a signed notes byte follows; every note-form tone of the run moves by it (4.4 point 9). Bit 6: **near**, one distance byte (1 to 255) follows, the run starting that many bytes back from this item's own first byte; clear: **far**, a 2-byte offset follows. The bytes that follow come in that order: count (long form only), notes (at a pitch only), then the distance or the offset |

So `#80`-`#9F` are far calls, `#A0`-`#BF` far calls at a pitch, `#C0`-`#DF` near calls, `#E0`-`#FF` near calls
at a pitch, and `#80`, `#A0`, `#C0` and `#E0` their long forms. Sizes: far call 3 bytes, near call 2, a pitch
adds 1, the long form adds 1 [C: control byte + the bytes that follow]. The near long form (3 bytes, 4 at a
pitch) is new in 0.4; every other form keeps its 0.3 size, and short calls keep their 1 to 31 items, so no
data is lost by the move [C]. A raw build (no note part, 5.2) never sets bit 5.

**Origin and cost of the map** [design study of 23 December 2026, on the first build's player and packer]. 0.3
took the prototype's codes (Waits to 64 frames, calls as ranges of counts, `#FE` and `#FF` for Next segment and
End). The changes, against the first build: the mixer bits as in R7, -26 bytes of player [C: the mixer step 47
bytes now, about 21 after, instruction lengths] and -71 T a channel frame item, +8 T a Play [C]; calls read
from bits, -17 bytes of player in a raw build and -46 in a build with the note part [C: the call decode 70
bytes now in a note build, about 24 after; A until assembled], about -40 T a call entered [A]; the volume item
and tone form 6 together, -798 / -857 bytes of song data over the 24 shipped songs and -1,471 / -1,249 over the
six long songs, 128K / Pentagon [M at the packer: the study packer, which gives the committed packer's size
and depth on 120 of 120 packs with its switches off, every variant replayed against the engine's frames; not
run on the Z80], for about +12 bytes of player (volume item) and +35 (form 6) [A]. Those data figures already
pay for Waits of at most 48 frames (the study packed the volume item with Waits to 48 [M at the packer]; the
cost of 48 against 64 alone was not measured); of 1,608 Waits in the shipped songs 253 are longer than 32 frames, of 1,127 in the long songs 35
[M, 128K].

### 4.2 Channel frame item (sub-streams A, B, C)

Control byte `#40` + bits:

| Bits | Meaning |
|---|---|
| 0 | This channel's tone-off bit of R7 (1 = tone off), where channel A's tone-off bit stands in R7 |
| 1, 2 | The tone form's low two bits |
| 3 | This channel's noise-off bit of R7 (1 = noise off), where channel A's noise-off bit stands in R7 |
| 4 | A volume byte follows (R8, R9 or R10: 5 bits, bit 4 the buzz) |
| 5 | The tone form's high bit |

**The tone form** is bits 1 and 2 read as a number, plus 4 when bit 5 is set: 0 no change; 1 low byte follows;
2 high byte follows; 3 both follow (low first); 4 a note follows (one byte, 5.1); 5 a note and a signed offset
follow (two bytes); 6 a signed offset from the running base follows (one byte, 5.1 point 6); 7 kept (4.6). The
values follow the control byte in this order: the tone's bytes, then the volume.

**The mixer bits** ride in every channel frame item; an item whose only change is those bits is still a frame
item. Because they sit three apart as channel A's do in R7, the control byte AND `#09` is the channel's share
of R7 placed as channel A's, whichever channel plays the item (channel items do not name their channel, 4.4
point 6). The player keeps that share for each channel and builds R7 as A + 2 x (B + 2 x C), two doublings
(6.4). The raw-byte tone forms are what the frame's change gives: a low or high byte only when only that byte
changed.

**The volume item** (`#30` + the volume, 4.1) is the item for a place where the channel's frame changes its
volume and nothing else (the tone and both mixer bits unchanged) and the new volume has no buzz bit (0 to 15).
It is never the loop item (4.5 point 2). Every other change is a frame item. 1 byte against 2 for the frame
item it replaces [C].

### 4.3 Shared frame item

Control byte `#40` + bits: bit 0 R6 follows; bit 1 R11 follows; bit 2 R12 follows; bit 3 R13 follows; bit 4
an event value follows (section 7); bit 5 kept (4.6). Values follow in that order. R13 is marked **only** when
the engine's frame says "write R13", always then, even with the same value (stream spec 3.2 rule 2). Other
registers are marked only when their value differs from what the chip holds (rule 3 there), except at the
loop point (4.5).

### 4.4 Calls: nesting, depth, the near call, pitch

1. **A call counts items, not frames.** A Wait is one item whatever its length, so a replay never stops
   part-way through a Wait. A call inside a call is one item of the outer call.
2. **Nested.** A replayed run may hold calls, to the depth limit. When an item is the last of a call, the call
   ends and play goes back to the item after the call; several levels may end on the same item.
3. **Entering costs no frame.** A call (and any calls that are the first item of its run) is entered in the
   same Play call as the first real item it reaches (a frame item, a volume item or a Wait).
4. **The depth limit, each sub-stream its own.** The player is assembled for each sub-stream's own deepest
   nesting, from 0 (the sub-stream holds no call) up to the cap; Start sets each sub-stream's state by its own
   size. Each level of a sub-stream costs 3 bytes of its working memory in a raw build and 4 with the note part
   (section 6.3). **Cap: 8** [M: the study's packer ran at 8; depths needed on the 60 builds: 4 x1, 5 x16, 6 x24,
   7 x12, 8 x7, the review's `depth.js`, 22 December 2026]. A deeper cap buys nothing: depth 12 and 16 give the
   same bytes as 8 on all 60 builds [M at the packer, design study, 23 December 2026] (open question 1,
   answered). Own depths save 154 / 166 levels over the shipped songs and 20 / 22 over the long songs, 128K /
   Pentagon [M, same study], 4 bytes of working memory each with the note part: about -26 bytes a shipped song
   [C from M], for about +9 bytes of code in Start [A].
5. **The near call** (finding 8 of 12 December, built into the prototype): two bytes where the run starts at
   most 255 bytes back. Four sub-streams with near calls: 29,286 -> 25,387 bytes over the 24 shipped songs,
   128K [M: study, `streams.js`].
6. **Where a call may point.** At the first byte of an item, in the same segment (section 9), in a sub-stream
   of the same kind (a channel call points into A, B or C; a shared call into the shared sub-stream). Channel
   items do not name their channel, so a call in B may replay a run stored in A. **The exporter packs each song
   twice, with calls across channels and with each channel's calls inside its own sub-stream only, and keeps
   the smaller by EXP-008's order** (memory, then file). It costs no player byte and no T, and one more packing
   pass at export. Across alone against own channel alone: 42,241 / 44,080 against 42,290 / 44,127 bytes over
   the 24 shipped songs and 30,547 / 27,927 against 30,968 / 28,408 over the six long songs, 128K / Pentagon; the
   smaller of the two kept per song is 30 / 40 bytes better than across alone on the shipped songs (4 and 2
   songs come out smaller on their own channel) and the same on the long songs [M at the packer, design study,
   23 December 2026] (open question 2, answered). A call is never written across the loop point, and the run it
   replays never holds an End or a Next segment. An effect's calls point only into the effect bank (section
   12).
7. **Exact by construction, with a running base.** The exporter works out, from the frames, what every place
   needs (the change since the chip's state). A call may replace a run only where replaying its items, from
   the state the place holds, writes exactly what the place needs: the same registers with the same values,
   the same mixer bits, Waits of the same length and the same event values. The state replayed through
   includes the pitch now (item 9) and the **running base** of tone form 6 (5.1 point 6): the packer carries
   each channel sub-stream's base through the run as the player will (a note form in the run sets it; a form 6
   in the run before the run's first note form takes the base the place holds), and refuses the call where a
   form 6 would give another period. Different items that write the same values are equal for this purpose
   (a note form or form 6 may stand for a raw item, reading 3 of the first build, open question 14), and a
   volume item stands only for a place whose mixer bits and tone do not change. The exporter's own unpacker
   checks every frame before saving (section 15).
8. **Search.** Greedy, every earlier item looked at, longest saving first. The study measured two other
   searches (one step of look-ahead; a grammar search) and both lost [M: study A4]. Packing took 14 to 51 ms a
   song in Node [M: study `pack-time.js`], once the song had been played.
9. **Pitch.** A call at a pitch adds its signed notes byte to the **pitch now** of its sub-stream for the length
   of its run; the pitch now goes back to its old value when the call ends. Pitches add up through nested calls.
   The pitch moves only note-form tones (4.2 tone forms 4 and 5); raw tone bytes, volumes and mixer bits replay
   unchanged, so a run at a pitch may hold raw items only where those are equal as they stand. Tone form 6 is
   not moved by the pitch itself: it adds its offset to the running base, which the last note form set at the
   pitch then in force (5.1 point 6). The shared sub-stream has no pitch, and a raw build has none in any
   sub-stream (6.3). Calls at a pitch saved 15.2% (shipped, 24,740 -> 20,991 bytes) and 20.9% (long
   songs, 31,759 -> 25,131) against the same form without them, 128K [M: study `mixed.js r`]. A game effect
   started at a pitch uses this same rule: its pitch now starts at the shift the game passes (section 12).

### 4.5 The loop point and the end

1. **Each sub-stream has its own loop offset**, the item that plays the loop's first frame for that
   sub-stream. It is the start of an item, never inside a call, and never inside a Wait that started before
   the loop (a Wait is cut at the loop frame).
2. **The loop item starts with complete information:** it marks every register of its sub-stream (and, for a
   channel, the mixer bits) whose value at the end of the song could differ from its value on first arrival,
   as `stream-player-spec.md` 3.2 rule 6. The item at the loop offset is stored there: no call is written in
   its place, and no call written before it covers it. R13 is not marked by this rule; it is marked only as
   4.3 says. A channel's loop item is a frame item, never a volume item (the mixer bits ride in it), and its
   tone is never form 6. **No form 6 between the loop offset and the sub-stream's first note form after it:**
   on first arrival the running base is what the song's start left, on every arrival through End it is what
   the song's end left, so a form 6 there would play two periods (5.1 point 6). The packer's running base is
   cleared at the loop item, as at the song's start.
3. **In a looping song, every sub-stream's items cover exactly the song's frames,** so all four sub-streams
   read their End in the same Play call, the one for the frame after the last.
4. **A looping song:** End sends the sub-stream to its loop offset and reads on in the same Play call. Each
   sub-stream stores its own End (1 byte each). In a banked song, B, C and shared store no End in the last
   segment (9.6).
5. **A song that ends:** only sub-stream A stores an End. When A reads it, the player does what Stop does (6.2):
   writes R8, R9 and R10 = 0 (in an effect build only those the effect does not hold), sets each channel's
   mixer bits off and, in an effect build, each volume copy to 0, sets Finished, and skips B, C and shared;
   then, in an effect build, reads the effect; then ends with the R7 step every Play call ends with (6.4), so
   R7 is written last, here as in every other Play call (decided by the design side, 23 December 2026; 0.3 and
   the first build wrote R7 first here, as Stop did). Later Play calls play nothing of the song (an effect
   still plays, section 12).

### 4.6 Room kept for later items

Tone form 6 is used from 0.4 (5.1 point 6), and two of tone form 7's eight control bytes are End (`#7F`) and
Next segment (`#7E`). Kept: tone form 7's other six control bytes of the channel frame item (`#66`, `#67`,
`#6E`, `#6F`, `#76`, `#77`), and bit 5 of the shared frame item (`#60` to `#7D`, 30 control bytes). The reader
tests for `#7E` and `#7F` before it reads a frame item, in every sub-stream, so End and Next segment mean the
same in a channel and in the shared sub-stream. A later item (a second chip,
timed voices, a resume item) is defined by the section that builds it; the code reading it is in a player only
for a song that uses it (EXP-011). Bits 5 to 7 of the layout byte mark such layouts.

## 5. Notes

### 5.1 The note forms

1. **Where a note is written.** A channel's tone is written as a note (form 4) only where its period is exactly
   the period of a note of the song's own table at the current pitch now, and as a note and a signed offset
   (form 5, offset -128 to 127 added to the period) only where that is exact and the sum lies in 0 to 4,095.
   Otherwise the raw bytes. Different notes with the same period are equal for this purpose. (An effect of
   changeable pitch writes every tone in form 4 or 5, never form 6: section 12.) For an effect of changeable
   pitch the note is the one whose period is nearest; on a tie, or where two notes have the same period, the
   lower note number. The tool's preview uses the same rule, and for such an effect it is part of the sound.
   **For music the form is only the packer's starting choice** (any form that writes the exact period plays the
   same, and 4.4 point 7 lets a call match a run in another form). The packer starts from: form 6 where the
   note the running base came from is also the nearest note to the period and the offset fits; else form 4
   where the nearest note's period is exact; else form 6 where the offset fits; else form 5 where it fits; else
   the raw bytes [the study packer's order, the one its figures were measured with, 23 December 2026]. The
   nearest note is chosen as for an effect, ties to the lower note number, as the first build does.
2. **The note byte** is the note's number in the table's numbering. The player takes the entry at (note byte +
   pitch now - lowest note), all in 8 bits. The exporter writes a note form, and a pitch on a call, only where
   that entry lies inside the stored table for every place the item plays (for an effect, at every shift of
   its declared range). The player has no bounds check.
3. **A note form writes both tone registers** (low then high) whatever changed; so does form 6.
4. **The song's own table** is the engine's note table for the export's target: the app's tuning for that
   machine's chip clock, or an imported song's own table (compact spec section 8). The prototype took the table
   from the compact exporter's output (review section 3); the product takes it from the engine, so a song the
   compact form cannot hold still gets its notes.
5. **Range stored:** from the lowest to the highest entry any note form reaches, pitches and effect shifts
   included.
6. **Tone form 6: an offset from the running base** (new in 0.4). Each channel sub-stream, and an effect's
   channel sub-stream, holds a **running base**: the period its last note form (4 or 5) took from the table,
   at the pitch now then in force, before form 5's offset is added. Form 6's one byte is a signed offset (-128
   to 127); the tone written is the base plus the offset, both tone registers (point 3), with no note byte and
   no table look-up. The exporter writes it only where the sum lies in 0 to 4,095. Form 6 does not change the
   base, nor does a raw tone, and the base is not put back when a call ends: it is what the last note form the
   player read left, wherever that form was stored. So a vibrato or a slide frame after a note is 2 bytes, not
   3 [C: control byte + offset, against control byte + note + offset], and a vibrato run is the same bytes under
   any note, so it replays without a pitch. **Never written** before the sub-stream's first note form after the
   song's start (the base is unset), after the loop offset (4.5 point 2), after a bank cut (9.4) or after an
   effect's start (12.1); and never in an effect of changeable pitch (12.1 point 3), whose tones must follow the
   one note rule of point 1. The player holds no check: the exporter's rules make every form 6 it reads find a
   base. Form 6 belongs to the note part (5.2) and is in the player only where the song uses it (EXP-011): about
   +35 bytes of code [A] and 2 bytes of working memory a channel sub-stream [C: the period]. Time: every form 6 item skips
   the table look-up, which takes 63 T with the stored table and 138 + 66 x octave T with the 12-value table
   [C: the first build's path table, held exact against the Z80], less form 6's own addition of the base [A
   until assembled]; the design study's guess was about -250 to -500 T an item [A]. Measured when assembled.

### 5.2 The note part, chosen per song

The note forms, the call-at-a-pitch forms' pitch work, and the table are one **note part**. The exporter builds
each song both ways (with the note part, and with raw tones only and no table) and keeps the smaller by
EXP-008's order (memory while playing first, then file), preferring one whose slowest frame is within the
user's limit (NFR-005, game builds: 15% unless changed, a guide [A]); where neither is, the smaller, with the
amber warning (game-export 6). The player is assembled with or without the note part to match (EXP-011). A game with
an effect of changeable pitch always has the note part (section 12).

**The builds the exporter tries, from 0.4.** Raw tones; the note part with the 12-value table (way (b), 5.3);
the note part with the stored table; each note-part build with and without tone form 6 (5.1 point 6); and every
one of them packed with calls across channels and with each channel's own sub-stream only (4.4 point 6). It
keeps the smallest by EXP-008's order with the frame-time preference above. Each choice is a switch of the
assembled player and costs a song that does not take it nothing (EXP-011). The volume item (4.2) is in the
player wherever the song's data holds one.

[M, first build, 23 December 2026]: the note part was taken in 6 of the 24 shipped songs on the 128K, 10 on the
Pentagon, and in 6 of the 6 long songs; player 612 bytes (raw, song ends), 633 (raw, loops), 750 (note part,
stored table), 776 (note part, 12-value table), assembler labels. The study's figures below are the
prototype's and are kept as the record.

[M, study, 22 December 2026, 128K]: player 740 bytes with the note part, 659 without (the 659-byte build still
carries the calls' pitch work, which is not inside the prototype's `NOTES` part, so a build with the pitch work
cut could be a little smaller, and 81 understates the note part as this section defines it [C: read from
`mixed2.asm`]); the per-song choice took
the note part in 5 of the 24 shipped songs (6 on the Pentagon) and in 6 of the 6 long songs; 43,541 bytes for
the 24 shipped songs against 45,513 with the note part in every song.

### 5.3 The note table from 12 values

**The rule (EXP-017: "the note table is built from 12 values"; 12 December study, finding 5):** one byte, the
lowest note L; then 12 16-bit values V0 to V11, Vj for note L + j. Entry i, counted from L, is (V[i mod 12] +
2^(s-1)) >> s with s = 2 + (i div 12): rounded once, half up. (So the first 12 entries from L, not a C-to-B
octave, carry the values; each is the period with two more bits kept below it. Rounding once from V is not the
same as halving and rounding again at every octave, which can give a different period [C: double rounding].)
This is the rule that gave the stored periods exactly on 48 of 48 shipped builds, and failed on every song
without the two extra bits [M: 12 December, `analyse-data.js` octaveRule, 'nearest2'; read as above by the cold
review of 0.2]. Size 25 bytes [C: 1 + 12 x 2] against 113 to 179
for the stored tables of the shipped builds that keep one [M: study section E].

**Where the rule cannot give the table.** The exporter checks the rule for each song; where it does not give
every entry the song uses exactly (an imported song's own table may not follow it), the table is stored in
full (one byte, the lowest note; then two bytes a note across the range, 5.1 point 5) and layout bit 2 is
clear. **Decided by the design side (23 December 2026): such a song keeps its table in full and is never
retuned** (absolute rule 7: the engine plays the song's own table, so a retuned song would sound different).
The rule fails on 4 of the 6 long PT3 test songs (their own tables) and holds on 24 of 24 shipped songs on
both machines [M: first build, 23 December 2026]; the stored tables of those four are 105, 189, 133 and 145
bytes [M]. Two trims (12 values plus a list of the entries they miss; high bytes stored only where not 0)
would win back about 236 or about 98 bytes over the four songs [C from M, A code] at a cost in time or code;
they are not part of this version.

Two ways to use the 12 values, chosen per song like everything else:

| Way | Memory while playing | File | Time | Tag |
|---|---|---|---|---|
| (a) Start builds the full table into working memory | **no saving**: the table moves from the data into working memory, and the builder adds about 45 bytes of code | smaller by the stored table less 25 | none in Play | A (45 bytes, 12 Dec estimate) |
| (b) Worked out at each look-up (built) | smaller by the stored table less 25, less 26 bytes of code over the stored look-up | smaller | 138 + 66 x octave T a look-up, against 63 T for the stored table; up to 1,149 T on a song's slowest frame | M: first build, 23 December 2026 (code from assembler labels; T from the path table, exact against the Z80 on every frame). Was about 40 bytes and about 250 T a look-up, at most about 1,000 T a frame [A, 12 December estimate] |

By EXP-008's order (memory first) way (a) is used only where memory ties and the file is smaller, which in
practice means never in a game build; way (b) wherever its time fits. Way (b) is not used where it takes a game
build's slowest frame over the user's limit. Way (b) is built and measured (open question 3, answered); way (a)
was not built, its figure stays [A], and the design study proposes dropping it (open question 18).

## 6. The player

### 6.1 Entry points and the block (game build)

The block keeps every address of `game-extras.md` section 1 and `game-export.md` section 3, so a program
written against an export of the compact or stream player works with this one.

| Address | Size | Name | Meaning |
|---|---|---|---|
| start + 0, + 3, + 6 | 3 each | Start, Play, Stop | Jumps (6.2) |
| start + 9 | 1 | Finished | 0 while playing; not 0 after a song with no loop has ended, or after Stop |
| start + 10, + 11 | 1 each | Event, Event count | Section 7 |
| start + 12, + 13, + 14 | 1 each | Volume target, Fade speed, Volume now | Section 8 |
| start + 15 | 2 | Song address | Where the song (or set) is; present under the rules of the machine guide 4.2 (and always in a set build or "Player only") |
| start + 17 | 1 | Song number | Set builds only (section 11); a spare byte in an effect build that is not a set |
| start + 18 | 3 | Effect | Effect builds only: a jump. A = effect number (0 stops); B = pitch shift in notes, signed, read only where the game has an effect of changeable pitch (section 12) |
| start + 21, + 22 | 1 each | Effect now, Effect channel | Effect builds only |

**Every build keeps the whole block (1 January 2027; replaces the 23 December 2026 ruling that the program build
drops it).** The one complete player is the same bytes in every export for the selected machine (EXP-044), so the
.tap's program build (10.1) keeps all 23 bytes of the block too [M: the assembler's labels, start + 0 to + 22],
although its own loop calls Start, Play and Stop directly. The game build keeps the block exactly as the table above, whether the song uses
those parts or not: that is the promise to the game's programmer (`game-extras.md`), 5 bytes a song [M: the
first build's source]. No address a user's program sees changes.

### 6.2 What each routine does

| Routine | What it does |
|---|---|
| Start | Reads the song address (and song number) once; sets each sub-stream's position to its start, its wait to 0, its call stack empty, its pitch now to 0 where it has one (6.3), each state at its own size (4.4 point 4); leaves the running bases of form 6 as they are (no form 6 is read before a note form sets one, 5.1 point 6); sets the held R7 to `#3F` and each channel's mixer bits to off; puts the chip in the starting state of 2.3 (R0 to R12 written, R13 not); clears Finished; sets Event, Event count, Volume target 15, Fade speed 0, Volume now 15 and Effect now 0 in builds with those parts. Interrupts off while it works, back on only if they were on (read twice, as the players do today: machine guide 4.3) |
| Play | One frame: section 6.4. Does nothing of the song once Finished is set (an effect still plays in an effect build) |
| Stop | Writes R8, R9, R10 = 0 (in an effect build, only the volumes the effect does not hold), sets each channel's stored mixer bits to off and, in an effect build, each volume copy to 0, then ends with the R7 step every Play call ends with (6.4): R7 built from the mixer bits (with the effect's bits in the effect channel's place in an effect build) and always written, last, in Stop even where it equals the held R7 (unlike a Play call), so a program that wrote the chip itself still finds R7 = `#3F` after Stop in a build without effects. Sets Finished: the music ends until the next Start, in every build (D0k, 20 December 2026). An effect still playing hands back silence (12.4.3) and carries on over silence. Interrupts as Start. **Order decided by the design side, 23 December 2026** (one shape for every build, NFR-011, and "R7 last" true in every Play call and in Stop); 0.3 and the first build wrote R7 = `#3F` first, then the three volumes, and today's compact and stream players do the same, so the order a program can see changes; the four writes fall within about 300 T [C: 4 x about 70 T] |
| Effect | Section 12.3 |

### 6.3 Memory layout

| Part | Where | Size |
|---|---|---|
| The block's fixed bytes | start of the player | 15, + 2 song address, + 1 song number, + 5 effect entry and bytes, as present; none but Finished in the program build (6.1) |
| Player code | after the fixed bytes | Music only, before the parts not yet built (6.6): first build 612 (raw tones, song ends), 633 (raw, loops), 750 (note part, stored table), 776 (note part, 12-value table) [M: assembler labels, 23 December 2026] (the prototype was 659 / 740 [M, 22 December 2026]). Expected with 0.4's map: about 563 / 584 raw, about 725 / 751 with the note part and form 6 [C from M and A, until assembled: raw 612 or 633 - 26 (mixer) - 17 (calls) - 18 (no pitch work) + 12 (volume item); note part 750 or 776 - 26 - 46 (calls) + 12 + 35 (form 6)] |
| Song data | straight after the player, or at the song address | Section 3 |
| Working memory | anywhere, as `compact-player-spec.md` 15.10.3 (any-byte build, or a multiple of 256 for the smaller build) | below |

**Working memory** [0.4 layout; the first build's layout with every sub-stream at one depth, M, as the base]:

| Part | Size |
|---|---|
| Each sub-stream k at its own depth d(k) (4.4 point 4), **raw build**: wait (1), position (2), stack top (2), then one entry a level: return position (2), items left (1). No pitch byte anywhere | 5 + 3 x d(k) |
| Each sub-stream k, **build with the note part**: as above, + pitch now (1), + pitch outside (1) in each entry | 6 + 4 x d(k) |
| Tone form 6, where the song uses it: the running base of each channel sub-stream A, B, C (2 each) | + 6 |
| Shared by all: current sub-stream's state address (2), channel number (1), held R7 (1), control byte (1), count (1), item address (2), period (2), each channel's mixer bits (3), kept as channel A's bits stand in R7 (4.2) | 13 |
| Total | Raw: 33 + 3 x (sum of the four depths) [C: 4 x 5 + 13]. Note part: 37 + 4 x (sum of the four depths), + 6 with form 6 [C: 4 x 6 + 13]. At one depth d for all four, the note part's 37 + 16 x d is the first build's [M: 101 to 149 bytes on the shipped songs]; 0.3 said 38 + 16 x depth, counting an unused byte of the prototype's map. Raw at one depth: 33 + 12 x d, 4 x (1 + d) less [C] |
| Music volume and fade (section 8) | + 4 [C: the three music volumes 3 + the fade counter 1; today's stream part uses 5, M, review `parts.js`] |
| Effects (section 12.5) | + one or two more sub-stream states at the effects' own depth, + 10 hand-back copies, + 1 the effect's mixer bits, + 1 the effect flag, + about 3 for the channel-list step [A] |
| The 12-value table, way (a) | + 2 x the table's notes |

Scratch bytes lent to the game (compact spec 15.9.4): the current state address, channel number, control byte
and count hold nothing between Play calls (all are rewritten on every sub-stream read): 5 bytes [M: the one
complete player's labels, 1 January 2027; CUR 2, CHAN 1, CTL 1, CNT 1], placed as one range, and the .asm names
it. The one complete player keeps the item address and the period in registers, so they take no working memory
(earlier builds kept them there and lent 9 bytes). The running bases of form 6 are kept between Play calls and are not scratch.

### 6.4 Play, frame by frame

For each sub-stream in the order A, B, C, shared:

1. If its wait is above 0, count one off and go on to the next sub-stream.
2. Otherwise read items from its position, the control byte telling them apart (4.1): below `#30` a Wait;
   below `#40` a volume item; `#7E` Next segment (switch segment, section 9); `#7F` End (go to the loop offset in
   a looping song, 4.5); below `#80` a frame item; from `#80` a call, entered by its bits (pushing the return
   position, the items left and, with the note part, the pitch outside; adding the call's pitch). Go on until a
   Wait, a volume item or a frame item is read.
3. A **Wait** sets the wait to its count. A **volume item** writes the channel's volume register and nothing
   else. A **frame item** writes each register it marks, at once, in the order its bytes come (6.5); a note form
   sets the running base where the build has form 6, and form 6 writes the base plus its offset (5.1 point 6);
   a channel frame item stores its control byte AND `#09` as that channel's mixer bits.
4. Count the item off the top call; while the top call's count reaches 0, return from it (position and pitch
   now put back; the running base is not), and count that call off the call below it.

While an effect plays, its sub-streams are read next, the same way (section 12.4). Then **the R7 step**, the
same at the end of every Play call and of Stop: R7 = A + 2 x (B + 2 x C) from the three channels' mixer bits
(4.2: two doublings; the top two bits 0), and written if it differs from the held R7, keeping the new value.
The first build looked each channel's two bits up in a 12-byte table instead [M: 146 T for the mixer step;
about 75 T after, C from instruction times].

### 6.5 Write order inside a frame (ruled)

**The design side has ruled: the sub-stream order is accepted, with R7 last.** Within one Play call the
registers are written in this order, each only when its item marks it:

1. Channel A: R0, R1 (a note form and form 6 write both), R8. In a song that ends, the Play call that reads A's
   End writes R8, R9, R10 = 0 here, in that order, and reads nothing of B, C and shared (4.5 point 5); steps 5
   and 7 follow as in any Play call. Stop writes the same three volumes, then step 7.
2. Channel B: R2, R3, R9.
3. Channel C: R4, R5, R10.
4. Shared: R6, R11, R12, R13.
5. In an effect build: the hand-back writes, then the effect's channel item, then the effect's R6 (section 12.4).
6. In a fade build: the rewrite of R8, R9, R10 on a Volume now change (section 8).
7. R7, last, only when it changed.

A channel or register the effect holds is not written in steps 1 to 4: its value goes only to its copy, which
in an effect build is kept on every music write (12.4.2). This
replaces `stream-player-spec.md` 5.2 rule 2 (rising order) for this form. Every frame's values are the
engine's; only the order inside one Play call differs from rising order. The tests check this order (section
15).

Under **steady chip writes** (EXP-006, J6g) the player instead writes the frame worked out in the previous
call, first, from a held copy; the order inside that copy is the implementer's to state and the tests check it
(open question 4).

### 6.6 Rules for the player code

1. Register writes: the register number to port `#FFFD`, then the value to `#BFFD`.
2. Play changes AF, BC, DE and HL only; never the alternate registers, IX or IY; never turns interrupts on or
   off; never writes port `#7FFD` (except in a banked .tap, section 9). Stack: at most 10 bytes, return address
   included [M: the first build's test 15; 0.3's count was C: Play's return 2 + the call to the sub-stream reader
   2 + at most three pushes in the call path 6], measured again for 0.4's map and stated in the .asm header.
3. **No ROM build (1 January 2027).** Start and Play write the block's bytes inside the player, so the player
   always runs from writable memory; there is no read-only memory choice in Save as (UIX-037: a control that
   does nothing is not shown). The game build still uses no self-changing code.
4. No text, name, version or licence wording in the player (EXP-004, absolute rule 6). The one exception in
   any export is the BASIC line "Needs a 128K" of a banked .tap (9.9, D0k's ruling), which is in the BASIC
   program, not the player.
5. **Builds nest** (compact spec 15.11): a build whose set of parts holds another's plays every song data the
   smaller one plays, frame for frame the same, given the song data in the set form (with its layout byte,
   3.1). "Any song" holds every part: the note part, both table forms, the volume item, tone form 6, the deepest
   stack (8) in every sub-stream, events, music volume and fade, effects of changeable pitch, banks where the
   build allows them. A set's player gives each sub-stream the deepest nesting any song of the set needs in
   that sub-stream. Where song data needs a part its player lacks ("Song data only", "Player only"), the ready
   check's `export.needs` line names it (compact 15.11.3).
6. **Every part is always in the player (EXP-044, 30 December 2026; replaces "only when the song uses it",
   EXP-011):** the note part, the 12-value way (b), the volume item, tone form 6, events, music volume and fade,
   effects and the hiss part of effects. Where point 5 and other sections speak of builds that lack a part, they
   describe song data only; the player's bytes never change. "Any song" changes only how much working memory is
   kept free (the deepest nesting in every sub-stream). Effect, called in an export whose song has no effects,
   returns at once.

## 7. Events

1. **Event value bit** in the shared frame item (bit 4, 4.3): one value byte (1 to 255) after the register
   values. It belongs to that item's frame. Where the shared registers do not change on an event's frame, the
   item is a shared frame item with only bit 4 set: 2 bytes, or 3 where it cuts a Wait [C: control byte +
   value; a Wait running across the event's frame is cut in two, one more Wait byte].
2. The player stores the value in Event (start + 10) and adds one to Event count (start + 11, wrapping from 255
   to 0), in the Play call that plays that frame, as `game-extras.md` section 1.
3. **Any frame** (EXP-009, D0k 20 December 2026): the item may sit on any frame, not only a row's first, at the
   same cost: this form has no rows. (EXP-009's "3 bytes against 2" is the compact form's cost [M]; here both
   are 2 bytes, or 3 where it cuts a Wait [C: control byte + value, + 1 Wait byte].)
4. **Events may be replayed inside calls (ruled by the design side):** a call may replay items that carry event
   values where the replayed items carry the same event values (4.4 point 7), so an event that repeats with the
   music costs nothing extra. It is safe because the event value is part of the item compared, and the
   exporter's own unpacker compares it with every other part of the frame before saving. This differs from
   the stream player (13: a replayed run never holds an Event).
5. **The .tap** (Showcase) build has no event code; the exporter writes the .tap's data without event items
   (layout bit 4 clear).
6. **Cost** [A, from the review's yardstick]: about 25 to 40 bytes of player code (today's players: +25 [M:
   review `parts.js`]). No working memory beyond the two block bytes.

## 8. Music volume and fade (game build only)

1. The behaviour is `game-extras.md` section 2 exactly: each volume that is not the buzz is written lowered by
   (15 minus Volume now), never below 0; a volume with the buzz bit is written as it is while Volume now is
   above 0 and as 0 when it is 0; Volume now moves one step towards Volume target every Fade speed frames, at
   once when Fade speed is 0.
2. Because the player writes a volume only when it changes, it keeps the three music volumes as the data gives
   them (3 bytes) and **rewrites R8, R9 and R10 in any frame where Volume now changes**, after the four
   sub-streams and the effect, and before R7 (stream spec 13, the same rule). A volume item in the same frame
   stores its value and the lowered value is what is written. A channel the effect holds is not rewritten (the
   effect's volume is not faded: `game-extras.md` section 2 fades the music).
3. **Write order with the fade part:** 6.5 step 6.
4. **Cost** [A]: about 207 bytes of player code (today's stream player, review `parts.js` [M] as the
   yardstick) and 4 bytes of working memory [C: 3 music volumes + 1 fade counter, as 6.3]; the slowest frame grows by the rewrite (three volume writes plus the step
   counter), not measured.
5. Present only when "Music volume and fade" is ticked (`game-extras.md` 4). With effects in the build, its 3
   music volumes are the effect's volume copies (12.5).

## 9. Memory banks: songs longer than memory (.tap only)

Banks are for the Showcase .tap (`game-export.md` 1: the game build never banks). The bank build (machine guide
2.4: the whole player, song and working memory in bank 4 or 6 behind a stub in main memory) is a different
thing and carries over unchanged: it is a placement of one block, not a banked song.

1. **When:** player + header + note table + sub-streams do not fit below `#C000` with the program's working
   memory. No song measured needs banks: the largest mixed data was 8,059 bytes [M: study section 7].
2. **Segments are spans of frames.** The song is cut into segments at frame boundaries; segment *k* holds, for
   each of the four sub-streams, the items for its span of frames, plus (from segment 1 on) its own four start
   offsets (8 bytes) at its beginning. Each segment fits in one 16,384-byte bank and is read at `#C000`. The player, the header,
   the layout byte, the bank table and the note table stay in main memory below `#C000`. Inside a segment every
   offset (start offsets, far calls) counts from the segment's first byte at `#C000`; Next segment sets the
   player's call base to `#C000`. The header's sub-stream table gives segment 0's starts (counted from `#C000`,
   so segment 0 stores no start offsets of its own); each later segment's own 8 bytes give its starts. (This
   saves 8 bytes over storing segment 0's starts twice; either choice keeps every frame equal.)
3. **Banks used, in order:** 0, 1, 3, 4, 6; never 2, 5 or 7 (stream spec 7, version 1.5 reasons). At most five
   segments, 81,920 bytes [C: 5 x 16,384]; a song that needs more is not exported, and the report says so. A
   song the stream holds in five banks is held here unless the cuts' cost (8 bytes and the lost repeats a cut)
   takes it past five; the exporter reports it. (A song with no repeats costs about the same in either form,
   about 17 bytes a frame here with every register changing [C: A 4, B 4, C 4, shared 5], so a stream song that
   fills five banks to the last bytes might not fit.)
4. **A cut is clean in every sub-stream:** at a cut frame every sub-stream's wait has run out and its call
   stack is empty. The exporter cuts Waits at the cut frame, and **a call never crosses a segment**: it never
   points outside its own segment and its run never runs past the segment's end. Repeats across a cut are
   therefore lost; the exporter chooses each cut frame where the loss is least, within the bank size [our
   design; the loss is not measured, A]. The running base of form 6 is cleared at a cut as at the loop item:
   no channel sub-stream writes form 6 in a segment before its first note form there (5.1 point 6), so a
   segment never depends on what the one before it played.
5. **Next segment** (`#7E`, 0.3's `#FE`) is stored in sub-stream A only, as the item for the cut frame. Because A is read
   first in every Play call, reading it switches the bank and sets all four positions to the new segment's
   start offsets before B, C and shared read; their old segments need no item of their own at the cut. Cost: 1
   byte and 8 bytes of start offsets a cut [C].
6. **The loop:** the header's loop offsets are counted from the start of the loop segment, and the bank table
   names that segment (bank table: 1 byte, the loop segment; then 1 byte a segment, its bank). On A's End the
   player pages the loop segment in and sets all four positions to their loop offsets, as Next segment does;
   B, C and shared have no End there (4.5.4). (Otherwise B, C and shared would read their End bytes from the
   last segment after it was paged out.)
7. **Changing bank:** as stream spec 7 point 4: the new bank to port `#7FFD` and to the system's record at
   `#5B5C` (other bits kept), interrupts off for the two writes if they were on; the starting bank put back
   before returning to BASIC.
8. **Cost** [A]: more code than today's stream (+17 bytes for its banks [M: review `parts.js`]), because four
   positions are reset; the loss of repeats at each cut, above.
9. **"Needs a 128K" (D0k, 23 December 2026, EXP-017).** A banked song checks for 128K paging when the program
   starts, before any bank block loads and before Start, and on a machine without it prints "Needs a 128K" and
   returns to BASIC instead of playing. Banked songs only; a song that fits in main memory has no check.
   1. **The check:** with the other bits of the system's record at `#5B5C` kept (the ROM and screen bits), page
      bank 0 and write a mark at `#C000`; page bank 1 and write a different mark there; page bank 0 again and
      read `#C000`. The first mark back means paging works. On a 48K the port write reaches nothing and both
      writes land in the same memory, so the second mark comes back [our design]; there `#C000` is plain
      memory above the CLEAR address (everything of ours lies below `#C000`), so the marks harm nothing.
      Interrupts off for the paging as point 7. Banks 0 and 1 are the first two the song's own blocks load
      afterwards (point 3), so the marks are overwritten wherever the song has two segments or more; a
      one-segment song leaves the mark in bank 1 [C from point 3's order; whether that byte matters to 128
      BASIC's RAM disk is not checked, A, and the hand checks look at it]. A 128K
      whose paging is locked (bit 5 of `#7FFD` set, as a 48K mode leaves it) reads as a 48K and prints the
      line, which is right: it cannot page. On a 128K started in 48 BASIC the line is printed, as expected.
   2. **The words** are printed by the BASIC starting line, not the player: the code returns a value through
      USR and the line reads `IF USR VAL "..." THEN PRINT "Needs a 128K"` (10.2 point 3), so no printing
      routine is needed in the code. Every path back to BASIC after the check passes sets BC to 0; the failing
      path returns with BC not 0. (Stop leaves BC holding a port address, so without the 0 a 128K would print
      the line after the music.) In the two-block .tap the line is `10 CLEAR VAL "c": LOAD "" CODE : IF USR VAL
      "a" THEN PRINT "Needs a 128K"`, the check running before any bank block loads. "Needs a 128K" is D0k's
      wording (EXP-017); it is the one text in any export (6.6 point 4).
   3. **Cost.** D0k's figure: about 15 to 20 bytes [A]. Counted from instruction lengths [C, A until
      assembled]: the check 26 bytes (DI 1, read the record 3, keep its bits 2, the port 3, `#C000` 3, page
      bank 0 2, mark 1, next bank 1, page 2, mark 1, back a bank 1, page 2, read 1, compare 1, EI 1, return if
      not equal 1) and the 0 for IF 3: 29 [C: 1+3+2+3+3+2+1+1+2+1+1+2+1+1+1+1+3]; the BASIC words 16 (THEN 1,
      PRINT 1, two quotes 2, "Needs a 128K" 12; IF takes RANDOMIZE's place, 0) [C]; 45 bytes in all [C: 29 +
      16], about 58 if the interrupt state is kept as the players keep it (read twice, machine guide 4.3: about
      13 more [C, A until assembled]). D0k's 15 to 20 cannot be reached: the words alone are 16. The size is
      measured when it is built and nothing depends on either figure.

## 10. The .tap program and one BASIC block

### 10.1 The program build

As `stream-player-spec.md` sections 5.3, 6 and 8, unchanged in behaviour: Start; wait until no key is held;
then each frame wait for the frame interrupt, Play, read the keyboard; leave on ENTER, SPACE or BREAK (only those keys, D0k 29 December 2026), or when Finished is set, where a song that does not loop then waits for one of those keys;
Stop, put back the bank, return to BASIC. The player is the same one complete player as the game build, block
and every part included (6.1, 6.6 point 6); the loop adds 76 bytes [M: 2,032 against 1,956, 1 January 2027]. The screen is left as it
is; our code prints nothing (the one text, "Needs a 128K" of a banked song on a 48K, is printed by the BASIC
line: 9.9). The load addresses of the player and the song are Pro's choice (compact spec 15.10.4), the
defaults unchanged.

### 10.2 One BASIC block (D0k, 23 December 2026, EXP-017; 12 December study, finding 11)

1. **The tape** holds one program header (the name the user gave, autostart at the starting line) and one data
   block: the BASIC program. The CODE header and CODE block of today's .tap go (for a banked song, the bank
   blocks stay as stream spec 8 point 3 says, loaded by the loading routine, after the 128K check of 9.9).
2. **The program** is two lines. **Line 1 holds the code:** REM followed by our machine code (the unpacker,
   `compact-player-spec.md` 15.5, and the packed player and song). **Line 2 is the starting line**, where the
   tape's autostart begins. Line 1 is never run: after the music the interpreter goes on from line 2 to the
   end of the program and stops. This order means the interpreter never steps through the code line, so no
   rule about how the ROM skips a REM is needed (0.1 needed one); it only needs the ROM to find line 2 by the
   stored line lengths [A: not checked in the ROM in this job; test 16 and the hand checks prove it].
3. **The starting line, written with VAL as today** (`src/formats/tap.js` writes `VAL "..."` so the line holds
   no hidden five-byte numbers):
   - a song that fits in main memory: `2 CLEAR VAL "c": RANDOMIZE USR VAL "PEEK 23635+256*PEEK 23636+5"`;
   - a banked song: `2 CLEAR VAL "c": IF USR VAL "PEEK 23635+256*PEEK 23636+5" THEN PRINT "Needs a 128K"`
     (9.9).
   `c` is the CLEAR address in digits (point 6). The 5 is where the code starts in the program [C: line number
   2 bytes + line length 2 bytes + the REM token 1 byte].
4. **The start is found through PROG, never a fixed address.** PROG, the two bytes at 23,635, holds the address
   of the BASIC program [P: Sinclair ZX Spectrum BASIC manual, chapter 25, system variables, as published at
   worldofspectrum.org/ZXBasicManual/zxmanchap25.html; World of Spectrum 48K reference,
   worldofspectrum.org/faq/reference/48kreference.htm; both found 23 December 2026]. The 128K keeps the same
   system variable [P: Spectrum 128/+3 manual, chapter 8 part 25, worldofspectrum.org, listed 23 December 2026,
   not re-read]. The program moves when a system adds its own variables or channels below it, and PROG moves
   with it, so the starting line finds the code wherever it lands. The cases it covers:
   - **TR-DOS on a Pentagon:** TR-DOS takes 112 bytes of memory for its own variables, and with no files open
     the BASIC program starts at 23,867 [P: TR-DOS variables list by Mac Buster,
     cygnus.speccy.cz/download/trdos/TR-DOS_Variables.txt, found 23 December 2026; that table is partial],
     that is 112 bytes above the usual start [C: 23,867 - 112 = 23,755, the usual start, A: the value is from
     the BASIC manual's memory map, not re-read in this job]. Opening disk files may add more [A].
   - **Interface 1 (and other interfaces that add channels):** the Interface 1 ROM creates its own system
     variables, and its channels are added in the channel area that ends just below PROG [P, partial: World of
     Spectrum 48K reference, channels section; a published Interface 1 ROM disassembly; how many bytes the
     program moves was not found, A]. A recollection, not a source: its system variables are 58 bytes, made the
     first time its ROM is paged in, and each open microdrive channel takes about 595 bytes more [A], so a
     256-byte margin would cover the variables but not one open channel. The hand check settles it.
   - **NextBASIC on the Spectrum Next:** [A: no published statement was found, 23 December 2026, that NextBASIC
     keeps the program's start in PROG at 23,635 as the 48K and 128K ROMs do]. The hand check on the Next
     settles it.
5. **The code finds itself from USR.** USR calls the machine code at the address it is given, and on entry the
   BC register pair holds that address [P: Sinclair ZX Spectrum BASIC manual chapter 26 (the value of BC is
   USR's result on return), worldofspectrum.org/ZXBasicManual/zxmanchap26.html; Personal Computer News,
   "Machine code tip on the Spectrum" (BC holds the start address on entry, for relocating code),
   everygamegoing.com, found 23 December 2026]. The unpacker takes every address of its own packed bytes from
   BC, so it runs wherever line 1 lands; it holds no fixed address of itself. The places it writes to (the
   player and song's load addresses) are fixed, chosen in Pro.
6. **The CLEAR address** puts the top of BASIC's memory below the player and song. The ROM refuses a CLEAR
   address below the end of the BASIC area [A: the ROM's "RAMTOP no good" check, not re-read in this job], and
   that end moves with PROG. The exporter therefore uses the one-block form only where the CLEAR address lies
   above the program's end at the usual start plus a **margin for the move** (TR-DOS 112 bytes [C from P];
   Interface 1 unknown [A]); otherwise it writes the two-block .tap. The margin is [A] (256 bytes is a
   suggestion, not a measurement) and is set from the hand checks; until then the rule is conditional on it.
   Because the destination lies above the top of BASIC and the packed bytes lie in the program below it, the
   two never overlap, so the unpacker needs no first move (0.1's point 4 falls away) [C]. The CLEAR check counts
   the starting line's own work space exactly, as today's loader does (`src/formats/tap.js` counts 21 bytes for
   `VAL "address"` with five digits [C there]); the PROG string is 19 characters and its VAL runs more
   calculator steps, so that figure is counted again for this line, not reused.
7. **Every machine, or not at all (D0k, 23 December 2026).** The one-block .tap replaces the two-block one only
   if it loads and plays correctly on every supported machine and on D0k's hand-check list: the 128K (from the
   128 BASIC menu and from 48 BASIC), the Pentagon (with TR-DOS on and off), the 48K (a song that fits; and a
   banked song, which must print "Needs a 128K"), the Spectrum Next (NextBASIC and its 48K and 128K
   personalities), D0k's MiSTer (Spectrum core) and Spectaculator; on the 128K, also the screen after return in
   128 BASIC (the listing of line 1: control bytes inside the REM, such as AT, INK or TAB, can scramble the
   screen or stop the listing with a report; it does not stop the music [A: not checked in a ROM]). **If any
   fails, the two-block .tap stays**
   for every export. The .tzx writer is unchanged (`tape-files-spec.md`: it wraps whatever blocks the .tap
   holds).
8. **Saving** [C]: about 10 bytes of file (the CODE header block 21 and the block framing 4, and `LOAD "" CODE
   :` 5, less line 1's header, REM and ENTER 6 and the longer USR string 14 [C: 19 characters against 5 digits]:
   25 + 5 - 6 - 14 = 10), less the cost of taking addresses from BC [A: a few bytes]; and about 4.9 s of loading
   (one header's lead tone: 8,063 pulses x 2,168 T / 3,546,900 T a second = 4.93 s [C; P: Spectrum ROM tape
   constants, not re-read in that job]). Today's line is `10 CLEAR VAL "c": LOAD "" CODE : RANDOMIZE USR VAL
   "a"` [M: `src/formats/tap.js`, read by the cold review, 23 December 2026].
9. **Packed or not:** the exporter keeps the packed form only where the .tap comes out smaller (compact spec
   15.5). Where the .tap is not packed, line 1 holds a plain copy routine instead of the unpacker (the code in
   line 1 moves with PROG, so it is still copied to its fixed address). Whether the .tap packer still finds anything in the mixed data was not measured (study section E,
   finding 4; open question 6).

## 11. The set build: one player for several songs

EXP-006, EDT-013, EXP-017 ("A game holding several songs shares one player").

1. **One player** (since 30 December 2026 the one complete player, EXP-044: every part always, the same bytes in every export for the machine, so points 1 and 6 no longer choose anything; the rest of this point is how earlier builds chose). Earlier builds: one player assembled with every part any song of the set uses: the note part if any song keeps it (or
   any effect is of changeable pitch), the 12-value way (b) if any song uses it, the deepest stack any song
   needs, events, fade, effects.
2. **Layout** as compact spec 15.9.3: one byte, the number of songs (2 to 127); one two-byte offset per song to
   its own data (layout byte, kept in a set (3.1), sub-stream table, bank table where banked, note table where
   kept, sub-streams). Offsets inside a song's data count from that song's own data (the one complete player's
   Start sets its base to the song chosen; corrected 1 January 2027 from "the set's first byte"). The song number at
   start + 17 chooses which song Start plays.
3. **Shared note table:** songs whose tables are equal over their ranges share one copy (the song's header
   points at it: a two-byte table offset is added to the layout of every song in a set that keeps a table
   [our design]). The effect bank uses the same table.
4. **Calls across songs:** a call in one song may point at a run stored in an earlier song of the set (the
   offset counts from the calling song's own data and wraps round to reach it), so subsongs that share material
   store it once. A run that itself makes a far call cannot be called from another song, and each song keeps its
   own note table (the player reads it after the song's header). The exporter packs the
   songs in order, each searching every earlier song's sub-streams of the same kind [our design; the saving is
   not measured, A]. Built 1 January 2027 [M, 128K]: a song twice 3,955 to 2,590 bytes; the 24 shipped songs each
   twice -36.8% (Pentagon -35.8%); the six long songs as one set save 27 bytes; all 24 as one set 20,671 to 20,160.
   Busiest frame rises at most 721 T (toccata twice), every set inside 15%; a deeper call can add 4 bytes of
   working memory.
5. **Working memory** is one song's (the set's deepest stack): Start sets it up for the song chosen.
6. **The per-song choice** of the note part becomes a choice for the set: the exporter tries the set with and
   without it and keeps the smaller by EXP-008's order.
7. **What the review found** [C from M, review section 2]: on the six long songs with one player per set, the
   compact form would have been about 1,637 bytes smaller on the 128K and the mixed form 628 smaller on the
   Pentagon; on the shipped songs the mixed form is far smaller (25,202 against 54,997). Compact retires under
   EXP-017, so this is recorded as the known cost on long 128K songs, not a choice; items 3 and 4 above are the
   ways to win it back and are unmeasured.
8. "Player only" and "Song data only" (`game-export.md` 2) carry over: a player for "These songs" plays the
   chosen songs and any song within its parts; "Any song" plays every song data of this form.

## 12. Game effects: one player, the game chooses the pitch

**D0k's ruling (23 December 2026, EXP-017):** a song instrument used as a game effect is stored once in the same
form and the game chooses its pitch when it starts it, with the same one player; the note part and note table
come in only when a game uses effects of changeable pitch; noise and buzz stay as recorded. This serves SND-006
(an effect bank from the effects designer; a song instrument played as an effect at a note for a length, J6f)
and keeps the game's view of `game-extras.md` and compact spec 16: one effect at a time; it plays on one
channel, chosen by the exporter's least-disruption lists (compact spec 16.4; SND-006's rule: the channel that
stays free longest from that frame for the effect's length), the music carrying on around it; it carries on
after Stop and after a song with no loop ends.

### 12.1 The rule

1. **Stored once, in the same form.** The exporter records each effect as frames (a song instrument: played by
   the engine at its note for its length, with its release at the length, SND-006; an effects-designer effect:
   its frames as designed) and writes them as items of section 4: one **effect channel sub-stream** of channel
   frame items (tone, volume, the channel's two mixer bits), and, only where the effect hisses, one **effect
   shared sub-stream** holding R6. The effect may use Waits and calls, within the effect bank (4.4 point 6).
   Notes are written where exact (5.1); everything else is raw. A volume-only frame is the one-byte volume
   item (4.2). An effect of fixed pitch may use tone form 6 after its own first note form (its running base
   starts unset at Effect, 5.1 point 6); 2 bytes of working memory for the base where it does.
2. **Pitch: the call-at-another-pitch rule.** Starting an effect sets its channel sub-stream's pitch now to the
   shift the game passes (B, signed notes), exactly as a call at a pitch does (4.4 point 9): every note-form
   tone moves by the shift; raw values replay as stored. Shift 0 plays the effect as recorded.
3. **Fixed or changeable pitch, per effect.** An effect is **of changeable pitch** only where the game export
   says so; then every tone is written in a note form, 4 or 5 and **never form 6** (decided by the design side,
   23 December 2026: form 6 takes its base from the last note form, which the packer need not have chosen by the
   nearest rule, so it could shift a different note from the preview's), so that the whole effect follows the shift, and
   its declared shift range (lowest and highest shift the game may pass) is stored in the .asm header. The note
   for each tone is chosen by the one rule of 5.1 point 1, shared by the exporter and the tool's preview
   (nearest period; on a tie, or the same period, the lower note number), so both shift the same note. Every
   period in the table's span can be written as a note plus an offset of at most half a note step: a step is
   about 5.9% of the period [C: 2^(1/12) - 1 = 0.0595], so at the largest period, 4,095, half a step is about
   122, inside the offset's -128 to 127 [C: 0.0595 x 4,095 / 2 = 122]. The exporter checks that every note at
   every shift of the range lies inside the stored table and every sum in 0 to 4,095; an effect that fails is
   refused as changeable, with a reason, and may still be exported at a fixed pitch. **An effect of fixed pitch
   ignores B**, may hold raw tones, and needs neither the note part nor the table.
4. **The note part and table come in only for changeable pitch.** A game with no effect of changeable pitch
   adds no note part and no table for its effects (a song that keeps the note part for itself still has it).
   A game with one adds, where the song had neither: the note part (81 bytes of player [C from M: 740 - 659],
   an understatement, 5.2), the 12-value table (25 bytes [C: 1 + 12 x 2]) and way (a) or (b)'s code (about 45
   or 40 bytes [A], 5.3), or the stored table at 2 bytes a note where the rule fails.
5. **Noise and buzz stay as recorded.** The shift moves only note-form tones of the effect's channel. R6 (the
   hiss period) and the mixer bits replay as recorded at every shift. The buzz is not used by an effect: a song
   instrument that uses it is refused as an effect, with a reason (SND-006), and the effects designer's frames
   carry no buzz (compact spec 16.3), so an effect never touches R11 to R13 or a volume's buzz bit.
6. **Slides and vibrato follow the note, and their width drifts at big shifts** [C]. A slide or vibrato stored as
   a note plus an offset moves with the note, but the offset is in period units and stays as recorded, while a
   note step in period units shrinks as the pitch rises (the period halves an octave up). The exporter picks the
   nearest note, so the offset is at most half a step; after a shift of *s* notes the error is at most
   (2^(s/12) - 1) / 2 of a step at the new pitch [C: an offset d of at most half the old step S; the right
   offset at the new pitch is d x 2^(-s/12); the step there is S x 2^(-s/12); so the error over the new step is
   at most (1/2) x (2^(s/12) - 1)]. In cents (100 to a step): about 6 at +2 [C: 0.5 x 0.122 x 100], 17 at +5
   [C: 0.5 x 0.335 x 100], 50 at +12 [C: 0.5 x 1 x 100], and 25 at -12 [C: 0.5 x 0.5 x 100, the width halving].
   The whole vibrato's width scales by 2^(s/12): twice as wide in pitch at +12, half at -12 [C]. The tool's own
   preview of an effect at a pitch plays the same rule, so what you hear is what exports (absolute rule 7); the
   size of the drift is shown to the user only through hearing it (open question 7 asks whether the game
   export should show the range's widest drift).

### 12.2 The effect bank

| Part | Size | Notes |
|---|---|---|
| Count | 1 | Number of effects, 1 to 255 |
| Offsets | 2 per effect | To each effect's header, counted from the bank's first byte |
| Per effect: flags | 1 | Bit 0 hisses (an effect shared sub-stream follows); bit 1 changeable pitch; bits 2 to 7 0 |
| Per effect: sub-stream starts | 2, or 4 where it hisses | Offsets of the effect channel (and effect shared) sub-streams |
| Items | as needed | Section 4 items; the channel sub-stream ends with End (`#7F`; `#FF` in 0.3); the shared one ends on the same frame |

**Channel lists: a song part, not an effect part** (as today, compact 16.4). Each song in an effect build
carries its own list of the channel an effect may take, for every frame (runs, or 2 bits a frame, the smaller,
as compact 16.4.2). Because this form has no frame counter, Play steps the list once a frame, effect playing or
not, and goes back to the loop's run at the loop. Effect reads the entry for the frame the next Play call plays
and keeps that channel to the effect's end (compact 16.4.3). After Stop or after the song's end the list stays
at the stopping frame's entry (machine guide 6.1). A song without lists plays every effect on one channel
(compact 16.4.4).

Data [C, A where marked]: a 25-frame effect whose frames change only the volume is 2 + 1 + 2 + 25 x 1 + 1 = 31
bytes before Waits and calls [C: offset 2, flags 1, starts 2, the one-byte volume item a frame (4.2), End 1;
channel lists are the song's] (0.3: 56, with a 2-byte frame item a frame). The first frame, which sets the
mixer bits, is a frame item of 2 bytes, so 32 in practice [C]. Compact's effect frame is 1 byte for a volume
(compact 16.3.4), the same as this form's volume item. A frame that also moves the tone takes a frame item:
3 bytes with its volume by form 6 or form 4, 4 by form 5 [C: control byte, tone bytes, volume byte]. SND-006's "about 5 bytes an
effect" assumed the instrument was already in the song as an instrument; in this form it is not, so an effect
costs its frames [C]. Effects that repeat material share it through calls; the saving is not measured [A].

### 12.3 The entry point

**Effect** at start + 18 (a jump, 3 bytes), as compact spec 16 for the game's view:

1. **A = effect number**, 1 to the count; **0 stops** the effect playing (the hand-back of 12.4 runs on the next
   Play). **B = pitch shift**, signed notes (-128 to 127), read only in a build with an effect of changeable
   pitch; ignored for an effect of fixed pitch. A shift outside the effect's declared range is not checked by the
   player (no bounds check, 5.1 point 2); the .asm header names each effect's range. A number past the count
   plays nothing and stops any effect playing (as today, machine guide 6.1).
2. It sets Effect now (start + 21) to the number, chooses the channel by the song's channel list (12.2) and
   stores it in Effect channel (start + 22), sets the effect sub-streams' positions to their starts, waits to
   0, stacks empty, and the channel sub-stream's pitch now to B (0 for fixed pitch). A new effect replaces one
   playing (if the channel changes, the next Play hands the old channel back before the new effect's first
   frame). Interrupts as Start.
3. It writes nothing to the chip; the effect's first frame is written by the next Play.

### 12.4 Play with an effect

1. **The same reader.** The effect sub-streams are read by the same sub-stream reader as the music (Small: one
   reader used five or six times; Quick: see 13), after the music's four sub-streams, with the channel number
   set to the effect channel so its items write that channel's registers. The reader knows it is reading an
   effect (a flag, 1 byte): End ends the effect (in the music, End goes to the loop); far calls count from the
   effect bank's first byte (an effect call base); the effect's mixer bits are kept in their own byte, not the
   channel's, so the music's bits for that channel are never overwritten.
2. **The music's copies are always current.** In an effect build the music's tone (2 bytes) and volume (1) for
   each channel, and R6, are always kept in copies, and written to the chip only when that channel (or R6) is
   not held. The player cannot read the chip back on every machine [A], so a copy kept only while an effect
   holds the channel would be stale at the effect's start. The music's mixer bits are kept as always (6.3);
   while the effect hisses, the music's R6 goes only to its copy. R7 is built with the effect's two mixer bits
   (12.4.1) in the effect channel's place. This costs time on every music write in an effect build, effect
   playing or not (14).
3. **End.** When the effect channel sub-stream reads End, the effect is over: Effect now goes to 0, and on the
   same Play call the **hand-back** writes the channel's tone and volume from the copies (the volume lowered
   by the fade in a fade build, 8.1), R6 from its copy if the effect hissed, and the music's mixer bits go back
   into R7. The frame after the effect's last frame therefore equals the music's frame exactly. The same
   happens when the game passes 0. **After Stop or after the song's end** (6.2, 4.5.5) the volume copies hold 0
   and the music's mixer bits are off, so the hand-back writes the channel's volume 0 and R7 with that
   channel's bits off, and nothing more: the tone registers and R6 keep the effect's last values (compact
   16.7.4: "the silence is written back and nothing more", D0k, 20 December 2026). Of the readings open here
   (write the tone back too, or not), this is the one that matches today's rule, so the tool's frames and the
   player's stay equal as long as the tool's preview keeps that rule; test 11 checks it.
4. **Write order:** 6.5 step 5.

### 12.5 Cost

No prototype built effects, so nothing here is [M].

| Part | Code | Working memory | Tag |
|---|---|---|---|
| The reader | the music's reader plus the effect flag, End, call base, mixer byte and the redirect at each write site (raw low, raw high, note form, volume, R6): about 30 to 60 bytes | one channel sub-stream state 6 + 4 x the effects' own depth; another where any effect hisses; + 1 flag, + 1 mixer byte | A (code); C from the prototype's state layout (6.3) |
| Entry, channel choice, start | about 40 to 60 bytes (number check and offset look-up, setting the state) | Effect now and Effect channel in the block | A |
| Channel-list step | about 20 to 40 bytes, and T every frame | about 3 bytes | A |
| Copies | (in the reader row) | tone 2 and volume 1 a channel, R6 1: 10 bytes [C: 3 x 3 + 1]; with fade, its 3 music volumes serve as the volume copies | C |
| Hand-back and R7 swap | about 25 to 40 bytes | none | A |
| Total for effects | about 150 to 250 bytes [A: the parts above, 115 to 200, and room for what a first build finds; compact's history below] | about 25 to 59 bytes [C: 10 + 2 + 3 + (6 + 4) at effect depth 1 without hiss; 10 + 2 + 3 + 2 x (6 + 16) at depth 4 with hiss] | A; C from A |
| Changeable pitch | + 81 bytes note part [C from M], + the 12-value table 25 bytes [C] and way (a) or (b)'s code (about 45 or 40 bytes [A]), or the stored table where the rule fails; only where the song had neither | way (a): 2 a note | C; A |

For comparison, the compact player's effect part was planned under 150 bytes [A: compact 16.6] and was built
at 390 to 459 [M: machine guide 6.1, ADR-0031]; the cold review's yardstick gives it +515 bytes and +32 working
memory with its own frame reader and channel-list reader [M: review `parts.js`]. SND-006 estimated 40 to 80
bytes and 16 to 24 bytes of working memory [A] for an instrument effect. The saving over compact comes from
using the music's reader again [A: the size rests on A parts].

**Time.** An effect build adds, on every frame, the copies kept on every music write and the channel-list step
[A: tens to a few hundred T]. An effect playing adds one or two sub-stream reads, the redirect test and, on its
last frame, the hand-back. The exact figure comes from the path-time model (section 14), which gives each effect's worst frame
[the model is exact; the size is not measured]. A rough guide [C from M, A]: the slowest long-song frame on the
Pentagon split evenly over four sub-streams is about 2,144 T a sub-stream [C: 8,575 / 4, the even split A]; an
effect read at that rate brings 8,575 to about 10,719 T, just under the Pentagon's 10,752 T limit [C], and the
128K's 8,330 to about 10,413 T, under 10,636 T [C: 8,330 + 8,330 / 4]. The copies, the list step, the fade
rewrite and way (b) come on top (14). This guide is not a constraint; the exporter's check of 14 decides.

### 12.6 Tests for effects

See section 15, test 11.

## 13. Builds: Small and Quick (decided)

**D0k, 23 December 2026 (EXP-017): the standard build is Small, the least memory, with Quick one choice away
in Export.**

| Build | What it is | Figures | Tag |
|---|---|---|---|
| **Small** (default) | One sub-stream reader, used four times for the music and once or twice more for an effect (the prototype's reader) | 659 to 740 bytes; slowest 6,605 T (shipped, 128K), 8,330 T (long, 128K), 8,575 T (long, Pentagon); typical 1,490 T and 2,758 T | M: study, 22 December 2026 |
| **Quick** | One reader per sub-stream, each with its own state at fixed addresses (no indirection); an effect adds its own reader | about +486 bytes a player; about -26% slowest, -31% typical | **A**: the split form's measured change carried over to the mixed form (review section 6 item 1); not built |

1. **The choice in Export** is the "Player" choice of `game-export.md` 6 (Smallest / Quickest), Small selected.
2. **The stream player's speed is not offered by this form.** Today's stream played 1,736 T slowest [M: study];
   the mixed Small build is 4,869 T slower on the shipped songs and the Quick build about 3,170 T slower [C:
   6,605 - 1,736; about 4,900 - 1,736, the second A]. Once the stream player retires (EXP-017), "Quickest" means
   the Quick build.
3. Quick's figures are a guess until it is built; nothing here depends on them as a limit.

## 14. The exporter's frame-time figure

The ready check and the .asm header give the slowest frame, and the game export warns above the user's limit
(NFR-005, 15% by default [A, labelled a guide]). Limits: 10,636 T on the 128K [C: 0.15 x 70,908] and 10,752 T on
the Pentagon [C: 0.15 x 71,680]; frame lengths from the app's machine table (70,908 is [P: World of Spectrum
128K reference]; 71,680 is [A]: our own spec's figure, the machine guide 10 notes no outside source named yet).

**Ruled by the design side: an exact path-time model, tested against the Z80 core on every frame. NFR-008
stands** (the app contains no Z80 core; one is used only by the tests).

1. **The model.** Every path through Play is a fixed run of instructions for a given set of items: no loop in
   Play depends on data except entering and leaving calls, and each of those is one fixed path. The model is a
   table of T per path (Play's fixed part; per sub-stream: running a wait, each frame item by its bits and tone
   form, each call form entered, each return, End, Next segment; R7 written or not; each part's paths: events,
   fade rewrite, the 12-value look-up, effect entry, redirect and hand-back, the channel-list step), made from
   the assembled player for each build (Small and Quick, each set of parts). In an effect build each music
   write path is tabled held and not held, and the larger is used for the bound.
2. **Per song.** The exporter walks the packed data over every frame and the loop three times, as the frame
   test does, adds each frame's paths, and takes the largest frame. The packer already walks the data to check
   it, so this costs one more sum a frame.
3. **Effects.** For an effect build the exporter takes each effect's worst frame (over its shift range where it
   is of changeable pitch: the 12-value look-up's time depends on the note) and adds the largest to the song's
   worst frame: an upper bound for any frame with an effect playing, since the effect may start on any frame
   [C]. The warning uses this bound.
4. **Contended memory.** On the 128K, where the player, song or working memory lie in contended memory, the
   existing rule carries over (machine guide 10: each T past 14,361 counted as up to 2.5 times itself, an upper
   bound [C]). The model gives uncontended T; the contended figure is the bound.
5. **Exact, and kept exact by a test.** Test 6 compares the model's figure with the Z80 core's measured T on
   every frame of every song and every effect; they must be equal. A player change that breaks a path's T fails
   the test until the table is remade. Today's `frame-time.js` models only the compact and stream players (study
   section 7, point 5); the mixed form needs its own table.

**Headroom with the parts the prototype lacks** [C from M and A]: 8,575 T [M, long songs, Pentagon] + the
effect's worst frame (about 2,144 T, the rough guide of 12.5, A) = about 10,719 T, 14.95% of a Pentagon frame
[C: 10,719 / 71,680], with on top, each unmeasured: the fade rewrite (8.4); the copies and redirect on every
music write and the channel-list step, in every frame of an effect build [A: tens to a few hundred T]; and
with way (b) up to about 1,000 T [A, 5.3]. All six long songs took the note part [M, study]; with way (b) and an
effect: about 11,719 T, 16.3% of a Pentagon frame [C: 8,575 + 1,000 + 2,144 = 11,719; 11,719 / 71,680], over the
15% guide. That is not a defect (the guide warns; the export is still allowed, game-export 6), and 5.3 keeps
way (b) out of a game build it takes over the user's limit. Measured on six long songs only; a denser song or
an effect over a heavy frame could go over, which is why the per-song figure is needed.

## 15. What the tests must prove

The tests are the specification (absolute rule 8). Each runs on **both machines, 128K and Pentagon**.

| # | Test | What is compared |
|---|---|---|
| 1 | **Player against the tool, every frame** | For every guard song (the foundation guard set's project files and golden songs), every starter, every example song, and every export fixture: the Z80 player in the test core, the song and its loop three times; every frame's R0 to R12 as held at the end of the Play call and R13 as written (written or not, and the value) equal the engine's frames (stream spec section 2's loop rules) |
| 2 | **Write order** | Every port write recorded: within each Play call, registers in the order of 6.5 (A, B, C, shared, effect, fade rewrite where built, R7 last); a register is written in a Play call only when its value differs from what the chip holds, or it is R13 and the engine's frame says write it, or it is the loop item's complete information, or it is the other tone byte of a note form or of form 6, or a hand-back or fade rewrite; a volume item writes the channel's volume register and nothing else; nothing of a channel the effect holds written by the music. Stop, and the Play call that reads a song's End, write R8, R9, R10 (those not held by an effect) and then R7 last, with no exception to the order (6.2, 6.5) |
| 3 | Round trip in the app | The exporter's own unpacker of sections 4, 6.4 and 12.4 gives the engine's frames for every song and every effect before anything is saved |
| 4 | Every item | One small hand-built song per item and form of 4.1 to 4.3: each tone form 1 to 6, volume, mixer-only change (each of the four mixer-bit values, on each channel, the same item replayed by A, B and C giving each channel's own R7 bits); the volume item at 0 and at 15; each call kind of the bit form (far, near, each at a pitch, each with a count of 1 and of 31, and each long form, the near long form included, at 255) at depth 1 and at the cap, a pitch at a call up and down, a pitch inside a pitch, a call whose last item is a Wait, calls ending together, End (`#7F`) in a looping and an ending song, Next segment (`#7E`), each shared bit, events, an event replayed inside a call; Wait `#00` and `#2F` (48 frames); a near call at distance 255; a call in B replaying a run stored in A. **Form 6:** after a form 4 and after a form 5 (the base is the note's period without form 5's offset); after a note at a pitch (the base is the shifted period); inside nested pitches, a note form inside a call at a pitch and the form 6 after the call has ended (the base is not put back); a vibrato run of form 6 items replayed under two different notes by a call with no pitch. **Own depths:** each sub-stream at a different depth, one at 0 and one at the cap; a raw build (no pitch bytes) and a build with the note part, with and without form 6 |
| 5 | Call safety | Hand-built frames where a run follows different earlier values, where a run at a pitch would move a note off the table, or where a replayed run would carry a different event value; a call that would cover the loop item, an End or a Next segment: the packer refuses the call. **Form 6:** a run holding form 6 before its first note form, replayed after a different note (another base), is refused; form 6 as the first tone after the loop item, before a sub-stream's first note form, after a bank cut before a note form there, and anywhere in an effect of changeable pitch, is never written (another form is); a form 6 whose sum would leave 0 to 4,095, or whose offset would leave -128 to 127, is never written. **Volume item:** a place where the mixer bits change, where the tone changes, where the volume has the buzz bit, or the loop item, gets a frame item, and a call replaying a volume item there is refused. The kept codes of 4.6 are never written |
| 6 | **Time model, exact** | For every song of test 1 and every effect of test 11, in every build (Small, Quick, each part), the model's figure for each frame equals the Z80 core's measured T for that frame, exactly; and the exporter's effect bound (14 point 3) is never below any measured frame with an effect playing |
| 7 | Note part and the exporter's choices | Each song exported every way 5.2 tries (raw tones; the note part with each table form; with and without form 6; calls across channels and each channel's own sub-stream only) plays the same; the chosen one is never larger than any other by EXP-008's order; the 12-value table gives every entry exactly where it is used, and a song where the rule fails keeps the stored table and is never retuned. **No guard song larger than before:** every guard song's memory while playing under 0.4's map is no larger than under 0.3's map as the first build makes it (recorded per song and machine before the change; 42,241 / 44,080 over the 24 shipped songs and 30,547 / 27,927 over the six long songs, 128K / Pentagon [M]) |
| 8 | Loop | The loop items carry complete information: the loop played three times equals the engine; a song whose loop does not settle reports so; no channel's loop item is a volume item or form 6, and no form 6 comes between a loop offset and the first note form after it |
| 9 | Banks | A song long enough for three segments: right bank at each cut, the record at `#5B5C`, the starting bank restored on exit; no call crosses a cut; the loop in a segment other than the last; every sub-stream's position right after a bank switch, at a cut and at the loop; no form 6 in a segment before that sub-stream's first note form there |
| 10 | Events, fade | `game-extras.md` section 5 for this player; events on any frame; a replayed event; an effect's channel not faded |
| 11 | **Effects** | For every effect of a test bank (designer effects with and without hiss; song instruments with release, slides and vibrato), on each channel, started on frame 0, on a middle frame, on the loop frame, on the last frame of a song with no loop, and after Stop: at shift 0, and for an effect of changeable pitch at the lowest, highest and a middle shift of its range, the Z80 frames equal the engine's frames of the song with that effect at that shift (the tool's own preview rule, 12.1 point 6); the frame after the effect's last, and after Effect with A = 0, equals the music's frame exactly (the hand-back); R6, the mixer bits and the music's other channels unchanged by the shift; a new effect replacing one playing; a fixed-pitch effect ignores B; a build with no changeable-pitch effect holds no note part or table for effects; an instrument with the buzz, and an effect that fails the range check, are refused with a reason; an effect started on a channel whose music tone and volume have not changed for many frames before (the copies current); after Stop and after the song's end, the hand-back writes silence (volume 0, mixer bits off) and nothing more; effects in a set build; effects with fade (the hand-back writes the lowered volume); an Effect number past the bank's count stops any effect; the channel chosen equals the song's list entry for the frame, across the loop, and after the song's end; the exporter's and the preview's note choice equal, ties included; an effect of changeable pitch holds no form 6, and an effect of fixed pitch using form 6 after its first note form plays the engine's frames |
| 12 | Set build | Every song of a set gives exactly its own frames; calls across songs; a shared note table; the layout byte present in each song of a set and absent from a single-song export |
| 13 | Builds nest | Every song's data in the set form (with its layout byte), played by its trimmed player, by every larger build and by "Any song": the same frames |
| 14 | Placement | Player, song and working memory at three addresses each (one paged, one odd, one a multiple of 256): the same frames; the .asm assembled by two assemblers equals the .bin (game-export 7) |
| 15 | Processor state | After Play and after Effect: alternate registers, IX, IY and interrupts unchanged; port `#7FFD` never written in the game build; Play's and Stop's stack use no more than the .asm header states (at most 10 bytes in the first build [M]) |
| 16 | **.tap, one BASIC block** | With the test core extended (today's `tests/helpers/z80-harness.js` has no ROM, places the program at 23,755 only, does not set or read BC, has no IF, THEN or PRINT and has no 48K model [M: read by the cold review, 23 December 2026]): the program at a chosen PROG with 23,635 set; the CLEAR check counted from that PROG; BC = the address on entry; the USR value read from BC on return; IF ... THEN PRINT carried out and the printed text recorded; a 48K model where `#7FFD` reaches nothing. In that core: the tape loaded with PROG at the usual start, at the usual start + 112 (TR-DOS), and at a larger move inside the margin, plays the frames and returns to BASIC with the program ending cleanly after line 2; the code takes its address from BC only (no fixed address of itself); the packed bytes and the destination never overlap; an export whose CLEAR address fails the margin is written as the two-block .tap. This proves our code given the core's reading of BASIC, not the ROM's: the ROM's own line search, the REM line and the CLEAR check are proved by the hand checks. Then D0k's hand checks on every machine of 10.2 point 7; any failure keeps the two-block .tap |
| 17 | **Needs a 128K** | In the test core extended as test 16: a banked song as a 48K (port `#7FFD` reaching nothing) prints "Needs a 128K", loads no bank block, does not call Start and returns to BASIC with BC not 0; as a 128K and a Pentagon it plays and, after the music ends (by a key and at the song's end), returns BC = 0 and prints nothing; with paging locked it prints the line; the same in the one-block and the two-block .tap; a song that fits in main memory holds no check |
| 18 | Purity | The export holds only the player and the song data (and the effect bank): no name, text or licence wording, the "Needs a 128K" line of a banked .tap the only text; the program build holds no game block (no jumps, no Event, Event count, Volume target, Fade speed or Volume now: 6.1), and the game build holds it at its fixed addresses |
| 19 | Retirement gate | EXP-017: the compact and stream players retire only when tests 1 and 2 pass on every song both of today's players pass |

## 16. Open questions (one line each)

1. Answered (0.4): a cap above 8 buys nothing; depth 12 and 16 give the same bytes as 8 on all 60 builds [M at the packer, 23 December 2026] (4.4 point 4).
2. Answered (0.4): calls across channels are the default, and the exporter keeps the smaller of across and own channel a song [M at the packer, 23 December 2026] (4.4 point 6).
3. Answered (0.4): way (b) is 26 bytes of code over the stored look-up and 138 + 66 x octave T a look-up [M: first build] (5.3).
4. D0k's: steady chip writes (EXP-006) as proposed (every slot written every call, R12 again where R13 is not due, in the 6.5 order with R7 last, events held a frame) take about 770 to 1,050 T a call [C, A until assembled], 1.1% to 1.5% of a frame on a quiet frame, against EXP-006's "at most 0.4%" (284 T [C: 0.004 x 70,908]): a ruling on the 0.4%.
5. Bank cuts: how many bytes each cut loses to repeats, measured on a song long enough to need banks (none of the 60 does).
6. Does the .tap packer still find savings in the mixed data (study finding 4, not measured)?
7. Effects of changeable pitch: the default shift range in the game export, and whether it shows the widest drift (12.1 point 6).
8. One-block .tap: the margin for PROG's move (Interface 1 and open disk files unmeasured), set from D0k's hand checks.
9. Merging the split encoding's leaner item layout into this form (study: closes most of 2,733 bytes on the shipped songs, A).
10. Set build calls across songs and shared tables: calls across songs are worse on the six long songs (+23 / +190 bytes) and save 738 / 658 with the 24 shipped songs as one set [M at the packer, 23 December 2026]; the shared tables are still to measure in the set build.
11. Compact spec 15.1's sentence ("exactly as the player reads it") no longer holds for the .xay: the design side's wording, before J9b fixes the fixtures.
12. Channel lists per song (as today, taken in 12.2) or per effect (closer to SND-006's "for the effect's length", a list for each effect)?
13. Ruled by the design side: the 128K check puts back the byte it marked in bank 1 before it returns, so 128 BASIC's RAM disk is never changed (about 4 bytes [A]).
14. D0k's: a note form or form 6 may stand for a place whose own item is raw where the period is the same, writing the unchanged other tone byte again (as built; the strict way costs 1,310 to 3,921 bytes a set [M at the packer]): confirm, and listen on the first hand-check tape whether that write is silent on the chip [A].
15. D0k's: a held beeper voice and the song bar both want the frame in a listening .tap; the bar's worst frame (23,117 T [M]) would add about 6.5 ms to the voice's hole [C: 23,117 / 3,546,900 s]: no bar with a held voice, the bar's work spread over frames, or the bar drawn only between notes?
16. D0k's: at retirement, a stored choice of "compact" or "stream" in Settings or a project has no meaning; proposed: compact becomes Small and stream becomes Quick (the words are the design side's).
17. Numbered calls (a later build part): their 16 or 32 codes come from Waits of at most 32 frames or from short calls of at most 23 items; either changes 4.1's map then, and is measured both ways before it is fixed.
18. Way (a) of 5.3 (Start builds the full table) was not built; the design study proposes dropping it, since memory first never chooses it (69 bytes more than the stored table [C from A]).

## 17. Figures register

| Domain | Figure | Value | Tag | Source |
|---|---|---|---|---|
| Frame | 128K frame; 15% limit | 70,908 T; 10,636 T | P; C | World of Spectrum 128K reference; 0.15 x 70,908 |
| Frame | Pentagon frame; 15% limit | 71,680 T; 10,752 T | A (our spec's figure, no outside source named); C | stream spec 8; 0.15 x 71,680 |
| Limit | Game-safe guide | 15% | A, labelled a guide | NFR-005 |
| Memory | Mixed per song, shipped 24 songs, 128K / Pentagon | 43,541 / 45,695 bytes | M | study, 22 Dec 2026, reproduced by the review |
| Memory | Mixed per song, six long songs, 128K / Pentagon | 31,347 / 28,815 bytes | M | same |
| Memory | Today's pair, shipped / long, 128K | 88,300 / 35,392 | M | same |
| Memory | Note part in every song, shipped 128K | 45,513 | M | same |
| Memory | Layout byte dropped, single-song export | 1 byte | C | 3.1 |
| Time | Mixed slowest, shipped 128K / Pentagon | 6,605 / 6,487 T | M | same |
| Time | Mixed slowest, long 128K / Pentagon | 8,330 / 8,575 T | M | same |
| Time | Mixed typical, shipped / long 128K | 1,490 / 2,758 T | M | same |
| Time | Stream today slowest | 1,736 T | M | same |
| Player | With / without the note part | 740 / 659 bytes | M | prototype assembler labels; the 659 build still carries the calls' pitch work |
| Working | 38 + 16 x depth; depth 4 / 8 | 102 / 166 bytes | C; M | 4 x 6 + 14; prototype. Replaced in 0.4 by the first build's 37 + 16 x depth [M] and 0.4's per-depth formulas below |
| Working | First build, one depth for all four | 37 + 16 x depth; 101 to 149 bytes on the shipped songs | M | first build, 23 Dec 2026 (the prototype's unused byte left out) |
| Working | 0.4, raw build | 33 + 3 x (sum of the four depths) | C | 4 x 5 + 13 |
| Working | 0.4, note part | 37 + 4 x (sum of the four depths), + 6 with form 6 | C | 4 x 6 + 13; 3 bases x 2 |
| Working | Own depths: levels saved, shipped / long, 128K (Pentagon) | 154 (166) / 20 (22) | M at the packer | design study, 23 Dec 2026 |
| Working | Own depths: a shipped song / a long song | about -26 / about -13 bytes | C from M | levels x 4 bytes, over the songs |
| Working | No pitch bytes, raw build | 4 x (1 + depth) less; about 27 at depth 5.8 | C | a pitch now a sub-stream and a pitch outside a level, four sub-streams |
| Working | Scratch lent to the game | 9 bytes, one range | C | CUR 2 + CHAN 1 + CTL 1 + CNT 1 + ITEM 2 + PER 2 (0.2 said 6, or 8) |
| Stack | Play's stack use, return address included | at most 10 bytes | M (0.3: 10, C) | first build's test 15, 23 Dec 2026; 0.3 counted 2 + 2 + 3 x 2 from the prototype (0.2: "3 words below its return address", A); measured again for 0.4's map |
| Depth | Builds at depth 4 / 5 / 6 / 7 / 8 | 1 / 16 / 24 / 12 / 7 of 60 | M | review `depth.js` |
| Depth | Cap | 8 | M at the packer (0.3: the prototype's setting, not a measured best) | depth 12 and 16 give the same bytes as 8 on all 60 builds, design study, 23 Dec 2026 |
| Data | Four sub-streams, near calls (shipped 128K) | 29,286 -> 25,387 | M | study `streams.js` |
| Data | Calls at a pitch: shipped / long (128K) | 24,740 -> 20,991; 31,759 -> 25,131 | M | study `mixed.js r` |
| Data | Largest mixed data | 8,059 bytes | M | study section 7 |
| Notes | 12-value rule holds | 48 of 48 builds | M | 12 Dec study, `analyse-data.js` |
| Notes | 12-value table size; stored tables | 25; 113 to 179 bytes | C (1 + 24); M | study section E |
| Notes | Way (a) builder code; way (b) code and time | 45 bytes; 40 bytes, 250 T a look-up, 1,000 T a frame with an effect | A; A, C from A (4 x 250) | 12 Dec findings 5. Way (b) replaced in 0.4 by the next row; way (a) not built, still A |
| Notes | Way (b) as built: code over the stored look-up; a look-up; most on a slowest frame | 26 bytes; 138 + 66 x octave T (stored: 63 T); 1,149 T | M; C exact; M | first build, assembler labels and the path table held exact against the Z80, 23 Dec 2026 |
| Notes | 12-value rule, PT3 test songs; shipped songs | fails on 4 of 6; holds on 24 of 24, both machines | M | first build |
| Notes | Stored tables of the four PT3 songs | 105, 189, 133, 145 bytes | M | design study, 23 Dec 2026 |
| Notes | Two table trims for those four songs | about 236; about 98 bytes | C from M, A code | design study; not part of 0.4 |
| Notes | Note step; half a step at period 4,095 | 5.95%; 122 | C | 2^(1/12) - 1; 0.0595 x 4,095 / 2 |
| Pack | Packing time a song | 14 to 51 ms | M | study `pack-time.js` |
| Items | Call / near / at a pitch / long | 3 / 2 / +1 / 4 bytes | our design | prototype. 0.4: far 3, near 2, a pitch +1, the long form +1 (a far long call 4, the new near long call 3) [C: control byte + following bytes] |
| Items | Wait | 1 to 48 frames, 1 byte | our design (0.3: 1 to 64) | 4.1 |
| Items | Volume item; volume-only frame item it replaces | 1; 2 bytes | C | control byte; control byte + volume byte |
| Items | Form 6 frame; form 5 frame it replaces | 2; 3 bytes (each + 1 with a volume) | C | control byte + offset; control byte + note + offset |
| Items | Waits longer than 32 frames, shipped / long, 128K | 253 of 1,608 / 35 of 1,127 | M | design study, 23 Dec 2026 |
| Items | Kept codes after 0.4 | 6 channel frame codes; 30 shared frame codes | C | tone form 7's 8 less End and Next segment; `#60` to `#7D` |
| Data | Volume item and form 6, memory over the 24 shipped / six long songs, 128K (Pentagon) | -798 (-857) / -1,471 (-1,249) bytes | M at the packer | design study, 23 Dec 2026: 41,443 (43,223) and 29,076 (26,678) against 42,241 (44,080) and 30,547 (27,927); not run on the Z80 |
| Data | Volume item alone; form 6 alone, same sets | -554 (-597) / -772 (-649); -270 (-285) / -679 (-585) | M at the packer | same |
| Data | Across alone against own channel alone, shipped / long | 42,241 / 42,290 (44,080 / 44,127); 30,547 / 30,968 (27,927 / 28,408) | M at the packer | same |
| Data | Smaller of the two kept a song, against across alone | -30 / -40 shipped; 0 long | M at the packer | same |
| Data | Strict note forms (only where both tone bytes change) | +1,310 / +1,335 shipped; +3,705 / +3,921 long | M at the packer | same; open question 14 |
| Player | First build, music only | 612 (raw, ends), 633 (raw, loops), 750 (notes, stored table), 776 (notes, 12-value) | M | assembler labels, 23 Dec 2026 |
| Player | 0.4: mixer bits as in R7 | -26 bytes; -71 T a channel frame item, +8 T a Play | C | mixer step 47 bytes now (35 code + 12 table), about 21 after; 146 T [M] now, about 75 after |
| Player | 0.4: calls read from bits | -17 raw, -46 note part; about -40 T a call entered | C, A until assembled; A | call decode 70 bytes now in a note build, about 24 after |
| Player | 0.4: no pitch work in a raw build | about -18 bytes | C | instruction lengths |
| Player | 0.4: volume item; form 6; own depths in Start | about +12; about +35; about +9 bytes | A | not built |
| Player | 0.4 expected: raw ends / loops; notes stored / 12-value | about 563 / 584; about 725 / 751 | C from M and A | 612 or 633 - 26 - 17 - 18 + 12; 750 or 776 - 26 - 46 + 12 + 35 (Start's +9 not added) |
| Player | Program build without the game block | -14 bytes a tape | C | 3 jumps x 3 + 5 |
| Player | Game block's five bytes | 5 bytes a song | M | the first build's source |
| Time | Form 6 item against a note form | the look-up skipped: 63 T stored, 138 + 66 x octave T 12-value | C | first build's path table; the study's guess was -250 to -500 T an item [A] |
| Time | Stop and a song's end, the four writes | within about 300 T | C | 4 x about 70 T |
| Time | First build slowest, shipped / long, 128K (Pentagon) | 7,023 (7,518) / 9,108 (8,826) T | M | first build, exact model held to the Z80; the prototype's 6,605 / 8,330 / 8,575 rows above are kept as the record |
| Events | Event item | 2 bytes on any frame, 3 where it cuts a Wait | C | control byte + value (+ 1 Wait byte) (0.2: always 2) |
| Events | Event code | 25 to 40 bytes | A (yardstick +25 M) | review `parts.js` |
| Fade | Fade code; working | about 207 bytes; 4 | A (yardstick M); C | review `parts.js`; 3 volumes + 1 counter (0.2 said 3 + 1 in 6.3 and 5 in 8.4; the stream part's 5 is M) |
| Banks | Five banks | 81,920 bytes | C | 5 x 16,384 |
| Banks | Cost a cut | 1 + 8 bytes, plus lost repeats | C; A | our design |
| Banks | Stream's bank code | +17 bytes | M | review `parts.js` |
| 128K check | D0k's figure | 15 to 20 bytes | A | EXP-017 ruling |
| 128K check | Counted from instruction lengths | 45 bytes (check 26, the 0 for IF 3, BASIC words 16); about 58 keeping the interrupt state | C, A until assembled | 9.9 point 3 (0.2: about 49, also given as about 50) |
| .tap | One BASIC block saving | about 10 bytes, less the cost of taking addresses from BC (A); about 4.9 s | C | 25 + 5 - 6 - 14; 8,063 x 2,168 / 3,546,900 (0.2: 25 bytes, the CODE header and framing only) |
| .tap | Starting line's CLEAR work space | 21 bytes today for `VAL "address"`; counted again for the PROG string | C | `src/formats/tap.js` |
| .tap | Interface 1 variables; a microdrive channel | 58; about 595 bytes | A (recollection, not a source) | cold review of 0.2 |
| .tap | PROG system variable | 23,635 | P | Sinclair BASIC manual ch. 25; WoS 48K reference; found 23 Dec 2026 |
| .tap | USR enters with its address in BC | - | P | BASIC manual ch. 26; Personal Computer News tip; found 23 Dec 2026 |
| .tap | Code's offset in the program | 5 | C | 2 + 2 + 1 |
| .tap | Usual BASIC start | 23,755 | A (BASIC manual memory map, not re-read) | 10.2 point 4 |
| .tap | TR-DOS move; program start with TR-DOS | 112 bytes; 23,867 | P (partial table) | TR-DOS variables list, Mac Buster; found 23 Dec 2026 |
| .tap | Interface 1 move | unknown | A | not found |
| .tap | NextBASIC keeps PROG | not found published | A | hand check on the Next |
| .tap | Margin for PROG's move | 256 bytes (suggestion) | A, not a constraint | 10.2 point 6 |
| Effects | Hand-back copies | 10 bytes | C | 3 x 3 + 1 |
| Effects | Effect code total | about 150 to 250 bytes | A | 12.5 parts 115 to 200, with room (0.2: 75 to 110, C from A parts, which counted the reader as free) |
| Effects | Effect working memory | about 25 to 59 bytes | C from A | 10 + 2 + 3 + (6 + 4); 10 + 2 + 3 + 2 x (6 + 16) (0.2: 20 to 54) |
| Effects | Channel-list step | about 20 to 40 bytes code, 3 working, T every frame | A | 12.5 |
| Effects | Changeable pitch adds | 81 + 25 bytes + way (a) 45 or (b) 40 bytes | C from M; C; A | 740 - 659; 1 + 12 x 2; 12 Dec estimate |
| Effects | 25-frame volume-only effect | 31 bytes (32 with a frame item on its first frame) | C | 2 + 1 + 2 + 25 x 1 + 1, the volume item (0.3: 56, a 2-byte frame item a frame; 0.2: about 31, counting a 1-byte frame item the form did not have) |
| Effects | Compact's effect part, planned / built | under 150 / 390 to 459 bytes | A; M | compact 16.6; machine guide 6.1, ADR-0031 |
| Effects | Width drift at +2 / +5 / +12 / -12 notes | 6 / 17 / 50 / 25 cents at most | C | (2^(s/12) - 1) / 2 x 100 |
| Effects | Compact effect part | +515 bytes, +32 working | M | review `parts.js` |
| Effects | SND-006's estimates | about 5 bytes an effect; 40 to 80 bytes code; 16 to 24 working | C; A; A | requirement |
| Effects | Rough effect frame time | about 2,144 T | C from M, A even split | 8,575 / 4 |
| Quick | Quick build change | +486 bytes, -26% slowest, -31% typical | A (split's M carried over) | study, review 6.1 |
| Headroom | Pentagon long + an effect | about 10,719 T, 14.95% | C from M and A | 8,575 + 2,144; 10,719 / 71,680 |
| Headroom | Pentagon long + way (b) + an effect | about 11,719 T, 16.3% | C from M and A | 8,575 + 1,000 + 2,144; 11,719 / 71,680 |
| Banks | Song with every register changing every frame | about 17 bytes a frame | C | A 4 + B 4 + C 4 + shared 5 |
| Contention | First contended T; factor | 14,361; up to 2.5 | P; C upper bound | machine guide 10 |

**The guesses that decisions rest on:** (1) the effect code's size and time (12.5, 14), now that the reader is
not free: 150 to 250 bytes [A], and the rough guide puts a long Pentagon song with an effect at about 14.95%,
before the copies, the list step and the fade; (2) way (b)'s time (5.3), which decides whether long songs with
the note part stay under the guide with an effect (16.3% with it, [C from A]); (3) the one-block .tap's margin
for PROG's move and the Interface 1 and NextBASIC cases (10.2): whether the one-block form ships rests on D0k's
hand checks; (4) the Quick build's figures (13). Each section states its rule as conditional on measuring them.
Way (b)'s time, guess (2) in 0.3, is now measured (5.3: 138 + 66 x octave T, up to 1,149 T a frame [M]); the
16.3% headroom figure of 14 still uses the 0.3 guess and the prototype's frames, and is not reworked here.

**Added in 0.4:** (5) the player bytes of the volume item and form 6 (about 12 and 35 [A]): the data they save
is measured at the packer, and a song where the code costs more than the data saves simply does not take the
part (5.2), so no rule rests on them; (6) the time savings of 0.4's map (mixer -71 T an item [C], calls about
-40 T [A], form 6's skipped look-up [C less A]): the path table remade for 0.4's player measures them, and the
exact model decides per export; (7) that writing an unchanged tone byte is silent on the chip [A] (open
question 14): the tool cannot tell, a hand check can. The data figures of 0.4 are measured at the study packer,
not on the Z80; test 7's "no guard song larger than before" is what proves them once built.
