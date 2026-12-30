; SPDX-License-Identifier: 0BSD
;
; Bank stub: the small part of a bank build left in main memory. Written
; from docs/specs/compact-player-spec.md 15.6 (the bank build) and
; docs/design/game-extras.md section 1, and from nothing else.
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
; The player, its song and its working memory lie in memory bank BANK, the
; player's game build at PLAYER (49,152 or above). The game calls this
; stub exactly as it would call the player: Start, Play and Stop at +0,
; +3 and +6, and the game's bytes from +9 (finished, event, event count,
; volume target, fade speed, volume now, and where the build has them the
; song address and the song number), and in a build with sound effects
; (section 16) the Effect entry at +18 and the bytes Effect now and Effect
; channel at +21 and +22, +17 being spare where there is no song number.
; Each call pages the bank in with
; interrupts off, copies the bytes the game writes into the player, calls
; the player, copies the bytes the game reads back, and puts back the
; game's own value of port #7FFD from `bank_back`. Start sets bank_back
; from the 128K's own record of the port (the system variable at 23,388)
; at the moment it is called; a game that pages differently writes its
; own value there after Start.
;
; Names the exporter may define: ORIGIN (where the stub goes, below
; 49,152), PLAYER, BANK, BACK (the starting value of bank_back), and
; EVENTS, VOLUME, SONG_ADDR (with SONG, the song's address), SONG_SET and
; EFFECTS (with SONG_ADDR) for the parts the player has; PITCH (with
; EFFECTS) where the player's Effect also takes the shift in B (the one
; complete player, docs/specs/mixed-player-spec.md 12).

        ifndef  ORIGIN
ORIGIN  equ     #8000
        endif
        ifndef  PLAYER
PLAYER  equ     #C000
        endif
        ifndef  BANK
BANK    equ     4
        endif
        ifndef  BACK
BACK    equ     #10
        endif
        ifndef  SONG
SONG    equ     PLAYER
        endif
BANKM   equ     23388           ; the system's record of port #7FFD

        org     ORIGIN
start:  call    record
play:   call    go
stop:   call    go
finished:       db 0
event:          db 0
event_count:    db 0
volume_target:  db 15
fade_speed:     db 0
volume_now:     db 15
        ifdef   SONG_ADDR
song_address:   dw SONG
        ifdef   SONG_SET
song_number:    db 0
        else
        ifdef   EFFECTS
        db      0               ; spare, so the effect bytes do not move
        endif
        endif
        endif
        ifdef   EFFECTS
effect: jp      effect_in       ; the number in A
effect_now:     db 0
effect_channel: db 0
effect_a:       db 0            ; the number, kept while the bank is paged in
        ifdef   PITCH
effect_b:       db 0            ; the shift in B, kept the same way
        endif
        endif
bank_back:      db BACK         ; the game's value of port #7FFD

        ifdef   EFFECTS
effect_in:
        ld      (effect_a),a    ; Effect: the number, then the player's
        ifdef   PITCH
        ld      a,b             ; the shift, which the paging's BC
        ld      (effect_b),a    ; would lose
        endif
        ld      de,effect_go    ; Effect through the stub's own jump
        jr      paged
effect_go:
        ifdef   PITCH
        ld      a,(effect_b)
        ld      b,a
        endif
        ld      a,(effect_a)
        jp      PLAYER+18
        endif

record: ld      a,(BANKM)       ; Start: the paging as the 128K records it
        ld      (bank_back),a
go:     pop     hl              ; the entry called, plus 3
        ld      de,PLAYER-3-start
        add     hl,de           ; the player's entry
        ex      de,hl
paged:  ld      a,i             ; P/V: interrupts were on. Read twice, as
        jp      pe,.ints        ; the players do: an interrupt taken during
        ld      a,i             ; LD A,I reads as off on NMOS Z80s
.ints:
        push    af
        di
        ld      a,(bank_back)
        and     #F8
        or      BANK
        ld      bc,#7FFD
        out     (c),a
        ; what the game writes, into the player
        ifdef   VOLUME
        ld      hl,(volume_target)      ; and the fade speed
        ld      (PLAYER+12),hl
        endif
        ifdef   SONG_ADDR
        ld      hl,(song_address)
        ld      (PLAYER+15),hl
        ifdef   SONG_SET
        ld      a,(song_number)
        ld      (PLAYER+17),a
        endif
        endif
        ld      hl,.back
        push    hl
        ex      de,hl
        jp      (hl)
.back:
        ; what the game reads, from the player
        ifdef   EVENTS
        ld      hl,(PLAYER+9)           ; finished and the event
        ld      (finished),hl
        ld      a,(PLAYER+11)
        ld      (event_count),a
        else
        ld      a,(PLAYER+9)
        ld      (finished),a
        endif
        ifdef   VOLUME
        ld      hl,(PLAYER+12)          ; Start sets them
        ld      (volume_target),hl
        ld      a,(PLAYER+14)
        ld      (volume_now),a
        endif
        ifdef   EFFECTS
        ld      hl,(PLAYER+21)          ; Effect now and Effect channel
        ld      (effect_now),hl
        endif
        ld      a,(bank_back)
        ld      bc,#7FFD
        out     (c),a
        pop     af
        ret     po
        ei
        ret
stub_end:
