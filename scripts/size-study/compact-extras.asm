; SPDX-License-Identifier: 0BSD
;
; Size study only: the code each proposed change to the compact form would
; add to the compact player, written in the player's own conventions
; (src/players/compact.asm: B = H = the channel's page, DE = the next byte of
; the track, A = the item) so its size and time can be measured. Each piece
; is assembled on its own here; none is in the player.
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

        org     #8000
WORK    equ     #BD00
CH_A    equ     WORK >> 8
C_TRACK equ     0
C_SOUND equ     6
C_ORN   equ     8
C_OPOS  equ     11
C_SHIFT equ     41                      ; new: the track's shift in semitones
sndtab  equ     WORK + #62
orntab  equ     WORK + #64
song    equ     #9000

; Each piece returns where the player would jump back to its item loop.

; 1. Shared endings: item #E9 and a 2-byte offset: the track carries on at
; that offset. The dispatch (two instructions in the item loop) is counted.
jump_dispatch:
        cp      #E9
        jr      z,jump_item
jump_item:
        ex      de,hl
        ld      e,(hl)
        inc     hl
        ld      d,(hl)
        ld      hl,song
        add     hl,de
        ex      de,hl
        ld      h,b
        ret
jump_end:

; 2. Transposed repeats: item #EA, a signed shift and a 2-byte offset: play
; that track shifted. The jump is shared with piece 1.
shift_dispatch:
        cp      #EA
        jr      z,shift_item
shift_item:
        ld      a,(de)
        inc     de
        ld      l,C_SHIFT
        ld      (hl),a
        jr      jump_item
shift_note:                             ; on every note: A = the note
        ld      l,C_SHIFT
        add     a,(hl)
shift_reset:                            ; at each pattern start (DE = the channel's state)
        ld      e,C_SHIFT
        ld      (de),a                  ; A = 0 there
shift_end:

; 3. Higher limits: item #EB n = sound n, #EC n = ornament n (0 to 254),
; looked up in the song's own tables, with no table of addresses in the
; working memory.
more_dispatch:
        cp      #EB
        jr      z,sound_n
        cp      #EC
        jr      z,orn_n
sound_n:
        ld      a,(de)
        inc     de
        push    de
        ld      hl,(sndtab)
        call    entry_n
        ld      l,C_SOUND
        jr      put_n
orn_n:
        ld      a,(de)
        inc     de
        push    de
        ld      hl,(orntab)
        call    entry_n
        ld      l,C_OPOS
        ld      (hl),0
        ld      l,C_ORN
put_n:
        ld      (hl),e
        inc     l
        ld      (hl),d
        pop     de
        ret
; DE = the address of entry A of the table at HL; H = B after.
entry_n:
        ld      e,a
        ld      d,0
        add     hl,de
        add     hl,de
        ld      e,(hl)
        inc     hl
        ld      d,(hl)
        ld      hl,song
        add     hl,de
        ex      de,hl
        ld      h,b
        ret
more_end:

; 4. One octave of notes: the period of note A (0 = the lowest stored) from
; a 12-entry table of the lowest octave, halved once per octave above it.
; Gives HL = the period.
octave_note:
        ld      c,0
.oct:
        sub     12
        jr      c,.found
        inc     c
        jr      .oct
.found:
        add     a,12
        add     a,a
        ld      l,a
        ld      h,0
        ld      de,octave
        add     hl,de
        ld      a,(hl)
        inc     hl
        ld      h,(hl)
        ld      l,a
        inc     c
.half:
        dec     c
        ret     z
        srl     h
        rr      l
        jr      .half
octave_end:
octave:
        dw      3424, 3232, 3048, 2880, 2712, 2560, 2416, 2280, 2152, 2032, 1920, 1812

; 5. A row of the volume table worked out, not stored: level = round(v * l
; / 15) for channel volume C (0 to 15) and line level A (0 to 15), the
; rule the six songs' tables are tested against. Gives A.
volume_level:
        ld      b,a
        xor     a
        ld      e,a
        or      b
        ret     z
.mul:                                   ; E = v * l
        ld      a,e
        add     a,c
        ld      e,a
        djnz    .mul
        add     a,7                     ; round
        ld      b,-1
.div:
        inc     b
        sub     15
        jr      nc,.div
        ld      a,b
        ret
volume_end:
