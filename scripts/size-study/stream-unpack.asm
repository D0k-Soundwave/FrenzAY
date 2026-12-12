; SPDX-License-Identifier: 0BSD
;
; Size study only (not used by any export yet): unpacking while the song
; plays. get_byte gives the next byte of the 'ring' form of
; scripts/size-study/lz.js in A, keeping BC, DE and HL, so a player could
; call it wherever it now reads a byte of its data. The last 256 bytes given
; are kept in a ring of 256 bytes at RING (a multiple of 256).
; restart begins again at the packed bytes at HL (the start of the song, or
; the start of its loop, which the packer begins as a fresh block).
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
        ifndef  RING
RING    equ     #BE00
        endif
        org     ORIGIN

; For the study's harness: restart from the address in args, and the byte
; get_byte gives, left in result.
entry_restart:
        ld      hl,(args)
        jr      restart
entry_get:
        call    get_byte
        ld      (result),a
        ret
args:   dw      0
result: db      0

code_start:
restart:
        ld      (src),hl
        xor     a
        ld      (count),a
        ret

get_byte:
        push    hl
        ld      hl,count
        ld      a,(hl)
        or      a
        jr      nz,.go
        push    de                      ; a new item
        ld      de,(src)
        ld      a,(de)
        inc     de
        cp      #80
        jr      c,.literals
        sub     #7D                     ; a copy: its length, 3 to 129
        ld      (hl),a
        ld      a,(de)                  ; distance - 1
        inc     de
        cpl                             ; - distance
        ld      hl,wpos
        add     a,(hl)
        ld      (mpos),a
        ld      a,1
        jr      .item
.literals:
        inc     a
        ld      (hl),a
        xor     a
.item:
        ld      (mode),a
        ld      (src),de
        pop     de
        ld      hl,count
.go:
        dec     (hl)
        ld      a,(mode)
        or      a
        jr      nz,.copy
        ld      hl,(src)                ; a literal
        ld      a,(hl)
        inc     hl
        ld      (src),hl
        jr      .put
.copy:
        ld      hl,mpos
        ld      a,(hl)
        inc     (hl)
        ld      l,a
        ld      h,RING >> 8
        ld      a,(hl)
.put:
        push    de                      ; into the ring
        ld      e,a
        ld      hl,wpos
        ld      a,(hl)
        inc     (hl)
        ld      l,a
        ld      h,RING >> 8
        ld      (hl),e
        ld      a,e
        pop     de
        pop     hl
        ret
code_end:

; Working memory (6 bytes), with the 256-byte ring at RING.
src:    dw      0
count:  db      0
mode:   db      0
mpos:   db      0
wpos:   db      0
work_end:
