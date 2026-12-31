; SPDX-License-Identifier: 0BSD
;
; The complete Spectrum player (EXP-044): replays the chip values of a song
; in the mixed form as four sub-streams, one for each tone channel and one
; for the registers they share, with every part always present: events,
; the note part (both table forms, form 6), the volume item, the music
; volume and fade, game effects and memory banks. The same bytes for every
; song on a machine; only ORIGIN, WORK and the song's address move them.
; Written from docs/specs/mixed-player-spec.md (our own form) and from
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
; The block at ORIGIN (6.1): Start, Play and Stop jumps, Finished, Event,
; Event count, Volume target, Fade speed, Volume now, the song's address
; (start + 15), the song number (start + 17), the Effect jump (start + 18),
; Effect now and Effect channel. The song's address names the description
; of song 0; song number n (1 to 127, a set, section 11) takes the song
; whose description is the two-byte offset at the song's address - 2n
; past it (0, the one song or the first of a set). A description: byte 0
; flags (bit 0 the note table stored in full, bit 1 the effect list two
; bits a frame, bit 2 banked, bit 3 the song ends, bit 4 steady writes,
; bits 5 to 7 the count of segments less one), byte 1 the count of
; effects, bytes 2 to 4 the deepest nesting of each sub-stream as nibbles
; (A, B, C, shared, the effect's channel and hiss); with effects, the
; offset from the description's end to the effect bank (2, so the songs of
; a set share one bank), the list's bytes (2), the list's loop (its byte
; (2), shift (1) and frames left (2)) and the list's frames (2); then the
; list and the song data. Every part acts only where the data or the game
; asks it to.
;
; Switches (none changes the player's code):
;   PROG     the program build (10.1): the program at ORIGIN, before the
;            player's block, for a tape (USR ORIGIN); it calls Start, then Play on every frame
;            interrupt until ENTER, SPACE or BREAK is pressed (EXP-015; a
;            song that ends silent and waiting at its end), then Stop, and
;            returns to BASIC. A banked song: segment 0 paged in after
;            Start, the paging found put back at the end with BC = 0 (9.9)
;   BAR      with PROG: an address; the program calls it once a frame,
;            after Play and while the song plays (bar.asm, EXP-015)
;   SONG_AT  the song's address, apart from the player; without it the
;            song follows the player, at player_end
	ifndef ORIGIN
ORIGIN equ #8000
	endif
	ifndef WORK
WORK equ #F000
	endif
FLAGS equ WORK+0
EFFN equ WORK+1
CUR equ WORK+2
CHAN equ WORK+4
CTL equ WORK+5
CNT equ WORK+6
MX0 equ WORK+7
BASE equ WORK+10
MV equ WORK+20
FADEC equ WORK+23
SONGP equ WORK+24
FARB equ WORK+26
LOWB equ WORK+28
TABP equ WORK+29
BANKTP equ WORK+31
SEG equ WORK+33
HFIN equ WORK+34
HEV equ WORK+35
HCNT equ WORK+36
OUTB equ WORK+37
HELDCH equ WORK+65
R6H equ WORK+66
S6 equ WORK+67
FD equ WORK+68
EPND equ WORK+69
BLK equ WORK+70
PS0 equ WORK+70
PS1 equ PS0+2
PS2 equ PS0+4
PS3 equ PS0+6
FXW equ PS0+8
PS4 equ PS0+8
PS5 equ PS0+10
EFLG equ PS0+12
EMIX equ PS0+13
LCH equ PS0+14
LPOS equ PS0+15
LLEFT equ PS0+17
LSH equ PS0+19
BANKP equ PS0+20
LISTP equ PS0+22
EB equ PS0+24
EREQ equ PS0+29
EREQB equ PS0+30
EPIT equ PS0+31
DESC equ PS0+32
STATES equ PS0+34
LOWEST equ LOWB
BANKM equ #5B5C
	macro SSTATE pv
	ld (hl),e
	inc hl
	ld (hl),d
	inc hl
	ld d,h
	ld e,l
	inc de
	inc de
	ld (hl),e
	inc hl
	ld (hl),d
	inc hl
	ld (hl),pv
	endm
	macro HLA
	add a,l
	ld l,a
	adc a,h
	sub l
	ld h,a
	endm
	org ORIGIN
	ifdef PROG
; The program (10.1): Start; a key still held from LOAD "" (instant loading)
; does not count: first no key, then a press; then Stop and back to BASIC.
; The memory bank is changed only for a banked song.
program:
	ld a,(BANKM)
	push af
	call start
	ld a,(FLAGS)
	and 4
	jr z,.held
	xor a
	call page
.held:
	call .frame
	jr nz,.held
.free:
	call .frame
	jr z,.free
	call stop
	; back to BASIC only once ENTER and SPACE are both let go, so BASIC
	; never sees BREAK still held (EXP-015)
.let:
	halt
	call .keys
	jr nz,.let
	pop de
	ld a,(FLAGS)
	and 4
	ret z
	ld a,d
	call select
	ld bc,0
	ret
	; one frame: Play, then Z if none of the end keys is held (ENTER,
	; SPACE, or BREAK, which is CAPS SHIFT and SPACE); at the end of a song
	; that does not loop the chip silent and the picture up until a key
.frame:
	ei
	halt
	call play
	ld a,(finished)
	or a
	jr nz,.done
	ifdef BAR
	call BAR
	endif
.keys:
	ld a,#3F
	in a,(#FE)
	cpl
	and 1
	ret
.done:
	call stop
	jr .keys
	endif
game_start:
	jp start
game_play:
	jp play
game_stop:
	jp stop
finished:
	db 0
event:
	db 0
event_count:
	db 0
volume_target:
	db 15
fade_speed:
	db 0
volume_now:
	db 15
song_address:
	ifdef SONG_AT
	dw SONG_AT
	else
	dw player_end
	endif
song_number:
	db 0
game_effect:
	jp effect_call
effect_now:
	db 0
effect_channel:
	db 0
start:
	ld a,i
	jp pe,.ints
	ld a,i
.ints:
	di
	push af
	ld hl,finished
	xor a
	ld (hl),a
	inc hl
	ld (hl),a
	inc hl
	ld (hl),a
	inc hl
	ld (hl),15
	inc hl
	ld (hl),a
	inc hl
	ld (hl),15
	ld (effect_now),a
	ld hl,WORK
	ld de,WORK+1
	ld bc,EPND-WORK
	ld (hl),a
	ldir
	call off
	ld hl,regs
	ld de,OUTB
	ld b,14
.pair:
	ld a,(hl)
	ld (de),a
	inc hl
	inc de
	inc de
	djnz .pair
	ld a,#3F
	ld (OUTB+27),a
	ld a,#FF
	ld (HELDCH),a
	ld hl,(song_address)
	ld a,(song_number)
	or a
	jr z,.song
	add a,a
	ld e,a
	ld d,0
	push hl
	sbc hl,de
	ld e,(hl)
	inc hl
	ld d,(hl)
	pop hl
	add hl,de
.song:
	ld a,(hl)
	ld (FLAGS),a
	inc hl
	ld a,(hl)
	ld (EFFN),a
	inc hl
	ld bc,FXW
	or a
	jr z,.pool
	ld bc,STATES
.pool:
	ld de,PS0
	ld a,3
.dep:
	push af
	ld a,(hl)
	call .ptr
	ld a,(hl)
	rrca
	rrca
	rrca
	rrca
	call .ptr
	inc hl
	pop af
	dec a
	jr nz,.dep
	ld a,(EFFN)
	or a
	jr z,.nofx
	ld (DESC),hl
	ld c,(hl)
	inc hl
	ld b,(hl)
	inc hl
	ld e,(hl)
	inc hl
	ld d,(hl)
	push de
	ld de,8
	add hl,de
	ld (LISTP),hl
	push hl
	add hl,bc
	ld (BANKP),hl
	pop hl
	pop de
	add hl,de
	push hl
	call linit
	pop hl
.nofx:
	ld (SONGP),hl
	ld (FARB),hl
	ld de,16
	ld a,(FLAGS)
	bit 3,a
	jr z,.head
	ld e,8
.head:
	add hl,de
	bit 2,a
	jr z,.flat
	ld (BANKTP),hl
	rlca
	rlca
	rlca
	and 7
	add a,2
	ld e,a
	add hl,de
	ld de,#C000
	ld (FARB),de
.flat:
	ld a,(hl)
	ld (LOWB),a
	inc hl
	ld (TABP),hl
	ld de,(SONGP)
	ld hl,(PS0)
	call .one
	ld hl,(PS1)
	call .one
	ld hl,(PS2)
	call .one
	ld hl,(PS3)
	call .one
	jr stop.out
.ptr:
	and 15
	add a,a
	add a,a
	add a,6
	ex de,hl
	ld (hl),c
	inc hl
	ld (hl),b
	inc hl
	ex de,hl
	add a,c
	ld c,a
	ret nc
	inc b
	ret
.one:
	ex de,hl
	ld c,(hl)
	inc hl
	ld b,(hl)
	inc hl
	ld a,(FLAGS)
	and 8
	jr nz,.short
	inc hl
	inc hl
.short:
	push hl
	ld hl,(FARB)
	add hl,bc
	ex de,hl
	xor a
	call estate
	pop de
	ret
stop:
	ld a,i
	jp pe,.ints
	ld a,i
.ints:
	di
	push af
	ld a,(FD)
	or a
	call nz,fadeback
	call silence
	call step7
	call fadeout
.out:
	call flush
.back:
	pop af
	ret po
	ei
	ret
silence:
	ld a,1
	ld (HFIN),a
	ld c,2
.v:
	ld a,c
	call place
	inc hl
	inc hl
	inc hl
	inc hl
	ld (hl),0
	dec c
	jp p,.v
off:
	ld hl,#0909
	ld (MX0),hl
	ld (MX0+1),hl
	ret
play:
	ld a,(FLAGS)
	and 16
	call nz,flush
	ld a,(FD)
	or a
	call nz,fadeback
	ld a,(EPND)
	or a
	call nz,fxreq
	ld a,(HFIN)
	or a
	jr nz,.over
	ld hl,(PS0)
	xor a
	call sub
	ld hl,(PS1)
	ld a,1
	call sub
	ld hl,(PS2)
	ld a,2
	call sub
	ld hl,(PS3)
	ld a,3
	call sub
	ld a,(EFFN)
	or a
	jr z,.f
	call lstep
.over:
	ld a,(effect_now)
	or a
	call nz,efxgo
.f:
	call step7
	call fade
	call fadeout
.fl:
	ld a,(FLAGS)
	and 16
	ret nz
flush:
	ld hl,OUTB
	ld c,#FD
	ld de,#00C0
	ld a,14
.reg:
	dup 1
	ld b,d
	outi
	ld b,e
	outi
	edup
	dec a
	jr nz,.reg
	ld a,12
	ld (OUTB+24),a
	ld a,(OUTB+23)
	ld (OUTB+25),a
	ld hl,(HEV)
	ld (event),hl
	ld a,(HFIN)
	ld (finished),a
	ret
regs:
	db 0,1,8,2,3,9,4,5,10,6,11,12,12,7
step7:
	ld a,(effect_now)
	or a
	jr nz,.fx
.music:
	ld hl,MX0+2
	ld a,(hl)
	add a,a
	dec hl
	add a,(hl)
	add a,a
	dec hl
	add a,(hl)
	ld (OUTB+27),a
	ret
.fx:
	ld a,(effect_channel)
	ld hl,MX0
	HLA
	ld e,(hl)
	ld a,(EMIX)
	ld (hl),a
	push hl
	call .music
	pop hl
	ld (hl),e
	ret
sub:
	ld (CHAN),a
	ld a,(hl)
	or a
	jr z,.read
	dec (hl)
	ret
.read:
	ld (CUR),hl
.at:
	inc hl
	ld e,(hl)
	inc hl
	ld d,(hl)
.item:
	ld a,(de)
	or a
	jp m,.call
	cp #30
	jp c,.wait
	cp #40
	jp c,.vitem
	cp #7E
	jp c,.frame
.end:
	ld a,(CHAN)
	cp 4
	jr c,.music
	pop hl
	jp ended
.music:
	ld a,(FLAGS)
	bit 2,a
	jp nz,b_end
	and 8
	jr nz,.stops
	ld a,(CHAN)
	add a,a
	add a,a
	ld l,a
	ld h,0
	ld bc,(SONGP)
	add hl,bc
	inc hl
	inc hl
	ld e,(hl)
	inc hl
	ld d,(hl)
	ld hl,(SONGP)
	add hl,de
	ex de,hl
	jr .item
.stops:
	pop hl
	call silence
	call fxs
	call step7
	jp play.fl
.call:
	ld h,d
	ld l,e
	inc de
	ld c,a
	and #1F
	jr nz,.short
	ld a,(de)
	inc de
.short:
	ld (CNT),a
	ld b,0
	bit 5,c
	jr z,.flat
	ld a,(de)
	inc de
	ld b,a
.flat:
	bit 6,c
	jr z,.far
	ld a,(de)
	inc de
	ld c,a
	ld a,l
	sub c
	ld l,a
	jr nc,.push
	dec h
	jr .push
.far:
	ld a,(CHAN)
	cp 4
	ld hl,(FARB)
	jr c,.fa
	ld hl,(BANKP)
.fa:
	ld a,(de)
	inc de
	add a,l
	ld l,a
	ld a,(de)
	inc de
	adc a,h
	ld h,a
.push:
	push hl
	ld hl,(CUR)
	inc hl
	inc hl
	inc hl
	ld a,(hl)
	inc hl
	push hl
	ld h,(hl)
	ld l,a
	ld a,(hl)
	add a,b
	ld c,a
	inc hl
	ld (hl),e
	inc hl
	ld (hl),d
	inc hl
	ld a,(CNT)
	ld (hl),a
	inc hl
	ld (hl),c
	ex de,hl
	pop hl
	ld (hl),d
	dec hl
	ld (hl),e
	pop de
	jp .item
.wait:
	inc de
	ld hl,(CUR)
	ld (hl),a
	jp .done
.vitem:
	inc de
	and #0F
	ld c,a
	ld a,(CHAN)
	cp 4
	jr nc,.vfx
	call place
.vput:
	inc hl
	inc hl
	inc hl
	inc hl
	ld (hl),c
	jp .done
.vfx:
	ld a,(effect_channel)
	call placef
	jr .vput
.ffx:
	cp 5
	jr z,.efs
	ld a,(effect_channel)
	call placef
	jr .chan
.efs:
	ld a,(CTL)
	rra
	jp nc,.done
	ld a,(de)
	inc de
	ld (OUTB+19),a
	jp .done
.frame:
	inc de
	ld (CTL),a
	ld a,(CHAN)
	cp 3
	jr z,.shared
	jr nc,.ffx
	call place
.chan:
	ld a,(CTL)
	bit 5,a
	jp nz,.note
	rra
	rra
	jr nc,.rh
	ld c,a
	ld a,(de)
	inc de
	ld (hl),a
	ld a,c
.rh:
	inc hl
	inc hl
	rra
	jr nc,.vol
	ld a,(de)
	inc de
	ld (hl),a
.vol:
	ld a,(CTL)
	bit 4,a
	jr z,.mix
	inc hl
	inc hl
	ld a,(de)
	inc de
	ld (hl),a
.mix:
	ld a,(CTL)
	and #09
	ld c,a
	ld a,(CHAN)
	cp 4
	jr nc,.emix
	ld hl,MX0
	HLA
	ld (hl),c
	jr .done
.emix:
	ld a,c
	ld (EMIX),a
	ld hl,R6H
	and 8
	jr nz,.quiet
	ld (hl),1
	jr .done
.quiet:
	ld a,(hl)
	ld (hl),0
	or a
	jr z,.done
	ld a,(S6)
	ld (OUTB+19),a
	jr .done
.shared:
	ld a,(CTL)
	ld c,a
	rr c
	jr nc,.s1
	ld a,(de)
	inc de
	ld (S6),a
	ld hl,R6H
	bit 0,(hl)
	jr nz,.s1
	ld (OUTB+19),a
.s1:
	rr c
	jr nc,.s2
	ld a,(de)
	inc de
	ld (OUTB+21),a
.s2:
	rr c
	jr nc,.s3
	ld a,(de)
	inc de
	ld (OUTB+23),a
	ld (OUTB+25),a
.s3:
	rr c
	jr nc,.s4
	ld a,(de)
	inc de
	ld (OUTB+25),a
	ld a,13
	ld (OUTB+24),a
.s4:
	rr c
	jr nc,.done
	ld a,(de)
	inc de
	ld (HEV),a
	ld hl,HCNT
	inc (hl)
.done:
	ld hl,(CUR)
	inc hl
	ld (hl),e
	inc hl
	ld (hl),d
	inc hl
.pop:
	ld e,(hl)
	inc hl
	ld d,(hl)
	ld a,l
	inc a
	cp e
	ret z
	dec de
	ld a,(de)
	dec a
	ld (de),a
	ret nz
	dec de
	ld a,(de)
	ld b,a
	dec de
	ld a,(de)
	ld c,a
	dec de
	ld (hl),d
	dec hl
	ld (hl),e
	dec hl
	ld (hl),b
	dec hl
	ld (hl),c
	inc hl
	inc hl
	jr .pop
.note:
	bit 2,a
	jr nz,.base
	push hl
	ld a,(de)
	inc de
	ld c,a
	ld hl,(CUR)
	inc hl
	inc hl
	inc hl
	ld a,(hl)
	inc hl
	ld h,(hl)
	ld l,a
	ld a,(hl)
	add a,c
	ld hl,LOWEST
	sub (hl)
	ld hl,FLAGS
	bit 0,(hl)
	jr nz,.stored
	ld b,1
.oct:
	cp 12
	jr c,.inoct
	sub 12
	inc b
	jr .oct
.inoct:
	ld hl,(TABP)
	add a,a
	HLA
	ld a,(hl)
	inc hl
	ld h,(hl)
	ld l,a
.shift:
	srl h
	rr l
	djnz .shift
	inc hl
	srl h
	rr l
	ld b,h
	ld c,l
.gotp:
	pop hl
	push hl
	call basep
	ld (hl),c
	inc hl
	ld (hl),b
	pop hl
	ld a,(CTL)
	bit 1,a
	jr z,.nr
	ld a,(de)
	inc de
	push hl
	ld l,a
	add a,a
	sbc a,a
	ld h,a
	add hl,bc
	ld b,h
	ld c,l
	pop hl
.nr:
	ld (hl),c
	inc hl
	inc hl
	ld (hl),b
	jp .vol
.base:
	ld a,(de)
	inc de
	push hl
	ld c,a
	add a,a
	sbc a,a
	ld b,a
	call basep
	ld a,(hl)
	inc hl
	ld h,(hl)
	ld l,a
	add hl,bc
	ld b,h
	ld c,l
	pop hl
	jr .nr
.stored:
	ld l,a
	ld h,0
	add hl,hl
	ld bc,(TABP)
	add hl,bc
	ld c,(hl)
	inc hl
	ld b,(hl)
	jr .gotp
basep:
	ld a,(CHAN)
	add a,a
	ld hl,BASE
	HLA
	ret
place:
	ld hl,HELDCH
	cp (hl)
	jr z,placef.held
placef:
	add a,a
	ld l,a
	add a,a
	add a,l
	add a,(OUTB+1)&255
	ld l,a
	adc a,(OUTB+1)>>8
	sub l
	ld h,a
	ret
.held:
	ld hl,EB
	ret
; Effect (12.3): the request is kept for the next Play, which starts the
; effect; Effect now and Effect channel are set here, at the call (12.3
; point 2): the number (0 where A is 0 or past the count) and the list's
; channel for the frame the next Play plays, the one that Play takes.
; Interrupts as Start, so a Play between the bytes never sees half a call.
effect_call:
	ld c,a
	ld a,(EFFN)
	or a
	ret z
	ld a,i
	jp pe,.ints
	ld a,i
.ints:
	di
	push af
	ld a,c
	ld (EREQ),a
	ld a,b
	ld (EREQB),a
	ld a,1
	ld (EPND),a
	ld a,(EFFN)
	cp c
	ld a,c
	jr nc,.now
	xor a
.now:
	ld (effect_now),a
	or a
	jp z,stop.back
	ld a,(LCH)
	ld (effect_channel),a
	jp stop.back
lower:
	ld b,a
	ld a,(volume_now)
	bit 4,b
	jr nz,.buzz
	add a,b
	sub 15
	ret nc
	xor a
	ret
.buzz:
	or a
	ld a,b
	ret nz
	xor a
	ret
fade:
	ld hl,volume_now
	ld a,(volume_target)
	cp 16
	jr c,.target
	ld a,15
.target:
	cp (hl)
	jr nz,.move
	xor a
	ld (FADEC),a
	ret
.move:
	ld b,a
	ld a,(fade_speed)
	or a
	jr z,.jump
	ld c,a
	ld a,(FADEC)
	inc a
	cp c
	jr nc,.step
	ld (FADEC),a
	ret
.step:
	xor a
	ld (FADEC),a
	ld a,b
	cp (hl)
	jr c,.down
	inc (hl)
	ret
.down:
	dec (hl)
	ret
.jump:
	ld (hl),b
	ret
fadeout:
	ld a,(volume_now)
	cp 15
	ret z
	ld a,1
	ld (FD),a
	ld hl,OUTB+5
	ld de,MV
	ld c,3
.lw:
	ld a,(hl)
	ld (de),a
	inc de
	call lower
	ld (hl),a
	ld a,6
	HLA
	dec c
	jr nz,.lw
	ld a,(HELDCH)
	cp 3
	ret nc
	ld e,a
	ld d,0
	ld hl,MV
	add hl,de
	ld c,(hl)
	call placef
	inc hl
	inc hl
	inc hl
	inc hl
	ld (hl),c
	ret
fadeback:
	xor a
	ld (FD),a
	ld a,(MV)
	ld (OUTB+5),a
	ld a,(MV+1)
	ld (OUTB+11),a
	ld a,(MV+2)
	ld (OUTB+17),a
	ret
fxs:
	ld a,(effect_now)
	or a
	ret z
efxgo:
	ld hl,(PS4)
	ld a,4
	call sub
	ld a,(EFLG)
	or a
	ret z
	ld hl,(PS5)
	ld a,5
	jp sub
ended:
	xor a
	ld (effect_now),a
handback:
	ld a,(HELDCH)
	cp 3
	ret nc
	call placef
	ld a,#FF
	ld (HELDCH),a
	ld a,(HFIN)
	or a
	jr nz,.vol
	ld a,(EB)
	ld (hl),a
	inc hl
	inc hl
	ld a,(EB+2)
	ld (hl),a
	dec hl
	dec hl
	ld a,(R6H)
	or a
	jr z,.vol
	ld a,(S6)
	ld (OUTB+19),a
.vol:
	inc hl
	inc hl
	inc hl
	inc hl
	ld a,(EB+4)
	ld (hl),a
	xor a
	ld (R6H),a
	ret
fxreq:
	xor a
	ld (EPND),a
	ld a,(EREQ)
	ld d,a
	or a
	jr z,.stop
	ld a,(EFFN)
	cp d
	jr c,.stop
	ld a,(LCH)
	ld e,a
	ld a,(HELDCH)
	cp e
	jr z,.same
	push de
	call handback
	pop de
	ld a,e
	ld (HELDCH),a
	call placef
	ld a,(hl)
	ld (EB),a
	inc hl
	inc hl
	ld a,(hl)
	ld (EB+2),a
	inc hl
	inc hl
	ld a,(hl)
	ld (EB+4),a
.same:
	ld a,d
	ld (effect_now),a
	ld a,e
	ld (effect_channel),a
	jr .head
.stop:
	xor a
	ld (effect_now),a
	jp handback
.head:
	ld a,(effect_now)
	dec a
	add a,a
	ld l,a
	ld h,0
	ld bc,(BANKP)
	inc bc
	add hl,bc
	ld c,(hl)
	inc hl
	ld b,(hl)
	ld hl,(BANKP)
	add hl,bc
	ld a,(hl)
	and 2
	jr z,.fixed
	ld a,(EREQB)
.fixed:
	ld (EPIT),a
	ld a,(hl)
	and 1
	ld (EFLG),a
	inc hl
	ld c,(hl)
	inc hl
	ld b,(hl)
	inc hl
	push hl
	ld hl,(BANKP)
	add hl,bc
	ex de,hl
	ld hl,(PS4)
	ld a,(EPIT)
	call estate
	pop hl
	ld a,(EFLG)
	dec a
	ret nz
	ld c,(hl)
	inc hl
	ld b,(hl)
	ld hl,(BANKP)
	add hl,bc
	ex de,hl
	ld hl,(PS5)
estate:
	ld (hl),0
	inc hl
	SSTATE a
	ret
lstep:
	ld hl,(LLEFT)
	dec hl
	ld a,h
	or l
	jr z,.next
	ld (LLEFT),hl
	ld a,(FLAGS)
	and 2
	ret z
	ld hl,(LPOS)
	ld a,(LSH)
	inc a
	cp 4
	jr c,lbits
	inc hl
	xor a
	jr lbits
.next:
	ld a,(FLAGS)
	and 2
	jr nz,lrun.bloop
	ld hl,(LPOS)
	inc hl
	inc hl
lrun:
	ld a,(hl)
	cp #FF
	jr nz,.run
	call ldesc
	ld a,(hl)
.run:
	ld (LPOS),hl
	ld d,a
	rlca
	rlca
	and 3
	ld (LCH),a
	ld a,d
	and #3F
	ld d,a
	inc hl
	ld e,(hl)
	inc de
	ld (LLEFT),de
	ret
.bloop:
	call ldesc
	ex de,hl
	ld a,(hl)
	inc hl
	ld c,(hl)
	inc hl
	ld b,(hl)
	ld (LLEFT),bc
	ex de,hl
lbits:
	ld (LPOS),hl
	ld (LSH),a
	ld b,a
	inc b
	ld a,(hl)
.shift:
	dec b
	jr z,.got
	rrca
	rrca
	jr .shift
.got:
	and 3
	ld (LCH),a
	ret
ldesc:
	ld hl,(DESC)
	ld de,4
	add hl,de
	ld e,(hl)
	inc hl
	ld d,(hl)
	inc hl
	push hl
	ld hl,(LISTP)
	add hl,de
	pop de
	ret
linit:
	ld hl,(LISTP)
	ld a,(FLAGS)
	and 2
	jr z,lrun
	push hl
	ld hl,(DESC)
	ld de,9
	add hl,de
	ld e,(hl)
	inc hl
	ld d,(hl)
	ld (LLEFT),de
	pop hl
	xor a
	jr lbits
b_end:
	ld a,(de)
	cp #7F
	jr z,.fin
	call nextseg
.again:
	ld hl,(CUR)
	jp sub.at
.fin:
	ld a,(FLAGS)
	and 8
	jp nz,sub.stops
	call loopseg
	jr .again
nextseg:
	ld a,(SEG)
	inc a
	call page
	ld hl,#C000
	ld c,2
	jr seats
loopseg:
	ld hl,(BANKTP)
	ld a,(hl)
	call page
	ld hl,(SONGP)
	inc hl
	inc hl
	ld c,4
seats:
	ld b,0
	ld de,(PS0)
	call .one
	ld de,(PS1)
	call .one
	ld de,(PS2)
	call .one
	ld de,(PS3)
.one:
	inc de
	ldi
	ld a,(hl)
	add a,#C0
	ld (de),a
	add hl,bc
	inc c
	ret
page:
	ld (SEG),a
	ld hl,(BANKTP)
	inc hl
	ld e,a
	ld d,0
	add hl,de
	ld a,(BANKM)
	and #F8
	or (hl)
; The bank in A to port #7FFD and to the system's record, interrupts off
; for the two writes and then as they were found (9.7): Play may be called
; from a game's interrupt handler, where they must stay off. Read twice,
; as Start and Stop do.
select:
	ld e,a
	ld a,i
	jp pe,.ints
	ld a,i
.ints:
	push af
	di
	ld a,e
	ld bc,#7FFD
	ld (BANKM),a
	out (c),a
	jp stop.back
core_end:
blk_events:
blk_notes:
blk_fade:
blk_fx:
blk_banks:
player_end:
