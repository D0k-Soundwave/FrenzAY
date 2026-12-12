# Chip techniques for real-instrument sounds

Status: design, 30 November 2026, at D0k's request ("find documentation on making realistic or improved instruments for the AY and similar chips, adapted to make better sounding instruments"). Where it and `real-instruments.md` disagree, this file's recipes are the starting ones; the fitting tool (`scripts/fit-instrument.js`) starts its search from these, then from the recording, and D0k's ear decides. Figures: [P] published, [M] measured, [C] computed, [A] assumed (a starting point for the fit, not a rule).

## 1. What went wrong before (measured 30 November 2026)

The first tables put the buzz **below** the note (an octave below for Bassoon and Tuba, a fifth below for Steel drum, a clashing lower period for Tubular bell). With tone and buzz together, the slower of the two sets the pitch heard, so those sounds played an octave, a twelfth or more below their written note [M: the real-instrument fit, 30 November 2026]. Rule from now on:

- **R1.** The buzz runs **at the note or above it** (ratio 1, 1/2, 1/3, 1/4 of the tone's period), never below, unless the sound is meant to sound lower; then the part is written lower instead.
- **R3.** A buzz note more than 30 cents out of tune plays the sound's plain (Lite) version (D0k, 1 December 2026: 30 cents for every sound).
- **R2.** Every library sound is checked by the fitting tool to play at its written note (the pitch read from its render equals the note, within 30 cents [A]).

## 2. What the chip offers for colour (and what it cannot do)

| Tool | Heard as | Use for | Source |
|---|---|---|---|
| Square tone | Hollow, odd harmonics only, reedy | Clarinet, oboe, flute (soft), organ | [P: square waves hold the fundamental and odd harmonics, hollow and reedy; works at higher pitches for reeded woodwinds] |
| Buzz sawtooth (shapes 8, 12) at the note | Bright, raspy, all harmonics | Bowed strings, brass, electric guitar | [P: a saw's harsh undertone suits strings such as violin or electric guitar] |
| Buzz triangle (10, 14) at the note | Soft, round | Tuba, French horn, soft bass, flute low | [P: triangle is softer than square, used for bass] |
| Tone and buzz together, buzz an octave up (ratio 1/2) | Brighter, "sync" edge | Reeds with bite (bassoon, sax), brass in loud passages | [M: the fit chose ratio 1/2 for Bassoon and Tuba] |
| Hiss (one period for all three channels) | Breath, bow noise, pick, hammer | 1 to 3 frames at the attack only | [C: the hiss period is shared, so keep it short] |
| Volume steps (16, on the chip's own curve) | The loudness shape | Attack, decay, sustain, release of every instrument | [P: volume envelopes imitate real instruments] |
| Fast arpeggio (1 frame) | Fused into one richer tone | Upper partials: organ drawbars, bells, a pick's octave blip | [P: an arpeggio sped up until its notes fuse into a single chord] |
| Vibrato | Life | Strings, voice, woodwind, after the attack | [P: vibrato through the sample] |
| Pitch slide into the note | Scoop, lip, bow | Brass and strings at the attack | [P: slides just before a note add expression] |

**Cannot do on one channel, at 50 changes a second:** a bell's inharmonic partials, a reed's formants, a filter sweep. The Atari ST's SID voice and sync-buzzer tricks need a timer interrupt the 128K does not have [P: ST timer effects; C: the 128K's players run once a frame], so they are out of scope for the 128K players (EXP-008: smallest output first).

## 3. Starting recipes by family [A unless marked]

Loudness shapes follow the published guidance where it exists [P: piano starts high, decays quickly, then fades slowly; background chords start high and fade out quickly; a constant background fades in slowly, holds, then fades out].

| Family | Colour | Loudness (frames at 50 a second) | Pitch | Extra |
|---|---|---|---|---|
| Bowed strings (violin, viola, cello, bass) | Saw buzz at the note; Lite: tone | Swell 4 to 8 frames to 13, hold | Scoop from −30 cents over 3 frames; vibrato 15 to 25 cents, 5 to 6 Hz from frame 10 | 1 frame of quiet hiss at the start (bow) |
| Brass (trumpet, trombone, horn, tuba) | Trumpet, trombone: saw buzz at the note; horn, tuba: triangle buzz at the note, or tone + buzz an octave up | Swell 3 to 6 frames, hold, a small dip after the attack | Scoop from −50 to −70 cents over 2 to 4 frames; vibrato late and light | — |
| Reeds (clarinet, oboe, bassoon, sax) | Clarinet: tone; oboe, bassoon, sax: tone + saw buzz an octave up | Swell 2 to 4 frames, hold | Vibrato 10 to 15 cents from frame 10 (sax wider) | — |
| Flutes and whistles | Tone (triangle buzz for low flute) | Swell 3 to 5 frames | Vibrato 10 cents, 5 Hz | Hiss 2 to 3 frames at the attack, low (breath); a quick ornament up a semitone and a minor third on the attack [P: a 1-3 arpeggio gives a flute-like ornament] |
| Plucked (guitar, harp, bass guitar, banjo) | Tone; electric guitar: saw buzz at the note | Full at once, decay over 10 to 30 frames, short tail | — | Octave blip on frame 0; 1 frame of hiss (pick) |
| Piano and keys | Tone | High start, fast fall to about 10, then slow fade [P] | — | Octave blip on frame 0 for the hammer |
| Mallets (marimba, xylophone, vibraphone, glockenspiel) | Tone | Full at once, decay over 6 to 20 frames | Vibraphone: slow vibrato | Two-octave blip on frame 0 |
| Bells (tubular, church, chimes) | Tone; the "clang" from a fast 1-frame arpeggio of the note with partials above it (for example +12, +19, +24 [A]), never a buzz below | Full at once, very long decay | — | The arpeggio fades to the plain note over the first 10 to 20 frames |
| Steel drum | Tone | Full at once, decay over 15 to 25 frames | — | Octave and twelfth blip (+12, +19) on frames 0 and 1 |
| Organ | Tone | Full at once, hold, cut | — | 1-frame octave (and twelfth) arpeggio for drawbars |
| Pads and choirs | Tone; synth pads: buzz at the note | Fade in slowly, hold, fade out [P] | Slow vibrato | 1-frame chord arpeggio for a chord pad |

## 4. Layered sounds (release 2, SND-013)

With channels to spare, two channels on one note give the biggest gains [P: detuning two channels gives a fat bass; octave doubling a fuller sound; two different waves on one melody; an echo is a copy shifted down some rows at lower volume]. For the fitting tool to propose for release 2 only, beside the one-channel recipe:

- **Detuned pair:** tone + tone, 3 to 8 cents apart [A] (strings, organ, pads).
- **Octave pair:** the second channel an octave up and quieter (brass, flute).
- **Two waves:** tone + saw buzz on two channels (brass, strings).
- **Echo:** the same part delayed 3 to 6 rows at about half volume [A] (leads, plucks).

## 5. How the fit uses this

1. Start points: this table's recipe for the instrument's family, the Copy a sound answer from the recording, and the current recipe.
2. Keep R1 and R2 as hard limits.
3. Score as the earlier fit did (loudness 0.4, colour 0.4, pitch 0.2 [A]), at three or more notes across the range.
4. Output per instrument: real, old and new WAVs of one phrase, and (release 2) the layered proposal as a fourth WAV, `-layered.wav`.

Sources: Battle of the Bits, "I am new to Vortex Tracker"; Hugi 26, "Techniques of Chipping"; OpenGameArt, "Setting up NES style chiptunes"; musicproductionwiki, "How to recreate the chiptune sound"; Furnace documentation, AY-3-8910; ym2149-rs and Dev.to "YM2149 in Rust" on SID voice and sync buzzer; Hackaday on InazumaDenki's AY mimicry.
