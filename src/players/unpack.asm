; SPDX-License-Identifier: 0BSD
;
; Unpacker for a packed .tap code block (docs/specs/compact-player-spec.md
; 15.5, our own packed form): runs once, before the music starts, and
; unpacks the player and song data into place. Written from that section
; and from nothing else.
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
; The exporter defines, before assembling:
;   ORIGIN  where this code sits: straight after the packed bytes, above
;           the end of what they unpack to, so nothing overwrites it
;   PACKED  where the packed bytes start
;   DEST    where they unpack to (the player's first byte)
;   GO      where to go once they are unpacked (the program)
;   PACKED2, DEST2  (only for a .tap whose song is apart, a second CODE
;           block): the song's packed bytes and where they unpack to,
;           unpacked after the player's
;
; In line 1 of a one-block .tap (docs/specs/mixed-player-spec.md 10.2) the
; code sits in the BASIC program, which moves with PROG, so it holds no
; address of itself: USR enters it with its own address in BC, and the
; exporter defines instead:
;   FROM_BC the bytes follow this code straight after unpack_end, found
;           from BC (ORIGIN is then any address: the bytes are the same)
;   PACKED2 (song apart) where the song's packed bytes start, counted from
;           unpack_end (the player's packed length)
;   COPY    (the bytes as they are, where packing does not pay: 10.2 point
;           9) the player's length to copy, and COPY2 the song's, copied
;           after it to DEST2; no unpacking code is assembled
; DEST, DEST2 and GO stay fixed addresses, above the top of BASIC.
;
; Packed form: a list of tokens. #00 to #7F: copy the next token + 1 bytes
; as they are. #80 to #BF, the near copy: copy (token - #7D) bytes, 3 to
; 66, from that far back in what has been written, the distance minus 1
; following in one byte (1 to 256). #C0 to #FE, the far copy: copy
; (token - #BD) bytes, 3 to 65, the distance minus 1 following low byte
; first (1 to 32,768). Copies may overlap what they write. #FF: the end.
; Interrupts stay off while it runs, so no frame starts in the middle.

        org     ORIGIN

unpack_start:
        di
        ifdef   FROM_BC
        ifdef   COPY
        ld      hl,unpack_end-unpack_start
        add     hl,bc                   ; the bytes, straight after this code
        ld      de,DEST
        ld      bc,COPY
        ldir
        ifdef   DEST2
        ld      de,DEST2                ; the song's bytes come next
        ld      bc,COPY2
        ldir
        endif
        jp      GO
        else
        ifdef   PACKED2
        ld      hl,GO                   ; the second end returns to the program
        push    hl
        ld      hl,unpack_end-unpack_start+PACKED2
        add     hl,bc
        push    hl                      ; the song's packed bytes
        ld      hl,.second-unpack_start
        add     hl,bc
        push    hl                      ; the first end returns to .second
        endif
        ld      hl,unpack_end-unpack_start
        add     hl,bc                   ; the player's packed bytes
        ld      de,DEST
        ifdef   PACKED2
        jr      .token
.second:
        pop     hl
        ld      de,DEST2
        endif
        endif
        else
        ld      hl,PACKED
        ld      de,DEST
        ifdef   PACKED2
        call    .unpack
        ld      hl,PACKED2
        ld      de,DEST2
        call    .unpack
        jp      GO
.unpack:
        endif
        endif
        ifndef  COPY
.token:
        ld      a,(hl)
        inc     hl
        cp      #80
        jr      nc,.copy
        ld      c,a                     ; as they are: token + 1 bytes
        ld      b,0
        inc     c
        ldir
        jr      .token
.copy:
        inc     a                       ; #FF: the end
        ifdef   PACKED2
        ret     z
        else
        jp      z,GO
        endif
        ld      b,0                     ; a near copy: distance - 1 below 256
        ld      c,(hl)                  ; the distance - 1, low byte first
        inc     hl
        cp      #C1
        jr      c,.near
        sub     #40                     ; a far copy: its length as a near one's
        ld      b,(hl)                  ; and the high byte
        inc     hl
.near:
        sub     #7E                     ; the length, 3 to 66
        push    hl
        ld      h,d
        ld      l,e
        scf
        sbc     hl,bc                   ; HL = that far back
        ld      c,a
        ld      b,0
        ldir
        pop     hl
        jr      .token
        endif
unpack_end:
