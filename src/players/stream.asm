; SPDX-License-Identifier: 0BSD
;
; Stream player: replays a packed stream of sound-chip register values, one
; frame per call of Play. Written from docs/specs/stream-player-spec.md
; version 1.6 (our own format) and docs/design/game-extras.md, and from
; nothing else.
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
; Program build (the .tap export): assembled at ORIGIN. The code at ORIGIN
; is the program of section 8: it calls Start, then on every frame interrupt
; calls Play, until ENTER, SPACE or BREAK is pressed (EXP-015; a song without a
; loop silent and waiting at its end); it then calls Stop, puts back the memory bank it found and returns to BASIC.
; The exporter places the short header, the bank bytes and (for a small
; song) the packed frames straight after the code, at the label `song`.
; BAR (program build only, the listening .tap and .tzx): an address; the
; program loop calls it once a frame, after Play and while the song plays,
; for the song bar on the tape's screen (bar.asm). Nothing else changes.
;
; Game build (GAME defined; the .asm and binary export,
; docs/design/game-export.md section 3): three jumps at ORIGIN, to Start,
; Play and Stop, then the finished flag, so those four addresses never move;
; no program, no memory banks (the stream is one segment straight after the
; player) and the paging port is never touched. The working block is at WORK,
; a multiple of 256, outside the file. Five bytes follow the finished flag
; (game-extras.md section 1): Event, Event count, Volume target, Fade speed
; and Volume now. Two optional parts, each included only when defined:
;   EVENTS  Event items (#FD) set Event and Event count (section 13)
;   VOLUME  the music volume and fade (section 13): the values the stream
;           gives for R8 to R10 are kept, and written lowered by
;           (15 - Volume now); a value with the envelope bit is written as it
;           is while Volume now is above 0, and as 0 at 0
; The program build skips an Event item and its byte.
;
; The player trimmed to the song (EXP-011, roadmap M5.9): the exporter
; defines each name below whose part the song's stream does not use.
;   NO_REPEAT  no Repeat item (#C0 to #FC)
;   NO_BANKS   one segment: no next-segment item (#FE); in the program build
;              also no memory bank to page in, or to put back afterwards
;   NO_EVSKIP  program build only: no Event item (#FD) to skip
;   SONG_ADDR  game build only: the song apart from the player, its address
;              in two bytes at start + 15, read at Start
;
; Play changes AF, BC, DE and HL only, and turns interrupts off only around
; a bank change, and back on only if they were on (section 5.2, point 3).
; Nothing here is changed while it runs except the working block.

        ifndef ORIGIN
ORIGIN  equ     #6000
        endif
        ifndef WORK
WORK    equ     #BD00
        endif

AY_SEL  equ     #FF             ; high byte of port #FFFD: select a register
AY_DAT  equ     #BF             ; high byte of port #BFFD: write it
BANKM   equ     #5B5C           ; the system's record of port #7FFD

; SONG_ADDR applies to the game build only.
        ifdef   GAME
        ifdef   SONG_ADDR
        define  SONG_APART
        endif
        endif
; The song's five header bytes: in place, or (SONG_ADDR, game build) a copy
; made at Start from wherever the song is.
        ifdef   SONG_APART
SHDR    equ     shdr
        else
SHDR    equ     song
        endif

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
        ifdef   SONG_APART
song_address:                           ; start + 15: where the song is (15.10.2)
        dw      song
        endif
        else

; ---------------------------------------------------------------- program

program:
        ifndef  NO_BANKS
        ld      a,(BANKM)
        ld      (saved_bank),a
        endif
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
        ifndef  NO_BANKS
        ld      a,(saved_bank)
        ld      bc,#7FFD
        di
        ld      (BANKM),a
        out     (c),a
        ei
        endif
        ret
        endif

; ---------------------------------------------------------------- Start

; Sets the read position to the first segment, clears the counters and puts
; the chip in the starting state of 3.3: R0 to R6 = 0, R7 = #3F, R8 to R12 = 0.
start:
        ifdef   GAME
        ; interrupts off while the start is made, back on only if they were
        ; on (game-export.md section 3); off is read twice, as an interrupt
        ; taken during LD A,I reads as off on some Z80s
        ld      a,i
        jp      pe,.ints
        ld      a,i
.ints:
        di
        push    af
        endif
        ifdef   SONG_APART
        ld      hl,(song_address)       ; the song's header copied, and where its bank bytes start
        ld      de,shdr
        ld      bc,5
        ldir
        ld      (spos),hl
        endif
        xor     a
        ld      (wait),a
        ifndef  NO_REPEAT
        ld      (replay),a
        endif
        ld      (finished),a
        ifdef   EVENTS
        ld      (event),a
        ld      (event_count),a
        endif
        ifdef   VOLUME
        ld      (fade_speed),a
        ld      (fade_count),a
        ld      (shadow),a
        ld      (shadow+1),a
        ld      (shadow+2),a
        ld      a,15
        ld      (volume_target),a
        ld      (volume_now),a
        endif
        call    select_segment
        ld      hl,(seg_base)
        ld      (read_pos),hl
        ld      bc,#FFFD
        ld      d,0
.reg:
        ld      b,AY_SEL
        out     (c),d
        ld      b,AY_DAT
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
        ifdef   GAME
        pop     af
        ret     po                      ; interrupts were off
        ei
        endif
        ret

; ---------------------------------------------------------------- Stop

; Silences the chip: R7 = #3F, R8, R9 and R10 = 0. The read position stays.
; In the game build the music ends here until the next Start (the finished
; flag set; D0k, 20 December 2026).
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
        ld      a,1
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
        ifdef   VOLUME
        xor     a                       ; the kept values too, so Play carries on as without VOLUME
        ld      (shadow),a
        ld      (shadow+1),a
        ld      (shadow+2),a
        endif
        ifdef   GAME
        pop     af
        ret     po                      ; interrupts were off
        ei
        endif
        ret

; ---------------------------------------------------------------- Play

; One frame, by the unpacking rules of section 4. With VOLUME, Volume now
; moves first; if it changed, R8 to R10 are all written in their place in
; the frame's rising order (5.2 point 2), from the stream where it has them
; and from the kept values where not; a frame that writes none of them
; (a Wait) has them written again afterwards.
play:
        ifdef   VOLUME
        call    fade
        ld      (vol_moved),a
        call    .frame
        ld      a,(vol_moved)           ; 0 once the frame has written them
        or      a
        ret     z
        jp      rewrite
.frame:
        endif
        ld      a,(finished)
        or      a
        ret     nz
        ld      a,(wait)
        or      a
        jr      z,.read
        dec     a                       ; step 1: a Wait in progress
        ld      (wait),a
        ifndef  NO_REPEAT
        jr      .replay_count
        else
        ret
        endif
.read:
        ld      hl,(read_pos)
.item:
        ld      a,(hl)
        inc     hl
        cp      #40
        jr      c,.wait_item
        cp      #C0
        jr      c,.frame_item
        ifndef  GAME
        ifndef  NO_EVSKIP
        cp      #FD
        jr      z,.skip_event
        endif
        endif
        ifdef   EVENTS
        cp      #FD
        jr      z,.event_item
        endif
        ; A part left out takes no item, so the next test is enough.
        ifndef  NO_BANKS
        cp      #FE
        ifndef  NO_REPEAT
        jr      c,.repeat_item
        endif
        jr      z,.next_segment
        else
        ifndef  NO_REPEAT
        cp      #FE
        jr      c,.repeat_item
        endif
        endif
        ; End: back to the loop point, or the song is over.
        ld      a,(SHDR)
        rra
        jr      nc,.finish
        ld      a,(SHDR+1)
        call    select_segment
        ld      hl,(SHDR+2)
        ld      de,(seg_base)
        add     hl,de
        jr      .item
.finish:
        ld      a,1
        ld      (finished),a
        jp      stop
        ifndef  NO_BANKS
.next_segment:
        ld      a,(segment)
        inc     a
        call    select_segment
        ld      hl,(seg_base)
        jr      .item
        endif
        ifndef  NO_REPEAT
.repeat_item:
        sub     #BF
        ld      (replay),a
        ld      e,(hl)
        inc     hl
        ld      d,(hl)
        inc     hl
        ld      (replay_ret),hl
        ld      hl,(seg_base)
        add     hl,de
        jr      .item
        endif
.wait_item:
        ld      (wait),a
        jr      .store
.frame_item:
        ld      (control),a
        or      a
        jp      p,.upper                ; #40 to #7F: R8 to R13 only
        ld      e,(hl)                  ; the mask for R0 to R7
        inc     hl
        ld      d,0
        call    write_marked
.upper:
        ld      a,(control)
        and     #3F
        ld      e,a
        ld      d,8
        ifdef   VOLUME
        call    write_volumes
        endif
        call    write_marked
.store:
        ld      (read_pos),hl
        ifndef  NO_REPEAT
.replay_count:
        ld      a,(replay)              ; step 3: a replay in progress
        or      a
        ret     z
        dec     a
        ld      (replay),a
        ret     nz
        ld      hl,(replay_ret)
        ld      (read_pos),hl
        endif
        ret
        ; An Event item: in the program build skipped with its byte.
        ifndef  GAME
        ifndef  NO_EVSKIP
.skip_event:
        inc     hl
        jp      .item
        endif
        endif
        ifdef   EVENTS
.event_item:
        ld      a,(hl)                  ; it belongs to the frame of the next item
        inc     hl
        ld      (event),a
        ld      a,(event_count)
        inc     a
        ld      (event_count),a
        jp      .item
        endif

; Writes registers D, D+1, ... for each set bit of E, lowest bit first,
; with the values at HL. Leaves HL after the last value used.
write_marked:
        ld      c,#FD
.bit:
        srl     e
        jr      nc,.next
        ld      b,AY_SEL
        out     (c),d
        ld      b,AY_DAT
        ld      a,(hl)
        inc     hl
        out     (c),a
.next:
        inc     d
        ld      a,e
        or      a
        jr      nz,.bit
        ret

        ifdef   VOLUME
; R8, R9 and R10 where E marks them (bits 0 to 2), from the values at HL:
; each kept, and written lowered; one not marked is written from its kept
; value when Volume now has moved. Leaves D = 11 and E for R11 to R13.
write_volumes:
        ld      c,#FD
        push    hl
        ld      hl,shadow
        ex      (sp),hl                 ; the kept values on the stack
.vol:
        srl     e
        jr      nc,.kept
        ld      a,(hl)
        inc     hl
        ex      (sp),hl
        ld      (hl),a                  ; the stream's value kept
        jr      .put
.kept:
        ex      (sp),hl
        ld      a,(vol_moved)
        or      a
        jr      z,.skip                 ; not marked, Volume now as it was
        ld      a,(hl)
.put:
        call    lowered
.skip:
        inc     hl
        ex      (sp),hl
        inc     d
        ld      a,d
        cp      11
        jr      nz,.vol
        pop     bc
        xor     a
        ld      (vol_moved),a
        ret

; R8 to R10 written again from the kept values, Volume now having changed.
rewrite:
        ld      c,#FD
        ld      d,8
        ld      a,(shadow)
        call    lowered
        inc     d
        ld      a,(shadow+1)
        call    lowered
        inc     d
        ld      a,(shadow+2)
        ; falls through

; Writes register D (8 to 10) with A, the stream's value, lowered by
; (15 - Volume now) with 0 as the floor; a value with the envelope bit as it
; is, or 0 when Volume now is 0. C = #FD; changes A and B.
lowered:
        ld      b,AY_SEL
        out     (c),d
        ld      b,a
        bit     4,a
        jr      nz,.envelope
        ld      a,(volume_now)
        add     a,b
        sub     15
        jr      nc,.write
        xor     a
        jr      .write
.envelope:
        ld      a,(volume_now)
        or      a
        ld      a,b
        jr      nz,.write
        xor     a
.write:
        ld      b,AY_DAT
        out     (c),a
        ret

; Volume now one step towards Volume target every Fade speed frames,
; counted by fade_count, or straight to it when Fade speed is 0. A target
; above 15 is taken as 15. A = 0 if Volume now did not change.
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
        cp      c
        jr      nc,.step
        ld      (fade_count),a
        xor     a
        ret
.step:
        xor     a
        ld      (fade_count),a
        ld      a,b
        cp      (hl)
        jr      c,.down
        inc     (hl)                    ; A, the target, is above 0
        ret
.down:
        dec     (hl)
        or      1
        ret
.jump:
        ld      (hl),b
        or      1
        ret
        endif

; Makes segment A the current one: its bank is paged in at #C000 (section
; 7, point 4) and seg_base is where its packed frames start.
select_segment:
        ifndef  NO_BANKS
        ld      (segment),a
        endif
        ifdef   GAME
        ld      a,(SHDR+4)              ; the one segment, after the bank bytes
        ld      e,a
        ld      d,0
        ifdef   SONG_APART
        ld      hl,(spos)
        else
        ld      hl,song+5
        endif
        add     hl,de
        ld      (seg_base),hl
        ret
        else
        ifdef   NO_BANKS
        ld      a,(SHDR+4)              ; the one unbanked segment, after the bank bytes
        ld      e,a
        ld      d,0
        ld      hl,song+5
        add     hl,de
        ld      (seg_base),hl
        ret
        else
        ld      e,a
        ld      d,0
        ld      hl,song+5
        add     hl,de
        ld      a,(hl)
        cp      #FF
        jr      nz,.banked
        ld      a,(SHDR+4)              ; one unbanked segment, after the bank bytes
        ld      e,a
        ld      hl,song+5
        add     hl,de
        ld      (seg_base),hl
        ret
.banked:
        ld      e,a
        ld      a,(BANKM)
        and     #F8
        or      e
        ld      e,a
        ld      a,i                     ; P/V: were interrupts on? Read twice:
        jp      pe,.ints                ; an interrupt taken during LD A,I
        ld      a,i                     ; reads as off on NMOS Z80s
.ints:
        di
        push    af
        ld      a,e
        ld      (BANKM),a
        ld      bc,#7FFD
        out     (c),a
        pop     af
        jp      po,.off
        ei
.off:
        ld      hl,#C000
        ld      (seg_base),hl
        ret
        endif
        endif

; ---------------------------------------------------------------- working block

        ifdef   GAME
work_area equ   WORK
read_pos equ    WORK
seg_base equ    WORK + 2
replay_ret equ  WORK + 4
segment equ     WORK + 6
wait    equ     WORK + 7
replay  equ     WORK + 8
control equ     WORK + 9
        ifdef   VOLUME
fade_count equ  WORK + 10
shadow  equ     WORK + 11               ; 3: the stream's values for R8 to R10
vol_moved equ   WORK + 14               ; Volume now moved this frame and R8 to R10 not yet written
work_mid equ    WORK + 15
        else
work_mid equ    WORK + 10
        endif
        ifdef   SONG_APART
; The song apart from the player (compact-player-spec.md 15.10.2): a copy of
; its five header bytes, and where its bank bytes start.
shdr    equ     work_mid                ; 5
spos    equ     work_mid + 5            ; 2
work_end equ    work_mid + 7
        else
work_end equ    work_mid
        endif
        else
read_pos:       dw      0
seg_base:       dw      0
        ifndef  NO_REPEAT
replay_ret:     dw      0
        endif
        ifndef  NO_BANKS
segment:        db      0
        endif
wait:           db      0
        ifndef  NO_REPEAT
replay:         db      0
        endif
control:        db      0
finished:       db      0
saved_bank:     db      0
        endif

; The short header, the bank bytes and the frames follow here.
song:
