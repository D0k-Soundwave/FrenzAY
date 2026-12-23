; SPDX-License-Identifier: 0BSD
;
; Mixed player: replays the chip values of a song as four sub-streams, one
; for each tone channel and one for the registers they share, each able to
; replay its earlier runs through calls (nested, and for a channel at another
; pitch). Written from docs/specs/mixed-player-spec.md draft 0.3 (our own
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
; The block (section 6.1): three jumps at ORIGIN, to Start, Play and Stop,
; then Finished, Event, Event count, Volume target, Fade speed and Volume
; now, so those addresses never move. The song data of one song follows the
; player, at the label `song` (no layout byte, section 3.1). The working
; memory is at WORK, any address, outside the file.
;
; Song data (sections 3 to 5): the sub-stream table, four times in the order
; A, B, C, shared, the start offset (2) and, in a song that loops, the loop
; offset (2); then, with the note part, the note table; then the
; sub-streams. Offsets count from `song`. Items:
;   #00-#3F  Wait: this frame and the next n frames change nothing
;   #40-#7F  Frame. Channel: bits 0-2 the tone (0 none, 1 low byte, 2 high
;            byte, 3 both, 4 a note, 5 a note and a signed offset), bit 3 a
;            volume byte, bits 4-5 the channel's tone-off and noise-off bits
;            of R7. Shared: bits 0-3 mark R6, R11, R12, R13
;   #80-#9E  Call, 1 to 31 items, 2-byte offset
;   #9F-#BD  Near call, 1 to 31 items, the distance back from this item
;   #BE-#DC  Call at a pitch: notes byte, then as #80
;   #DD-#FB  Near call at a pitch: notes byte, then as #9F
;   #FC      Long call: count, 2-byte offset
;   #FD      Long call at a pitch: count, notes, 2-byte offset
;   #FF      End: to the loop offset; in a song that ends (sub-stream A
;            only) the music stops as Stop stops it and Finished is set
;
; The player is assembled for one song (EXP-011): the exporter defines
;   DEPTH    the song's deepest nesting of calls, 1 to 8 (section 4.4)
;   LOOPS    the song loops: the loop offsets are in the table
;   NOTES    the note part: the note forms, the calls at a pitch, the table
;   TABLE12  with NOTES: the table is the 12-value form (5.3), each entry
;            worked out at its look-up (way (b)); without it the table is
;            stored in full, two bytes a note from the lowest
;   QUICK    the Quick build (section 13): one reader for each sub-stream,
;            its state at fixed addresses; without it the Small build, one
;            reader used four times
;
; Write order inside a Play call (6.5, ruled): channel A's R0, R1, R8, then
; B's and C's, then the shared R6, R11, R12, R13, then R7 if it changed.
; Play changes AF, BC, DE and HL only, never the alternate registers, IX or
; IY, never turns interrupts on or off and never writes port #7FFD. No
; self-changing code.

        ifndef ORIGIN
ORIGIN  equ     #8000
        endif
        ifndef WORK
WORK    equ     #F000
        endif
        ifndef DEPTH
DEPTH   equ     8
        endif

        ifdef LOOPS
TSTEP   equ     4               ; the sub-stream table: start and loop offsets
HEAD    equ     16
        else
TSTEP   equ     2               ; start offsets only
HEAD    equ     8
        endif
LOWEST  equ     song+HEAD       ; the table's lowest note
TABLE   equ     song+HEAD+1     ; its entries (or the 12 values)

; Working memory (6.3). Each sub-stream's state: +0 wait, +1 position (2),
; +3 the top of its call stack (2, the address of the top entry's last
; byte; the pitch byte's own address when empty), +5 pitch now, then one
; entry a level: return position (2), items left (1), pitch outside (1).
SB      equ     6+4*DEPTH
ST0     equ     WORK
ST1     equ     WORK+SB
ST2     equ     WORK+2*SB
ST3     equ     WORK+3*SB
; The scratch bytes lent to the game: nothing in them is kept between Play
; calls (one range, 9 bytes).
SCRATCH equ     WORK+4*SB
CUR     equ     SCRATCH         ; the state of the sub-stream being read (2)
CHAN    equ     SCRATCH+2       ; its number: 0 to 2 a channel, 3 shared
CTL     equ     SCRATCH+3       ; the control byte of the item
CNT     equ     SCRATCH+4       ; a call's count of items
ITEM    equ     SCRATCH+5       ; the address of a call item (2)
PER     equ     SCRATCH+7       ; a note's period (2)
SCRATCH_END equ SCRATCH+9
; Kept between Play calls.
MIXW    equ     SCRATCH_END     ; R7 as last written
MX0     equ     SCRATCH_END+1   ; each channel's R7 bits (3)
work_end equ    SCRATCH_END+4

        org     ORIGIN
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

; Start (6.2): every sub-stream to its start, its wait 0, its call stack
; empty and its pitch 0; R7 held as #3F and the mixer bits off; the chip in
; the starting state (R0 to R12 written, R7 = #3F, R13 not); Finished
; cleared. Interrupts off while it works, back on only if they were on.
start:
        ld      a,i
        jp      pe,.ints
        ld      a,i
.ints:
        di
        push    af
        xor     a
        ld      (finished),a
        call    mute
        ld      hl,ST0
        ld      de,song
        ld      b,4
.st:
        push    bc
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
        ld      hl,song
        add     hl,bc
        ex      de,hl
        ld      (hl),e                  ; position
        inc     hl
        ld      (hl),d
        inc     hl
        ld      d,h
        ld      e,l
        inc     de
        inc     de                      ; empty: the top at the pitch byte
        ld      (hl),e
        inc     hl
        ld      (hl),d
        inc     hl
        ld      (hl),0                  ; pitch now 0
        ld      bc,SB-5
        add     hl,bc
        pop     de
        pop     bc
        djnz    .st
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

; Stop (6.2): R7 = #3F and R8, R9, R10 = 0, Finished set, the mixer bits
; off. Interrupts as Start.
stop:
        ld      a,i
        jp      pe,.ints
        ld      a,i
.ints:
        di
        push    af
        call    silence
        pop     af
        ret     po
        ei
        ret

; What Stop does, without the interrupt work: also the end of a song that
; does not loop (4.5.5).
silence:
        ld      a,1
        ld      (finished),a
        call    mute
        ld      bc,#FFFD
        ld      a,7
        out     (c),a
        ld      b,#BF
        ld      a,#3F
        out     (c),a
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
        ret

; R7 held as #3F; each channel's tone and noise off.
mute:
        ld      a,#3F
        ld      (MIXW),a
        ld      hl,#1209
        ld      (MX0),hl
        ld      a,#24
        ld      (MX0+2),a
        ret

; Play (6.4): one frame. Each sub-stream in the order A, B, C, shared, then
; R7 from the three channels' bits, written only when it changed.
play:
        ld      a,(finished)
        or      a
        ret     nz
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
        ld      hl,MX0
        ld      a,(hl)
        inc     hl
        or      (hl)
        inc     hl
        or      (hl)
        ld      hl,MIXW
        cp      (hl)
        ret     z
        ld      (hl),a
        ld      bc,#FFFD
        ld      l,7
        out     (c),l
        ld      b,#BF
        out     (c),a
        ret

; One sub-stream's frame: HL = its state, A = its number.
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
        cp      #40
        jp      c,.wait
        cp      #80
        jp      c,.frame
        cp      #FF
        jp      z,.end
        ld      (ITEM),de
        inc     de
        cp      #9F
        jr      c,.c_far
        cp      #BE
        jr      c,.c_near
        ifdef   NOTES
        cp      #DD
        jr      c,.c_fart
        cp      #FC
        jr      c,.c_neart
        endif
        ld      c,a                     ; #FC, #FD: a long call
        ld      a,(de)
        inc     de
        ld      (CNT),a
        ld      b,0
        ifdef   NOTES
        ld      a,c
        cp      #FD
        jr      nz,.far
        ld      a,(de)
        inc     de
        ld      b,a
        endif
        jr      .far
.c_far:
        sub     #7F
        ld      (CNT),a
        ld      b,0
        jr      .far
        ifdef   NOTES
.c_fart:
        sub     #BD
        ld      (CNT),a
        ld      a,(de)
        inc     de
        ld      b,a
        jr      .far
.c_neart:
        sub     #DC
        ld      (CNT),a
        ld      a,(de)
        inc     de
        ld      b,a
        jr      .near
        endif
.c_near:
        sub     #9E
        ld      (CNT),a
        ld      b,0
.near:
        ld      a,(de)                  ; the distance back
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
        ld      de,song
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
        inc     hl
        ex      de,hl                   ; DE = the new top
        pop     hl
        ld      (hl),e
        inc     hl
        ld      (hl),d
        inc     hl                      ; HL = pitch now
        ld      a,(hl)
        ld      (de),a                  ; kept in the entry
        add     a,b
        ld      (hl),a
        pop     de
        jp      .item
.end:
        ifdef   LOOPS
        ld      a,(CHAN)
        add     a,a
        add     a,a
        ld      l,a
        ld      h,0
        ld      bc,song+2
        add     hl,bc
        ld      e,(hl)
        inc     hl
        ld      d,(hl)
        ld      hl,song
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
        and     7
        jp      z,.vol
        ifdef   NOTES
        cp      4
        jr      nc,.note
        endif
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
        push    af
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
        ld      hl,TABLE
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
        ld      bc,TABLE
        add     hl,bc
        ld      c,(hl)
        inc     hl
        ld      b,(hl)                  ; BC = its period
        endif
        pop     hl
        pop     af
        cp      5
        jr      nz,.nr
        ld      a,(de)                  ; and the offset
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
        endif
.vol:
        ld      a,(CTL)
        bit     3,a
        jr      z,.mix
        ld      bc,#FFFD
        ld      a,h
        add     a,8
        out     (c),a
        ld      b,#BF
        ld      a,(de)
        inc     de
        out     (c),a
.mix:
        ld      a,(CTL)
        rra
        rra
        rra
        rra
        and     3
        ld      l,a
        ld      a,h
        add     a,a
        add     a,a
        add     a,l
        ld      l,a
        ld      a,h                     ; the channel
        ld      h,0
        ld      bc,mixbits
        add     hl,bc
        ld      c,(hl)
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
        jr      nc,.done
        ld      l,13
        call    .out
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
        inc     a
        cp      e                       ; empty: the top is the pitch byte, just after
        ret     z
        dec     de                      ; the top entry's count
        ld      a,(de)
        dec     a
        ld      (de),a
        ret     nz
        inc     de
        ld      a,(de)                  ; the pitch outside it
        inc     hl
        ld      (hl),a
        dec     hl
        dec     de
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

; Each channel's R7 bits for its item's bits 4-5 (tone off, noise off).
mixbits:
        db      #00,#01,#08,#09
        db      #00,#02,#10,#12
        db      #00,#04,#20,#24

song:
