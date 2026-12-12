; SPDX-License-Identifier: 0BSD
;
; Size study only (not used by any export yet): the small part left in main
; memory when the player and the song live in a memory bank at #C000. The
; game calls music_play once a frame (from its interrupt routine, so with
; interrupts off); it pages in the music's bank, calls the player's Play,
; and puts back the bank the game had, keeping the system's record of port
; #7FFD (#5B5C) right. Start and Stop are called the same way.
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
        ifndef  BANK
BANK    equ     4
        endif
BANKM   equ     #5B5C
PLAYER  equ     #C000                   ; the player's three jumps in the bank

        org     ORIGIN
stub_start:
music_start:
        ld      hl,PLAYER
        jr      paged
music_play:
        ld      hl,PLAYER+3
        jr      paged
music_stop:
        ld      hl,PLAYER+6
paged:
        ld      a,(BANKM)
        push    af
        and     #F8
        or      BANK
        call    .page
        call    .go
        pop     af
.page:
        ld      bc,#7FFD
        ld      (BANKM),a
        out     (c),a
        ret
.go:
        jp      (hl)
stub_end:
