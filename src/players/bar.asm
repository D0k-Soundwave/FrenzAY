; SPDX-License-Identifier: 0BSD
;
; The song bar on the listening tape's screen (EXP-015, board desktop-216c
; variant A): while the song plays, the song's shape is drawn in blue column
; by column along the thin centre line, and the time remaining to the song's
; end counts down on the left. Our own design, written from the board and the job's description,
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
; The program loop calls `bar` (at ORIGIN) once a frame, after Play, while
; the song plays; nothing of the player is read or used, so any player's
; program loop may call it. It changes AF, BC, DE and HL, and nothing else
; but the screen's pixels and its own bytes below: it never writes a colour
; (attribute), never touches the sound chip, the paging port or IX and IY.
;
; What the screen holds before the first call (the export draws it into the
; picture loaded as SCREEN$): character rows 14 and 15 coloured, the centre
; line on pixel row 119 from x 41 to 214, and the time remaining at the
; start, the total (m:ss, or mm:ss for a song of 10 minutes or more), on the
; left, in the digits below, with the colon; for a song that loops, the
; infinity mark right of the bar (below; the routine never draws it).
;
; Each frame:
;   - the column clock: COL_ADD is added; each time the sum reaches FRAMES
;     it is taken away and the next column is drawn, so column i is drawn
;     on the frame its slice starts (i x FRAMES / COL_ADD frames in; the
;     export gives COL_ADD = 174 and FRAMES = the song's frames played
;     once, or the nearest pair that fits 16 bits for a very long song).
;     Column i is x = 41 + i, solid from row 120 - h to row 119 + h, h the
;     column's height (1 to 8) from the shape, two to a byte, the even
;     column in the low half.
;   - when column 174 would be due, the song has begun again at its loop
;     point (it loops): the bar and both clocks are put as they stood on
;     the loop point's frame. The columns before LOOP_COL stay drawn; from
;     LOOP_COL on, the bar's 15 pixel rows but the centre line are cleared
;     (to x 223) and column LOOP_COL is drawn again; the time shows the
;     time remaining from the loop point (LOOP_SECS), drawn digit by digit
;     where it differs. A song that loops to its start has LOOP_COL 0 and
;     LOOP_SECS TOTAL_SECS.
;   - the seconds clock: SEC_ADD is added; when the sum reaches SEC_CMP it
;     is taken away and the time remaining goes down a second, by the
;     machine's own frame rate (SEC_CMP / SEC_ADD frames a second, the
;     export's pair for the machine). It starts at SEC_START (half of
;     SEC_CMP), so the seconds go by on the time played to the nearest
;     second; the time shown is TOTAL_SECS (the time played once, rounded
;     the same way) less those, so it reaches 0:00 on the song's last frame.
;     Only the digits that change are drawn: each digit is drawn by turning
;     its pixels over (exclusive or), the old digit off and the new one on.
; Both clocks are kept as the sum less the number it is compared with, so a
; carry out of the addition says the number has been reached.
;
; Assembled by the export with:
;   ORIGIN    where the bar's block loads
;   FRAMES    the column clock's number (1 to 65,362)
;   COL_ADD   174, or less for a very long song
;   SEC_ADD, SEC_CMP   the seconds clock's pair
;   SEC_START the seconds clock's sum before the first frame
;   TOTAL_SECS the time shown at the start (the song's length, m:ss)
;   LOOP_COL, LOOP_CCLOCK   the last column drawn by the loop point's frame,
;             and the column clock's sum after that frame
;   LOOP_SECS, LOOP_SCLOCK  the time shown (the time remaining) and the
;             seconds clock's sum before that frame
; and the shape's 87 bytes written in at `shape`. The block runs from ORIGIN
; to `bar_end`; the colon after it is the export's, to draw the picture.

        ifndef  ORIGIN
ORIGIN  equ     #8000
        endif
        ifndef  FRAMES
FRAMES  equ     8668
        endif
        ifndef  COL_ADD
COL_ADD equ     174
        endif
        ifndef  SEC_ADD
SEC_ADD equ     47
        endif
        ifndef  SEC_CMP
SEC_CMP equ     2351
        endif
        ifndef  SEC_START
SEC_START equ   SEC_CMP / 2
        endif
        ifndef  TOTAL_SECS
TOTAL_SECS equ  173
        endif
        ifndef  LOOP_COL
LOOP_COL equ    0
        endif
        ifndef  LOOP_CCLOCK
LOOP_CCLOCK equ COL_ADD - 1
        endif
        ifndef  LOOP_SECS
LOOP_SECS equ   TOTAL_SECS
        endif
        ifndef  LOOP_SCLOCK
LOOP_SCLOCK equ SEC_START
        endif

COLUMNS  equ    174             ; the bar's columns
X0       equ    41              ; the first column's x
UP_H     equ    #4F             ; pixel row 119 (the centre line): its high byte
DOWN_H   equ    #48             ; pixel row 120: its high byte
ROW_L    equ    #C0             ; character row 14's low byte; row 15's is #E0
DIGIT_H  equ    #4C             ; pixel row 116, the digits' top row: its high byte
DIGIT_ROWS equ  7
GLYPH    equ    7               ; bytes a digit
; The column before the first: row 119's low byte at its x, and its pixel.
START_POS equ   (#80 >> ((X0 - 1) & 7)) * 256 + ROW_L + ((X0 - 1) >> 3)
; The same for the column before LOOP_COL.
LOOP_POS equ    (#80 >> ((X0 - 1 + LOOP_COL) & 7)) * 256 + ROW_L + ((X0 - 1 + LOOP_COL) >> 3)
; What the loop clears: from column LOOP_COL's x to x 223 (the byte past
; the bar, empty), on the bar's 16 pixel rows but the centre line.
CLEAR_X  equ    X0 + LOOP_COL
CLEAR_B  equ    CLEAR_X >> 3    ; its byte in the row
CLEAR_L  equ    #E0 + CLEAR_B   ; row 120 there
CLEAR_KEEP equ  255 & (#FF00 >> (CLEAR_X & 7))  ; the pixels left of it, kept
CLEAR_BYTES equ 27 - CLEAR_B    ; the whole bytes after it, to x 223
CLEAR_STEP equ  #3C ^ CLEAR_B   ; from a row's end to the next row's start
CLEAR_RUNS equ  15
; The loop point's time, digit by digit.
LOOP_MIN equ    LOOP_SECS / 60

        org     ORIGIN

; ---------------------------------------------------------------- each frame

bar:
.own_cclock:
        ld      hl,-1                   ; the column clock: FRAMES - 1 less FRAMES, so column 0 is due on the first frame
        ld      de,COL_ADD
.due:
        add     hl,de
        ld      (cclock),hl
        jr      nc,.cols
        call    column
        ld      hl,(cclock)
        ld      de,-FRAMES
        jr      .due
.cols:
.own_sclock:
        ld      hl,SEC_START - SEC_CMP  ; the seconds clock: SEC_START less SEC_CMP
        ld      de,SEC_ADD
        add     hl,de
        ld      (sclock),hl
        ret     nc
        ld      de,-SEC_CMP
        add     hl,de
        ld      (sclock),hl
        ; one second less: the digits from the right, each borrowing from
        ; the next at 0 (it goes to its limit less one)
        ld      hl,digits
.next:
        ld      a,(hl)
        or      a
        jr      z,.borrow
        call    flip
        dec     (hl)
        jr      flip
.borrow:
        inc     hl
        ld      a,(hl)                  ; the limit
        dec     a
        dec     hl
        call    setd
        jr      .next

; The digit at HL to A on the screen, and HL on to the next digit. A digit
; already showing it is left as it is.
setd:
        cp      (hl)
        jr      z,.same
        push    af
        call    flip
        pop     af
        ld      (hl),a
        call    flip
.same:
        inc     hl
        inc     hl
        inc     hl
        inc     hl
        ret

; ---------------------------------------------------------------- one digit

; Turns over the pixels of the digit at HL (its value, limit, low byte and
; shift) on rows 116 to 122: drawn where it was not, taken off where it
; was. Keeps HL.
flip:
        push    hl
        ld      a,(hl)                  ; the value
        inc     hl
        inc     hl
        ld      e,(hl)                  ; row 116's low byte
        inc     hl
        ld      c,(hl)                  ; pixels right of the byte's left edge (1 to 7)
        ld      l,a
        add     a,a
        add     a,a
        add     a,a
        sub     l                       ; 7 x the value
        ld      hl,font
        add     a,l
        ld      l,a
        jr      nc,.at
        inc     h
.at:
        ex      de,hl                   ; DE: the digit's rows, L: the low byte
        ld      h,DIGIT_H
        ld      b,DIGIT_ROWS
.row:
        ld      a,(de)
        inc     de
        push    bc
        ld      b,c
        ld      c,0
.shift:
        srl     a
        rr      c
        djnz    .shift
        xor     (hl)
        ld      (hl),a
        inc     l
        ld      a,c
        xor     (hl)
        ld      (hl),a
        dec     l
        pop     bc
        inc     h                       ; the next pixel row: past row 119,
        bit     4,h                     ; into character row 15
        jr      z,.down
        ld      h,DOWN_H
        set     5,l
.down:
        djnz    .row
        pop     hl
        ret

; ---------------------------------------------------------------- one column

column:
.own_spos:
        ld      hl,shape                ; this column's byte of the shape
.own_cpos:
        ld      de,START_POS            ; E: row 119's low byte, D: the last column's pixel
        ld      a,l
        cp      255 & (shape + COLUMNS / 2)
        call    z,restart               ; past the last: the song has begun again
        rrc     d
        jr      nc,.byte
        inc     e
.byte:
        ld      (cpos),de
        ld      a,d
        and     #AA                     ; x even: an odd column, its height in the byte's
        ld      a,(hl)                  ; high half, and the next column in the next byte
        jr      z,.even
        inc     hl
        rrca
        rrca
        rrca
        rrca
.even:
        and     15
        ld      b,a                     ; the height
        ld      (spos),hl
        ld      c,d
        ld      l,e
        ld      h,UP_H                  ; from row 119 up
        ld      d,DOWN_H                ; from row 120 down
        set     5,e
.draw:
        ld      a,(hl)
        or      c
        ld      (hl),a
        dec     h
        ld      a,(de)
        or      c
        ld      (de),a
        inc     d
        djnz    .draw
        ret

; The song has begun again at its loop point: the time and both clocks as
; they stood there, the columns from LOOP_COL on cleared back to the centre
; line. -> HL and DE as column reads them for column LOOP_COL, which it then
; draws again.
restart:
        ld      hl,digits
        ld      a,LOOP_SECS - LOOP_SECS / 10 * 10       ; seconds
        call    setd
        ld      a,LOOP_SECS / 10 - LOOP_MIN * 6         ; tens of seconds
        call    setd
        ld      a,LOOP_MIN - LOOP_SECS / 600 * 10       ; minutes
        call    setd
        ld      a,LOOP_SECS / 600                       ; tens of minutes
        call    setd
        ld      hl,LOOP_SCLOCK - SEC_CMP
        ld      (sclock),hl
        ld      hl,LOOP_CCLOCK
        ld      (cclock),hl
        ld      hl,DOWN_H * 256 + CLEAR_L
        ld      c,CLEAR_RUNS
.run:
        ld      a,(hl)
        and     CLEAR_KEEP
        ld      (hl),a
        inc     l
        ld      b,CLEAR_BYTES
.clear:
        ld      (hl),0
        inc     l
        djnz    .clear
        ; from row 120 + n (ended at #FC) to row 112 + n, then from there
        ; (ended at #DC) to row 121 + n, the next pixel line
        ld      a,l
        xor     CLEAR_STEP
        ld      l,a
        and     #20
        jr      z,.line
        inc     h
.line:
        dec     c
        jr      nz,.run
        ld      hl,shape + LOOP_COL / 2
        ld      de,LOOP_POS
        ret

; ---------------------------------------------------------------- its bytes

; The four values kept from frame to frame are held in the instructions
; that read them (the clocks, the shape's place and the column's place).
cclock  equ     bar.own_cclock + 1
sclock  equ     bar.own_sclock + 1
spos    equ     column.own_spos + 1
cpos    equ     column.own_cpos + 1
; Each digit of the time remaining, from the right: its value (at the
; start, TOTAL_SECS's), its limit, row 116's low byte at its x, and its x
; within that byte (never 0).
TOTAL_MIN equ   TOTAL_SECS / 60
digits:
        db      TOTAL_SECS - TOTAL_SECS / 10 * 10, 10, ROW_L + (23 >> 3), 23 & 7       ; seconds, at x 23
        db      TOTAL_SECS / 10 - TOTAL_MIN * 6, 6, ROW_L + (17 >> 3), 17 & 7          ; tens of seconds, x 17
        db      TOTAL_MIN - TOTAL_SECS / 600 * 10, 10, ROW_L + (7 >> 3), 7 & 7         ; minutes, x 7
        db      TOTAL_SECS / 600, 10, ROW_L + (1 >> 3), 1 & 7                          ; tens of minutes, x 1
digits_end:
; The digits 0 to 9, 5 pixels wide (bits 7 to 3) and 7 rows high: the
; shapes of the test tapes D0k approved by eye.
font:
        db      #70, #88, #98, #A8, #C8, #88, #70       ; 0
        db      #20, #60, #20, #20, #20, #20, #70       ; 1
        db      #70, #88, #08, #30, #40, #80, #F8       ; 2
        db      #70, #88, #08, #30, #08, #88, #70       ; 3
        db      #10, #30, #50, #90, #F8, #10, #10       ; 4
        db      #F8, #80, #F0, #08, #08, #88, #70       ; 5
        db      #70, #88, #80, #F0, #88, #88, #70       ; 6
        db      #F8, #08, #10, #20, #40, #40, #40       ; 7
        db      #70, #88, #88, #70, #88, #88, #70       ; 8
        db      #70, #88, #88, #78, #08, #10, #60       ; 9
; The shape: 174 heights of 1 to 8, two to a byte, the even column in the
; low half, written in by the export.
shape:
        ds      COLUMNS / 2
bar_end:

; Not part of the block: the colon the export draws between the minutes and
; the seconds (advance 4 pixels; a digit's is 6): a dot on rows 118 and 121.
colon:
        db      #00, #00, #40, #00, #00, #40, #00
; Nor is this: the infinity mark the export draws right of the bar for a
; song that loops, 13 pixels wide (two bytes a row, the left one first), on
; the digits' rows 116 to 122, in their one-pixel stroke: two rounds that
; cross on row 119.
infinity:
        db      #70, #70                ; .###.....###.
        db      #88, #88                ; #...#...#...#
        db      #85, #08                ; #....#.#....#
        db      #82, #08                ; #.....#.....#
        db      #85, #08                ; #....#.#....#
        db      #88, #88                ; #...#...#...#
        db      #70, #70                ; .###.....###.
