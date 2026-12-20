# ADR-0031: The effect player in the compact player's game build

- Status: accepted (30 November 2026)
- Requirements: SND-006, VCH-011, EXP-006, EXP-008, NFR-005
- Spec: `docs/specs/compact-player-spec.md` section 16 (version 1.6)

## Context

Section 16 fixes what a game sees (the Effect entry at start + 18, Effect now and Effect channel at + 21 and + 22), the effect bank, the two forms of the channel lists and what the player writes while an effect plays. It leaves to the implementer where the song data says it has a bank and lists, how the player knows the frame playing when Effect is called, and how the music's own values come back after an effect.

## Decision

1. **Part `EFFECTS`** in `src/players/compact.asm`, game build only, defined only when the export carries an effect bank. It implies `SONG_ADDR` (start + 15 is there in every effect build) and, without `LAYOUTS`, the marked header. Start + 17 is a spare byte where the build has no song number. `EFF_RUNS` and `EFF_BITS` add the reading of each form of the lists; `LAYOUTS` (the "Any song" build) holds both. Without lists the code is still there for the one channel.
2. **Marked in the song data (15.11 point 3).** The layout byte's spare bits: bit 3, the song has an effect bank, whose offset (two bytes, from the song's first byte, or the set's) follows the header; bit 4, it has channel lists, whose offset, length in frames and loop frame (two bytes each) follow that; bit 5, the lists are two bits a frame (else runs); bits 6 and 7, the channel for every effect when there are no lists (0 A, 1 B, 2 C; 2 unless the user asks for another). The bank and the lists are stored after everything else in the song data, so they move with the song address. Data without these bits (every 1.5 song) has no bank, and Effect does nothing.
3. **The frame playing.** The player counts the frames it plays: a byte counted down on every Play call (31 T: `LD HL,nn`, `DEC (HL)`, `JP Z`) and folded into a 16-bit count when it reaches 0, at most every 256 frames, and on every frame of an effect. When the song goes back to its loop the count goes back to the loop frame. The channel Effect takes is the lists' entry for the frame the next Play call plays, which is the frame the effect's first frame is put over. A frame past the lists' end (a loop that never plays the same twice) takes the loop frame's entry. The runs are split at the loop frame by the exporter, so the loop frame always starts a run.
4. **The music's values come back.** On each frame of an effect the player puts the effect's values into its register buffer, writes the chip, and then puts back the channel's tone period and R6 as the music left them. The volume and the mixer are made again by the music on every frame. So the frame after an effect, and the music's frames around it, are the music's own.
5. **Readings of section 16.**
   - Effect sets everything up at once with interrupts off (as Start), and changes AF, BC, DE and HL, as Start and Stop do.
   - A number of 0, a number past the bank's count, and a song with no bank: no effect; the one playing stops.
   - **Effects after the music ends** (D0k, 20 December 2026): effects keep playing after a song with no loop has ended and after Stop, until the program stops them (Effect with 0, or no more Play calls). Stop ends the music until Start (it sets Finished) and leaves an effect playing; Start clears Finished and Effect now. While Finished is set, Play writes the effect's frames over silence (mixer off, volumes 0, the music's last periods), writes the silence back on the frame after the effect's last, and then writes nothing. After the end the effect takes the lists' entry for the frame the song stopped at (any channel is free). Builds without effects keep Stop as it was (silence once; Play carries on with the music).
   - The tone and hiss periods start at 0 for each effect; a hiss-only effect writes 0 to its channel's tone period while its tone is off.
   - The music volume and fade lower the music first; the effect is put over it afterwards, at its own level.
6. **The exporter.** `src/formats/effect-bank.js` writes the bank (an effect whose bytes are already in the bank, whole or as the end of a longer one, is stored once) and the lists (the smaller form; `effectForm` asks for one), and holds the rules of 16.5 for the tests (`mixEffectFrame`). `buildGame` carries the bank when the song has effects (`effects: false` leaves them out; `effectChannel` 0 to 2 stores no lists). Only the compact form plays effects: the stream form is not offered for a song with effects. The bank build (ADR-0028) refuses a song with effects (`export.effects.bank-build`) until its stub has an Effect entry; song sets do not yet carry effects.

## Figures

| Figure | Value | Tag |
|---|---|---|
| Effect code, the effect part alone | 390 B (one channel), 433 B (runs), 459 B (both forms) | M, 30 November 2026, `scripts/measure-effects.js` and the builds' sizes |
| Effect code with the song address and marked header it needs | 454 to 456 B | M, same |
| Target for the effect code | under 150 B | A (spec 16.6) |
| Time with no effect playing | 31 T a frame, and about 70 T more once in 256 frames | C, from the Z80's timings of the code |
| Time with an effect playing, over the same build with none | 592 to 734 T | M, 11 test songs, both machines, a 255-frame effect giving both periods every frame |
| Target with an effect playing | under 600 T | A (spec 16.6) |
| Time model's cost for the effects part (`PART_COST.effects`) | 791 T a frame | M, the most over the model's frame without it |

The measured code and the time with an effect playing are over the targets of 16.6, which were assumed; they are reported for a ruling rather than met by leaving parts out.
