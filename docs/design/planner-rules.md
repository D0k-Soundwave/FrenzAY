# Four parts: the planner's rules

> **Current rule (D0k, 17 December 2026; foundation.md overrides this file where they differ):** The planner still decides which part goes to which channel, but it runs while the user edits and writes its result into real tracker cells; it does not decide channels only at play time, and nothing is stored in a second form (foundation.md 1.4). Where this file says the planner "plays" or plans "frames", read it as the result written into the cells. See `docs/design/foundation.md`, which overrides this file where they disagree.

Status: **approved by D0k on 24 November 2026; written from his listening marks** (`four-parts-listening.md` sections 6 to 10). For the whole-song planner of VCH-010 (roadmap M4.23). Figures are marked [M] measured, [C] computed, [A] assumed.

The planner fits four parts (Tune, Chords, Bass, Drums), and an optional fifth (Echo), onto one chip's three channels. It plans the whole song at once for the least audible damage (`research/fourth-channel.md` section 5). This file says which ways it may use, in what order, and what it must never do.

## 1. Where each part goes

- **Tune, Chords and Bass** each keep a channel of their own whenever they are sounding.
- **The Drums take turns with the Chords channel**, and only with it. Drums on the Bass channel (10b) and hiss laid on the Bass (03, 10) were marked Drop or near it on both chips.
- **The Echo** (a soft part) only ever uses room that is left over. It never takes room from the four parts.
- **When something must give way, it gives way in this order:** Echo notes first, then the Chords, then the Drums' length (never below their first 2 frames), then a hop mid-note (section 3). The Tune and the Bass never give way.

## 2. The ways, in order of use

| Order | Way | Marks | Rule |
|---|---|---|---|
| 1 | **Shared chord notes** (13) | All 5, both chips | Always on. A chord note the Tune or Bass is already playing (same note or an octave) is left out of the chord pattern |
| 2 | **Doubled notes merged** | Not marked; nothing is lost by design | Always on. Two parts on the same note, or an octave apart, are played once |
| 3 | **Drums taking turns, attack only** (12, 02b, 10c) | All 5 against full-length drums (12); 10c against the two-chip target: Tune 4, Chords 4, Bass 3, Drums 3 | Each drum plays only its first **2 frames** on the Chords channel; then the chord **starts its note again** from its attack. Carrying the chord on instead (10e) was preferred less on both chips |
| 4 | **Echo in faded tails** (11, 11c) | All 5 (held chords), tails 4 (fading chords) | A channel counts as free for the Echo where its part is below loudness 5 [M: the threshold of 11] |
| 5 | **Echo in gaps** (05b) | All 5 with the Flute's 1-frame breath | Where a part is silent. An Echo note may start up to 6 frames late to find room |
| 6 | **Echo in the Tune's own rests** (15) | 4s, no preference against gaps | After 4 and 5 |
| 7 | **Hop mid-note** (16a, 16b) | Jump 3 and 4 | Last resort, any direction (section 3) |

**Chord pattern speed** (06a to 06c, all Keep) is a sound choice, not a planner way: 1, 2 or 3 frames a note all sound right; 1 stays the default.

**The one buzz, frame by frame** (24 November 2026): the Bass first, then the Chords, then the Tune, then the Echo. A part that loses the buzz plays that frame with its sound's tone-only Lite version (`presets/real-instruments.md` section 1).

**The one noise generator, frame by frame:** the Snare first, then a hi-hat, then a Kick's click, then a sound's own breath or pick. A part that loses the noise plays that frame without it; a drum with no tone that loses it is silent for that frame (no volume left on with nothing playing, which the chip turns into a click).

## 3. Rules the planner must keep

1. **Never drop a Tune or Bass note.** If nothing else makes room, the planner makes a suggestion instead (`four-parts.md` section 3).
2. **Echo notes are optional.** One that finds no room is left out, and the list says so. **An Echo note cut to less than half its written length is left out entirely** [A: D0k heard cut-short Echo notes in 10f as "a delay that is slightly off", Echo 3 on both chips]. So with drums taking turns, the Echo mostly finds room only in bars without drums or where the chords rest.
3. **A hop mid-note is used only when no way in section 2 makes room,** and never twice on one note.
4. **Every decision is listed** in the planner's report: what moved, what was cut short, what was left out, and why.

## 4. Never used

Marked Drop, or no better than Drop, by D0k: hiss on top of the Bass (03, 10), drums on the Bass channel (10b), the two parts swapping every frame (07), the chord carrying on after a drum (10e), and the buzz tricks 08b (restart), 08c (sweep), 08d (beating) and 09 (acid). The buzz voice under chords (04a) is Pro only and off by default: rough on the AY, Drop on the YM.

## 5. Not planner ways, but kept

- **Tone plus buzz an octave below** (14b, preferred to 14a and 14c; the exact lock of 14d adds nothing) is offered as a Bass sound in the Sounds stage.
- **The plain buzz bass** (08a) is usable but the ordinary bass was preferred: a Sounds choice, not a planner way.

## 6. Simple and Pro

- **Simple view:** sections 1 to 3, always on and automatic. The user sees four whole parts.
- **Pro view:** the same by default. Each way in section 2 can be turned off per song; the ways in section 4 can be turned on, each with a warning naming its mark.

## 7. Still to improve (not blocking M4.23)

- 10c's Bass and Drums scored 3 against the two-chip target: the drums are short by design, and the sounds have not been tuned by ear yet (`presets/real-instruments.md` section 7). Tuning the Kick, Snare and Bass guitar sounds comes with the sound sets.
