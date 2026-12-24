; SPDX-License-Identifier: 0BSD
;
; Bank loader: the small loading routine of a .tap file whose stream is
; long enough to need the 128K's memory banks. Written from
; docs/specs/stream-player-spec.md version 1.4, sections 7 and 8, and from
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
; Loaded with the stream player in one code block, at ORIGIN, just below
; the player at PLAYER. For each segment in the table at `table` (put there
; by the exporter: a count, then for each segment its bank and its length),
; it selects that bank and loads the next block of the tape to #C000 with
; the ROM's tape loader. It then puts back the bank that was in place when
; it started and runs the player's program. If a block does not load, it
; puts the bank back and returns to BASIC.
;
; With PACKED defined (docs/specs/compact-player-spec.md 15.5, packed bank
; blocks), each table entry also gives where in the bank its block loads.
; A block loaded at #C000 is used as it is; a block loaded anywhere else
; (main memory past the player, free until the music starts) is in the
; packed form and is unpacked from there to #C000 while its bank is still
; paged in. The packed form is the one unpack.asm reads.
;
; With CHECK128 defined (docs/specs/mixed-player-spec.md 9.9, the mixed
; player's banked songs), the loader first checks that port #7FFD pages
; memory, before any bank block loads: with the record's other bits kept,
; bank 0 is marked at #C000, bank 1 marked differently (its own byte read
; first and put back after, so 128 BASIC's RAM disk is never changed), and
; bank 0 read again. Where the port pages nothing (a 48K, or a 128K whose
; paging is locked) both marks land in the same memory and the second
; comes back: the loader returns to BASIC at once with BC not 0, and the
; starting line (IF USR ... THEN PRINT) prints the words. Every other way
; back to BASIC then returns BC = 0: a block that does not load here, and
; the player's program at its end.

        ifndef ORIGIN
ORIGIN  equ     #5F00
        endif
        ifndef PLAYER
PLAYER  equ     #6000
        endif

BANKM   equ     #5B5C           ; the system's record of port #7FFD
LD_BYTES equ    #0556           ; the ROM's tape loader

        org     ORIGIN

program:
        ifdef   CHECK128
        ld      a,(BANKM)
        and     #F8
        ld      d,a                     ; bank 0, the other bits kept
        ld      bc,#7FFD
        ld      hl,#C000
        di
        out     (c),d
        ld      (hl),d                  ; bank 0's mark
        inc     d
        out     (c),d
        ld      e,(hl)                  ; bank 1's own byte, kept
        ld      (hl),d                  ; bank 1's mark
        dec     d
        out     (c),d
        ld      a,(hl)                  ; bank 0's mark where the port pages
        inc     d
        out     (c),d
        ld      (hl),e                  ; bank 1's byte put back
        dec     d
        out     (c),d
        ei
        cp      d
        ret     nz                      ; no paging: back to BASIC, BC = #7FFD
        endif
        ld      a,(BANKM)
        ld      (first_bank),a
        ld      hl,table
        ld      b,(hl)
        inc     hl
.segment:
        push    bc
        ld      a,(BANKM)               ; select the segment's bank
        and     #F8
        or      (hl)
        inc     hl
        call    select
        ld      e,(hl)
        inc     hl
        ld      d,(hl)
        inc     hl
        ifdef   PACKED
        ld      c,(hl)                  ; where in the bank it loads
        inc     hl
        ld      b,(hl)
        inc     hl
        push    hl
        push    bc
        pop     ix
        else
        push    hl
        ld      ix,#C000
        endif
        ld      a,#FF
        scf
        call    LD_BYTES
        pop     hl
        pop     bc
        jr      nc,.failed
        ifdef   PACKED
        push    bc
        push    hl
        dec     hl
        ld      d,(hl)
        dec     hl
        ld      e,(hl)                  ; DE = where it loaded
        ld      a,e
        or      a
        jr      nz,.packed
        ld      a,d
        cp      #C0
        jr      z,.loaded               ; at #C000: as it is
.packed:
        ex      de,hl
        ld      de,#C000
        call    unpack
.loaded:
        pop     hl
        pop     bc
        endif
        djnz    .segment
        ld      a,(first_bank)
        call    select
        jp      PLAYER
.failed:
        ld      a,(first_bank)
        ifdef   CHECK128
        call    select
        ld      bc,0                    ; the check passed: nothing printed
        ret
        else
        jp      select
        endif

; Selects the memory paging A: port #7FFD and the system's record of it,
; with interrupts off for the two writes.
select:
        ld      bc,#7FFD
        di
        ld      (BANKM),a
        out     (c),a
        ei
        ret

        ifdef   PACKED
; Unpacks the packed bytes at HL to DE, up to the end token. #00 to #7F:
; copy the next token + 1 bytes as they are. #80 to #BF: copy (token - #7D)
; bytes, 3 to 66, from that far back, the distance minus 1 in one byte
; following. #C0 to #FE: copy (token - #BD) bytes, 3 to 65, the distance
; minus 1 following low byte first. #FF: the end.
unpack:
.token:
        ld      a,(hl)
        inc     hl
        cp      #80
        jr      nc,.copy
        ld      c,a
        ld      b,0
        inc     c
        ldir
        jr      .token
.copy:
        inc     a
        ret     z
        ld      b,0
        ld      c,(hl)
        inc     hl
        cp      #C1
        jr      c,.near
        sub     #40
        ld      b,(hl)
        inc     hl
.near:
        sub     #7E
        push    hl
        ld      h,d
        ld      l,e
        scf
        sbc     hl,bc
        ld      c,a
        ld      b,0
        ldir
        pop     hl
        jr      .token
        endif

first_bank:
        db      0

; The exporter places the table here.
table:
