; SPDX-License-Identifier: 0BSD
;
; Mixed player: replays the chip values of a song as four sub-streams, one
; for each tone channel and one for the registers they share, each able to
; replay its earlier runs through calls (nested, and for a channel at another
; pitch). Written from docs/specs/mixed-player-spec.md draft 0.4 (our own
; form), sections 3 to 6, 9, 12 and 13, and from nothing else.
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
; The block (section 6.1, game build): three jumps at ORIGIN, to Start, Play
; and Stop, then Finished, Event, Event count, Volume target, Fade speed and
; Volume now, so those addresses never move. The program build (PROG, 10.1)
; has no block: the program at ORIGIN (as stream-player-spec.md section 8)
; calls start, then on every frame interrupt play, until ENTER, SPACE or BREAK
; is pressed (EXP-015; a song without a loop silent and waiting at its end), then stop, and returns to BASIC; it reads
; the one byte finished, placed at the player's end. The song data of one
; song follows the player, at the label `song` (no layout byte, section 3.1),
; or, in the program build with SONG_AT, is at that address (the song apart,
; compact-player-spec.md 15.10.4): every reference to it is to its address,
; so the player is the same size. The working memory is at WORK, any
; address, outside the file.
;
; Song data (sections 3 to 5): the sub-stream table, four times in the order
; A, B, C, shared, the start offset (2) and, in a song that loops, the loop
; offset (2); then, with the note part, the note table; then the
; sub-streams. Offsets count from `song`. Items (4.1):
;   #00-#2F  Wait: this frame and the next n frames change nothing
;   #30-#3F  Volume item (channels only): the volume is the low four bits
;   #40-#7D  Frame. Channel: bit 0 the tone-off and bit 3 the noise-off bit
;            of R7 where channel A's stand, bits 1-2 and 5 the tone form
;            (0 none, 1 low byte, 2 high byte, 3 both, 4 a note, 5 a note
;            and a signed offset, 6 a signed offset from the running base),
;            bit 4 a volume byte. Shared: bits 0-3 mark R6, R11, R12, R13
;   #7E      Next segment (banked songs, sub-stream A only, section 9)
;   #7F      End: to the loop offset; in a song that ends (sub-stream A
;            only) the music stops as Stop stops it and Finished is set
;   #80-#FF  Call: bits 0-4 the count of items (0: a count byte follows),
;            bit 5 at a pitch (a notes byte follows), bit 6 near (a
;            distance byte back from the call follows; clear: a 2-byte
;            offset), in that order
;
; The player is assembled for one song (EXP-011): the exporter defines
;   DEPTHA, DEPTHB, DEPTHC, DEPTHS  each sub-stream's own deepest nesting of
;            calls, 0 to 8 (4.4 point 4)
;   LOOPS    the song loops: the loop offsets are in the table
;   NOTES    the note part: the note forms, the calls at a pitch, the table
;   TABLE12  with NOTES: the table is the 12-value form (5.3), each entry
;            worked out at its look-up (way (b)); without it the table is
;            stored in full, two bytes a note from the lowest
;   FORM6    with NOTES: tone form 6 and the running bases
;   VOLITEM  the data holds volume items
;   PROG     the program build: no game block, the program at ORIGIN
;   BAR      with PROG: an address; the program calls it once a frame,
;            after Play and while the song plays, for the song bar on the
;            tape's screen (bar.asm, EXP-015). Nothing else changes
;   SONG_AT  with PROG: the song's address, apart from the player
;   BANKS    with PROG, Small: a banked song (section 9), BANKS its count of
;            segments, 1 to 5. The sub-streams are in segments of up to
;            16,384 bytes, each read at #C000 in its memory bank; at `song`
;            the sub-stream table (segment 0's starts and the loop offsets,
;            counted from #C000), then the bank table (the loop segment,
;            then each segment's bank), then the note table. Every offset
;            inside a segment counts from #C000; segment 1 on holds its own
;            four start offsets in its first 8 bytes. Next segment (#7E, in
;            A) pages the next segment in and sets all four positions to its
;            starts; A's End pages the loop segment in and sets all four to
;            the loop offsets. The program pages segment 0 in before Start
;            and puts back the bank it found before it returns to BASIC,
;            with BC = 0 (9.9 point 2)
;   SONG_ADDR  game build: the song's address in the block (start + 15),
;            which Start reads once (6.1, 6.2): the song may be anywhere
;   EVENTS   game build: shared frame items with bit 4 carry an event
;            value, stored in Event, with Event count one up (section 7)
;   EFFECTS  game build, Small: game effects (section 12), with EFFN the
;            effects' count, BANKLEN the bank's bytes, DEPTHE (and, with
;            HISS, where an effect hisses, DEPTHH) the bank's deepest
;            nesting; the song's channel list LISTLEN bytes as runs with
;            the loop frame's run at LISTLOOP, or with LISTBITS two bits a
;            frame, LISTFRAMES frames, the loop at frame LISTLOOP; or EFFCH,
;            every effect on that channel. Every music write of R0 to R6
;            and R8 to R10 goes through put, which keeps the music's copy
;            and writes the chip unless the effect holds the register
;   EFFNOTES with EFFECTS and NOTES: the bank holds note forms (an effect's
;            tone a note of the song's table at the effect's pitch now;
;            with FORM6, form 6 from the effect's own running base)
;   EFFPITCH with EFFNOTES: an effect of changeable pitch (its flags' bit
;            1): Effect sets its pitch now to B
;   VOLUME   game build: the music volume and fade (section 8): each
;            music volume kept as the data gives it and written lowered by
;            15 - Volume now; Volume now moves towards Volume target every
;            Fade speed frames, and R8, R9 and R10 are written again in a
;            frame where it moved, before R7
;
; Write order inside a Play call (6.5, ruled): channel A's R0, R1, R8, then
; B's and C's, then the shared R6, R11, R12, R13, then, with VOLUME, R8, R9
; and R10 again where Volume now moved, then R7 if it changed. Stop and a
; song's end write R8, R9, R10 = 0, then R7. With EFFECTS, after the four
; sub-streams: a channel handed back, the effect's channel, the effect's
; R6; Stop and a song's end write only the volumes the effect does not
; hold. Play changes AF, BC, DE and HL only, never the alternate registers,
; IX or IY, never turns interrupts on or off and never writes port #7FFD
; (with BANKS, the program build's Play changes bank at a cut and at the
; loop, interrupts off for the two writes, 9.7). Stack: at most 8 bytes, 10
; with EFFECTS, the return address included. No self-changing code.

        ifndef ORIGIN
ORIGIN  equ     #8000
        endif
        ifndef WORK
WORK    equ     #F000
        endif
        ifndef DEPTHA
DEPTHA  equ     8
        endif
        ifndef DEPTHB
DEPTHB  equ     8
        endif
        ifndef DEPTHC
DEPTHC  equ     8
        endif
        ifndef DEPTHS
DEPTHS  equ     8
        endif

        ifdef LOOPS
HEAD    equ     16              ; the sub-stream table: start and loop offsets
        else
HEAD    equ     8               ; start offsets only
        endif
        ifdef   BANKS
BANKT   equ     song+HEAD       ; the bank table: the loop segment, then each segment's bank
BANKM   equ     #5B5C           ; the system's record of port #7FFD
LOWEST  equ     song+HEAD+1+BANKS
TABLE   equ     song+HEAD+2+BANKS
        else
        ifdef   SONG_ADDR
        ifdef   NOTES
LOWEST  equ     LOWB            ; the table's lowest note, kept by Start
        endif
        else
LOWEST  equ     song+HEAD       ; the table's lowest note
TABLE   equ     song+HEAD+1     ; its entries (or the 12 values)
        endif
        endif

; Working memory (6.3). Each sub-stream's state: +0 wait, +1 position (2),
; +3 the top of its call stack (2, the address of the top entry's last
; byte; the byte just before the first entry when empty), with the note
; part +5 pitch now; then one entry a level: return position (2), items
; left (1) and, with the note part, the pitch outside (1). Each sub-stream
; at its own depth.
        ifdef NOTES
SBA     equ     6+4*DEPTHA
SBB     equ     6+4*DEPTHB
SBC     equ     6+4*DEPTHC
SBS     equ     6+4*DEPTHS
        else
SBA     equ     5+3*DEPTHA
SBB     equ     5+3*DEPTHB
SBC     equ     5+3*DEPTHC
SBS     equ     5+3*DEPTHS
        endif
ST0     equ     WORK
ST1     equ     ST0+SBA
ST2     equ     ST1+SBB
ST3     equ     ST2+SBC
; The scratch bytes lent to the game: nothing in them is kept between Play
; calls (one range, 9 bytes).
SCRATCH equ     ST3+SBS
CUR     equ     SCRATCH         ; the state of the sub-stream being read (2)
CHAN    equ     SCRATCH+2       ; its number: 0 to 2 a channel, 3 shared
CTL     equ     SCRATCH+3       ; the control byte of the item
CNT     equ     SCRATCH+4       ; a call's count of items
ITEM    equ     SCRATCH+5       ; the address of a call item (2)
PER     equ     SCRATCH+7       ; a tone's period (2)
SCRATCH_END equ SCRATCH+9
; Kept between Play calls.
MIXW    equ     SCRATCH_END     ; R7 as last written
MX0     equ     SCRATCH_END+1   ; each channel's R7 bits, placed as A's (3)
        ifdef FORM6
BASE    equ     SCRATCH_END+4   ; each channel's running base (3 x 2)
        ifdef   EFFNOTES
KEPT_END equ    SCRATCH_END+12  ; and the effect's (2), at BASE + 6
        else
KEPT_END equ    SCRATCH_END+10
        endif
        else
KEPT_END equ    SCRATCH_END+4
        endif
        ifdef   VOLUME
MV      equ     KEPT_END        ; each channel's music volume as the data gives it (3)
FADEC   equ     KEPT_END+3      ; frames counted towards the next step of the fade
VOL_END equ     KEPT_END+4
        else
VOL_END equ     KEPT_END
        endif
        ifdef   SONG_ADDR
SONGP   equ     VOL_END         ; the song's address, read by Start (2)
        ifdef   NOTES
LOWB    equ     VOL_END+2       ; the table's lowest note (1)
TABP    equ     VOL_END+3       ; where its entries are (2)
MUSIC_END equ   VOL_END+5
        else
MUSIC_END equ   VOL_END+2
        endif
        else
MUSIC_END equ   VOL_END
        endif
        ifdef   EFFECTS
; Game effects (section 12). The music's copies (12.4.2): for each register
; r of R0 to R10, at COPY + 2r what the music would hold on the chip, and at
; COPY + 2r + 1 a flag, 1 where the effect holds the register (the effect
; channel's tone and volume while it plays; R6 on a frame where it hisses).
; Then the effect channel sub-stream's state and, where an effect hisses,
; the effect shared sub-stream's, each as a music state at the bank's own
; depth; the effect's mixer bits; the channel to hand back on the next Play
; (1 + the channel, 0 none); the list's entry for the frame the next Play
; plays, and the list's place.
        ifndef  DEPTHE
DEPTHE  equ     2
        endif
        ifndef  DEPTHH
DEPTHH  equ     0
        endif
        ifdef NOTES
SBE     equ     6+4*DEPTHE
SBH     equ     6+4*DEPTHH
        else
SBE     equ     5+3*DEPTHE
SBH     equ     5+3*DEPTHH
        endif
        ifdef   EFFPITCH
EPIT    equ     MUSIC_END       ; the pitch Effect was given, kept while it starts the effect
COPY    equ     MUSIC_END+1
        else
COPY    equ     MUSIC_END
        endif
ES0     equ     COPY+22
        ifdef   HISS
ES1     equ     ES0+SBE
EFLG    equ     ES1+SBH         ; the effect playing hisses: 1
EMIX    equ     EFLG+1
        else
EMIX    equ     ES0+SBE
        endif
HB      equ     EMIX+1
LCH     equ     EMIX+2
        ifdef   EFFCH
work_end equ    EMIX+3
        else
LPOS    equ     EMIX+3          ; the run, or the byte, of the list (2)
LLEFT   equ     EMIX+5          ; frames left in the run, or in the list (2)
        ifdef   LISTBITS
LSH     equ     EMIX+7          ; the frame's place in its byte
work_end equ    EMIX+8
        else
work_end equ    EMIX+7
        endif
        endif
        else
        ifdef   BANKS
SEG     equ     MUSIC_END       ; the segment paged in
SAVED   equ     MUSIC_END+1     ; the paging the program found, put back at its end
work_end equ    MUSIC_END+2
        else
work_end equ    MUSIC_END
        endif
        endif

; A sub-stream's state from its position on (Start's .one and the effect's
; estate, one copy): HL = the position's place, DE = the first item; the
; position, the stack top empty (the byte before the first entry), and with
; the note part pitch now pv.
        macro   SSTATE pv
        ld      (hl),e                  ; position
        inc     hl
        ld      (hl),d
        inc     hl
        ld      d,h
        ld      e,l
        inc     de                      ; empty: the byte before the first entry
        ifdef   NOTES
        inc     de
        endif
        ld      (hl),e
        inc     hl
        ld      (hl),d
        ifdef   NOTES
        inc     hl
        ld      (hl),pv                 ; pitch now
        endif
        endm

        org     ORIGIN
        ifndef  PROG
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
song_address:                           ; start + 15: where the song is
        dw      song
        else
        ifdef   EFFECTS
        dw      0                       ; start + 15: no song address here
        endif
        endif
        ifdef   EFFECTS
        db      0                       ; start + 17: spare (no set)
game_effect:                            ; start + 18
        jp      effect
effect_now:                             ; start + 21
        db      0
effect_channel:                         ; start + 22
        db      0
        endif
        else

; The program (10.1): Start; a key still held from LOAD "" (instant loading)
; does not count: first no key, then a press; then Stop and back to BASIC.
; The memory bank is never changed, except in a banked song (BANKS): there
; segment 0 is paged in before Start and the paging found put back at the
; end, with BC = 0 so the starting line prints nothing (9.9 point 2).
program:
        ifdef   BANKS
        ld      a,(BANKM)
        ld      (SAVED),a
        xor     a
        call    page
        endif
        call    start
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
        ifdef   BANKS
        ld      a,(SAVED)
        call    select
        ld      bc,0
        endif
        ret
        endif

; Start (6.2): every sub-stream to its start, its wait 0, its call stack
; empty and its pitch 0, each state at its own size; R7 held as #3F and the
; mixer bits off; the chip in the starting state (R0 to R12 written, R7 =
; #3F, R13 not); Finished cleared. The running bases are left as they are.
; Interrupts off while it works, back on only if they were on.
start:
        ld      a,i
        jp      pe,.ints
        ld      a,i
.ints:
        di
        push    af
        xor     a
        ld      (finished),a
        ifdef   EVENTS
        ld      (event),a
        ld      (event_count),a
        endif
        ifdef   VOLUME
        ld      (fade_speed),a
        ld      l,a
        ld      h,a
        ld      (MV),hl                 ; the music volumes 0, as the chip's
        ld      (MV+2),hl               ; and the fade's count
        ld      a,15
        ld      (volume_target),a
        ld      (volume_now),a
        endif
        ld      a,#3F
        ld      (MIXW),a
        call    off
        ifdef   EFFECTS
        ld      hl,COPY                 ; the copies as the chip starts, nothing held
        ld      b,22
        xor     a
.copy:
        ld      (hl),a
        inc     hl
        djnz    .copy
        ld      (effect_now),a          ; no effect, none to hand back
        ld      (HB),a
        ifndef  EFFCH
        ifdef   LISTBITS
        ld      hl,LISTFRAMES
        ld      (LLEFT),hl
        ld      hl,chlist
        call    lbits                   ; A = 0: the first frame's entry
        else
        ld      hl,chlist
        call    lrun
        endif
        endif
        endif
        ifdef   SONG_ADDR
        ld      hl,(song_address)       ; read once (6.2)
        ld      (SONGP),hl
        ifdef   NOTES
        ld      bc,HEAD
        add     hl,bc
        ld      a,(hl)
        ld      (LOWB),a
        inc     hl
        ld      (TABP),hl
        endif
        ld      de,(SONGP)
        else
        ld      de,song
        endif
        ld      hl,ST0
        call    .one
        ld      hl,ST1
        call    .one
        ld      hl,ST2
        call    .one
        ld      hl,ST3
        call    .one
        ld      bc,#FFFD
        ld      d,0
.reg:
        ld      b,#FF
        out     (c),d
        ld      b,#BF
        xor     a
        ld      e,a
        ld      a,d
        cp      7
        ld      a,e
        jr      nz,.write
        ld      a,#3F
.write:
        out     (c),a
        inc     d
        ld      a,d
        cp      13
        jr      nz,.reg
        pop     af
        ret     po
        ei
        ret
; One sub-stream's state: HL = the state, DE = its entry in the table;
; gives DE at the next entry.
.one:
        ld      (hl),0                  ; wait
        inc     hl
        ex      de,hl
        ld      c,(hl)
        inc     hl
        ld      b,(hl)
        inc     hl
        ifdef   LOOPS
        inc     hl
        inc     hl
        endif
        push    hl
        ifdef   SONG_ADDR
        ld      hl,(SONGP)
        else
        ifdef   BANKS
        ld      hl,#C000                ; segment 0's starts, counted from #C000 (9.2)
        else
        ld      hl,song
        endif
        endif
        add     hl,bc
        ex      de,hl
        SSTATE  0
        pop     de
        ret

; Stop (6.2): R8, R9, R10 = 0, the mixer bits off, Finished set, then R7
; written last whatever it held. Interrupts as Start.
stop:
        ld      a,i
        jp      pe,.ints
        ld      a,i
.ints:
        di
        push    af
        ld      a,#FF                   ; never R7: the R7 step always writes
        ld      (MIXW),a
        call    silence
        ifdef   EFFECTS
        call    step7
        endif
        pop     af
        ret     po
        ei
        ret

; What Stop does, without the interrupt work: also the end of a song that
; does not loop (4.5.5). Ends with the R7 step; in an effect build the
; caller takes that step (after the effect, at a song's end), and the
; volumes go through the write routine: their copies 0, the chip's only
; where the effect does not hold them (6.2).
silence:
        ld      a,1
        ld      (finished),a
        ld      bc,#FFFD
        ifdef   EFFECTS
        ld      l,8
.put:
        xor     a
        call    put
        inc     l
        ld      a,l
        cp      11
        jr      nz,.put
        jp      off
        else
        ld      d,8
.reg:
        ld      b,#FF
        out     (c),d
        ld      b,#BF
        xor     a
        out     (c),a
        inc     d
        ld      a,d
        cp      11
        jr      nz,.reg
        call    off
        jp      step7
        endif

; Each channel's tone and noise off.
off:
        ld      hl,#0909
        ld      (MX0),hl
        ld      (MX0+1),hl
        ret

        ifdef   BANKS
; A banked song (section 9). Next segment (9.5): the next segment paged in
; and all four positions set to its own start offsets, its first 8 bytes.
; At a cut every sub-stream's wait has run out and its call stack is empty
; (9.4), so the positions are all that changes.
nextseg:
        ld      a,(SEG)
        inc     a
        call    page
        ld      hl,#C000
        ld      c,2
        jr      seats
        ifdef   LOOPS
; A's End in a looping song (9.6): the loop segment paged in and all four
; positions set to their loop offsets in the sub-stream table.
loopseg:
        ld      a,(BANKT)
        call    page
        ld      hl,song+2
        ld      c,4
        endif
; HL = the first of four offsets, C = the step from one to the next: each
; sub-stream's position #C000 + its offset.
seats:
        ld      b,0
        ld      de,ST0+1
        call    .one
        ld      de,ST1+1
        call    .one
        ld      de,ST2+1
        call    .one
        ld      de,ST3+1
.one:
        ldi                             ; the low byte; HL one on, BC one less
        ld      a,(hl)
        add     a,#C0
        ld      (de),a
        add     hl,bc                   ; HL at the next offset
        inc     c                       ; BC the step again
        ret
; Segment A paged in at #C000 (9.3, 9.7): its bank from the bank table to
; port #7FFD and to the system's record at #5B5C, the record's other bits
; kept. Called only from the program and from Play, which the program
; calls with interrupts on (EI before HALT), so they are off for the two
; writes and on again after.
page:
        ld      (SEG),a
        ld      hl,BANKT+1
        ld      e,a
        ld      d,0
        add     hl,de
        ld      a,(BANKM)
        and     #F8
        or      (hl)
; A = the paging, to port #7FFD and the record.
select:
        ld      bc,#7FFD
        di
        ld      (BANKM),a
        out     (c),a
        ei
        ret
        endif

; Play (6.4): one frame. Each sub-stream in the order A, B, C, shared, then
; the R7 step.
        ifdef   QUICK
; The Quick build (13): one reader for each sub-stream, made from the one
; source by the four macros below, each reader with its own state at fixed
; addresses (qs, the state; qn, its number: 0 to 2 a channel, 3 shared), so
; no reader looks up where its state, registers or bits are. The data, the
; working memory and the chip writes are the Small build's.
;
; A register write: qr, then the next data byte. B = #FF on entry and exit,
; C = #FD.
        macro   QOUT qr
        ld      a,qr
        out     (c),a
        ld      b,#BF
        ld      a,(de)
        inc     de
        out     (c),a
        ld      b,#FF
        endm
; A sub-stream's wait, its items up to a frame item, and its calls and End.
        macro   QHEAD qn, qs
        ld      hl,qs
        ld      a,(hl)
        or      a
        jr      z,read_qn
        dec     (hl)                    ; a wait carries on
        jp      next_qn
read_qn:
        ld      de,(qs+1)
item_qn:
        ld      a,(de)
        cp      #30
        jp      c,wait_qn
        cp      #7E
        jp      c,frame_qn
        cp      #80
        jp      c,end_qn
        ld      h,d                     ; a call: HL = the call item
        ld      l,e
        inc     de
        ld      c,a
        and     #1F
        jr      nz,short_qn
        ld      a,(de)                  ; the long form: a count byte
        inc     de
short_qn:
        ld      (CNT),a
        ifdef   NOTES
        ld      b,0
        bit     5,c
        jr      z,flat_qn
        ld      a,(de)                  ; at a pitch: the notes byte
        inc     de
        ld      b,a
flat_qn:
        endif
        bit     6,c
        jr      z,far_qn
        ld      a,(de)                  ; near: the distance back
        inc     de
        ld      c,a
        ld      a,l
        sub     c
        ld      l,a
        ld      a,h
        sbc     a,0
        ld      h,a
        jr      push_qn
far_qn:
        ex      de,hl
        ld      e,(hl)
        inc     hl
        ld      d,(hl)
        inc     hl
        push    hl
        ifdef   SONG_ADDR
        ld      hl,(SONGP)
        else
        ld      hl,song
        endif
        add     hl,de
        pop     de
push_qn:
        ; HL = the run, DE = where to come back to, B = the call's pitch
        push    hl
        ld      hl,(qs+3)
        inc     hl
        ld      (hl),e
        inc     hl
        ld      (hl),d
        inc     hl
        ld      a,(CNT)
        ld      (hl),a
        ifdef   NOTES
        inc     hl
        ld      a,(qs+5)
        ld      (hl),a                  ; the pitch outside, kept in the entry
        add     a,b
        ld      (qs+5),a
        endif
        ld      (qs+3),hl
        pop     de
        jp      item_qn
end_qn:
        ifdef   LOOPS
        ifdef   SONG_ADDR
        ld      hl,(SONGP)
        ld      de,2+4*qn
        add     hl,de
        ld      e,(hl)
        inc     hl
        ld      d,(hl)
        ld      hl,(SONGP)
        else
        ld      hl,(song+2+4*qn)
        ld      de,song
        endif
        add     hl,de
        ex      de,hl
        jp      item_qn
        else
        jp      silence                 ; out of Play: the rest not read
        endif
wait_qn:
        inc     de
        ld      (qs),a
        jp      done_qn
        endm
; A channel's volume item and frame item; ends at QTAIL's done.
        macro   QCHAN qn, qs
        ifdef   VOLITEM
vitem_qn:
        inc     de
        and     #0F
        ifdef   VOLUME
        ld      (MV+qn),a               ; kept, and written lowered
        call    lower
        endif
        ld      l,a
        ld      bc,#FFFD
        ld      a,8+qn
        out     (c),a
        ld      b,#BF
        out     (c),l
        jp      done_qn
        endif
        ifdef   NOTES
note_qn:
        push    hl                      ; L = the control byte
        ifdef   FORM6
        bit     2,l
        jp      nz,base_qn
        endif
        ld      a,(de)                  ; the note
        inc     de
        ld      hl,qs+5
        add     a,(hl)                  ; at the pitch now
        ld      hl,LOWEST
        sub     (hl)                    ; the entry, counted from the lowest note
        ifdef   TABLE12
        ld      b,1                     ; s - 1 = 1 + the octave (5.3)
oct_qn:
        cp      12
        jr      c,inoct_qn
        sub     12
        inc     b
        jr      oct_qn
inoct_qn:
        ifdef   SONG_ADDR
        ld      hl,(TABP)
        else
        ld      hl,TABLE
        endif
        add     a,a
        add     a,l
        ld      l,a
        adc     a,h
        sub     l
        ld      h,a
        ld      a,(hl)
        inc     hl
        ld      h,(hl)
        ld      l,a                     ; HL = the value for the note's place in the octave
shift_qn:
        srl     h
        rr      l
        djnz    shift_qn
        inc     hl                      ; rounded once, half up
        srl     h
        rr      l
        else
        ld      l,a
        ld      h,0
        add     hl,hl
        ifdef   SONG_ADDR
        ld      bc,(TABP)
        else
        ld      bc,TABLE
        endif
        add     hl,bc
        ld      a,(hl)
        inc     hl
        ld      h,(hl)
        ld      l,a                     ; HL = its period
        endif
        ifdef   FORM6
        ld      (BASE+2*qn),hl          ; the running base: before form 5's offset
        endif
        pop     bc
        push    bc
        bit     1,c
        jr      z,nr_qn
        ld      a,(de)                  ; form 5: and the offset
        inc     de
        ld      c,a
        add     a,a
        sbc     a,a
        ld      b,a
        add     hl,bc
nr_qn:
        ld      bc,#FFFD
        ld      a,2*qn
        out     (c),a
        ld      b,#BF
        out     (c),l
        ld      b,#FF
        ld      a,2*qn+1
        out     (c),a
        ld      b,#BF
        out     (c),h
        ld      b,#FF
        pop     hl
        jp      vol_qn
        ifdef   FORM6
base_qn:
        ld      a,(de)                  ; form 6: the offset from the base
        inc     de
        ld      c,a
        add     a,a
        sbc     a,a
        ld      b,a
        ld      hl,(BASE+2*qn)
        add     hl,bc
        jp      nr_qn
        endif
        endif
frame_qn:
        ifdef   VOLITEM
        cp      #40
        jp      c,vitem_qn
        endif
        inc     de
        ld      l,a                     ; L = the control byte
        ld      bc,#FFFD
        ifdef   NOTES
        bit     5,l
        jp      nz,note_qn
        endif
        bit     1,l
        jr      z,rh_qn
        QOUT    2*qn
rh_qn:
        bit     2,l
        jr      z,vol_qn
        QOUT    2*qn+1
vol_qn:
        bit     4,l
        jr      z,mix_qn
        ifdef   VOLUME
        ld      a,(de)
        inc     de
        ld      (MV+qn),a               ; kept, and written lowered
        call    lower
        ld      b,#FF
        ld      h,a
        ld      a,8+qn
        out     (c),a
        ld      b,#BF
        out     (c),h
        else
        QOUT    8+qn
        endif
mix_qn:
        ld      a,l                     ; the channel's share of R7
        and     #09
        ld      (MX0+qn),a
        endm
; The shared frame item; ends at QTAIL's done.
        macro   QSHARED qn
frame_qn:
        inc     de
        ld      l,a
        ld      bc,#FFFD
        bit     0,l
        jr      z,s1_qn
        QOUT    6
s1_qn:
        bit     1,l
        jr      z,s2_qn
        QOUT    11
s2_qn:
        bit     2,l
        jr      z,s3_qn
        QOUT    12
s3_qn:
        bit     3,l
        ifdef   EVENTS
        jr      z,s4_qn
        QOUT    13
s4_qn:
        bit     4,l
        jr      z,done_qn
        ld      a,(de)                  ; an event (section 7): its value
        inc     de
        ld      (event),a
        ld      hl,event_count
        inc     (hl)
        else
        jr      z,done_qn
        QOUT    13
        endif
        endm
; The item counted off the calls it ends, and the position kept.
        macro   QTAIL qn, qs
done_qn:
        ld      hl,(qs+3)               ; HL = the top
pop_qn:
        ld      a,l
        ifdef   NOTES
        cp      (qs+5)&255              ; empty: the top is the pitch byte
        else
        cp      (qs+4)&255              ; empty: the top's own high byte
        endif
        jr      z,save_qn
        ifdef   NOTES
        dec     hl                      ; the top entry's count
        endif
        dec     (hl)
        jr      nz,save_qn
        ifdef   NOTES
        inc     hl
        ld      a,(hl)                  ; the pitch outside it
        ld      (qs+5),a
        dec     hl
        endif
        dec     hl
        ld      d,(hl)
        dec     hl
        ld      e,(hl)                  ; DE = where it comes back to
        dec     hl                      ; the entry below's last byte
        ld      (qs+3),hl
        jr      pop_qn
save_qn:
        ld      (qs+1),de
next_qn:
        endm

play:
        ld      a,(finished)
        or      a
        ifdef   VOLUME
        jp      nz,fade                 ; the volume still moves; nothing written
        else
        ret     nz
        endif
        QHEAD   0, ST0
        QCHAN   0, ST0
        QTAIL   0, ST0
        QHEAD   1, ST1
        QCHAN   1, ST1
        QTAIL   1, ST1
        QHEAD   2, ST2
        QCHAN   2, ST2
        QTAIL   2, ST2
        QHEAD   3, ST3
        QSHARED 3
        QTAIL   3, ST3
        else
play:
        ld      a,(finished)
        or      a
        ifdef   EFFECTS
        jr      nz,.over                ; the song over: the effect, the fade's step, R7
        else
        ifdef   VOLUME
        jp      nz,fade                 ; the volume still moves; nothing written
        else
        ret     nz
        endif
        endif
        ld      hl,ST0
        xor     a
        call    sub
        ld      hl,ST1
        ld      a,1
        call    sub
        ld      hl,ST2
        ld      a,2
        call    sub
        ld      hl,ST3
        ld      a,3
        call    sub
        ifdef   EFFECTS
        ifndef  EFFCH
        call    lstep                   ; the list to the next frame's entry
        endif
        call    efx                     ; the effect (12.4)
        endif
        endif
        ifdef   VOLUME
        call    fade                    ; Volume now a step, and where it moved,
        call    nz,rewrite              ; R8, R9 and R10 again, before R7 (8.2)
        endif
        ifdef   EFFECTS
        jp      step7
.over:
        call    efx                     ; an effect plays on after the song
        ifdef   VOLUME
        call    fade                    ; the volume still moves; nothing written
        endif
; The R7 step in an effect build: the effect channel's place holds the
; effect's mixer bits while it plays (12.4.2); the music's are put back.
step7:
        ld      a,(effect_now)
        or      a
        jr      z,.music
        ld      a,(effect_channel)
        ld      hl,MX0
        add     a,l
        ld      l,a
        adc     a,h
        sub     l
        ld      h,a
        ld      e,(hl)
        ld      a,(EMIX)
        ld      (hl),a
        push    hl
        call    .music
        pop     hl
        ld      (hl),e
        ret
.music:
        else
step7:
        endif
; The R7 step, the end of every Play call and of Stop: R7 = A + 2 x (B + 2
; x C) from the three channels' bits, written if it differs from the held R7.
        ld      hl,MX0+2
        ld      a,(hl)
        add     a,a
        dec     hl
        add     a,(hl)
        add     a,a
        dec     hl
        add     a,(hl)
        dec     hl                      ; MIXW
        cp      (hl)
        ret     z
        ld      (hl),a
        ld      bc,#FFFD
        ld      l,7
        out     (c),l
        ld      b,#BF
        out     (c),a
        ret

        ifdef   VOLUME
; The music volume and fade (section 8, game-extras.md section 2).
        ifndef  QUICK
; A = a music volume from the data, H = its channel: kept, and given back
; lowered. Keeps DE and H; changes B, C and L.
keep:
        push    hl
        ld      c,a
        ld      a,h
        ld      hl,MV
        add     a,l
        ld      l,a
        adc     a,h
        sub     l
        ld      h,a
        ld      (hl),c
        pop     hl
        ld      a,c
        endif
; A = a music volume, given back lowered by 15 - Volume now, never below 0;
; one with the buzz bit as it is while Volume now is above 0, else 0.
; Changes B and the flags only.
lower:
        ld      b,a
        ld      a,(volume_now)
        bit     4,b
        jr      nz,.buzz
        add     a,b
        sub     15
        ret     nc
        xor     a
        ret
.buzz:
        or      a
        ld      a,b
        ret     nz
        xor     a
        ret

; Volume now one step towards Volume target every Fade speed frames,
; counted in FADEC, or straight to it when Fade speed is 0; a target above
; 15 is taken as 15. NZ where Volume now moved.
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
        ld      (FADEC),a
        ret
.move:
        ld      b,a
        ld      a,(fade_speed)
        or      a
        jr      z,.jump
        ld      c,a
        ld      a,(FADEC)
        inc     a
        cp      c
        jr      nc,.step
        ld      (FADEC),a
        xor     a
        ret
.step:
        xor     a
        ld      (FADEC),a
        ld      a,b
        cp      (hl)
        jr      c,.down
        inc     (hl)                    ; never to 0, so NZ
        ret
.down:
        dec     (hl)
        or      1
        ret
.jump:
        ld      (hl),b
        or      1
        ret

; R8, R9 and R10 written again from the kept music volumes, lowered by the
; Volume now just reached (8.2).
rewrite:
        ld      hl,MV
        ld      e,8
.one:
        ld      a,(hl)
        call    lower
        ld      bc,#FFFD
        ifdef   EFFECTS
        push    hl                      ; an effect's channel is not faded
        ld      l,e
        call    put
        pop     hl
        else
        out     (c),e
        ld      b,#BF
        out     (c),a
        endif
        inc     hl
        inc     e
        ld      a,e
        cp      11
        jr      nz,.one
        ret
        endif

        ifndef  QUICK
; One sub-stream's frame (the Small build): HL = its state, A = its number.
sub:
        ld      (CHAN),a
        ld      a,(hl)
        or      a
        jr      z,.read
        dec     (hl)                    ; a wait carries on
        ret
.read:
        ld      (CUR),hl
.at:
        inc     hl
        ld      e,(hl)
        inc     hl
        ld      d,(hl)
.item:
        ld      a,(de)
        cp      #30
        jp      c,.wait
        ifdef   VOLITEM
        cp      #40
        jp      c,.vitem
        endif
        cp      #7E
        jp      c,.frame
        cp      #80
        jp      c,.end
        ld      (ITEM),de               ; a call, read from its bits
        inc     de
        ld      c,a
        and     #1F
        jr      nz,.short
        ld      a,(de)                  ; the long form: a count byte
        inc     de
.short:
        ld      (CNT),a
        ifdef   NOTES
        ld      b,0
        bit     5,c
        jr      z,.flat
        ld      a,(de)                  ; at a pitch: the notes byte
        inc     de
        ld      b,a
.flat:
        endif
        bit     6,c
        jr      z,.far
        ld      a,(de)                  ; near: the distance back
        inc     de
        push    de
        ld      hl,(ITEM)
        ld      e,a
        ld      d,0
        or      a
        sbc     hl,de
        ex      de,hl
        pop     hl
        jr      .push
.far:
        ld      a,(de)
        ld      l,a
        inc     de
        ld      a,(de)
        ld      h,a
        inc     de
        push    de
        ifdef   EFFECTS
        ld      a,(CHAN)
        cp      4
        endif
        ifdef   SONG_ADDR
        ld      de,(SONGP)
        else
        ifdef   BANKS
        ld      de,#C000                ; inside a segment, from its first byte (9.2)
        else
        ld      de,song
        endif
        endif
        ifdef   EFFECTS
        jr      c,.fa
        ld      de,bank                 ; an effect's: from the bank's first byte
.fa:
        endif
        add     hl,de
        ex      de,hl
        pop     hl
.push:
        ; HL = where to come back to, DE = the run, B = the call's pitch
        push    de
        ex      de,hl
        ld      hl,(CUR)
        inc     hl
        inc     hl
        inc     hl
        push    hl                      ; the top's place
        ld      a,(hl)
        inc     hl
        ld      h,(hl)
        ld      l,a
        inc     hl
        ld      (hl),e
        inc     hl
        ld      (hl),d
        inc     hl
        ld      a,(CNT)
        ld      (hl),a
        ifdef   NOTES
        inc     hl
        endif
        ex      de,hl                   ; DE = the new top
        pop     hl
        ld      (hl),e
        inc     hl
        ld      (hl),d
        ifdef   NOTES
        inc     hl                      ; HL = pitch now
        ld      a,(hl)
        ld      (de),a                  ; kept in the entry
        add     a,b
        ld      (hl),a
        endif
        pop     de
        jp      .item
.end:
        ifdef   EFFECTS
        ld      a,(CHAN)
        cp      4
        jr      c,.music
        pop     hl                      ; the effect's End: out of its reads
        jp      ended
.music:
        endif
        ifdef   BANKS
        cp      #7F
        jr      z,.fin
        call    nextseg                 ; Next segment (9.5): A only, every position to the new segment's starts
.again:
        ld      hl,(CUR)                ; then A reads on from its new position
        jp      .at
.fin:
        ifdef   LOOPS
        call    loopseg                 ; End (9.6): the loop segment, every position to its loop offset
        jr      .again
        endif
        endif
        ifdef   LOOPS
        ifndef  BANKS
        ld      a,(CHAN)
        add     a,a
        add     a,a
        ld      l,a
        ld      h,0
        ifdef   SONG_ADDR
        ld      bc,(SONGP)
        add     hl,bc
        inc     hl
        inc     hl
        else
        ld      bc,song+2
        add     hl,bc
        endif
        ld      e,(hl)
        inc     hl
        ld      d,(hl)
        ifdef   SONG_ADDR
        ld      hl,(SONGP)
        else
        ld      hl,song
        endif
        add     hl,de
        ex      de,hl
        jp      .item
        endif
        else
        pop     hl                      ; out of Play: B, C and shared not read
        ifdef   EFFECTS
        call    silence
        call    efx                     ; then the effect, then R7 last (4.5.5)
        jp      step7
        else
        jp      silence
        endif
        endif
.wait:
        inc     de
        ld      hl,(CUR)
        ld      (hl),a
        jp      .done
        ifdef   VOLITEM
.vitem:
        inc     de
        and     #0F
        ld      l,a
        ld      a,(CHAN)
        ifdef   EFFECTS
        cp      4
        jr      c,.vmusic
        ld      a,(effect_channel)      ; the effect's: straight to the chip
        add     a,8
        ld      bc,#FFFD
        out     (c),a
        ld      b,#BF
        out     (c),l
        jp      .done
.vmusic:
        endif
        ifdef   VOLUME
        ld      h,a
        ld      a,l
        call    keep                    ; kept, and written lowered
        ld      l,a
        ld      a,h
        endif
        add     a,8
        ld      bc,#FFFD
        ifdef   EFFECTS
        ld      h,a
        ld      a,l
        ld      l,h
        call    put
        else
        out     (c),a
        ld      b,#BF
        out     (c),l
        endif
        jp      .done
        endif
.frame:
        inc     de
        ld      (CTL),a
        ld      a,(CHAN)
        cp      3
        jp      z,.shared
        ifdef   EFFECTS
        jp      nc,.efx
        endif
        ld      h,a
        add     a,a
        ld      l,a
        ld      bc,#FFFD
        ld      a,(CTL)
        ifdef   NOTES
        bit     5,a
        jr      nz,.note
        endif
        rra
        rra
        jr      nc,.rh
        push    af
        ifdef   EFFECTS
        ld      a,(de)
        inc     de
        call    put
        else
        out     (c),l
        ld      b,#BF
        ld      a,(de)
        inc     de
        out     (c),a
        ld      b,#FF
        endif
        pop     af
.rh:
        inc     l
        rra
        jp      nc,.vol
        ifdef   EFFECTS
        ld      a,(de)
        inc     de
        call    put
        else
        out     (c),l
        ld      b,#BF
        ld      a,(de)
        inc     de
        out     (c),a
        endif
        jp      .vol
        ifdef   NOTES
.note:
        ifdef   FORM6
        bit     2,a
        jp      nz,.base
        endif
        push    hl
        ld      a,(de)                  ; the note
        inc     de
        ld      c,a
        ld      hl,(CUR)
        ld      a,5
        add     a,l
        ld      l,a
        adc     a,h
        sub     l
        ld      h,a
        ld      a,(hl)                  ; pitch now
        add     a,c
        ld      hl,LOWEST
        sub     (hl)                    ; the entry, counted from the lowest note
        ifdef   TABLE12
        ld      b,1                     ; s - 1 = 1 + the octave (5.3)
.oct:
        cp      12
        jr      c,.inoct
        sub     12
        inc     b
        jr      .oct
.inoct:
        ifdef   SONG_ADDR
        ld      hl,(TABP)
        else
        ld      hl,TABLE
        endif
        add     a,a
        add     a,l
        ld      l,a
        adc     a,h
        sub     l
        ld      h,a
        ld      a,(hl)
        inc     hl
        ld      h,(hl)
        ld      l,a                     ; HL = the value for the note's place in the octave
.shift:
        srl     h
        rr      l
        djnz    .shift
        inc     hl                      ; rounded once, half up
        srl     h
        rr      l
        ld      b,h
        ld      c,l
        else
        ld      l,a
        ld      h,0
        add     hl,hl
        ifdef   SONG_ADDR
        ld      bc,(TABP)
        else
        ld      bc,TABLE
        endif
        add     hl,bc
        ld      c,(hl)
        inc     hl
        ld      b,(hl)                  ; BC = its period
        endif
        pop     hl
        ifdef   FORM6
        push    hl                      ; the running base: the period before
        ld      a,l                     ; form 5's offset (5.1 point 6)
        ld      hl,BASE
        add     a,l
        ld      l,a
        adc     a,h
        sub     l
        ld      h,a
        ld      (hl),c
        inc     hl
        ld      (hl),b
        pop     hl
        endif
        ld      a,(CTL)
        bit     1,a
        jr      z,.nr
        ld      a,(de)                  ; form 5: and the offset
        inc     de
        push    hl
        ld      l,a
        add     a,a
        sbc     a,a
        ld      h,a
        add     hl,bc
        ld      b,h
        ld      c,l
        pop     hl
.nr:
        ld      (PER),bc
        ld      bc,#FFFD
        ifdef   EFFNOTES
        ld      a,l                     ; L = 6: the effect's note (.enote)
        cp      6
        jp      z,.enr
        endif
        ifdef   EFFECTS
        ld      a,(PER)
        call    put
        inc     l
        ld      a,(PER+1)
        call    put
        else
        out     (c),l
        ld      b,#BF
        ld      a,(PER)
        out     (c),a
        ld      b,#FF
        inc     l
        out     (c),l
        ld      b,#BF
        ld      a,(PER+1)
        out     (c),a
        endif
        jp      .vol
        ifdef   FORM6
.base:
        ld      a,(de)                  ; form 6: the offset from the base
        inc     de
        push    hl
        ld      c,a
        add     a,a
        sbc     a,a
        ld      b,a
        ld      a,l
        ld      hl,BASE
        add     a,l
        ld      l,a
        adc     a,h
        sub     l
        ld      h,a
        ld      a,(hl)
        inc     hl
        ld      h,(hl)
        ld      l,a
        add     hl,bc
        ld      b,h
        ld      c,l
        pop     hl
        jr      .nr
        endif
        endif
.vol:
        ld      a,(CTL)
        bit     4,a
        jr      z,.mix
        ifdef   VOLUME
        ld      a,(de)
        inc     de
        call    keep                    ; kept, and written lowered
        ld      bc,#FFFD
        ifdef   EFFECTS
        ld      b,a
        ld      a,h
        add     a,8
        ld      l,a
        ld      a,b
        call    put
        else
        ld      l,a
        ld      a,h
        add     a,8
        out     (c),a
        ld      b,#BF
        out     (c),l
        endif
        else
        ld      bc,#FFFD
        ifdef   EFFECTS
        ld      a,h
        add     a,8
        ld      l,a
        ld      a,(de)
        inc     de
        call    put
        else
        ld      a,h
        add     a,8
        out     (c),a
        ld      b,#BF
        ld      a,(de)
        inc     de
        out     (c),a
        endif
        endif
.mix:
        ld      a,(CTL)                 ; the channel's share of R7
        and     #09
        ld      c,a
        ld      a,h
        ld      hl,MX0
        add     a,l
        ld      l,a
        adc     a,h
        sub     l
        ld      h,a
        ld      (hl),c
        jp      .done
.shared:
        ld      bc,#FFFD
        ld      a,(CTL)
        rra
        jr      nc,.s1
        ifdef   EFFECTS
        push    af                      ; R6 through the write routine
        ld      l,6
        ld      a,(de)
        inc     de
        call    put
        pop     af
        else
        ld      l,6
        call    .out
        endif
.s1:
        rra
        jr      nc,.s2
        ld      l,11
        call    .out
.s2:
        rra
        jr      nc,.s3
        ld      l,12
        call    .out
.s3:
        rra
        ifdef   EVENTS
        jr      nc,.s4
        ld      l,13
        call    .out
.s4:
        rra
        jr      nc,.done
        ld      a,(de)                  ; an event (section 7): its value
        inc     de
        ld      (event),a
        ld      hl,event_count
        inc     (hl)
        else
        jr      nc,.done
        ld      l,13
        call    .out
        endif
.done:
        ld      hl,(CUR)
        inc     hl
        ld      (hl),e
        inc     hl
        ld      (hl),d
        inc     hl                      ; HL = the top's place
.pop:
        ld      e,(hl)
        inc     hl
        ld      d,(hl)                  ; DE = the top; HL = its high byte's place
        ld      a,l
        ifdef   NOTES
        inc     a                       ; empty: the top is the pitch byte, just after
        endif
        cp      e                       ; (without the note part, this byte itself)
        ret     z
        ifdef   NOTES
        dec     de                      ; the top entry's count
        endif
        ld      a,(de)
        dec     a
        ld      (de),a
        ret     nz
        ifdef   NOTES
        inc     de
        ld      a,(de)                  ; the pitch outside it
        inc     hl
        ld      (hl),a
        dec     hl
        dec     de
        endif
        dec     de
        ld      a,(de)
        ld      b,a
        dec     de
        ld      a,(de)
        ld      c,a                     ; BC = where it comes back to
        dec     de                      ; the entry below's last byte
        ld      (hl),d
        dec     hl
        ld      (hl),e
        dec     hl
        ld      (hl),b
        dec     hl
        ld      (hl),c                  ; the position
        inc     hl
        inc     hl
        jr      .pop
.out:
        push    af
        ld      b,#FF
        out     (c),l
        ld      b,#BF
        ld      a,(de)
        inc     de
        out     (c),a
        pop     af
        ret
        ifdef   EFFECTS
; An effect's frame item (12.4.1): number 4 its channel sub-stream, 5 its
; shared one. Its tone and volume go straight to the effect channel's
; registers (raw forms only: an effect of fixed pitch, 12.1 point 3), its
; mixer bits to their own byte, never the channel's; its R6 straight to
; the chip.
.efx:
        ld      bc,#FFFD
        cp      5
        jr      z,.efs
        ld      a,(effect_channel)
        ld      h,a
        add     a,a
        ld      l,a
        ld      a,(CTL)
        ifdef   EFFNOTES
        bit     5,a
        jr      nz,.enote
        endif
        bit     1,a
        call    nz,.out                 ; the low byte
        inc     l
        bit     2,a
        call    nz,.out                 ; the high byte
.evol:
        bit     4,a
        jr      z,.emix
        ld      a,h
        add     a,8
        ld      l,a
        call    .out                    ; the volume
.emix:
        ld      a,(CTL)
        and     #09
        ld      (EMIX),a
        ifdef   HISS
        ; R6 is held on a frame where the effect hisses (its noise on); on a
        ; frame where it stops, the music's R6 goes back to the chip
        ld      hl,COPY+13
        and     8
        jr      nz,.quiet
        ld      (hl),1
        jp      .done
.quiet:
        ld      a,(hl)
        ld      (hl),0
        or      a
        jp      z,.done
        dec     hl
        ld      a,(hl)
        ld      l,6
        ld      b,#FF
        out     (c),l
        ld      b,#BF
        out     (c),a
        endif
        jp      .done
.efs:
        ld      a,(CTL)
        rra
        jp      nc,.done
        ld      l,6
        call    .out
        jp      .done
        ifdef   EFFNOTES
; An effect's note form: the music's look-up with L = 6 (the effect's own
; running base at BASE + 6), its pitch now the effect's; then both tone
; bytes straight to the effect channel's registers.
.enote:
        ld      l,6
        jp      .note
.enr:
        ld      a,h
        add     a,a
        ld      l,a
        ld      a,(PER)
        out     (c),l
        ld      b,#BF
        out     (c),a
        ld      b,#FF
        inc     l
        out     (c),l
        ld      b,#BF
        ld      a,(PER+1)
        out     (c),a
        ld      a,(CTL)
        jp      .evol
        endif
        endif
        endif

        ifdef   EFFECTS
; The write routine of an effect build (12.4.2, the one routine every music
; write of R0 to R6 and R8 to R10 goes through): A = the value, L = the
; register, C = #FD. The value goes to the music's copy, and to the chip
; unless the effect holds the register. Keeps DE and HL; A = the value.
put:
        push    hl
        ld      b,a
        ld      a,l
        add     a,a
        add     a,COPY&255
        ld      l,a
        adc     a,COPY>>8
        sub     l
        ld      h,a
        ld      (hl),b
        inc     hl
        ld      a,(hl)
        pop     hl
        or      a
        ld      a,b
        ret     nz                      ; held: the copy only
        ld      b,#FF
        out     (c),l
        ld      b,#BF
        out     (c),a
        ret

; Play's step 5 (6.5, 12.4): a channel to hand back, then the effect's
; channel sub-stream and, where it hisses, its shared one.
efx:
        ld      a,(HB)
        or      a
        jr      z,.read
        dec     a
        call    handback
        xor     a
        ld      (HB),a
.read:
        ld      a,(effect_now)
        or      a
        ret     z
        ld      hl,ES0
        ld      a,4
        call    sub                     ; at its End, on to ended instead
        ifdef   HISS
        ld      a,(EFLG)
        or      a
        ret     z
        ld      hl,ES1
        ld      a,5
        jp      sub
        else
        ret
        endif

; The effect's End (12.4.3): Effect now 0, its channel free and handed back.
ended:
        xor     a
        ld      (effect_now),a
        ld      c,a
        ld      a,(effect_channel)
        push    af
        call    flags
        pop     af
; The hand-back of channel A (12.4.3): its tone and volume from the music's
; copies and, where the effect hissed on its last frame, R6; after Stop or
; a song's end the volume (0) alone, so the tone and R6 keep the effect's
; last values.
handback:
        ld      h,a
        ld      a,(finished)
        or      a
        jr      nz,.vol
        ld      a,h
        add     a,a
        ld      l,a
        call    cout
        inc     l
        call    cout
        ifdef   HISS
        ld      a,(COPY+13)
        or      a
        jr      z,.vol
        ld      l,6
        call    cout
        endif
.vol:
        ld      a,h
        add     a,8
        ld      l,a
        call    cout
        ifdef   HISS
        xor     a
        ld      (COPY+13),a
        endif
        ret
; L = a register: the music's copy of it written to the chip. Keeps HL.
cout:
        ld      a,l
        add     a,a
        add     a,COPY&255
        ld      e,a
        adc     a,COPY>>8
        sub     e
        ld      d,a
        ld      a,(de)
        ld      bc,#FFFD
        out     (c),l
        ld      b,#BF
        out     (c),a
        ret
; The held flags of channel A's tone and volume registers set to C (0 or 1).
flags:
        ld      b,a
        add     a,a
        add     a,a
        ld      hl,COPY+1
        call    .at
        ld      (hl),c
        inc     hl
        inc     hl
        ld      (hl),c
        ld      a,b
        add     a,a
        ld      hl,COPY+17
        call    .at
        ld      (hl),c
        ret
.at:
        add     a,l
        ld      l,a
        adc     a,h
        sub     l
        ld      h,a
        ret

; Effect (12.3): A = the effect's number, 1 to the count; 0, or a number
; past the count, stops any effect playing. B (the pitch, signed notes) is
; read only with EFFPITCH, for an effect of changeable pitch; an effect of
; fixed pitch plays at pitch now 0. The channel is the list's entry for the
; frame the next Play plays (12.2). Writes nothing to the chip; a channel
; given up is handed back by the next Play. Interrupts as Start.
effect:
        ld      e,a
        ifdef   EFFPITCH
        ld      a,b
        ld      (EPIT),a
        endif
        ld      a,i
        jp      pe,.ints
        ld      a,i
.ints:
        di
        push    af
        ld      a,(effect_now)
        or      a
        jr      z,.free
        ld      a,(HB)                  ; one not yet handed back stays the one
        or      a
        jr      nz,.given
        ld      a,(effect_channel)
        inc     a
        ld      (HB),a
.given:
        ld      a,(effect_channel)
        ld      c,0
        call    flags
        xor     a
        ld      (effect_now),a
.free:
        ld      a,e
        or      a
        jr      z,.out
        cp      EFFN+1
        jr      nc,.out
        ld      (effect_now),a
        ifdef   EFFCH
        ld      a,EFFCH
        else
        ld      a,(LCH)
        endif
        ld      (effect_channel),a
        ld      d,a
        ld      c,1
        call    flags
        ld      a,(HB)                  ; the same channel: nothing to hand back
        dec     a
        cp      d
        jr      nz,.head
        xor     a
        ld      (HB),a
.head:
        ld      a,(effect_now)
        dec     a
        add     a,a
        ld      l,a
        ld      h,0
        ld      bc,bank+1
        add     hl,bc
        ld      c,(hl)
        inc     hl
        ld      b,(hl)
        ld      hl,bank
        add     hl,bc                   ; HL = the effect's flags
        ifdef   EFFPITCH
        ld      a,(hl)                  ; of changeable pitch: B, else 0
        and     2
        jr      z,.fixed
        ld      a,(EPIT)
.fixed:
        ld      (EPIT),a
        endif
        ifdef   HISS
        ld      a,(hl)
        and     1
        ld      (EFLG),a
        endif
        inc     hl
        ld      c,(hl)
        inc     hl
        ld      b,(hl)
        inc     hl
        push    hl
        ld      hl,bank
        add     hl,bc
        ex      de,hl
        ld      hl,ES0
        ifdef   EFFPITCH
        ld      a,(EPIT)
        endif
        call    estate
        pop     hl
        ifdef   HISS
        ld      a,(EFLG)
        ifdef   EFFPITCH
        dec     a                       ; 1 hisses: A = 0, the shared state's pitch now
        jr      nz,.out
        else
        or      a
        jr      z,.out
        endif
        ld      c,(hl)
        inc     hl
        ld      b,(hl)
        ld      hl,bank
        add     hl,bc
        ex      de,hl
        ld      hl,ES1
        call    estate
        endif
.out:
        pop     af
        ret     po
        ei
        ret
; HL = an effect sub-stream's state, DE = its first item: its wait 0, its
; call stack empty and its pitch now 0 (with EFFPITCH, A).
estate:
        ld      (hl),0
        inc     hl
        ifdef   EFFPITCH
        SSTATE  a
        else
        SSTATE  0
        endif
        ret

        ifndef  EFFCH
        ifdef   LISTBITS
; The channel list, two bits a frame (12.2, compact-player-spec.md 16.4.2):
; one frame on, and at the list's end to the loop frame's entry.
lstep:
        ld      hl,(LLEFT)
        dec     hl
        ld      a,h
        or      l
        jr      z,.loop
        ld      (LLEFT),hl
        ld      hl,(LPOS)
        ld      a,(LSH)
        inc     a
        cp      4
        jr      c,lbits
        inc     hl
        xor     a
        jr      lbits
.loop:
        ld      hl,LISTFRAMES-LISTLOOP
        ld      (LLEFT),hl
        ld      hl,chlist+(LISTLOOP>>2)
        ld      a,LISTLOOP&3
; HL = the list's byte, A = the frame's place in it: LCH its entry.
lbits:
        ld      (LPOS),hl
        ld      (LSH),a
        ld      b,a
        inc     b
        ld      a,(hl)
.shift:
        dec     b
        jr      z,.got
        rrca
        rrca
        jr      .shift
.got:
        and     3
        ld      (LCH),a
        ret
        else
; The channel list as runs (12.2, compact-player-spec.md 16.4.2): two
; bytes a run, the channel in the top two bits and the length less one in
; the rest, ended by #FF #FF; one frame on, and at the end to the loop
; frame's run.
lstep:
        ld      hl,(LLEFT)
        dec     hl
        ld      a,h
        or      l
        jr      z,.next
        ld      (LLEFT),hl
        ret
.next:
        ld      hl,(LPOS)
        inc     hl
        inc     hl
; HL = a run, or the list's end: LCH its channel.
lrun:
        ld      a,(hl)
        cp      #FF
        jr      nz,.run
        ld      hl,chlist+LISTLOOP
        ld      a,(hl)
.run:
        ld      (LPOS),hl
        ld      d,a
        rlca
        rlca
        and     3
        ld      (LCH),a
        ld      a,d
        and     #3F
        ld      d,a
        inc     hl
        ld      e,(hl)
        inc     de
        ld      (LLEFT),de
        ret
        endif
        endif
        endif

        ifdef   PROG
finished:
        db      0
        endif
player_end:
        ifdef   PROG
        ifdef   SONG_AT
song    equ     SONG_AT
        else
song:
        endif
        else
        ifdef   EFFECTS
; The effect bank (12.2) and the song's channel list follow the player,
; then the song (or the song is at its address, SONG_ADDR).
bank    equ     player_end
chlist  equ     bank+BANKLEN
song    equ     chlist+LISTLEN
        else
song:
        endif
        endif
