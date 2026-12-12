; SPDX-License-Identifier: 0BSD
;
; Size study only (not used by any export yet): the unpacker for the
; 'whole' form of scripts/size-study/lz.js, our own packing. HL = the packed
; bytes, DE = where the output goes. Runs once; it may sit in memory that
; later becomes the player's working memory, so it costs nothing after.
; The output may overlap the packed bytes when they end at least the
; packer's in-place margin above the output's end.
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

        ifndef  ORIGIN
ORIGIN  equ     #8000
        endif
        org     ORIGIN

; For the study's harness: the packed bytes' address and the output's
; address are read from these two words.
entry:
        ld      hl,(args)
        ld      de,(args+2)
        jr      unpack
args:
        dw      0, 0

unpack:
        ld      a,(hl)
        inc     hl
        cp      #80
        jr      nc,.copy
        ld      c,a                     ; literals: A + 1 of them
        ld      b,0
        inc     c
        ldir
        jr      unpack
.copy:
        cp      #FF
        ret     z
        sub     #7D                     ; the length, 3 to 129
        ld      c,a
        ld      b,0
        ld      a,(hl)                  ; the distance - 1
        inc     hl
        push    hl
        ld      l,a
        ld      h,b
        add     a,a
        jr      nc,.near
        ex      (sp),hl                 ; a far one: its low byte follows
        ld      a,(hl)
        inc     hl
        ex      (sp),hl
        ld      h,l
        res     7,h
        ld      l,a
.near:
        ex      de,hl                   ; HL = where the output is, DE = distance - 1
        push    hl
        scf
        sbc     hl,de                   ; HL = the output, distance back
        pop     de
        ldir
        pop     hl
        jr      unpack
unpack_end:
