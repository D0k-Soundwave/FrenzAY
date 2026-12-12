# Chip classics

D0k's request (23 November 2026): a full library of the traditional chip sounds, grouped by how the chip makes them. Requirements SND-009, SND-012 (family "Chip classics"), SND-015, SND-016.

These are {app}'s own original designs (CC0 1.0, no conditions, with the rest of the preset library). **Status: version 1, designed on paper.** Every value is a starting point [A] to be tuned by ear before release, as `real-instruments.md` section 7 requires. No other tracker's instruments were copied; the techniques are general knowledge of the chip.

Read the tables as `real-instruments.md` section 3: Volume is one hex digit per frame with `|` marking the loop; Release is `cut` or `fade n`; Mix gives T tone, N noise, B buzz with its shape; `B8 follows` tunes the buzz to the note, `-12` an octave lower, `x2` a ratio. Frames assume 50 a second. Every buzz sound has a Lite stand-in (tone only) for when two buzz sounds would clash.

## 1. Buzz basses (the envelope as the waveform)

| Sound | Mix | Volume | Release | Pitch | Noise | Range | Notes |
|---|---|---|---|---|---|---|---|
| Saw buzz bass | B8 follows | buzz | cut | — | — | C1–C4 | The classic Spectrum bass. Lite: T, `FEDDCC\|C`, fade 2 |
| Round buzz bass | B10 follows | buzz | cut | — | — | C1–C4 | Softer, triangle-like. Lite: T, `DDCCBB\|B`, fade 2 |
| Bright buzz bass | B12 follows | buzz | cut | — | — | C1–C4 | Rising saw; brighter edge. Lite as Saw buzz bass |
| Soft buzz bass | B14 follows | buzz | cut | — | — | C1–C4 | The gentlest buzz. Lite as Round buzz bass |
| Buzz pluck bass | Frames 0–5: B8 follows; then T | buzz, then `9876\|5` | fade 2 | — | 6 on frame 0 | C1–C4 | A short buzz attack with a tone tail |
| Wobble buzz bass | B8 follows | buzz | cut | Buzz period vibrato 30 cents, 4 Hz, from frame 0 | — | C1–C3 | Dubstep-style slow wobble | **Withdrawn on 25 November 2026 (D0k: listening piece 24b, Drop on both chips).**
| Octave buzz bass | B8 follows, chord pattern 0, 12 at 1 frame | buzz | cut | — | — | C1–C3 | Flickers between the note and its octave |
| Sync bass | T + B8 follows -12 | buzz | cut | — | — | C2–C4 | Tone over a buzz an octave down: thick and nasal |

## 2. Buzz leads (tone and envelope together)

| Sound | Mix | Volume | Release | Pitch | Noise | Range | Notes |
|---|---|---|---|---|---|---|---|
| Saw lead | T + B8 follows | buzz | cut | Vibrato 15 cents, 6 Hz, from frame 10 | — | C3–C6 | Bright, sustained lead |
| Hollow lead | T + B10 follows | buzz | cut | Vibrato 12 cents, 5 Hz, from frame 12 | — | C3–C6 | Rounder |
| Sync lead | T + B8 follows x2 | buzz | cut | Slide in from −1 semitone over 2 frames | — | C3–C6 | Buzz at twice the tone's period: a hard-sync edge |
| Detuned lead | T + B8 follows, buzz +1 period | buzz | cut | — | — | C3–C5 | The buzz beats slowly against the tone: chorus-like | **Withdrawn on 25 November 2026 (buzz beating, piece 08d, marked Drop).**
| Screamer | T + B12 follows | buzz | cut | Vibrato 30 cents, 7 Hz, from frame 6 | — | C4–C6 | Harsh, for solos |
| Acid bass (SND-016) | T + B8 follows | buzz | cut | Tone starts 36 semitones above the buzz and falls 3 semitones a frame to 12 above, then holds | — | C1–C3 | `fourth-channel.md` 2.4. Lite: T, `FEDC\|C`, slide down 1 semitone | **Withdrawn on 25 November 2026 (D0k: SND-016 dropped from release 1).**

## 3. Square leads (tone only)

| Sound | Mix | Volume | Release | Pitch | Noise | Range | Notes |
|---|---|---|---|---|---|---|---|
| Square lead | T | `FEDD\|D` | fade 2 | — | — | C3–C7 | The plain chip lead |
| Vibrato lead | T | `FEDD\|D` | fade 2 | Vibrato 20 cents, 6 Hz, from frame 12 | — | C3–C7 | Singing |
| Slide lead | T | `EEDD\|D` | fade 3 | Slide in from −2 semitones over 3 frames | — | C3–C6 | Each note scoops up |
| Soft lead | T | `69BCD\|D` | fade 3 | Vibrato 10 cents, 5 Hz, from frame 14 | — | C4–C7 | Gentle attack; flute-like |
| Thin lead | T, on 1 frame and off 1 frame (repeating) | `FFEE\|E` | fade 2 | — | — | C4–C7 | The on-off gating adds a buzzy, thinner edge |
| Bell | T, chord pattern 0, 24 at 1 frame for frames 0–3 | `FDB98765\|4` | fade 4 | — | — | C4–C7 | A short high flicker on the attack, then a ringing tail |
| Staccato pluck | T | `FC963` | cut | — | 3 on frame 0 | C3–C6 | Short; ends by itself |

## 4. Chords and pads (chord patterns)

| Sound | Mix | Volume | Release | Pitch | Noise | Range | Notes |
|---|---|---|---|---|---|---|---|
| Major arpeggio | T, chord pattern 0, 4, 7 at 1 frame | `EDDC\|C` | fade 2 | — | — | C3–C6 | The fast Spectrum chord |
| Minor arpeggio | T, chord pattern 0, 3, 7 at 1 frame | `EDDC\|C` | fade 2 | — | — | C3–C6 | |
| Seventh arpeggio | T, chord pattern 0, 4, 7, 10 at 1 frame | `EDDC\|C` | fade 2 | — | — | C3–C6 | |
| Power arpeggio | T, chord pattern 0, 7, 12 at 1 frame | `FEEE\|E` | fade 2 | — | — | C2–C5 | Root, fifth, octave |
| Slow arpeggio pad | T, chord pattern 0, 4, 7, 12 at 2 frames | `579BCC\|C` | fade 4 | Vibrato 8 cents, 4 Hz | — | C3–C6 | Soft attack, slower cycle |
| Chord stab | T, chord pattern 0, 4, 7 at 1 frame | `FEC97` | cut | — | 4 on frame 0 | C3–C6 | Short, rhythmic |

## 5. Gated and rhythmic

| Sound | Mix | Volume | Release | Pitch | Noise | Range | Notes |
|---|---|---|---|---|---|---|---|
| Gated pad | T, chord pattern 0, 7 at 1 frame; on 3 frames, off 3 frames | `DDDD\|D` | fade 3 | — | — | C3–C6 | Trance-style chop |
| Tremolo organ | T, chord pattern 0, 12 at 1 frame | `ECEC\|EC` | cut | — | — | C2–C6 | Volume flutter plus octave |
| Stutter lead | T; on 1 frame, off 2 frames | `FFFF\|F` | cut | — | — | C3–C6 | Machine-gun repeat |
| Echo pluck | T | `F96300963\|0` | cut | — | — | C3–C6 | The second, quieter hit is a built-in echo |

## 6. Envelope sounds (written once a frame)

| Sound | Mix | Volume | Release | Pitch | Noise | Range | Notes |
|---|---|---|---|---|---|---|---|
| Buzz restart | B8 follows, envelope restarted every frame | buzz | cut | — | — | C1–C4 | Rhythmic gated buzz (listening piece 08b) |
| Buzz sweep | B8 follows | buzz | cut | Buzz period up 3% over the first half of the note and back | — | C1–C4 | Moving, filter-like (08c) |
| Buzz chorus | T + B8 follows, tone one period sharp | buzz | cut | — | — | C1–C4 | Slow beating (08d) |
| Reverse swell | B13, envelope period 2 s for the note's length | buzz | cut | — | — | any | A single slow rise: for intros and risers |

## 7. Chip kit (drums)

Fixed pitch unless stated; drums ignore the note.

| Drum | Mix | Volume | Pitch | Noise | Notes |
|---|---|---|---|---|---|
| Chip kick | T, N on frame 0 | `FFDA74` | Falls from about 220 Hz to 45 Hz over 4 frames | 10 on frame 0 | Punchy; attack-only friendly |
| Buzz kick | B0, envelope period about 0.1 s, T off | buzz | Envelope one-shot fall | — | A thump from one falling envelope; uses the buzz |
| Chip snare | T on frames 0–1, N throughout | `FEC97531` | Tone about 250 Hz | 6 | The standard |
| Noise snare | N | `FDB97531` | — | 4, rising to 8 | Hiss only: can ride on another part (hiss on top) |
| Closed hat | N | `C62` | — | 1 | Hiss only |
| Open hat | N | `DBA9876543` | — | 1 | Hiss only; cut by the next closed hat |
| High tom | T, N on frame 0 | `FDB97531` | Falls from 300 Hz to 180 Hz | 8 on frame 0 | |
| Low tom | T, N on frame 0 | `FDCA8642` | Falls from 160 Hz to 90 Hz | 12 on frame 0 | |
| Zap tom | T | `FEC963` | Rises 2 octaves over 5 frames | — | The electronic "pew" drum |
| Clap | N | `F3F3E964` | — | 5 | Two short bursts, then a tail |
| Crash | N | `FEDDCCBBAA9988776655443322` | — | 2, rising to 5 | Hiss only |

## 8. Sound effect starters (SND-006)

| Sound | Mix | Volume | Pitch | Noise | Notes |
|---|---|---|---|---|---|
| Laser | T | `FEDCBA9876` | Falls 3 octaves over 10 frames | — | |
| Jump | T | `EEEDDCB98` | Rises an octave over 8 frames | — | |
| Coin | T | `FFFFEEDDCC` | The note for 3 frames, then a fifth up | — | Two-note chime |
| Power-up | T, chord pattern 0, 4, 7, 12 at 1 frame | `EEEEEEEE` | Rises an octave over the effect | — | |
| Explosion | N | `FFEEDDCCBBAA99887766554433221` | — | 4, rising to 31 | Low rumble that thins out |
| Siren | T | `DDDD\|D` | Up and down a fifth, 2 Hz | — | Loops while held |

## 9. In the app

- The Sounds stage lists these under **Chip classics**, in the groups above, each with its waveform, range and badges (uses buzz, uses hiss).
- Style starters "Game loop", "Demo tune" and "Empty" draw on this family; the Chip kit is one kit (SND-015).
- Every sound here is a starting point for Describe it, Shape it and Blend two.
- Count: 8 + 6 + 7 + 6 + 4 + 4 sounds, 11 drums and 6 effect starters [C: 35 sounds, 11 drums, 6 effects].
