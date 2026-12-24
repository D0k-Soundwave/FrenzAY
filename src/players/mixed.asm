; SPDX-License-Identifier: 0BSD
;
; Mixed player: replays the chip values of a song as four sub-streams, one
; for each tone channel and one for the registers they share, each able to
; replay its earlier runs through calls (nested, and for a channel at another
; pitch). Written from docs/specs/mixed-player-spec.md draft 0.4 (our own
; form), sections 3 to 6 and 13, and from nothing else.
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
; calls start, then on every frame interrupt play, until a key is pressed or
; a song without a loop has ended, then stop, and returns to BASIC; it reads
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
;   #7E      Next segment (banked songs; not in this build)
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
;   SONG_ADDR  game build: the song's address in the block (start + 15),
;            which Start reads once (6.1, 6.2): the song may be anywhere
;   EVENTS   game build: shared frame items with bit 4 carry an event
;            value, stored in Event, with Event count one up (section 7)
;   VOLUME   game build: the music volume and fade (section 8): each
;            music volume kept as the data gives it and written lowered by
;            15 - Volume now; Volume now moves towards Volume target every
;            Fade speed frames, and R8, R9 and R10 are written again in a
;            frame where it moved, before R7
;
; Write order inside a Play call (6.5, ruled): channel A's R0, R1, R8, then
; B's and C's, then the shared R6, R11, R12, R13, then, with VOLUME, R8, R9
; and R10 again where Volume now moved, then R7 if it changed. Stop and a
; song's end write R8, R9, R10 = 0, then R7. Play changes AF, BC, DE and HL
; only, never the alternate registers, IX or IY, never turns interrupts on
; or off and never writes port #7FFD. Stack: at most 8 bytes, the return
; address included. No self-changing code.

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
        ifdef   SONG_ADDR
        ifdef   NOTES
LOWEST  equ     LOWB            ; the table's lowest note, kept by Start
        endif
        else
LOWEST  equ     song+HEAD       ; the table's lowest note
TABLE   equ     song+HEAD+1     ; its entries (or the 12 values)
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
KEPT_END equ    SCRATCH_END+10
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
work_end equ    VOL_END+5
        else
work_end equ    VOL_END+2
        endif
        else
work_end equ    VOL_END
        endif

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
        endif
        else

; The program (10.1): Start; a key still held from LOAD "" (instant loading)
; does not count: first no key, then a press; then Stop and back to BASIC.
; The memory bank is never changed (no banked songs in this build).
program:
        call    start
.held:
        call    .frame
        jr      nz,.held
.free:
        call    .frame
        jr      z,.free
        jr      .leave
        ; one frame: Play, then Z if no key is held; at the end of a song
        ; that does not loop, straight on to leave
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
        xor     a
        in      a,(#FE)
        cpl
        and     #1F
        ret
.done:
        pop     af
.leave:
        jp      stop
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
        ld      hl,song
        endif
        add     hl,bc
        ex      de,hl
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
        ld      (hl),0                  ; pitch now 0
        endif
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
        pop     af
        ret     po
        ei
        ret

; What Stop does, without the interrupt work: also the end of a song that
; does not loop (4.5.5). Ends with the R7 step.
silence:
        ld      a,1
        ld      (finished),a
        ld      bc,#FFFD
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

; Each channel's tone and noise off.
off:
        ld      hl,#0909
        ld      (MX0),hl
        ld      (MX0+1),hl
        ret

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
        ifdef   VOLUME
        jp      nz,fade                 ; the volume still moves; nothing written
        else
        ret     nz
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
        endif
        ifdef   VOLUME
        call    fade                    ; Volume now a step, and where it moved,
        call    nz,rewrite              ; R8, R9 and R10 again, before R7 (8.2)
        endif
; The R7 step, the end of every Play call and of Stop: R7 = A + 2 x (B + 2
; x C) from the three channels' bits, written if it differs from the held R7.
step7:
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
        out     (c),e
        ld      b,#BF
        out     (c),a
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
        ifdef   SONG_ADDR
        ld      de,(SONGP)
        else
        ld      de,song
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
        ifdef   LOOPS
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
        else
        pop     hl                      ; out of Play: B, C and shared not read
        jp      silence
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
        ifdef   VOLUME
        ld      h,a
        ld      a,l
        call    keep                    ; kept, and written lowered
        ld      l,a
        ld      a,h
        endif
        add     a,8
        ld      bc,#FFFD
        out     (c),a
        ld      b,#BF
        out     (c),l
        jp      .done
        endif
.frame:
        inc     de
        ld      (CTL),a
        ld      a,(CHAN)
        cp      3
        jp      z,.shared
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
        out     (c),l
        ld      b,#BF
        ld      a,(de)
        inc     de
        out     (c),a
        ld      b,#FF
        pop     af
.rh:
        inc     l
        rra
        jp      nc,.vol
        out     (c),l
        ld      b,#BF
        ld      a,(de)
        inc     de
        out     (c),a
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
        ld      l,a
        ld      a,h
        add     a,8
        out     (c),a
        ld      b,#BF
        out     (c),l
        else
        ld      bc,#FFFD
        ld      a,h
        add     a,8
        out     (c),a
        ld      b,#BF
        ld      a,(de)
        inc     de
        out     (c),a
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
        ld      l,6
        call    .out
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
song:
        endif
