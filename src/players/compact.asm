; SPDX-License-Identifier: 0BSD
;
; Compact player: plays a song stored the way a tracker stores it (patterns,
; sounds, ornaments and effects) and works out the chip registers on every
; frame. Written from docs/specs/compact-player-spec.md version 1.4 (our own
; data format), the sequencer rules it points to and
; docs/design/game-extras.md, and from nothing else.
;
; Permission to use, copy, modify, and/or distribute this software for any
; purpose with or without fee is hereby granted.
;
; THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
; WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
; MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
; ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
; WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
; ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
; OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
;
; Program build (the .tap export), assembled at ORIGIN, with the same
; program and entry points as the stream player: the program at ORIGIN
; calls Start, then Play on every frame interrupt until ENTER, SPACE or
; BREAK is pressed (EXP-015; a song without a loop silent and waiting at
; its end), then Stop, and returns to BASIC. The
; exporter places the song data straight after the code, at `song`; it
; must end below WORK.
; BAR (program build only, the listening .tap and .tzx): an address; the
; program loop calls it once a frame, after Play and while the song plays,
; for the song bar on the tape's screen (bar.asm). Nothing else changes.
;
; Full and lite sets (compact-player-spec.md 10.4): each name below, defined
; before assembling, leaves out one effect and the work it does on every
; frame. A song using that effect cannot be played by such a set. With none
; defined, this is the full player. The lite player defines NO_GLIDE,
; NO_LINE, NO_STEP, NO_ONOFF and NO_ENVSLIDE; the exporter uses it for a
; song that plays none of #E1 to #E5. NO_SLIDE is for measuring only.
;   NO_LINE (#E2), NO_STEP (#E3), NO_ONOFF (#E4), NO_ENVSLIDE (#E5),
;   NO_GLIDE (#E1), NO_SLIDE (#E0, only with NO_GLIDE)
;
; The player trimmed to the song (EXP-011, roadmap M5.9): the exporter
; defines, besides those, every name below whose part the song does not
; use, so the player it exports carries only what its song plays. Each is
; defined only when the song data holds nothing that needs it:
;   NO_SPEED     no speed item (#E6)
;   NO_LINESTEP  NO_LINE and NO_STEP; NO_ONOFFENV  NO_ONOFF and NO_ENVSLIDE
;   NO_FX        no effect item at all (#E0 to #E6); defined with all of
;                the effect names above
;   NO_NOISE     no noise item (#E7), and no sound line with the noise bit
;   NO_ENV       no envelope item (#D0 to #DE), no line with the envelope
;                bit, no line moving the envelope period and no envelope
;                slide (defined with NO_ENVSLIDE)
;   NO_OFFSETS   no sound line moves the noise or the envelope period
;   NO_ORN       no ornament item #A1 to #AF and no #E3 (#A0 is skipped)
;   NO_LINE4     no sound with four-byte lines (no tone offsets)
;   NO_LINE2     only one-byte lines (defined with NO_LINE4)
;   NO_VOLSLIDE  no line with a volume slide
;   NO_CHVOL     no channel volume item (#B0 to #BF)
;   NO_SPACING   no spacing item (#C0 to #CF)
;   NO_NOTEOFF   no note off (#60)
;   NO_EVSKIP    program build only: no event marker (#E8) to skip
;   NO_EITEMS    no item from #E0 up at all (NO_FX and NO_NOISE, and in the
;                game build no EVENTS, in the program build NO_EVSKIP)
;
; XAY 1.5 (compact-player-spec.md section 15): each name below adds a part,
; and is defined only for a song whose data uses it:
;   ITEM_SOUNDN  #E9: use sound 32 to 255
;   ITEM_ORNN    #EA: use ornament 16 to 255
;   ITEM_CONT    #EB: the rest of the track is read from an offset
;   ITEM_SHIFT   #EC: the track is another track with its notes moved
;   ITEM_SPEEDPAT #ED: the speed pattern, true tempo (section 17): from the
;                row that carries it, the rows take its speeds in turn
;   ITEM_LANES   lane sounds (section 18, version 1.8): a sound whose first
;                byte has bits 6 and 7 set is made of lanes, each with its
;                own length and loop or hold; each frame the lanes' steps
;                make one line, played as a four-byte line is
;   ITEM_MOVES   moves (section 19, version 1.8): #EE starts a move on the
;                channel's note or buzz period, #EF stops it; each frame
;                the move's step is added to the tone or envelope period
;   NOISEORD     the noise order (section 20, version 1.10): a song whose
;                layout byte has bit 2 set names, in the byte just before
;                its positions, the order its channels set the one noise
;                period in a frame where more than one plays noise (0 to
;                5: A B C, A C B, B A C, B C A, C A B, C B A); the last in
;                the order wins. Without the bit, A, B, C as before.
;                Implies SONG_ADDR, so Start finds the byte as it reads
;                the header and a song without the bit plays as before
;   ITEM_LATEEV  events on any frame (section 14.1, version 1.16): #F8, a
;                value and a frame, is an event marker that fires that many
;                frames after its row's first frame, or on the row's last
;                frame where the row is shorter. The game build hands it on
;                as #E8 does (it implies EVENTS); the program build skips it
;   VOLRULE      no volume rows stored: they are worked out at Start (15.4)
;   NUMBERED     tracks numbered: the pattern table holds track numbers and a
;                track table follows it (15.9.1)
;   COUNTS       the header without offsets: counts in their place (15.9.2)
;   LAYOUTS      the player holds more than one layout (15.11): at Start it
;                reads the layout the song is marked with (the note count's
;                high bit, then a layout byte: bit 0 tracks numbered, bit 1
;                the header without offsets) and plays it by whichever of
;                the plain layout, NUMBERED, COUNTS and VOLRULE it holds.
;                Without LAYOUTS a player reads one layout only: a build
;                with NUMBERED or COUNTS reads the marked header, one
;                without them the plain one. Implies SONG_ADDR
;   LOOPREGS     the register writes in a loop: smaller, about 210 T a frame
;                slower (15.6), only where the song's slowest frame allows
;   SELFSTATE    player state held in its own code: some of the values Play
;                keeps are the operands of the instructions that read them,
;                a byte smaller and a few T-states faster each (15.6)
;   SONG_ADDR    the song apart from the player: its address in two bytes
;                (start + 15 in the game build), read at Start (15.10.2)
;   SONG_SET     game build, with SONG_ADDR: the address is a song set's,
;                and the song number follows at start + 17 (15.9.3)
;
; Working memory: three 256-byte pages from WORK, not part of the file.
; Each channel's state sits at the same offsets in its own page, so while a
; channel is worked on register B holds its page and a field is reached as
; H = B, L = the field. The chip's values and the register buffer sit in
; the first page above the channel's own.
;
; Game build (GAME defined; the .asm and binary export,
; docs/design/game-export.md section 3): three jumps at ORIGIN, to Start,
; Play and Stop, then the finished flag, so those four addresses never move;
; no program. Every address of the code is a whole 16-bit value, so the block
; can be moved to any address by adding to those values. Five bytes follow
; the finished flag (game-extras.md section 1): Event, Event count, Volume
; target, Fade speed and Volume now. Two optional parts, each included only
; when defined (section 14):
;   EVENTS  the setting item #E8 sets Event and Event count
;   VOLUME  the music volume and fade: R8 to R10 lowered by (15 - Volume now)
;           just before they are written; a channel on the envelope is
;           written as it is while Volume now is above 0, and as 0 at 0
; The program build skips #E8 and its byte.
;
; Sound effects (section 16, version 1.6), game build only:
;   EFFECTS   the Effect entry at start + 18 and the bytes Effect now and
;             Effect channel at start + 21 and + 22 (start + 17 is a spare
;             byte where the build has no song number). Implies SONG_ADDR,
;             and, without LAYOUTS, the marked header: the song's layout
;             byte says where its effect bank and channel lists are
;             (bit 3: the bank's offset follows the header; bit 4: the
;             lists' offset, their length in frames and the loop frame
;             follow that; bit 5: the lists are two bits a frame, else
;             runs; bits 6 and 7: the channel for every effect when there
;             are no lists, 0 A, 1 B, 2 C).
;   EFF_RUNS  the lists may be runs; EFF_BITS  they may be two bits a
;             frame. With LAYOUTS both are held.
;
; Play changes AF, BC, DE and HL only (the stack is used), and never turns
; interrupts on or off. No code changes itself, except with SELFSTATE
; (below), where Start and Play write some of their state into their own code.

        ifndef ORIGIN
ORIGIN  equ     #6000
        endif
        ifndef WORK
WORK    equ     #BD00
        endif

AY_SEL  equ     #FF
AY_DAT  equ     #BF
NO_WRITE equ    #FF
START_NOTE equ  -3              ; the sequencer's starting note (MIDI 21) as a compact note

; A player holding more than one layout reads the song's header through a
; copy in the working memory, as the song apart does (15.11).
        ifdef   LAYOUTS
        ifndef  SONG_ADDR
        define  SONG_ADDR
        endif
        endif
; So does a player with the noise order (section 20).
        ifdef   NOISEORD
        ifndef  SONG_ADDR
        define  SONG_ADDR
        endif
        endif
; Sound effects read the song's layout byte: without LAYOUTS the header is
; the marked one, and the song address is used.
        ifdef   EFFECTS
        ifndef  SONG_ADDR
        define  SONG_ADDR
        endif
        ifdef   LAYOUTS
        ifndef  EFF_RUNS
        define  EFF_RUNS
        endif
        ifndef  EFF_BITS
        define  EFF_BITS
        endif
        endif
        ifdef   EFF_RUNS
        define  EFF_LISTS
        endif
        ifdef   EFF_BITS
        ifndef  EFF_LISTS
        define  EFF_LISTS
        endif
        endif
        endif
; A lane sound writes b1 where the player reads it (volume slides or offsets).
        ifdef   ITEM_LANES
        ifndef  NO_VOLSLIDE
        define  LANE_B1
        endif
        ifndef  NO_OFFSETS
        ifndef  LANE_B1
        define  LANE_B1
        endif
        endif
        endif
; Which ways of reading the player holds: tracks by offset, the header
; with offsets, volume rows stored (each the plain layout's), and whether
; the song's header is marked with a layout byte.
        ifndef  NUMBERED
        define  BY_OFFSET
        endif
        ifndef  COUNTS
        define  OFFSETS_HDR
        endif
        ifndef  VOLRULE
        define  STORED_ROWS
        endif
        ifdef   LAYOUTS
        ifndef  BY_OFFSET
        define  BY_OFFSET
        endif
        ifndef  OFFSETS_HDR
        define  OFFSETS_HDR
        endif
        ifndef  STORED_ROWS
        define  STORED_ROWS
        endif
        else
        ifdef   NUMBERED
        define  MARKED
        endif
        ifdef   COUNTS
        ifndef  MARKED
        define  MARKED
        endif
        endif
        ifdef   EFFECTS
        ifndef  MARKED
        define  MARKED
        endif
        endif
        ifdef   NOISEORD
        ifndef  MARKED
        define  MARKED
        endif
        endif
        endif

; A track's address is made with a 16-bit add where the song's address is
; not known when assembling.
        ifdef   GAME
        define  ABS_TRACK
        endif
        ifdef   SONG_ADDR
        ifndef  ABS_TRACK
        define  ABS_TRACK
        endif
        endif

; Events on any frame (14.1.3): a game build with the countdown holds the
; #E8 code too, which shares the way a value is handed on.
        ifdef   ITEM_LATEEV
        ifdef   GAME
        ifndef  EVENTS
        define  EVENTS
        endif
        endif
        endif

work_area equ   WORK            ; where the working memory starts (for the exporter)
; Where each part of the working memory lies (15.10.3). Left undefined,
; the layout is the one for WORK at a multiple of 256. For any other
; address the exporter works out a layout and defines these, each as WORK
; plus a number, keeping what the code relies on: the three channels in
; three pages one after another at the same place in each (W_CH, below
; 215 in its page), the register buffer in channel A's page, and no table
; running over the end of a page.
        ifndef  W_CH
W_CH    equ     WORK            ; channel A's state; B's and C's 256 and 512 on
        endif
        ifndef  W_GLOB
W_GLOB  equ     WORK + #60      ; the 63 bytes from pattab to layoutnow
        endif
        ifndef  W_REGS
W_REGS  equ     WORK + #E0      ; 13 bytes, in channel A's page
        endif
        ifndef  W_SNDS
W_SNDS  equ     WORK + #180     ; 64 bytes
        endif
        ifndef  W_ORNS
W_ORNS  equ     WORK + #280     ; 30 bytes
        endif
        ifndef  W_ROWT
W_ROWT  equ     WORK + #2A0     ; 32 bytes
        endif
; Rows by rule (15.4): where the 16 rows built at Start go, in up to four
; runs of rows one after another. Left undefined, the places the player
; had before: rows 0 to 4 and 8 to 12 at #30 in the second and third
; pages, rows 5 to 7 and 13 to 15 at #C0 in them.
        ifndef  W_RUN0
        ifdef   ITEM_MOVES
; With moves each channel's state runs to #3A in its page: four rows in
; each run, above it.
W_RUN0  equ     WORK + #140
W_RUN1  equ     WORK + #1C0
W_RUN2  equ     WORK + #240
W_RUN3  equ     WORK + #2C0
ROWS_K1 equ     4
ROWS_K2 equ     8
ROWS_K3 equ     12
        else
W_RUN0  equ     WORK + #130
W_RUN1  equ     WORK + #1C0
W_RUN2  equ     WORK + #230
W_RUN3  equ     WORK + #2C0
ROWS_K1 equ     5
ROWS_K2 equ     8
ROWS_K3 equ     13
        endif
        endif
CH_A    equ     W_CH >> 8       ; the channels' pages
CHOFF   equ     W_CH & #FF      ; where their state starts in each
CH_B    equ     CH_A + 1
CH_C    equ     CH_A + 2

; Header fields (section 3).
H_SPEED  equ    0
H_COUNT  equ    1
H_LOOP   equ    2
H_LOWEST equ    3
H_NOTES  equ    4
        ifdef   LAYOUTS
; Read through the copy, which Start lays out as the plain header (the five
; offsets from 5) or as the header without offsets with a track count
; (0 when the tracks are not numbered); 16 bytes are copied, the most a
; header has.
H_PATTAB equ    5
H_PATTERNS equ  5
H_TRACKS equ    6
H_SOUNDS equ    7
H_ORNS   equ    8
H_ROWS   equ    9
H_HEADER equ    16
        else
; A marked header (15.11) has the layout byte at 5 and the rest one later.
        ifdef   MARKED
H_MARK   equ    1
        else
H_MARK   equ    0
        endif
H_PATTAB equ    5 + H_MARK
        ifdef   COUNTS
; The header without offsets (15.9.2): counts in place of the five offsets.
H_PATTERNS equ  5 + H_MARK
        ifdef   NUMBERED
H_TRACKS equ    6 + H_MARK
H_SOUNDS equ    7 + H_MARK
H_HEADER equ    10 + H_MARK
        else
H_SOUNDS equ    6 + H_MARK
H_HEADER equ    9 + H_MARK
        endif
H_ORNS   equ    H_SOUNDS + 1
H_ROWS   equ    H_SOUNDS + 2
        else
H_HEADER equ    15 + H_MARK
        endif
        endif

; One channel's state, at these offsets in its page.
C_TRACK     equ CHOFF + 0               ; 2: where the track is read
C_SKIP      equ CHOFF + 2               ; empty rows still to come
C_SPACING   equ CHOFF + 3
C_NOTE      equ CHOFF + 4               ; signed
C_SOUNDING  equ CHOFF + 5               ; right after C_NOTE: the note sets it by INC L
C_SOUND     equ CHOFF + 6               ; 2: address of the sound
C_ORN       equ CHOFF + 8               ; 2: address of the ornament
C_SPOS      equ CHOFF + 10
C_OPOS      equ CHOFF + 11
C_VOLROW    equ CHOFF + 12              ; 2: address of the volume row
C_ENVON     equ CHOFF + 14
C_VOLOFF    equ CHOFF + 15              ; signed; 15 to 23 are cleared by a note
C_NOISEOFF  equ CHOFF + 16
C_ENVOFF    equ CHOFF + 17              ; 2
C_TONETOT   equ CHOFF + 19              ; 2
C_SLIDEAMT  equ CHOFF + 21              ; 2
C_SLIDECNT  equ CHOFF + 23
C_SLIDEDLY  equ CHOFF + 24
C_SLIDESTEP equ CHOFF + 25              ; 2
C_TOTARGET  equ CHOFF + 27
C_SLIDEDIST equ CHOFF + 28              ; 2
C_TARGET    equ CHOFF + 30
C_PREVNOTE  equ CHOFF + 31
C_PREVSLIDE equ CHOFF + 32              ; 2
C_ONOFFCNT  equ CHOFF + 34
C_ONTIME    equ CHOFF + 35
C_OFFTIME   equ CHOFF + 36
C_REGT      equ CHOFF + 37              ; low byte of its tone pair in regs
C_REGV      equ CHOFF + 38              ; low byte of its volume in regs
C_TBIT      equ CHOFF + 39              ; its tone bit in the mixer
C_CHAN      equ CHOFF + 40              ; 0 for channel A
C_SHIFT     equ CHOFF + 41              ; ITEM_SHIFT: semitones added to the track's notes
C_LPOS      equ CHOFF + 42              ; ITEM_LANES: 6, each lane's position (18.3)
; ITEM_MOVES (section 19): the move on the note and the move on the buzz,
; 5 bytes each: the address of its lane's first byte (2, 0 for none), the
; step it is on, frames per step, and the frames played on that step.
        ifdef   ITEM_LANES
C_MOVES     equ CHOFF + 48
        else
C_MOVES     equ CHOFF + 42
        endif
C_MN        equ C_MOVES
C_MB        equ C_MOVES + 5
; One past the last byte of a channel's state.
        ifdef   ITEM_MOVES
C_END       equ C_MB + 5
        else
        ifdef   ITEM_LANES
C_END       equ C_LPOS + 6
        else
C_END       equ C_SHIFT + 1
        endif
        endif

; The chip's values, in the first page. A game build's layout (G_PACKED,
; worked out by the exporter, 15.10.3) gives each value kept here its own
; place and leaves out the ones this build does not keep in the working
; memory; otherwise they are at these fixed offsets, 63 bytes.
        ifndef  G_PACKED
pattab      equ W_GLOB + #00      ; 2 each: the five tables as addresses
sndtab      equ W_GLOB + #02
orntab      equ W_GLOB + #04
notetab     equ W_GLOB + #06
volrows     equ W_GLOB + #08
        ifndef  SELFSTATE
speed       equ W_GLOB + #0A
        endif
rowcnt      equ W_GLOB + #0B
; W_GLOB + #0C is free: no value is kept there
        ifndef  SELFSTATE
position    equ W_GLOB + #0D
        endif
        ifndef  GAME
finished    equ W_GLOB + #0E
        endif
        ifndef  SELFSTATE
basenoise   equ W_GLOB + #0F
        endif
framenoise  equ W_GLOB + #10
envperiod   equ W_GLOB + #11      ; 2
envslideamt equ W_GLOB + #13      ; 2
envslidecnt equ W_GLOB + #15
        ifndef  SELFSTATE
envslidedly equ W_GLOB + #16
        endif
        ifndef  SELFSTATE
envslidestep equ W_GLOB + #17     ; 2
        endif
        ifndef  SELFSTATE
shape       equ W_GLOB + #19
        endif
        ifndef  SELFSTATE
envtotal    equ W_GLOB + #1A      ; 2
        endif
        ifndef  SELFSTATE
mixer       equ W_GLOB + #1C
        endif
        ifndef  SELFSTATE
fxstart     equ W_GLOB + #1D      ; 2: the first effect of the row, 0 = none
        endif
        ifndef  SELFSTATE
shdr        equ W_GLOB + #1F
        endif
        ifndef  SELFSTATE
sloop       equ W_GLOB + #20
        endif
        ifndef  SELFSTATE
oloop       equ W_GLOB + #21
        endif
        ifndef  SELFSTATE
b0          equ W_GLOB + #22
        endif
        ifndef  SELFSTATE
b1          equ W_GLOB + #23
        endif
        ifndef  SELFSTATE
lowest      equ W_GLOB + #24      ; 2: the note of the first note-table entry, 16 bits
        endif
        ifndef  SELFSTATE
lastnote    equ W_GLOB + #26      ; the number of the last note-table entry
        endif
        ifdef   VOLUME
fade_count  equ W_GLOB + #27      ; frames since Volume now last moved
        endif
        ifdef   NUMBERED
        ifndef  SELFSTATE
patterns3   equ W_GLOB + #28      ; 2: the pattern table of track numbers (15.9.1)
        endif
        endif
        endif
        ifdef   SONG_ADDR
; The song apart from the player (15.10.2): where it is, its positions, and
; a copy of its header, all set at Start from the song address.
        ifndef  G_PACKED
        ifndef  SELFSTATE
songbase    equ W_GLOB + #2A      ; 2
        endif
posbase     equ W_GLOB + #2C      ; 2
hdr         equ W_GLOB + #2E      ; up to 16
        ifdef   LAYOUTS
layoutnow   equ W_GLOB + #3E      ; the song's layout byte; bit 2: rows by rule
        endif
        endif
HDR         equ hdr
        else
HDR         equ song
        endif
; Player state held in its own code (SELFSTATE, compact-player-spec.md
; 15.6): each of these values is kept as the operand of one instruction
; that reads it, which saves a byte and a few T-states at each. Only values
; written before they are read after Start are held so (Start clears the
; working memory, not the code), each where its holder is assembled whenever
; it is used; a value with two possible holders has one, and the other
; reads it. The exporter uses this only where it makes the export smaller.
        ifdef   SELFSTATE
speed       equ play.own_speed + 1
position    equ start_pattern.own_position + 1
mixer       equ play_channel.own_mixer + 1
lowest      equ play_channel.own_lowest + 1      ; 2
lastnote    equ play_channel.own_lastnote + 1
sloop       equ play_channel.own_sloop + 1
b0          equ play_channel.own_b0 + 1
        ifndef  NO_NOISE
basenoise   equ play.own_basenoise + 1
        endif
        ifndef  NO_ENVSLIDE
envslidedly equ play.own_envslidedly + 1
envslidestep equ play.own_envslidestep + 1 ; 2
        endif
        ifndef  NO_ENV
shape       equ write_regs.own_shape + 1
        ifndef  NO_OFFSETS
envtotal    equ play.own_envtotal + 1    ; 2
        endif
        endif
        ifndef  NO_FX
fxstart     equ read_row.own_fxstart + 1     ; 2
        endif
        ifndef  NO_LINE2
shdr        equ play_channel.own_shdr + 1
        endif
        ifndef  NO_ORN
oloop       equ play_channel.own_oloop + 1
        endif
        ifndef  NO_VOLSLIDE
b1          equ play_channel.own_b1_v + 1
        else
        ifndef  NO_OFFSETS
b1          equ play_channel.own_b1_o + 1
        define  HOLD_B1_O
        else
        ifndef  G_PACKED
b1          equ W_GLOB + #23        ; written, never read
        endif
        endif
        endif
        ifdef   NUMBERED
patterns3   equ start_pattern.own_patterns3 + 1   ; 2
        endif
        ifdef   SONG_ADDR
        ifdef   NUMBERED
songbase    equ start_pattern.own_songbase_n + 1  ; 2
        else
songbase    equ start_pattern.own_songbase_o + 1  ; 2
        define  HOLD_SONGBASE_O
        endif
        endif
        endif
        ifdef   EFFECTS
        ifndef  G_PACKED
; Sound effects (section 16): what Start reads from the song, and the
; effect playing. The frame count: the frame Play plays next is eff_base
; plus (eff_init - eff_tick) in 8 bits; Play counts eff_tick down and adds
; eff_init (0 counts 256) to eff_base when it reaches 0.
eff_bank    equ W_GLOB + #3F      ; 2: the effect bank, 0 = none
eff_flags   equ W_GLOB + #41      ; the song's layout byte
eff_lists   equ W_GLOB + #42      ; 2: the channel lists
eff_frames  equ W_GLOB + #44      ; 2: the frames they cover
eff_loop    equ W_GLOB + #46      ; 2: the loop frame
eff_tick    equ W_GLOB + #48
eff_init    equ W_GLOB + #49
eff_base    equ W_GLOB + #4A      ; 2
eff_ptr     equ W_GLOB + #4C      ; 2: the effect's next frame item
eff_left    equ W_GLOB + #4E      ; its frames still to play
eff_tone    equ W_GLOB + #4F      ; 2: its tone period
eff_hiss    equ W_GLOB + #51      ; its hiss period
eff_save    equ W_GLOB + #52      ; 3: the music's tone period and R6, put back
eff_regt    equ W_GLOB + #55      ; the low byte of the channel's tone period in regs
eff_both    equ W_GLOB + #56      ; the channel's two mixer bits
        endif
        endif
        ifdef   ITEM_SPEEDPAT
        ifndef  G_PACKED
; The speed pattern (section 17): 0 = none, else its count; the speeds
; left before it goes round; the speed of the next row; its first speed.
spat_n      equ W_GLOB + #57
spat_left   equ W_GLOB + #58
spat_next   equ W_GLOB + #59      ; 2
spat_base   equ W_GLOB + #5B      ; 2
        endif
        endif
        ifdef   ITEM_LANES
        ifndef  G_PACKED
; Lane sounds (section 18): the lanes present and the lane's first byte;
; the line the lanes make this frame (volume and slide, the switches,
; side by side), the keep marks of pitch, noise and buzz, the noise and
; buzz offsets, the shape (#FF none), the tone offset; the offset the line
; moves the noise or buzz period by (0 for a table sound); the shape last
; written, which a restart writes again.
lmask       equ W_GLOB + #5D
lhdr        equ W_GLOB + #5E
lvol        equ W_GLOB + #5F
lsw         equ W_GLOB + #60
lpkeep      equ W_GLOB + #61
lnkeep      equ W_GLOB + #62
lbkeep      equ W_GLOB + #63
lnoise      equ W_GLOB + #64
lbuzz       equ W_GLOB + #65
lshape      equ W_GLOB + #66
lpitch      equ W_GLOB + #67      ; 2
lanoff      equ W_GLOB + #69
lastshape   equ W_GLOB + #6A
        endif
        endif
        ifdef   NOISEORD
        ifndef  G_PACKED
; The noise order (section 20): the highest rank of a channel that set the
; noise this frame (at Start, a marked song's layout byte, kept until the
; first frame), then each channel's rank in the song's order, A, B, C.
noiserank   equ W_GLOB + #6B
nranks      equ W_GLOB + #6C      ; 3
        endif
        endif
        ifdef   ITEM_LATEEV
        ifdef   GAME
        ifndef  G_PACKED
; An event marker later in its row (section 14.1.3): the frames still to
; wait (0: none waits), then the value it hands on, in the next byte (the
; countdown reads it with INC L: the two never lie across a page).
evwait      equ W_GLOB + #6F
evvalue     equ W_GLOB + #70
        endif
        endif
        endif
regs        equ W_REGS      ; R0 to R12, written to the chip every frame
sounds      equ W_SNDS          ; 2 each: the address of each sound (up to 32)
ornaments   equ W_ORNS          ; 2 each: the address of each ornament (up to 15)
rows        equ W_ROWT          ; 2 each: the address of each volume row (16)

; How much working memory this build uses (15.6, a smaller working memory):
; the first two pages whole, and of the third only up to the last thing it
; holds. The rest of the third page is free for the program.
        ifdef   VOLRULE
        ifdef   ITEM_MOVES
PAGE3_TOP    equ #100            ; rows worked out at Start, up to #FF
        else
PAGE3_TOP    equ #F0             ; rows worked out at Start, up to #EF
        endif
        else
        ifndef  NO_CHVOL
PAGE3_TOP    equ #C0             ; the volume rows' addresses, up to #BF
        else
        ifndef  NO_ORN
PAGE3_TOP    equ #9E             ; the ornaments' addresses, up to #9D
        else
PAGE3_TOP    equ C_END           ; the third channel's state
        endif
        endif
        endif
        ifdef   W_END
work_size   equ W_END - WORK    ; a layout worked out by the exporter
        else
work_size   equ 512 + PAGE3_TOP
        endif

; Scratch bytes lent to the game (15.9.4): these hold nothing from one Play
; call to the next (each is set in Play before it is read), so a program
; may use them between calls, never from an interrupt that can land in Play.
; With SELFSTATE, these values are held in the code, and the bytes hold
; nothing at all.
; In a game build's own layout (G_PACKED) with SELFSTATE they are not in
; the working memory at all, which is smaller by them instead.
        ifndef  G_PACKED
scratch      equ W_GLOB + #1A     ; envtotal, mixer, fxstart, shdr, sloop, oloop, b0, b1
scratch_size equ 10
        else
        ifndef  SELFSTATE
scratch      equ envtotal         ; envtotal to b1, one run (the exporter's layout)
scratch_size equ 10
        endif
        endif

; The resets of a new note and of a note off (H = the channel's page).
        macro   CLEAR_NOTE
        xor     a
        ld      l,C_SPOS
        ld      (hl),a
        inc     l                       ; C_OPOS
        ld      (hl),a
        ld      l,C_VOLOFF
        dup     8                       ; C_VOLOFF to C_SLIDECNT
        ld      (hl),a
        inc     l
        edup
        ld      (hl),a
        ifndef  NO_ONOFF
        ld      l,C_ONOFFCNT
        ld      (hl),a
        endif
        ifdef   ITEM_LANES
        ld      l,C_LPOS
        dup     6
        ld      (hl),a
        inc     l
        edup
        endif
        endm

        org     ORIGIN

        ifdef   GAME
game_start:
        jp      start
game_play:
        jp      play
game_stop:
        jp      stop
finished:
        db      0
event:
        db      0
event_count:
        db      0
volume_target:
        db      15
fade_speed:
        db      0
volume_now:
        db      15
        ifdef   SONG_ADDR
song_address:                           ; start + 15: where the song is (15.10.2)
        dw      song
        ifdef   SONG_SET
song_number:                            ; start + 17: which song of the set (15.9.3)
        db      0
        else
        ifdef   EFFECTS
        db      0                       ; start + 17: spare, so the effect bytes do not move (16.2)
        endif
        endif
        endif
        ifdef   EFFECTS
game_effect:                            ; start + 18: Effect (16.2)
        jp      effect_call
effect_now:                             ; start + 21: the effect playing, 0 = none
        db      0
effect_channel:                         ; start + 22: its channel, 0 A, 1 B, 2 C
        db      0
        endif
        else

; ---------------------------------------------------------------- program

program:
        call    start
        ; a key still held from LOAD "" (instant loading) does not count:
        ; first no key, then a press (stream-player-spec.md section 8)
.held:
        call    .frame
        jr      nz,.held
.free:
        call    .frame
        jr      z,.free
        jr      .leave
        ; one frame: Play, then Z if none of the end keys is held (EXP-015:
        ; ENTER, SPACE, or BREAK, which is CAPS SHIFT and SPACE); at the end
        ; of a song that does not loop the chip goes silent and the picture
        ; stays up, the same two waits going on until a key ends it
.frame:
        ei
        halt
        call    play
        ld      a,(finished)
        or      a
        jr      nz,.done
        ifdef   BAR
        call    BAR                     ; the song bar (bar.asm), while the song plays
        endif
.keys:
        ld      a,#3F                   ; the SPACE and ENTER half-rows only
        in      a,(#FE)
        cpl
        and     1                       ; bit 0: SPACE or ENTER
        ret
.done:
        call    stop                    ; the song over: silent, no bar
        jr      .keys
.leave:
        call    stop
        ; the song silent, back to BASIC only once ENTER and SPACE are both
        ; let go, so BASIC never sees BREAK still held and every end key
        ; gives the same return (EXP-015)
.let:
        halt
        call    .keys
        jr      nz,.let
        ret
        endif

; ---------------------------------------------------------------- Start

start:
        ifdef   GAME
        ; a game may call Start while its interrupt calls Play: interrupts
        ; off until the start is made, and back on at the end only if they
        ; were on (game-export.md section 3). LD A,I gives IFF2 in P/V; an
        ; interrupt taken during it reads as off on some Z80s, so off is
        ; read twice
        ld      a,i
        jp      pe,.ints
        ld      a,i
.ints:
        di
        push    af
        endif
        ld      hl,WORK                 ; all working memory to 0
        ld      de,WORK+1
        ld      bc,work_size-1
        ld      (hl),0
        ldir
        ifdef   SONG_ADDR
        ld      hl,(song_address)       ; the song, wherever it is: its base,
        ld      (songbase),hl           ; a copy of its header, and its positions
        ifdef   SONG_SET
        ; a song set (15.9.3): the count, then each song's header offset;
        ; every other offset counts from the set's first byte
        ld      a,(song_number)
        add     a,a
        inc     a
        ld      e,a
        ld      d,0
        add     hl,de
        ld      e,(hl)
        inc     hl
        ld      d,(hl)
        ld      hl,(songbase)
        add     hl,de
        endif
        ld      de,hdr
        ld      bc,H_HEADER
        ldir
        ifdef   LAYOUTS
        ; the layout the song is marked with (15.11): plain, unless the note
        ; count's high bit is set; then the layout byte follows it. The copy
        ; is laid out as the plain header, or as the header without offsets
        ; with a track count, and the positions are found after the song's
        ; own header
        dec     hl                      ; after a plain header (15 bytes)
        ld      a,(hdr+H_NOTES)
        bit     7,a
        jr      z,.marked
        and     #7F
        ld      (hdr+H_NOTES),a
        inc     hl                      ; and the layout byte
        ld      a,(hdr+5)
        ifdef   NOISEORD
        ld      (noiserank),a           ; bit 2: a noise order (section 20)
        and     #FB
        endif
        ld      (layoutnow),a
        push    hl
        ld      hl,hdr+6                ; the rest of the copy down one
        ld      de,hdr+5
        ld      bc,10
        ldir
        pop     hl
        bit     1,a
        jr      z,.marked
        ld      de,-6                   ; the header without offsets: 10 bytes
        add     hl,de
        rrca
        jr      nc,.no_tracks
        inc     hl                      ; 11 with the track count
        jr      .marked
.no_tracks:
        push    hl
        ld      hl,hdr+8                ; a track count of 0 in the copy
        ld      de,hdr+9
        ld      bc,3
        lddr
        xor     a
        ld      (hdr+H_TRACKS),a
        pop     hl
.marked:
        ifdef   VOLRULE
        ; rows by rule: no volume rows offset, or no volume rows counted
        ex      de,hl
        ld      a,(layoutnow)
        bit     1,a
        ld      hl,(hdr+13)
        jr      z,.ruled
        ld      a,(hdr+H_ROWS)
        ld      l,a
        ld      h,0
.ruled:
        ld      a,h
        or      l
        jr      nz,.not_ruled
        ld      hl,layoutnow
        set     2,(hl)
.not_ruled:
        ex      de,hl
        endif
        endif
        ifdef   EFFECTS
        ; the effect bank and the channel lists, where the layout byte
        ; says the song has them (16.3, 16.4): their offsets after the
        ; header, counted from the song's (or the set's) first byte
        ifdef   LAYOUTS
        ld      a,(layoutnow)
        else
        ld      a,(hdr+5)
        endif
        ld      (eff_flags),a
        bit     3,a
        jr      z,.effects_read
        call    .offset
        ld      (eff_bank),de
        ld      a,(eff_flags)
        bit     4,a
        jr      z,.effects_read
        call    .offset
        ld      (eff_lists),de
        ld      de,eff_frames           ; the frames they cover and the loop frame
        ld      bc,4
        ldir
.effects_read:
        endif
        ifdef   NOISEORD
        ; the noise order, where the layout byte says the song names one
        ; (section 20): its byte, just before the positions
        ifdef   LAYOUTS
        ld      a,(noiserank)
        else
        ld      a,(hdr+5)
        endif
        bit     2,a
        jr      z,.no_order
        ld      a,(hl)
        inc     hl
        call    .ranks
.no_order:
        endif
        ld      (posbase),hl
        endif
        ifdef   GAME
        xor     a
        ifdef   EFFECTS
        ld      (finished),a
        endif
        ifdef   EVENTS
        ld      (event),a
        ld      (event_count),a
        endif
        ifdef   VOLUME
        ld      (fade_speed),a          ; fade_count is in the working memory, now 0
        ld      a,15
        ld      (volume_target),a
        ld      (volume_now),a
        endif
        endif
        ifdef   COUNTS
        ifdef   LAYOUTS
        ld      a,(layoutnow)
        bit     1,a
        jp      z,.offsets
        endif
        ; the header without offsets: the tables follow one another in a
        ; fixed order, so each starts where the one before ends
        ifdef   SONG_ADDR
        ld      hl,(posbase)
        else
        ld      hl,song+H_HEADER
        endif
        ld      a,(HDR+H_COUNT)
        ld      b,1
        call    .add_times
        ifdef   NUMBERED
        ifdef   LAYOUTS
        ld      a,(layoutnow)
        rrca
        jr      nc,.counted
        endif
        ld      (patterns3),hl
        ld      a,(HDR+H_PATTERNS)
        ld      b,3
        call    .add_times
        ld      (pattab),hl             ; the track table
        ld      a,(HDR+H_TRACKS)
        ld      b,2
        ifdef   LAYOUTS
        jr      .counted_tracks
.counted:
        ld      (pattab),hl
        ld      a,(HDR+H_PATTERNS)
        ld      b,6
.counted_tracks:
        endif
        else
        ld      (pattab),hl
        ld      a,(HDR+H_PATTERNS)
        ld      b,6
        endif
        call    .add_times
        ld      (sndtab),hl
        ld      a,(HDR+H_SOUNDS)
        ld      b,2
        call    .add_times
        ld      (orntab),hl
        ld      a,(HDR+H_ORNS)
        ld      b,2
        call    .add_times
        ld      (notetab),hl
        ld      a,(HDR+H_NOTES)
        ifdef   MARKED
        and     #7F
        endif
        ld      b,2
        call    .add_times
        ld      (volrows),hl
        ifdef   LAYOUTS
        jr      .tabled
        endif
        endif
        ifdef   OFFSETS_HDR
.offsets:
        ifdef   NUMBERED
        ifdef   LAYOUTS
        ld      a,(layoutnow)
        rrca
        jr      nc,.by_offsets
        endif
        ; tracks numbered: the pattern table follows the positions, and the
        ; header's first offset is the track table's
        ifdef   SONG_ADDR
        ld      hl,(posbase)
        else
        ld      hl,song+H_HEADER
        endif
        ld      a,(HDR+H_COUNT)
        ld      b,1
        call    .add_times
        ld      (patterns3),hl
.by_offsets:
        endif
        ld      hl,HDR+H_PATTAB        ; the five table offsets, made into addresses
        ld      de,pattab
        ld      b,5
.tables:
        ld      a,(hl)
        inc     hl
        push    hl
        ld      h,(hl)
        ld      l,a
        push    de
        ifdef   SONG_ADDR
        ld      de,(songbase)
        else
        ld      de,song
        endif
        add     hl,de
        pop     de
        ex      de,hl
        ld      (hl),e
        inc     hl
        ld      (hl),d
        inc     hl
        ex      de,hl
        pop     hl
        inc     hl
        djnz    .tables
        endif
.tabled:
        ; the sound and ornament tables as addresses, and the address of
        ; each volume row, so a row's settings need no adding up (the first
        ; 32 sounds and 15 ornaments: higher ones are found as they are used)
        ld      hl,(sndtab)
        ifdef   ITEM_SOUNDN
        ld      bc,64
        push    hl
        add     hl,bc
        ld      b,h
        ld      c,l
        pop     hl
        else
        ld      bc,(orntab)
        endif
        ld      de,sounds
        call    .addresses
        ifndef  NO_ORN
        ld      hl,(orntab)
        ifdef   ITEM_ORNN
        ld      bc,30
        push    hl
        add     hl,bc
        ld      b,h
        ld      c,l
        pop     hl
        else
        ld      bc,(notetab)
        endif
        ld      de,ornaments
        call    .addresses
        endif
        ifdef   VOLRULE
        ifdef   LAYOUTS
        ld      a,(layoutnow)
        bit     2,a
        jr      z,.stored
        endif
        ; volume rows worked out (15.4): row l, entry v is (v x l + 7) div
        ; 15, written one after another in up to four runs (W_RUN0 to
        ; W_RUN3, the runs after the first starting at rows ROWS_K1 to
        ; ROWS_K3), in places nothing else uses
        ld      de,rows
        ld      c,0
        ld      hl,W_RUN0
.vrow:
        ld      a,c
        cp      ROWS_K1
        jr      nz,.run2
        ld      hl,W_RUN1
.run2:
        cp      ROWS_K2
        jr      nz,.run3
        ld      hl,W_RUN2
.run3:
        cp      ROWS_K3
        jr      nz,.run4
        ld      hl,W_RUN3
.run4:
        ex      de,hl
        ld      (hl),e
        inc     l
        ld      (hl),d
        inc     l
        ex      de,hl
        push    de
        ld      de,7*256                ; D: what is left over, E: the value
        ld      b,16
.vval:
        ld      (hl),e
        inc     hl                      ; a row may cross a page
        ld      a,d
        add     a,c
        cp      15
        jr      c,.vrem
        sub     15
        inc     e
.vrem:
        ld      d,a
        djnz    .vval
        pop     de
        inc     c
        ld      a,c
        cp      16
        jr      nz,.vrow
        ifdef   LAYOUTS
        jr      .rows_made
        endif
        endif
        ifdef   STORED_ROWS
.stored:
        ifndef  NO_CHVOL
        ld      hl,(volrows)
        ld      de,rows
        ld      b,16
.rows:
        ex      de,hl
        ld      (hl),e
        inc     l
        ld      (hl),d
        inc     l
        ex      de,hl
        ld      a,l
        add     a,16
        ld      l,a
        jr      nc,.next_row
        inc     h
.next_row:
        djnz    .rows
        endif
        endif
.rows_made:
        ld      a,(HDR+H_LOWEST)       ; the lowest note, as 16 bits
        ld      l,a
        rla
        sbc     a,a
        ld      h,a
        ld      (lowest),hl
        ld      a,(HDR+H_NOTES)
        ifdef   MARKED
        and     #7F
        endif
        dec     a
        ld      (lastnote),a
        ifdef   ITEM_SPEEDPAT
        xor     a
        ld      (spat_n),a              ; no speed pattern
        endif
        ld      a,(HDR+H_SPEED)
        ld      (speed),a
        ld      a,1
        ld      (rowcnt),a
        ld      a,NO_WRITE
        ifndef  NO_ENV
        ld      (shape),a
        endif
        ld      (position),a
        ld      bc,CH_A*256+0
        call    .channel
        ld      bc,CH_B*256+1
        call    .channel
        ld      bc,CH_C*256+2
        call    .channel
        call    start_pattern
        ld      a,#3F                   ; the chip silent
        ld      (regs+7),a
        call    write_regs
        ifdef   GAME
        call    stop
        xor     a                       ; Stop's end of the music undone,
        ld      (finished),a
        ifdef   EFFECTS
        ld      (effect_now),a          ; and no effect (16.2)
        endif
        pop     af
        ret     po                      ; interrupts were off
        ei
        ret
        else
        jp      stop
        endif
        ifdef   NUMBERED
        define  ADD_TIMES
        endif
        ifdef   COUNTS
        ifndef  ADD_TIMES
        define  ADD_TIMES
        endif
        endif
        ifdef   ADD_TIMES
; HL plus A times B (B at least 1); keeps A.
.add_times:
        ld      e,a
        ld      d,0
.times:
        add     hl,de
        djnz    .times
        ret
        endif
        ifdef   EFFECTS
; DE = the song's base plus the two bytes at HL; HL past them.
.offset:
        ld      e,(hl)
        inc     hl
        ld      d,(hl)
        inc     hl
        push    hl
        ld      hl,(songbase)
        add     hl,de
        ex      de,hl
        pop     hl
        ret
        endif
; The entries of the table from HL up to BC, as addresses, to DE.
.addresses:
        or      a
        push    hl
        sbc     hl,bc
        pop     hl
        ret     z
        ld      a,(hl)
        inc     hl
        push    hl
        ld      h,(hl)
        ld      l,a
        push    bc
        ifdef   SONG_ADDR
        ld      bc,(songbase)
        else
        ld      bc,song
        endif
        add     hl,bc
        pop     bc
        ex      de,hl
        ld      (hl),e
        inc     l
        ld      (hl),d
        inc     l
        ex      de,hl
        pop     hl
        inc     hl
        jr      .addresses
; A channel's starting state (B = its page, C = its number): silent, the
; first sound, no ornament, volume row 0, the starting note.
.channel:
        ld      h,b
        ld      l,C_CHAN
        ld      (hl),c
        ld      a,c
        add     a,a
        add     a,regs & #FF
        ld      l,C_REGT
        ld      (hl),a
        ld      a,c
        add     a,(regs & #FF) + 8
        ld      l,C_REGV
        ld      (hl),a
        ld      a,1
        inc     c
.bit:
        dec     c
        jr      z,.got
        add     a,a
        jr      .bit
.got:
        ld      l,C_TBIT
        ld      (hl),a
        ld      l,C_NOTE
        ld      (hl),START_NOTE
        ifndef  NO_GLIDE
        ld      l,C_PREVNOTE
        ld      (hl),START_NOTE
        endif
        ld      de,(sounds)
        ld      l,C_SOUND
        ld      (hl),e
        inc     l
        ld      (hl),d
        ifndef  NO_ORN
        inc     l
        ifdef   GAME
        ld      de,orn_none             ; C_ORN follows C_SOUND
        ld      (hl),e
        inc     l
        ld      (hl),d
        else
        ld      (hl),orn_none & #FF     ; C_ORN follows C_SOUND
        inc     l
        ld      (hl),orn_none >> 8
        endif
        endif
        ifdef   VOLRULE
        ifdef   LAYOUTS
        ld      a,(layoutnow)
        bit     2,a
        ld      de,(volrows)
        jr      z,.row_set
        endif
        ld      de,(rows+30)            ; rows by rule: the row for channel volume 15
.row_set:
        else
        ld      de,(volrows)
        endif
        ld      l,C_VOLROW
        ld      (hl),e
        inc     l
        ld      (hl),d
        ret
        ifdef   NOISEORD
; The noise order A (0 to 5) as each channel's rank in it, 0 to 2, to
; nranks; keeps HL. The table holds the three ranks, two bits each, A's
; lowest. Without an order every rank is 0, which plays A, B, C.
.ranks:
        push    hl
        ld      e,a
        ld      d,0
        ld      hl,.rank_table
        add     hl,de
        ld      a,(hl)
        ld      hl,nranks
        ld      b,3
.rank:
        ld      c,a
        and     3
        ld      (hl),a
        inc     hl
        ld      a,c
        rrca
        rrca
        djnz    .rank
        pop     hl
        ret
.rank_table:
        db      #24, #18, #21, #12, #09, #06
        endif

; ---------------------------------------------------------------- Stop

stop:
        ifdef   GAME
        ; a game may call Stop while its interrupt calls Play: interrupts
        ; off while the chip is written, back on only if they were on, read
        ; twice as in Start
        ld      a,i
        jp      pe,.ints
        ld      a,i
.ints:
        di
        push    af
        ifdef   EFFECTS
        ; the music ends here until Start, an effect playing plays on, and
        ; the buffer is left as silence for Play's effects alone (D0k, 20 December 2026)
        ld      hl,regs+7
        ld      (hl),#3F
        xor     a
        inc     l
        ld      (hl),a
        inc     l
        ld      (hl),a
        inc     l
        ld      (hl),a
        inc     a
        else
        ; the music ends here until Start, as with effects (D0k, 20 December 2026)
        ld      a,1
        endif
        ld      (finished),a
        endif
        ld      bc,#FFFD
        ld      a,7
        out     (c),a
        ld      b,AY_DAT
        ld      a,#3F
        out     (c),a
        ld      d,8
.reg:
        ld      b,AY_SEL
        out     (c),d
        ld      b,AY_DAT
        xor     a
        out     (c),a
        inc     d
        ld      a,d
        cp      11
        jr      nz,.reg
        ifdef   GAME
        pop     af
        ret     po                      ; interrupts were off
        ei
        endif
        ret

; ---------------------------------------------------------------- Play

play:
        ifdef   VOLUME
        call    fade
        endif
        ld      a,(finished)
        or      a
        ifdef   EFFECTS
        jp      nz,eff_alone
        else
        ret     nz
        endif
        xor     a
        ld      (mixer),a
        ifdef   NOISEORD
        ld      (noiserank),a           ; no channel has set the noise yet
        endif
        ifndef  NO_ENV
        ifndef  NO_OFFSETS
        ld      (envtotal),a
        ld      (envtotal+1),a
        endif
        endif
        ifdef   ITEM_LATEEV
        ifdef   GAME
        ; a marker later in its row (14.1.3 point 2): the wait counted down
        ; before the rows are read; at 0 it is handed on in this Play call
        ld      hl,evwait
        ld      a,(hl)
        or      a
        jr      z,.no_wait
        dec     (hl)
        call    z,ev_fire
.no_wait:
        endif
        endif
        ld      hl,rowcnt
        dec     (hl)
        jr      nz,.no_row
        ld      b,CH_A
        call    read_row
        jp      c,.ended
        call    play_channel
        ld      b,CH_B
        call    read_row
        call    play_channel
        ld      b,CH_C
        call    read_row
        call    play_channel
        ifdef   SELFSTATE
.own_speed:ld      a,0
        else
        ld      a,(speed)
        endif
        ld      (rowcnt),a
        ifdef   ITEM_LATEEV
        ifdef   GAME
        ; a row shorter than its marker's frame: the marker fires on the
        ; row's last frame (14.1.10 point 2), on this one for a row of one
        ld      hl,evwait
        dec     a
        cp      (hl)
        jr      nc,.ev_in_row
        ld      (hl),a
        or      a
        call    z,ev_fire
.ev_in_row:
        endif
        endif
        ifdef   ITEM_SPEEDPAT
        ld      a,(spat_n)              ; a speed pattern: the next row's
        or      a                       ; speed is its next entry, round
        jr      z,.mix                  ; again after the last (17.1)
        ld      hl,(spat_next)
        ld      a,(hl)
        ld      (speed),a
        inc     hl
        ld      a,(spat_left)
        dec     a
        jr      nz,.spat_keep
        ld      hl,(spat_base)
        ld      a,(spat_n)
.spat_keep:
        ld      (spat_left),a
        ld      (spat_next),hl
        endif
        jr      .mix
.no_row:
        ld      b,CH_A
        call    play_channel
        ld      b,CH_B
        call    play_channel
        ld      b,CH_C
        call    play_channel
.mix:
        ifdef   ITEM_MOVES
        call    moves                   ; DE = the buzz move's step (19.3)
        endif
        ifndef  NO_ENV
        ld      hl,(envperiod)          ; envelope period
        ifdef   ITEM_MOVES
        add     hl,de
        endif
        ifndef  NO_OFFSETS
        ifdef   SELFSTATE
.own_envtotal:ld      de,0
        else
        ld      de,(envtotal)
        endif
        add     hl,de
        endif
        ifndef  NO_ENVSLIDE
        ld      de,(envslideamt)
        add     hl,de
        endif
        ld      (regs+11),hl
        endif
        ifndef  NO_NOISE
        ifdef   SELFSTATE
.own_basenoise:ld      a,0           ; noise period
        else
        ld      a,(basenoise)           ; noise period
        endif
        ifndef  NO_OFFSETS
        ld      hl,framenoise
        add     a,(hl)
        endif
        and     #1F
        ld      (regs+6),a
        endif
        ld      a,(mixer)
        ld      (regs+7),a
        ifndef  NO_ENVSLIDE
        ld      hl,envslidecnt          ; envelope slide
        ld      a,(hl)
        or      a
        jr      z,.write
        dec     (hl)
        jr      nz,.write
        ifdef   SELFSTATE
.own_envslidedly:ld      a,0
        else
        ld      a,(envslidedly)
        endif
        ld      (hl),a
        ld      hl,(envslideamt)
        ifdef   SELFSTATE
.own_envslidestep:ld      de,0
        else
        ld      de,(envslidestep)
        endif
        add     hl,de
        ld      (envslideamt),hl
        endif
.write:
        ifdef   VOLUME
        call    lower_volumes
        endif
        ifdef   EFFECTS
        ; the frame count (16.4); at 0, or on every frame of an effect,
        ; eff_frame does the rest
        ld      hl,eff_tick
        dec     (hl)
        jp      z,eff_frame
        endif
.regs_out:
        call    write_regs
.written:
        ifndef  NO_ENV
        ifdef   ITEM_LANES
        ld      a,(shape)               ; the shape written, for a restart (18.3)
        cp      NO_WRITE
        jr      z,.not_shaped
        ld      (lastshape),a
.not_shaped:
        endif
        ld      a,NO_WRITE
        ld      (shape),a
        endif
        ret
.ended:
        ld      a,1
        ld      (finished),a
        jp      stop

; R0 to R12 from regs, then R13 if a shape is to be written.
write_regs:
        ld      hl,regs
        ld      bc,#FFFD
        ld      d,0
        ifdef   LOOPREGS
        ; the register writes in a loop (15.6): smaller, a little slower
        ld      e,13
.reg:
        out     (c),d
        ld      b,AY_DAT+1              ; OUTI takes 1 from B first: #BFFD
        outi
        ld      b,AY_SEL
        inc     d
        dec     e
        jr      nz,.reg
        else
        dup     13
        out     (c),d
        ld      b,AY_DAT+1              ; OUTI takes 1 from B first: #BFFD
        outi
        ld      b,AY_SEL
        inc     d
        edup
        endif
        ifndef  NO_ENV
        ifdef   SELFSTATE
.own_shape:ld      a,0
        else
        ld      a,(shape)
        endif
        cp      NO_WRITE
        ret     z
        out     (c),d
        ld      b,AY_DAT
        out     (c),a
        endif
        ret

        ifdef   VOLUME
; R8 to R10 in regs lowered by (15 - Volume now), with 0 as the floor; one
; on the envelope kept as it is, or 0 when Volume now is 0.
lower_volumes:
        ld      hl,regs+8
        ld      b,3
.channel:
        ld      a,(hl)
        ld      c,a
        bit     4,a
        jr      nz,.envelope
        ld      a,(volume_now)
        add     a,c
        sub     15
        jr      nc,.put
        xor     a
        jr      .put
.envelope:
        ld      a,(volume_now)
        or      a
        ld      a,c
        jr      nz,.put
        xor     a
.put:
        ld      (hl),a
        inc     l
        djnz    .channel
        ret

; Volume now one step towards Volume target every Fade speed frames,
; counted by fade_count, or straight to it when Fade speed is 0. A target
; above 15 is taken as 15.
fade:
        ld      hl,volume_now
        ld      a,(volume_target)
        cp      16
        jr      c,.target
        ld      a,15
.target:
        cp      (hl)
        jr      nz,.move
        xor     a                       ; there: the count starts again
        ld      (fade_count),a
        ret
.move:
        ld      b,a
        ld      a,(fade_speed)
        or      a
        jr      z,.jump
        ld      c,a
        ld      a,(fade_count)
        inc     a
        ld      (fade_count),a
        cp      c
        ret     c
        xor     a
        ld      (fade_count),a
        ld      a,b
        cp      (hl)
        jr      c,.down
        inc     (hl)
        ret
.down:
        dec     (hl)
        ret
.jump:
        ld      (hl),b
        ret
        endif

        ifdef   EFFECTS
; ---------------------------------------------------------------- Effect

; Effect (start + 18, section 16.2): plays effect A of the bank on the
; channel the song's lists give for the frame Play plays next, or on the
; song's one effect channel; A = 0, a number the bank does not hold or a
; song with no bank: no effect. After the song has ended or Stop, effects
; still play (D0k, 20 December 2026). The one playing stops
; at once either way (16.5 point 6). Interrupts off while the effect is
; set up, back on only if they were on, read twice as in Start.
effect_call:
        ld      c,a
        ld      a,i
        jp      pe,.ints
        ld      a,i
.ints:
        di
        push    af
        xor     a
        ld      (effect_now),a
        or      c
        jr      z,.done
        ld      hl,(eff_bank)
        ld      a,h
        or      l
        jr      z,.done
        ld      a,(hl)                  ; the number of effects
        cp      c
        jr      c,.done
        ld      b,0
        add     hl,bc
        add     hl,bc
        dec     hl                      ; its offset, at bank + 2 x number - 1
        ld      e,(hl)
        inc     hl
        ld      d,(hl)
        ld      hl,(eff_bank)
        add     hl,de
        ld      a,(hl)                  ; its length in frames
        ld      (eff_left),a
        inc     hl
        ld      (eff_ptr),hl
        ld      a,c
        ld      (effect_now),a
        xor     a                       ; no period given yet
        ld      h,a
        ld      l,a
        ld      (eff_tone),hl
        ld      (eff_hiss),a
        ; the frame Play plays next: the count starts again there, so that
        ; Play reaches eff_frame on it
        ld      a,(eff_init)
        ld      hl,eff_tick
        sub     (hl)
        ld      e,a
        ld      d,0
        ld      hl,(eff_base)
        add     hl,de
        ld      (eff_base),hl
        ld      a,1
        ld      (eff_tick),a
        ld      (eff_init),a
        call    eff_channel
        ld      (effect_channel),a
        ; the channel's place in the buffer and its mixer bits, once
        ld      b,a
        add     a,a
        add     a,regs & #FF
        ld      (eff_regt),a
        ld      a,9
        inc     b
.bits:
        dec     b
        jr      z,.bits_set
        add     a,a
        jr      .bits
.bits_set:
        ld      (eff_both),a
.done:
        pop     af
        ret     po                      ; interrupts were off
        ei
        ret

; A = the channel for frame HL (16.4): from the lists, or the song's one
; effect channel (the layout byte's bits 6 and 7).
eff_channel:
        ld      a,(eff_flags)
        ifdef   EFF_LISTS
        bit     4,a
        jr      nz,.lists
        endif
        rlca
        rlca
        and     3
        ret
        ifdef   EFF_LISTS
.lists:
        ; a frame past the lists' end (a loop that never plays the same
        ; twice) takes the loop frame's entry
        ex      de,hl
        ld      hl,(eff_frames)
        scf
        sbc     hl,de
        jr      nc,.in
        ld      de,(eff_loop)
.in:
        ld      hl,(eff_lists)
        ifdef   EFF_BITS
        ifdef   EFF_RUNS
        bit     5,a
        jr      z,.run
        endif
        ; two bits a frame, four frames a byte, the first in the lowest bits
        ld      a,e
        and     3
        ld      b,a
        srl     d
        rr      e
        srl     d
        rr      e
        add     hl,de
        ld      a,(hl)
        inc     b
.pair:
        dec     b
        jr      z,.top
        rrca
        rrca
        jr      .pair
        endif
        ifdef   EFF_RUNS
.run:
        ; runs: the channel in the top two bits, the length less one in
        ; the other fourteen
        ld      a,(hl)
        and     #3F
        ld      b,a
        inc     hl
        ld      c,(hl)
        inc     hl
        inc     bc
        ex      de,hl
        or      a
        sbc     hl,bc
        ex      de,hl
        jr      nc,.run
        dec     hl
        dec     hl
        ld      a,(hl)
        rlca
        rlca
        endif
.top:
        and     3
        ret
        endif

; Play's frame count reached 0 (Play jumps here, after the music's values
; for the frame are made and lowered by the music volume, before any is
; written): the count added up, then, while an effect plays, its frame
; put over its channel (16.5), the registers written and the music's
; own values put back in the buffer.
eff_frame:
        ld      a,(eff_init)
        ld      e,a
        ld      d,0
        or      a
        jr      nz,.count
        inc     d                       ; 0 counts 256
.count:
        ld      hl,(eff_base)
        add     hl,de
        ld      (eff_base),hl
        ld      a,(effect_now)
        or      a
        jr      nz,.playing
        ld      (eff_tick),a            ; A = 0: the next 256 frames
        ld      (eff_init),a
        jp      play.regs_out
.playing:
        ld      hl,(eff_ptr)
        ld      c,(hl)                  ; the frame item
        inc     hl
        bit     6,c
        jr      z,.tone_kept
        ld      e,(hl)
        inc     hl
        ld      d,(hl)
        inc     hl
        ld      (eff_tone),de
.tone_kept:
        bit     7,c
        jr      z,.hiss_kept
        ld      a,(hl)
        inc     hl
        ld      (eff_hiss),a
.hiss_kept:
        ld      (eff_ptr),hl
        ; 1. the tone period, the music's kept
        ld      a,(eff_regt)
        ld      l,a
        ld      h,regs >> 8
        ld      de,(eff_tone)
        ld      a,(hl)
        ld      (hl),e
        ld      e,a
        inc     l
        ld      a,(hl)
        ld      (hl),d
        ld      d,a
        ld      (eff_save),de
        ; 3. the hiss period, the music's kept
        ld      a,(regs+6)
        ld      (eff_save+2),a
        bit     5,c
        jr      z,.no_hiss
        ld      a,(eff_hiss)
        ld      (regs+6),a
.no_hiss:
        ; 4. the volume, envelope bit off
        ld      a,(effect_channel)
        add     a,(regs+8) & #FF
        ld      l,a
        ld      a,c
        and     #0F
        ld      (hl),a
        ; 2. the mixer's two bits for the channel (a set bit is off): the
        ; tone bit is the low three bits of the pair, the hiss bit the next
        ld      a,(eff_both)
        ld      d,a
        bit     4,c
        jr      z,.tone_off
        and     #38
.tone_off:
        bit     5,c
        jr      z,.hiss_off
        and     #07
.hiss_off:
        ld      e,a
        ld      a,d
        cpl
        ld      l,(regs+7) & #FF
        and     (hl)
        or      e
        ld      (hl),a
        ; the last frame: Effect now 0, and the count back to its long round
        ld      hl,eff_left
        dec     (hl)
        ld      a,1
        jr      nz,.more
        xor     a
        ld      (effect_now),a
.more:
        ld      (eff_tick),a
        ld      (eff_init),a
        call    write_regs
        ; the music's own tone period and R6 back in the buffer
        ld      a,(eff_regt)
        ld      l,a
        ld      h,regs >> 8
        ld      de,(eff_save)
        ld      (hl),e
        inc     l
        ld      (hl),d
        ld      a,(eff_save+2)
        ld      (regs+6),a
        jp      play.written

; Play once the song has ended or Stop was called (D0k, 20 December 2026): the music
; stays silent and an effect still plays, over the silence, until its end
; or until the program stops it. The frame after it writes the silence
; back; after that nothing is written.
eff_alone:
        ld      hl,regs+10
        ld      a,(effect_now)
        or      a
        jr      nz,.on
        or      (hl)                    ; volumes 0 and the mixer off: silent,
        dec     l                       ; nothing to write
        or      (hl)
        dec     l
        or      (hl)
        dec     l
        ld      c,a
        ld      a,(hl)
        cpl
        and     #3F
        or      c
        ret     z
.on:
        ld      hl,regs+7               ; the music silent
        ld      (hl),#3F
        xor     a
        inc     l
        ld      (hl),a
        inc     l
        ld      (hl),a
        inc     l
        ld      (hl),a
        ifndef  NO_ENV
        ld      a,NO_WRITE
        ld      (shape),a
        endif
        ld      a,(effect_now)
        or      a
        jp      nz,eff_frame.playing
        jp      write_regs
        endif

; ---------------------------------------------------------------- rows

; The next pattern: all three channels to the start of their tracks, with
; no spacing and no rows to skip, and the base noise back to 0. Carry set
; if the song has ended. Keeps BC.
start_pattern:
        ifdef   SELFSTATE
.own_position:ld      a,0
        else
        ld      a,(position)
        endif
        inc     a
        ld      hl,HDR+H_COUNT
        cp      (hl)
        jr      c,.at
        ld      a,(HDR+H_LOOP)
        cp      NO_WRITE
        scf
        ret     z
        ifdef   ITEM_MOVES
        call    moves_off               ; back to the loop: moves stop (19.3)
        endif
        ifdef   EFFECTS
        ; back to the loop: this frame is the loop frame (16.4)
        ld      hl,(eff_loop)
        ld      (eff_base),hl
        ld      hl,eff_tick
        ld      l,(hl)
        ld      h,a
        ld      a,l
        ld      (eff_init),a
        ld      a,h
        endif
.at:
        ld      (position),a
        push    bc
        ifdef   SONG_ADDR
        ld      hl,(posbase)
        else
        ld      hl,song+H_HEADER
        endif
        add     a,l
        ld      l,a
        jr      nc,.pos
        inc     h
.pos:
        ld      l,(hl)
        ld      h,0
        ld      d,h
        ld      e,l
        add     hl,hl
        add     hl,de
        ifdef   NUMBERED
        ifdef   LAYOUTS
        ld      a,(layoutnow)
        rrca
        jr      nc,.by_offset
        endif
        ifdef   SELFSTATE
.own_patterns3:ld      de,0          ; three track numbers a pattern
        else
        ld      de,(patterns3)          ; three track numbers a pattern
        endif
        add     hl,de
        ld      d,CH_A
        call    .track_n
        inc     d
        call    .track_n
        inc     d
        call    .track_n
        ifdef   LAYOUTS
        jr      .tracks_set
        endif
        endif
        ifdef   BY_OFFSET
.by_offset:
        add     hl,hl
        ld      de,(pattab)
        add     hl,de
        ifdef   ABS_TRACK
        ifdef   SONG_ADDR
        ifdef   HOLD_SONGBASE_O
.own_songbase_o:ld      bc,0
        else
        ld      bc,(songbase)
        endif
        else
        ld      bc,song
        endif
        endif
        ld      d,CH_A
        call    .track
        inc     d
        call    .track
        inc     d
        call    .track
        endif
.tracks_set:
        pop     bc
        xor     a                       ; carry clear: the song goes on
        ifndef  NO_NOISE
        ld      (basenoise),a
        endif
        ret
; The track at HL (an offset; with tracks numbered, its number) as channel
; D's track, with no rows to skip and no spacing. HL is left on the next.
        ifdef   NUMBERED
.track_n:
        ld      e,C_TRACK
        ld      a,(hl)                  ; the track's number, then its offset in the track table
        inc     hl
        push    hl
        ld      l,a
        ld      h,0
        add     hl,hl
        ld      bc,(pattab)
        add     hl,bc
        ld      a,(hl)
        inc     hl
        ld      h,(hl)
        ld      l,a
        ifdef   SONG_ADDR
        ifdef   SELFSTATE
.own_songbase_n:ld      bc,0
        else
        ld      bc,(songbase)
        endif
        else
        ld      bc,song
        endif
        add     hl,bc
        ld      a,l
        ld      (de),a
        inc     e
        ld      a,h
        ld      (de),a
        inc     e
        pop     hl
        ifdef   LAYOUTS
        jr      .track_end
        endif
        endif
        ifdef   BY_OFFSET
.track:
        ld      e,C_TRACK
        ifdef   ABS_TRACK
        ld      a,(hl)
        add     a,c
        ld      (de),a
        inc     hl
        inc     e
        ld      a,(hl)
        adc     a,b
        ld      (de),a
        inc     hl
        inc     e
        else
        ld      a,(hl)
        add     a,song & #FF
        ld      (de),a
        inc     hl
        inc     e
        ld      a,(hl)
        adc     a,song >> 8
        ld      (de),a
        inc     hl
        inc     e
        endif
        endif
.track_end:
        xor     a
        ld      (de),a                  ; C_SKIP
        inc     e
        ld      (de),a                  ; C_SPACING
        ifdef   ITEM_SHIFT
        ld      e,C_SHIFT               ; a track's notes are not moved unless it says so
        ld      (de),a
        endif
        ret

; Reads one row of the channel in page B. Carry set if the song has ended.
        ifdef   ITEM_LATEEV
        ifdef   GAME
; A marker that waited is handed on (14.1.3 point 2) as #E8 hands one on:
; its value to Event, one added to Event count. HL = evwait on entry.
ev_fire:
        inc     l
        ld      a,(hl)
        ld      (event),a
        ld      hl,event_count
        inc     (hl)
        ret
        endif
        endif

read_row:
        ld      h,b
        ld      l,C_SKIP
        ld      a,(hl)
        or      a
        jr      z,.read
        dec     (hl)
        ret                             ; carry clear (OR)
.read:
        ld      l,C_TRACK
        ld      e,(hl)
        inc     l
        ld      d,(hl)
        ld      a,(de)
        inc     a
        jr      nz,.items
        ld      l,C_CHAN                ; the track has ended
        ld      a,(hl)
        or      a
        ret     nz                      ; channels B and C: empty to the end of the pattern
        call    start_pattern
        ret     c
        ld      h,b
        ld      l,C_TRACK
        ld      e,(hl)
        inc     l
        ld      d,(hl)
.items:
        ifndef  NO_FX
        xor     a
        ld      (fxstart+1),a           ; no effect yet (tracks lie above #00FF)
        endif
.item:
        ld      a,(de)
        or      a
        jp      p,.row
        inc     de
        cp      #A0
        jr      c,.sound
        cp      #B0
        ifndef  NO_ORN
        jr      c,.ornament
        else
        jr      c,.item                 ; #A0, no ornament: nothing to do
        endif
        ; Each part below is reached only by the items the song has: a
        ; part left out takes no item, so the next one's test is enough.
        ifndef  NO_CHVOL
        cp      #C0
        jr      c,.volume
        endif
        ifndef  NO_EITEMS
        cp      #E0
        jp      nc,.e_item
        endif
        ifndef  NO_ENV
        cp      #D0
        ifndef  NO_SPACING
        jr      c,.spacing
        endif
        jr      z,.env_off
        sub     #D0                     ; envelope on, with shape 1 to 14
        ld      (shape),a
        ld      a,(de)
        ld      (envperiod),a
        inc     de
        ld      a,(de)
        ld      (envperiod+1),a
        inc     de
        ld      l,C_ENVON
        ld      (hl),1
        xor     a
        ifndef  NO_ENVSLIDE
        ld      (envslideamt),a
        ld      (envslideamt+1),a
        ld      (envslidecnt),a
        endif
        ld      l,C_OPOS
        ld      (hl),a
        jr      .item
.env_off:
        xor     a
        ld      l,C_ENVON
        ld      (hl),a
        ld      l,C_OPOS
        ld      (hl),a
        jr      .item
        endif
        ifndef  NO_SPACING
.spacing:
        sub     #C0
        ld      l,C_SPACING
        ld      (hl),a
        jr      .item
        endif
        ifndef  NO_CHVOL
.volume:
        add     a,a
        add     a,(rows - #60) & #FF
        ld      l,a
        ld      h,rows >> 8
        ld      c,(hl)
        inc     l
        ld      a,(hl)
        ld      h,b
        ld      l,C_VOLROW+1
        ld      (hl),a
        dec     l
        ld      (hl),c
        jp      .item
        endif
.sound:
        add     a,a
        add     a,sounds & #FF          ; the sound table lies in one page
        ld      l,a
        ld      h,sounds >> 8
        ld      c,(hl)
        inc     l
        ld      a,(hl)
        ld      h,b
        ld      l,C_SOUND+1
        ld      (hl),a
        dec     l
        ld      (hl),c
        jp      .item
        ifndef  NO_ORN
.ornament:
        sub     #A1
        jr      c,.no_orn               ; #A0: no ornament
        add     a,a
        add     a,ornaments & #FF
        ld      l,a
        ld      h,ornaments >> 8
        ld      c,(hl)
        inc     l
        ld      a,(hl)
        jr      .orn_set
.no_orn:
        ifdef   GAME
        ld      hl,orn_none
        ld      c,l
        ld      a,h
        else
        ld      c,orn_none & #FF
        ld      a,orn_none >> 8
        endif
.orn_set:
        ld      h,b
        ld      l,C_ORN+1
        ld      (hl),a
        dec     l
        ld      (hl),c
        ld      l,C_OPOS
        ld      (hl),0
        jp      .item
        endif
        ifndef  NO_EITEMS
.e_item:
        ifndef  NO_NOISE
        cp      #E7
        jr      z,.noise
        endif
        ifndef  GAME
        ifndef  NO_EVSKIP
        cp      #E8
        jr      z,.skip_event
        endif
        endif
        ifdef   EVENTS
        cp      #E8
        jr      z,.event
        endif
        ifdef   ITEM_SOUNDN
        cp      #E9
        jr      z,.sound_n
        endif
        ifdef   ITEM_ORNN
        cp      #EA
        jr      z,.orn_n
        endif
        ifdef   ITEM_CONT
        cp      #EB
        jp      z,.cont
        endif
        ifdef   ITEM_SHIFT
        cp      #EC
        jp      z,.shift
        endif
        ifdef   ITEM_SPEEDPAT
        cp      #ED
        jp      z,.speed_pat
        endif
        ifdef   ITEM_MOVES
        cp      #EE
        jp      z,.move
        cp      #EF
        jp      z,.move_stop
        endif
        ifdef   ITEM_LATEEV
        cp      #F8
        ifdef   GAME
        jp      z,.late_event
        else
        jp      z,.skip_late
        endif
        endif
        ifndef  NO_FX
        ld      c,a                     ; an effect: kept for after the note
        ld      a,(fxstart+1)
        or      a
        jr      nz,.skip
        dec     de
        ld      (fxstart),de
        inc     de
.skip:
        ld      a,c
        sub     #E0
        ld      hl,fx_extra
        add     a,l
        ld      l,a
        jr      nc,.size
        inc     h
.size:
        ld      a,(hl)
        ld      h,b
        add     a,e
        ld      e,a
        jp      nc,.item
        inc     d
        jp      .item
        endif
        ifndef  NO_NOISE
.noise:
        ld      a,(de)
        inc     de
        ld      (basenoise),a
        jp      .item
        endif
        ; An event marker: not a channel setting and not an effect. The
        ; exporter writes it first on its row, before any effect.
        ifndef  GAME
        ifndef  NO_EVSKIP
.skip_event:
        inc     de
        jp      .item
        endif
        endif
        ifdef   EVENTS
.event:
        ld      a,(de)
        inc     de
        ifdef   ITEM_LATEEV
.event_a:
        endif
        ld      (event),a
        ld      a,(event_count)
        inc     a
        ld      (event_count),a
        jp      .item
        endif
        ifdef   ITEM_SOUNDN
        ; Sound 32 to 255: its address from the sound table.
.sound_n:
        ld      a,(de)
        inc     de
        push    de
        ld      l,a
        ld      h,0
        add     hl,hl
        ld      de,(sndtab)
        add     hl,de
        ld      e,(hl)
        inc     hl
        ld      d,(hl)
        ifdef   SONG_ADDR
        ld      hl,(songbase)
        else
        ld      hl,song
        endif
        add     hl,de
        ex      de,hl
        ld      h,b
        ld      l,C_SOUND
        ld      (hl),e
        inc     l
        ld      (hl),d
        pop     de
        jp      .item
        endif
        ifdef   ITEM_ORNN
        ; Ornament 16 to 255 (entry n - 1 of the table), from its first step.
.orn_n:
        ld      a,(de)
        inc     de
        push    de
        dec     a
        ld      l,a
        ld      h,0
        add     hl,hl
        ld      de,(orntab)
        add     hl,de
        ld      e,(hl)
        inc     hl
        ld      d,(hl)
        ifdef   SONG_ADDR
        ld      hl,(songbase)
        else
        ld      hl,song
        endif
        add     hl,de
        ex      de,hl
        ld      h,b
        ld      l,C_ORN
        ld      (hl),e
        inc     l
        ld      (hl),d
        ld      l,C_OPOS
        ld      (hl),0
        pop     de
        jp      .item
        endif
        ifdef   ITEM_SHIFT
        ; A shifted copy: the notes of the track at the offset, moved.
.shift:
        ld      a,(de)
        inc     de
        ld      l,C_SHIFT
        ld      (hl),a
        endif
        ifdef   ITEM_CONT
        define  READ_AT
        endif
        ifdef   ITEM_SHIFT
        ifndef  READ_AT
        define  READ_AT
        endif
        endif
        ifdef   READ_AT
        ; Continue at: the items go on at the offset.
.cont:
        ex      de,hl
        ld      e,(hl)
        inc     hl
        ld      d,(hl)
        ifdef   SONG_ADDR
        ld      hl,(songbase)
        else
        ld      hl,song
        endif
        add     hl,de
        ex      de,hl
        ld      h,b
        jp      .item
        endif
        endif
.row:
        inc     de
        ld      l,C_TRACK
        ld      (hl),e
        inc     l
        ld      (hl),d
        cp      #60
        jr      c,.note
        ifndef  NO_NOTEOFF
        jr      z,.off
        endif
        sub     #61                     ; an empty row, or a run of them
        ld      l,C_SKIP
        ld      (hl),a
        jr      .effects
.note:
        ifdef   ITEM_SHIFT
        ld      l,C_SHIFT               ; a shifted copy moves every note
        add     a,(hl)
        endif
        ld      c,a
        ifndef  NO_GLIDE
        ld      l,C_NOTE
        ld      a,(hl)
        ld      l,C_PREVNOTE
        ld      (hl),a
        ld      l,C_SLIDEAMT
        ld      e,(hl)
        inc     l
        ld      d,(hl)
        ld      l,C_PREVSLIDE
        ld      (hl),e
        inc     l
        ld      (hl),d
        endif
        CLEAR_NOTE
        ld      l,C_NOTE
        ld      (hl),c
        inc     l                       ; C_SOUNDING
        ld      (hl),1
        ifndef  NO_NOTEOFF
        jr      .spaced
.off:
        CLEAR_NOTE
        ld      l,C_SOUNDING
        ld      (hl),0
        endif
.spaced:
        ; Without spacing items the rows to skip are still 0: a row is
        ; read only when none are left.
        ifndef  NO_SPACING
        ld      l,C_SPACING
        ld      a,(hl)
        ld      l,C_SKIP
        ld      (hl),a
        endif
.effects:
        ifndef  NO_FX
        ld      a,(fxstart+1)
        or      a
        ret     z                       ; carry clear (OR)
        ifdef   SELFSTATE
.own_fxstart:ld      de,0
        else
        ld      de,(fxstart)
        endif
.fx:
        ld      a,(de)
        cp      #80
        jr      c,.done
        inc     de
        ifndef  NO_NOISE
        cp      #E7
        jr      z,.fx_noise
        endif
        call    fx_effect
        jr      .fx
        ifndef  NO_NOISE
.fx_noise:
        inc     de
        jr      .fx
        endif
        endif
.done:
        and     a
        ret

        ifdef   ITEM_MOVES
        ; Start a move (19.2): frames per step less 1 and the target (bit
        ; 4: the buzz), then the move's sound table entry, a lane sound
        ; of one lane; the move from its step 0, replacing the target's.
.move:
        ld      a,(de)
        inc     de
        ld      c,a
        ld      a,(de)
        inc     de
        push    de
        ld      l,a
        ld      h,0
        add     hl,hl
        ld      de,(sndtab)
        add     hl,de
        ld      e,(hl)
        inc     hl
        ld      d,(hl)
        ifdef   SONG_ADDR
        ld      hl,(songbase)
        else
        ld      hl,song
        endif
        add     hl,de
        inc     hl                      ; past the sound's first byte: its lane's
        ex      de,hl
        ld      h,b
        ld      l,C_MN
        bit     4,c
        jr      z,.move_set
        ld      l,C_MB
.move_set:
        ld      (hl),e
        inc     l
        ld      (hl),d
        inc     l
        ld      (hl),0                  ; its step 0
        inc     l
        ld      a,c
        and     #0F
        inc     a
        ld      (hl),a                  ; frames per step
        inc     l
        ld      (hl),0
        pop     de
        jp      .item
        ; Stop the move on the target (0 the note, 1 the buzz).
.move_stop:
        ld      a,(de)
        inc     de
        ld      h,b
        ld      l,C_MN
        or      a
        jr      z,.stop_set
        ld      l,C_MB
.stop_set:
        xor     a
        ld      (hl),a
        inc     l
        ld      (hl),a
        jp      .item
        endif

        ifdef   ITEM_SPEEDPAT
        ; The speed pattern (17.1): count n, then n speeds. This row takes
        ; the first; Play takes the next at the end of each row. Global, so
        ; the last read on a row wins, in the order A, B, C.
.speed_pat:
        ld      a,(de)                  ; n
        ld      (spat_n),a
        dec     a
        ld      (spat_left),a           ; the speeds after the first
        ld      c,a
        inc     de
        ld      (spat_base),de
        ld      a,(de)
        ld      (speed),a
        inc     de
        ld      (spat_next),de
        ld      a,c                     ; past the other n - 1
        add     a,e
        ld      e,a
        jp      nc,.item
        inc     d
        jp      .item
        endif
        ; Events on any frame (section 14.1), after every other item's code
        ; so no jump to those moves. The game build: an event marker later
        ; in its row waits its frame, counted down at the start of each
        ; Play call (14.1.3 point 1); a frame of 0, never written, is handed
        ; on now, as #E8 (14.1.2 point 3). The program build skips it with
        ; its value and frame (14.1.3 point 11).
        ifdef   ITEM_LATEEV
        ifdef   GAME
.late_event:
        ld      a,(de)
        inc     de
        ld      c,a
        ld      a,(de)
        inc     de
        ld      (evwait),a
        or      a
        ld      a,c
        jp      z,.event_a
        ld      (evvalue),a
        jp      .item
        else
.skip_late:
        inc     de
        inc     de
        jp      .item
        endif
        endif
        ifndef  NO_FX
; The extra bytes after each item from #E0 to #E7.
fx_extra:
        db      3, 3, 1, 1, 2, 3, 1, 1

; One effect, item A with DE after its first byte (H = the channel's page,
; B the same); DE is left after the item.
fx_effect:
        ; An effect the player leaves out has no jump here: the song has
        ; none of it. NO_LINESTEP is NO_LINE with NO_STEP, NO_ONOFFENV is
        ; NO_ONOFF with NO_ENVSLIDE (the exporter defines them).
        ifndef  NO_SLIDE
        cp      #E1
        jr      c,.slide
        ifndef  NO_GLIDE
        jr      z,.glide
        endif
        endif
        ifndef  NO_LINESTEP
        cp      #E3
        ifndef  NO_LINE
        jp      c,.line
        endif
        ifndef  NO_STEP
        jp      z,.step
        endif
        endif
        ifndef  NO_ONOFFENV
        cp      #E5
        ifndef  NO_ONOFF
        jp      c,.on_off
        endif
        ifndef  NO_ENVSLIDE
        jp      z,.env_slide
        endif
        endif
        ifndef  NO_SPEED
        ld      a,(de)                  ; #E6: speed
        inc     de
        ld      (speed),a
        ifdef   ITEM_SPEEDPAT
        xor     a                       ; and the end of a speed pattern
        ld      (spat_n),a
        endif
        endif
        ret
        ifndef  NO_SLIDE
.slide:
        ld      a,(de)
        inc     de
        ld      l,C_SLIDECNT
        ld      (hl),a
        inc     l                       ; C_SLIDEDLY
        ld      (hl),a
        inc     l                       ; C_SLIDESTEP
        ld      a,(de)
        inc     de
        ld      (hl),a
        inc     l
        ld      a,(de)
        inc     de
        ld      (hl),a
        ifndef  NO_GLIDE
        inc     l                       ; C_TOTARGET
        ld      (hl),0
        endif
        ifndef  NO_ONOFF
        ld      l,C_ONOFFCNT
        ld      (hl),0
        endif
        ret
        endif
        ifndef  NO_GLIDE
.glide:
        ld      a,(de)
        inc     de
        ld      l,C_SLIDECNT
        ld      (hl),a
        inc     l
        ld      (hl),a
        ld      a,(de)
        inc     de
        ld      c,a
        ld      a,(de)
        inc     de
        push    de                      ; where the items go on
        ld      d,a
        ld      e,c
        push    de                      ; the step, without its sign
        ld      l,C_NOTE
        ld      a,(hl)
        ld      l,C_TARGET
        ld      (hl),a
        call    note_period
        push    hl
        ld      h,b
        ld      l,C_PREVNOTE
        ld      a,(hl)
        ld      l,C_NOTE
        ld      (hl),a
        call    note_period
        ex      de,hl
        pop     hl
        or      a
        sbc     hl,de                   ; the distance
        ex      de,hl
        ld      h,b
        ld      l,C_SLIDEDIST
        ld      (hl),e
        inc     l
        ld      (hl),d
        ld      l,C_PREVSLIDE           ; the slide so far is the starting point
        ld      c,(hl)
        inc     l
        ld      a,(hl)
        ld      l,C_SLIDEAMT+1
        ld      (hl),a
        dec     l
        ld      (hl),c
        ld      h,d
        ld      l,e
        ld      d,a
        ld      e,c
        or      a
        sbc     hl,de                   ; distance - amount: is it below 0?
        pop     de
        jp      pe,.over
        jp      m,.minus
        jr      .plus
.over:
        jp      m,.plus
.minus:
        xor     a
        sub     e
        ld      e,a
        sbc     a,a
        sub     d
        ld      d,a
.plus:
        ld      h,b
        ld      l,C_SLIDESTEP
        ld      (hl),e
        inc     l
        ld      (hl),d
        inc     l                       ; C_TOTARGET
        ld      (hl),1
        ifndef  NO_ONOFF
        ld      l,C_ONOFFCNT
        ld      (hl),0
        endif
        pop     de
        ret
        endif
        ifndef  NO_LINE
.line:
        ld      a,(de)
        inc     de
        ld      c,a
        push    de
        ld      l,C_SOUND
        ld      e,(hl)
        inc     l
        ld      d,(hl)
        ld      a,(de)
        and     #3F                     ; its last line
        cp      c
        jr      c,.line_set
        ld      a,c
.line_set:
        ld      l,C_SPOS
        ld      (hl),a
        pop     de
        ret
        endif
        ifndef  NO_STEP
.step:
        ld      a,(de)
        inc     de
        ld      c,a
        push    de
        ld      l,C_ORN
        ld      e,(hl)
        inc     l
        ld      d,(hl)
        ld      a,(de)
        dec     a                       ; its last step
        cp      c
        jr      c,.step_set
        ld      a,c
.step_set:
        ld      l,C_OPOS
        ld      (hl),a
        pop     de
        ret
        endif
        ifndef  NO_ONOFF
.on_off:
        ld      a,(de)
        inc     de
        ld      l,C_ONTIME
        ld      (hl),a
        ld      c,a
        inc     l                       ; C_OFFTIME
        ld      a,(de)
        inc     de
        ld      (hl),a
        ld      l,C_ONOFFCNT
        ld      (hl),c
        xor     a
        ld      l,C_SLIDECNT
        ld      (hl),a
        ld      l,C_SLIDEAMT
        ld      (hl),a
        inc     l
        ld      (hl),a
        ret
        endif
        ifndef  NO_ENVSLIDE
.env_slide:
        ld      a,(de)
        inc     de
        ld      (envslidedly),a
        ld      (envslidecnt),a
        ld      a,(de)
        inc     de
        ld      (envslidestep),a
        ld      a,(de)
        inc     de
        ld      (envslidestep+1),a
        ret
        endif
        endif

        ifndef  NO_GLIDE
; HL = the tone period of note A (signed).
note_period:
        ld      l,a
        rla
        sbc     a,a
        ld      h,a
; HL = the tone period of note HL (signed): its entry in the note table,
; held to the first and last entries stored. Uses A and DE.
period:
        ld      de,(lowest)
        or      a
        sbc     hl,de
        bit     7,h
        jr      nz,.low
        ld      a,(lastnote)
        inc     h
        dec     h
        jr      nz,.high
        cp      l
        jr      nc,.at
.high:
        ld      l,a
        jr      .at
.low:
        ld      l,0
.at:
        ld      h,0
        add     hl,hl
        ld      de,(notetab)
        add     hl,de
        ld      a,(hl)
        inc     hl
        ld      h,(hl)
        ld      l,a
        ret
        endif

; ---------------------------------------------------------------- one frame of one channel

; B = the channel's page.
play_channel:
        ld      h,b
        ld      l,C_SOUNDING
        ld      a,(hl)
        or      a
        jp      z,.silent
        ; the sound, the line to play and the next one
        ld      l,C_SOUND
        ld      e,(hl)
        inc     l
        ld      d,(hl)
        ld      a,(de)
        ifndef  NO_LINE2
        ld      (shdr),a
        endif
        ifdef   ITEM_LANES
        cp      #C0
        jp      nc,.lanes               ; a lane sound (section 18)
        endif
        and     #3F
        ld      c,a                     ; its last line
        inc     de
        ld      a,(de)
        ld      (sloop),a
        inc     de                      ; DE = its first line
        ld      l,C_SPOS
        ld      a,(hl)
        cp      c
        jp      nc,.s_end
        inc     (hl)
.s_line:
        ld      c,a
        ifndef  NO_LINE2
        ifdef   SELFSTATE
.own_shdr:ld      a,0
        else
        ld      a,(shdr)
        endif
        and     #C0
        jr      z,.size1
        sla     c
        ifndef  NO_LINE4
        cp      #40
        jr      z,.size2
        sla     c
        ld      a,c                     ; four-byte lines
        add     a,e
        ld      e,a
        jr      nc,.l4
        inc     d
.l4:
        ld      a,(de)
        ld      (b0),a
        inc     de
        ld      a,(de)
        ld      (b1),a
        inc     de
        ld      a,(de)
        ld      c,a
        inc     de
        ld      a,(de)
        ld      d,a
        ld      e,c                     ; DE = the line's tone offset
        jr      .tone
        endif
.size2:
        ld      a,c
        add     a,e
        ld      e,a
        jr      nc,.l2
        inc     d
.l2:
        ld      a,(de)
        ld      (b0),a
        inc     de
        ld      a,(de)
        ld      (b1),a
        ifndef  NO_LINE4
        ld      de,0
        endif
        jr      .tone
        endif
.size1:
        ld      a,c
        add     a,e
        ld      e,a
        jr      nc,.l1
        inc     d
.l1:
        ld      a,(de)
        ld      (b0),a
        ; b1 is read only for volume slides and offsets
        ifndef  NO_VOLSLIDE
        xor     a
        ld      (b1),a
        else
        ifndef  NO_OFFSETS
        xor     a
        ld      (b1),a
        endif
        endif
        ifndef  NO_LINE4
        ld      de,0
        endif
.tone:
        ; 1. tone: the running total, the ornament step and the note
        ifndef  NO_LINE4
        ld      l,C_TONETOT
        ld      a,(hl)
        add     a,e
        ld      e,a
        inc     l
        ld      a,(hl)
        adc     a,d
        ld      d,a
        ld      a,(b0)
        rla
        jr      nc,.t_once
        ld      (hl),d
        dec     l
        ld      (hl),e
.t_once:
        push    de                      ; the tone offset of this line
        endif
        ifndef  NO_ORN
        ld      l,C_ORN
        ld      e,(hl)
        inc     l
        ld      d,(hl)
        ld      a,(de)
        ld      c,a                     ; its number of steps
        inc     de
        ld      a,(de)
        ld      (oloop),a
        inc     de
        ld      l,C_OPOS
        ld      a,(hl)
        cp      c
        jr      c,.o_ok
        ld      a,(oloop)
        ld      (hl),a
.o_ok:
        add     a,e
        ld      e,a
        jr      nc,.o_at
        inc     d
.o_at:
        ld      a,(hl)
        inc     a
        cp      c
        jr      c,.o_next
        ifdef   SELFSTATE
.own_oloop:ld      a,0
        else
        ld      a,(oloop)
        endif
.o_next:
        ld      (hl),a
        ld      a,(de)                  ; the ornament step, signed
        ld      e,a
        rla
        sbc     a,a
        ld      d,a
        endif
        ld      l,C_NOTE
        ld      a,(hl)
        ld      l,a
        rla
        sbc     a,a
        ld      h,a
        ifndef  NO_ORN
        add     hl,de
        endif
        ifdef   SELFSTATE
.own_lowest:ld      de,0             ; its entry in the note table, held to the ends
        else
        ld      de,(lowest)             ; its entry in the note table, held to the ends
        endif
        or      a
        sbc     hl,de
        ld      a,h
        or      a
        jr      nz,.p_out
        ifdef   SELFSTATE
.own_lastnote:ld      a,0
        else
        ld      a,(lastnote)
        endif
        cp      l
        jr      nc,.p_at
.p_high:
        ld      l,a
        jr      .p_at
.p_out:
        ld      l,0
        jp      m,.p_at
        ld      a,(lastnote)
        jr      .p_high
.p_at:
        ld      h,0
        add     hl,hl
        ld      de,(notetab)
        add     hl,de
        ld      a,(hl)
        inc     hl
        ld      h,(hl)
        ld      l,a
        ifndef  NO_LINE4
        pop     de
        add     hl,de
        endif
        ex      de,hl
        ld      h,b
        ifndef  NO_SLIDE
        ld      l,C_SLIDEAMT
        ld      a,(hl)
        add     a,e
        ld      e,a
        inc     l
        ld      a,(hl)
        adc     a,d
        else
        ld      a,d
        endif
        ifdef   ITEM_MOVES
        ld      d,a                     ; a move on the note, added last (19.3)
        push    de
        ld      l,C_MN
        call    move_get
        pop     hl
        add     hl,de
        ex      de,hl
        ld      h,b
        ld      a,d
        endif
        and     #0F
        ld      d,a                     ; DE = the tone period
        ld      l,C_REGT
        ld      l,(hl)
        ld      h,CH_A
        ld      (hl),e
        inc     l
        ld      (hl),d
        ld      h,b
        ifndef  NO_SLIDE
        ; 2. tone slide, from the next frame
        ld      l,C_SLIDECNT
        ld      a,(hl)
        or      a
        jr      z,.volume
        dec     a
        ld      (hl),a
        jr      nz,.volume
        inc     l                       ; C_SLIDEDLY
        ld      a,(hl)
        dec     l
        ld      (hl),a
        ld      l,C_SLIDESTEP
        ld      e,(hl)
        inc     l
        ld      d,(hl)
        ld      l,C_SLIDEAMT
        ld      a,(hl)
        add     a,e
        ld      (hl),a
        ld      c,a
        inc     l
        ld      a,(hl)
        adc     a,d
        ld      (hl),a
        ifndef  NO_GLIDE
        ld      l,C_TOTARGET
        inc     (hl)
        dec     (hl)
        jr      z,.volume
        ld      e,c
        ld      c,d                     ; C = the step's high byte (its sign)
        ld      d,a                     ; DE = the amount
        ld      l,C_SLIDEDIST
        ld      a,(hl)
        inc     l
        ld      h,(hl)
        ld      l,a                     ; HL = the distance
        bit     7,c
        jr      nz,.down
        ex      de,hl                   ; step up: reached when amount - distance >= 0
.down:                                  ; step down: reached when distance - amount >= 0
        or      a
        sbc     hl,de
        ld      h,b
        jp      pe,.over
        jp      m,.volume
        jr      .reached
.over:
        jp      p,.volume
.reached:
        ld      l,C_TARGET
        ld      a,(hl)
        ld      l,C_NOTE
        ld      (hl),a
        xor     a
        ld      l,C_SLIDEAMT
        ld      (hl),a
        inc     l
        ld      (hl),a
        inc     l                       ; C_SLIDECNT
        ld      (hl),a
        endif
        endif
.volume:
        ; 3. volume
        ifndef  NO_VOLSLIDE
        ifdef   SELFSTATE
.own_b1_v:ld      a,0
        else
        ld      a,(b1)
        endif
        and     #C0
        jr      z,.level
        ld      l,C_VOLOFF
        cp      #40
        ld      a,(hl)
        jr      nz,.up
        cp      -15
        jr      z,.level
        dec     (hl)
        jr      .level
.up:
        cp      15
        jr      z,.level
        inc     (hl)
.level:
        ld      l,C_VOLOFF
        endif
        ld      a,(b0)
        and     #0F
        ; without volume slides the offset is 0 and the level 0 to 15
        ifndef  NO_VOLSLIDE
        add     a,(hl)
        jp      p,.not_below
        xor     a
.not_below:
        cp      16
        jr      c,.in_range
        ld      a,15
.in_range:
        endif
        ld      l,C_VOLROW
        add     a,(hl)
        ld      e,a
        inc     l
        ld      a,(hl)
        adc     a,0
        ld      d,a
        ld      a,(de)
        ld      c,a
        ; 4. envelope flag
        ifndef  NO_ENV
        ld      a,(b0)
        and     #40
        jr      z,.no_env
        ld      l,C_ENVON
        ld      a,(hl)
        or      a
        jr      z,.no_env
        set     4,c
.no_env:
        endif
        ld      l,C_REGV
        ld      l,(hl)
        ld      h,CH_A
        ld      (hl),c
        ld      h,b
        ; 5. noise or envelope offset (none in the song: nothing to add)
        ifndef  NO_OFFSETS
        ifdef   HOLD_B1_O               ; the holder only where the volume's is not
.own_b1_o:ld      a,0
        else
        ld      a,(b1)
        endif
        and     #1F
        cp      #10
        jr      c,.offset
        or      #E0
.offset:
        ld      c,a
        ifdef   ITEM_LANES
        ld      a,(lanoff)              ; a lane sound's offset; 0 for a table sound
        add     a,c
        ld      c,a
        xor     a
        ld      (lanoff),a
        endif
        ifndef  NO_NOISE
        ld      a,(b0)
        and     #20
        jr      z,.env_offset
        ld      l,C_NOISEOFF
        ld      a,(hl)
        add     a,c
        ld      c,a
        ld      a,(b1)
        and     #20
        jr      z,.noise_once
        ld      (hl),c
.noise_once:
        ifdef   NOISEORD
        ; the noise order (section 20): set only by a channel ranked at or
        ; above every channel that set it this frame
        ld      l,C_CHAN
        ld      a,(hl)
        add     a,nranks & #FF
        ld      l,a
        ld      h,nranks >> 8
        ld      a,(hl)
        ld      hl,noiserank
        cp      (hl)
        jr      c,.noise_lost
        ld      (hl),a
        ld      a,c
        ld      (framenoise),a
.noise_lost:
        ld      h,b
        else
        ld      a,c
        ld      (framenoise),a
        endif
        ifndef  NO_ENV
        jr      .mix
        endif
        endif
.env_offset:
        ifndef  NO_ENV
        ld      a,c
        ld      e,a
        rla
        sbc     a,a
        ld      d,a
        ld      l,C_ENVOFF
        ld      a,(hl)
        add     a,e
        ld      e,a
        inc     l
        ld      a,(hl)
        adc     a,d
        ld      d,a
        ld      a,(b1)
        and     #20
        jr      z,.env_once
        ld      (hl),d
        dec     l
        ld      (hl),e
.env_once:
        ld      hl,(envtotal)
        add     hl,de
        ld      (envtotal),hl
        ld      h,b
        endif
        endif
.mix:
        ; 6. mixer: a clear bit is "on"
        ld      l,C_TBIT
        ld      e,(hl)
        ifdef   SELFSTATE
.own_b0: ld      a,0
        else
        ld      a,(b0)
        endif
        ld      c,a
        ifdef   SELFSTATE
.own_mixer:ld      a,0
        else
        ld      a,(mixer)
        endif
        bit     4,c
        jr      nz,.tone_on
        or      e
.tone_on:
        sla     e
        sla     e
        sla     e
        ifndef  NO_NOISE
        bit     5,c
        jr      nz,.noise_on
        endif
        or      e
.noise_on:
        ld      (mixer),a
        ifndef  NO_ONOFF
        jr      .on_off
        else
        ret
        endif
.s_end:
        jr      z,.s_wrap               ; on its last line: the loop line next
        ld      a,(sloop)               ; past its end (a shorter sound chosen): the loop line
        cp      c
        jr      nc,.s_wrap
        inc     a
        ld      (hl),a
        dec     a
        jp      .s_line
.s_wrap:
        ifdef   SELFSTATE
.own_sloop:ld      a,0
        else
        ld      a,(sloop)
        endif
        ld      (hl),a
        ld      a,c
        jp      .s_line
.silent:
        ld      l,C_REGV                ; volume 0; both mixer bits clear
        ld      l,(hl)
        ld      h,CH_A
        ld      (hl),0
        ld      h,b
.on_off:
        ifndef  NO_ONOFF
        ; switching on and off, sounding or not
        ld      l,C_ONOFFCNT
        ld      a,(hl)
        or      a
        ret     z
        dec     (hl)
        ret     nz
        ld      l,C_SOUNDING
        ld      a,(hl)
        xor     1
        ld      (hl),a
        ld      l,C_ONTIME
        jr      nz,.count
        inc     l                       ; C_OFFTIME
.count:
        ld      a,(hl)
        ld      l,C_ONOFFCNT
        ld      (hl),a
        ret

        else
        ret
        endif

        ifdef   ITEM_LANES
; A lane sound (section 18.3): A = its first byte (bits 0-5 the lanes
; present), DE = its address, H = B. Each present lane gives its step this
; frame and moves on; an absent lane gives its default. The steps make one
; line (b0, b1, the tone offset in DE and lanoff), played from .tone on as
; a four-byte line is. Its buzz shape, then its restart, are applied here,
; on a channel whose buzz is on.
.lanes:
        ld      (lmask),a
        inc     de                      ; its first lane
        ld      hl,#010F                ; volume 15, no slide; tone only
        ld      (lvol),hl
        ld      hl,0
        ld      (lpkeep),hl             ; and lnkeep
        ld      (lbkeep),hl             ; and lnoise
        ld      (lpitch),hl
        ld      hl,NO_WRITE*256
        ld      (lbuzz),hl              ; 0, and lshape none
        ld      h,b
        ld      a,(lmask)               ; volume: its level and slide
        rra
        jr      nc,.l_sw
        ld      l,C_LPOS
        call    lane_pos
        call    lane_byte
        ld      (lvol),a
.l_sw:
        ld      a,(lmask)               ; switches: half a byte a step
        and     2
        jr      z,.l_pitch
        ld      l,C_LPOS+1
        call    lane_pos
        srl     a                       ; its byte; carry: the high half
        push    af
        ld      l,a
        ld      a,c
        add     a,2
        rra
        ld      c,a                     ; the lane's bytes, (steps + 1) / 2
        ld      a,l
        call    lane_at
        pop     af
        ld      a,(hl)
        jr      nc,.l_low
        rrca
        rrca
        rrca
        rrca
.l_low:
        and     #0F
        ld      (lsw),a
        ld      h,b
.l_pitch:
        ld      a,(lmask)               ; pitch: two bytes a step
        and     4
        jr      z,.l_noise
        ld      l,C_LPOS+2
        call    lane_pos
        push    af
        ld      a,c
        inc     a
        add     a,a
        ld      c,a
        pop     af
        push    af
        add     a,a
        call    lane_at
        pop     af
        ld      a,(hl)
        inc     hl
        ld      h,(hl)
        ld      l,a
        jr      nc,.l_p
        ld      hl,0                    ; a held step again, with keep: adds nothing
.l_p:
        ld      (lpitch),hl
        ld      a,(lhdr)
        and     #40
        ld      (lpkeep),a
        ld      h,b
.l_noise:
        ld      a,(lmask)               ; noise offset
        and     8
        jr      z,.l_buzz
        ld      l,C_LPOS+3
        call    lane_pos
        inc     c
        push    af
        call    lane_at
        pop     af
        ld      a,(hl)
        jr      nc,.l_n
        xor     a
.l_n:
        ld      (lnoise),a
        ld      a,(lhdr)
        and     #40
        ld      (lnkeep),a
        ld      h,b
.l_buzz:
        ld      a,(lmask)               ; buzz offset
        and     16
        jr      z,.l_shape
        ld      l,C_LPOS+4
        call    lane_pos
        inc     c
        push    af
        call    lane_at
        pop     af
        ld      a,(hl)
        jr      nc,.l_b
        xor     a
.l_b:
        ld      (lbuzz),a
        ld      a,(lhdr)
        and     #40
        ld      (lbkeep),a
        ld      h,b
.l_shape:
        ld      a,(lmask)               ; buzz shape
        and     32
        jr      z,.l_line
        ld      l,C_LPOS+5
        call    lane_pos
        call    lane_byte
        ld      (lshape),a
.l_line:
        ld      a,(lsw)                 ; b0: the volume, the three switches
        and     7                       ; and the pitch's keep
        rlca
        rlca
        rlca
        rlca
        ld      c,a
        ld      a,(lvol)
        and     #0F
        or      c
        ld      c,a
        ld      a,(lpkeep)
        or      a
        jr      z,.l_b0
        set     7,c
.l_b0:
        ld      a,c
        ld      (b0),a
        ld      a,(lvol)                ; b1: the slide, and the keep of the
        and     #30                     ; offset this line uses: the noise's
        rlca                            ; with noise on, else the buzz's
        rlca
        ld      c,a
        ld      a,(lsw)
        and     2
        jr      nz,.l_on
        ld      a,(lbuzz)
        ld      (lanoff),a
        ld      a,(lbkeep)
        jr      .l_keep
.l_on:
        ld      a,(lnoise)
        ld      (lanoff),a
        ld      a,(lnkeep)
.l_keep:
        or      a
        jr      z,.l_b1
        set     5,c
.l_b1:
        ld      a,c
        ifdef   LANE_B1
        ld      (b1),a
        endif
        ifndef  NO_ENV
        ld      h,b                     ; the shape, then the restart, on a
        ld      l,C_ENVON               ; channel whose buzz is on
        ld      a,(hl)
        or      a
        jr      z,.l_tone
        ld      a,(lshape)
        cp      NO_WRITE
        jr      nz,.l_write
        ld      a,(lsw)
        and     8
        jr      z,.l_tone
        ld      a,(shape)               ; a restart: the shape to be written
        cp      NO_WRITE                ; this frame, else the last written
        jr      nz,.l_tone
        ld      a,(lastshape)
.l_write:
        ld      (shape),a
        endif
.l_tone:
        ld      h,b
        ifndef  NO_LINE4
        ld      de,(lpitch)
        endif
        jp      .tone
        endif

        ifdef   ITEM_LANES
; One lane's step this frame (18.3 points 1 and 5): DE = the lane's first
; byte, HL = its position in the channel's page. Gives A = the step to
; play, C = its last step, DE = its first step, and carry set where the
; step is a held step played again on a lane with keep (it adds nothing);
; the position is moved on. A position past the last step (a lane sound
; chosen in the middle of a note): a lane that loops goes on from its loop
; step; one that holds plays its last step again.
lane_pos:
        ld      a,(de)
        inc     de
        ld      (lhdr),a
        add     a,a                     ; hold in carry, keep in bit 7
        jr      c,.hold
        and     #7E
        rrca
        ld      c,a                     ; its last step
        inc     de                      ; past its loop step
        ld      a,(hl)
        cp      c
        jr      nc,.end
.next:
        inc     a
        ld      (hl),a
        dec     a
        or      a
        ret
.end:
        jr      z,.wrap
        dec     de                      ; past its last: from its loop step
        ld      a,(de)
        inc     de
        cp      c
        jr      c,.next
.wrap:
        dec     de                      ; its last step: the loop step next
        ld      a,(de)
        inc     de
        ld      (hl),a
        ld      a,c
        ret
.hold:
        and     #7E
        rrca
        ld      c,a
        ld      a,(hl)
        cp      c
        jr      c,.next
        jr      nz,.again
        inc     (hl)                    ; its last step: held from now on
        ret
.again:
        ld      a,(lhdr)                ; held, played again: keep in carry
        add     a,a
        add     a,a
        ld      a,c
        ret

; HL = DE + A, the step's place; DE moved on by C bytes, to the next lane.
lane_at:
        add     a,e
        ld      l,a
        ld      a,d
        adc     a,0
        ld      h,a
        ld      a,c
        add     a,e
        ld      e,a
        ret     nc
        inc     d
        ret

; A one-byte step: A = the step, C = the lane's last step. Gives A = its
; byte, DE = the next lane, H = B.
lane_byte:
        inc     c
        call    lane_at
        ld      a,(hl)
        ld      h,b
        ret
        endif

        ifdef   ITEM_MOVES
; Moves (section 19), after the three channels: the buzz move's step this
; frame, from the last of A, B and C that has one (19.3 point 2), then
; each channel's two moves move on, sounding or not (point 3).
; -> DE = the buzz move's step, 0 where no channel has one.
moves:
        ld      b,CH_C
        ld      c,3
.find:
        ld      h,b
        ld      l,C_MB
        call    move_get
        jr      nz,.found
        dec     b
        dec     c
        jr      nz,.find
.found:
        push    de
        ld      b,CH_A
        ld      c,3
.next:
        ld      h,b
        ld      l,C_MN
        call    move_next
        ld      h,b
        ld      l,C_MB
        call    move_next
        inc     b
        dec     c
        jr      nz,.next
        pop     de
        ret

; The move at L in the channel's page H: -> DE = its step this frame and
; NZ, or DE = 0 and Z where there is none. Changes A and L; keeps H, B, C.
move_get:
        ld      e,(hl)
        inc     l
        ld      d,(hl)
        inc     l
        ld      a,d
        or      a
        ret     z
        ld      a,(de)                  ; its lane's first byte; bit 7: it holds
        inc     de
        rla
        jr      c,.held
        inc     de                      ; past its loop step
.held:
        ld      a,(hl)                  ; its step
        add     a,a
        add     a,e
        ld      e,a
        jr      nc,.at
        inc     d
.at:
        ld      a,(de)
        ld      l,a
        inc     de
        ld      a,(de)
        ld      d,a
        ld      e,l
        or      h                       ; NZ: the page is never 0
        ret

; The move at L in the channel's page H moves on by a frame (19.3 point 3):
; to its next step after frames per step, its loop step after its last,
; or it stays on its last where it holds. Changes A, DE and L; keeps H, B, C.
move_next:
        ld      e,(hl)
        inc     l
        ld      a,(hl)
        or      a
        ret     z
        ld      d,a                     ; DE = its lane's first byte
        inc     l
        inc     l
        inc     l                       ; the frames played on its step
        inc     (hl)
        ld      a,(hl)
        dec     l                       ; frames per step
        cp      (hl)
        ret     c
        inc     l
        ld      (hl),0
        dec     l
        dec     l                       ; its step
        ld      a,(de)
        and     #3F                     ; its last step
        cp      (hl)
        jr      z,.last
        inc     (hl)
        ret
.last:
        ld      a,(de)
        rla
        ret     c
        inc     de
        ld      a,(de)                  ; its loop step
        ld      (hl),a
        ret

; Every channel's moves stop: the song is back at its loop (19.3 point 4).
; Changes HL only.
moves_off:
        ld      h,CH_A
        call    .two
        inc     h
        call    .two
        inc     h
.two:
        ld      l,C_MN
        ld      (hl),0
        inc     l
        ld      (hl),0
        ld      l,C_MB
        ld      (hl),0
        inc     l
        ld      (hl),0
        ret
        endif

        ifndef  NO_ORN
; The "no ornament" ornament: one step of 0.
orn_none:
        db      1, 0, 0
        endif
        ifndef  GAME
        ifdef   SONG_ADDR
song_address:                           ; where the song is (15.10.4), set by the export
        dw      song
        endif
        endif

; The song data follows here.
song:
