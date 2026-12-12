# Real-instrument sets

D0k's request (12 November 2026): sets of instruments that sound as much like the real instruments as the supported chips allow. Requirements SND-012 to SND-015.

These are FrenzAY's own original designs (CC0 1.0, no conditions, with the rest of the preset library). **Status: version 1, designed on paper.** Nothing can be heard until the engine exists (roadmap M1), so every preset here must be tuned by ear, and against a reference recording, before release (section 7).

## 1. What the chips can and can't do

| The chip gives us | Real instruments it suits |
|---|---|
| **Square tone:** hollow, with only odd harmonics | Clarinet (a very close match), flute and whistle (high notes), recorder, organ pipes, plucked and struck sounds once shaped by volume |
| **Saw buzz** (hardware envelope shapes 8 and 12): bright, every harmonic | Bowed strings, brass, reeds, overdriven guitar |
| **Triangle buzz** (shapes 10 and 14): soft and round | Bass guitar, double bass, French horn, mellow keys |
| **Tone + buzz together:** nasal, shifting | Oboe, accordion, harmonica, bagpipe, distorted guitar, bells (when the two aren't in tune) |
| **Noise:** hiss at 31 pitches | Drums, cymbals, breath on a flute, the hammer of a piano, bow scrape |
| **Per-frame volume, pitch and noise** (50 steps a second) | The attack and fade that make a pluck sound plucked and a bow sound bowed; vibrato; pitch drops for drums |

Limits to design around:
- **One buzz for the whole chip.** Only one part at a time can use a buzz sound. Each buzz preset has a tone-only stand-in ("Lite") that FrenzAY swaps in when two would clash.
- **Buzz has no volume control.** A buzz note can't swell or fade; it starts and stops. Buzz presets get their shape from a tone layer at the start and end.
- **16 volume steps** (32 for the YM's buzz, which is why buzz presets sound smoother in YM mode).
- **Noise on a channel gates its tone.** The chip sounds only while both the tone and the noise are high, so a breath or pick on the same channel is heard as a rougher, quieter tone, never as hiss on top of the note. Keep noise to frame 0 on sounds that can start from silence, or the note jumps in loudness as the noise ends.
- **High notes are out of tune** above about C7. Each preset states its usable range.
- **No real chords on one channel.** Chord instruments use chord patterns, or more channels.

## 2. Three levels of realism

| Level | Uses | Works on | Requirement |
|---|---|---|---|
| **1 · Single** | One channel. PT3-safe. | Everything | SND-012 (release 1) |
| **2 · Layered** | Two or three channels playing the same note with different settings (for example tone + slightly detuned tone, or tone + buzz an octave down). | Any target, at the cost of channels; natural on the Next's 9 channels and 2-chip TurboSound | SND-013 (release 2) |
| **3 · Sampled** | A short real recording played through the Next's sample voices, or as 4-bit sound on the AY in Showcase exports. The closest possible to the real thing. | Next; Showcase profile on 128K (heavy on the Spectrum's time) | SND-014 (release 2, with the Next sample work) |

Level 3 needs recordings we are allowed to ship. Only public-domain (CC0) sources, or recordings made for FrenzAY, will be used; sources will be searched for and credited before any are added. None are chosen yet.

## 3. How to read the tables

- **Volume:** one hex digit per frame (20 ms on a 128K), F = full. `|` marks the loop start: frames after it repeat while the note is held. No `|` means the last frame holds.
- **Release:** what happens when the note ends: `cut`, or `fade n` (down one level every n frames).
- **Mix:** T = tone, N = noise, B = buzz (hardware envelope) with its shape number. `B14 follows` means the buzz is tuned to the note; `-12` plays it an octave lower.
- **Pitch:** offsets from the note. Vibrato is given as depth in cents, speed in Hz and the frame it starts on.
- **Noise:** noise period (1 = highest hiss, 31 = lowest) and the frames it sounds on.
- **Range:** where it sounds convincing.
- **Lite:** the tone-only stand-in for buzz presets.

Frame counts assume 50 Hz. At faster player rates the compiler stretches them to keep the same times.

## 4. The sets

### 4.1 Band

| Sound | Mix | Volume | Release | Pitch | Noise | Range | Notes |
|---|---|---|---|---|---|---|---|
| Bass guitar (fingered) | Frame 0: T. Then B14 follows | F then buzz | cut | — | — | E1–G3 | Round and deep. Lite: T, `FDCBA99\|8`, fade 2 |
| Bass guitar (picked) | T | `FEEDDCCB\|B` | fade 2 | — | 6 on frame 0 | E1–G3 | The click on frame 0 is the pick. Holds at B, not 7: at 7 it was heard as "a slight rasp" (24 November 2026) |
| Slap bass | T | `FFC97\|5` | fade 1 | +12 on frame 0 | 3 on frame 0 | E1–G3 | Octave "pop" then a short body |
| Clean guitar | T | `FEDCBBA998877665\|5` | fade 3 | — | 4 on frame 0 | E2–E5 | Chords: chord pattern at 2 frames ("strum" up) |
| Muted guitar | T | `FC852` | cut | — | 4 on frame 0 | E2–E4 | Palm-mute chug; ends by itself |
| Overdriven guitar | T + B8 follows, buzz detuned +1 period | buzz | cut | Vibrato 15 cents, 5.5 Hz, from frame 15 | — | E2–C5 | Thick and gritty. Lite: T, `FFEEDD\|D`, same vibrato |
| Power chord | As Overdriven guitar, chord pattern 0, 7 at 1 frame | buzz | cut | — | — | E2–A3 | One channel sounds like root and fifth |
| Lead guitar | T | `DFFEE\|E` | fade 4 | Slide in from −1 semitone over 3 frames; vibrato 25 cents, 6 Hz, from frame 12 | — | A3–E6 | Singing lead |
| Electric piano | T | `FDCBA9988776\|6` | fade 3 | Vibrato 6 cents, 4 Hz, from frame 6 | — | C2–C6 | Soft bell-like start |
| Rock organ | T, chord pattern 0, 12 at 1 frame | `FDD\|D` | cut | Vibrato 10 cents, 6.5 Hz, from frame 0 | 2 on frame 0 | C2–C6 | The fast octave flicker adds the upper "drawbar" |
| Saxophone | T + B12 follows | buzz | cut | Slide in from −40 cents over 2 frames; vibrato 20 cents, 5 Hz, from frame 14 | 8 on frames 0–1 (breath) | A2–E5 | Lite: T, `8BDEE\|E`, same pitch |

**Rock kit**

| Drum | Mix | Volume | Pitch | Noise | Notes |
|---|---|---|---|---|---|
| Kick | T, N on frame 0 | `FFDB852` | Starts at about 180 Hz, falls to about 50 Hz over 5 frames | 12 on frame 0 | Fixed pitch; ignores the note |
| Snare | T on frames 0–1, N throughout | `FEDB97531` | Tone about 200 Hz falling to 150 Hz | 7 | |
| Rim shot | T + N on frame 0, T on frame 1 | `F8` | Tone about 800 Hz | 3 | |
| Closed hi-hat | N | `C61` | — | 1 | |
| Open hi-hat | N | `CBA98765432` | — | 1 | Cut by the next closed hi-hat |
| High tom | T, N on frame 0 | `FEDB9753` | 220 Hz falling to 150 Hz | 10 on frame 0 | |
| Low tom | T, N on frame 0 | `FEDCA8642` | 140 Hz falling to 90 Hz | 14 on frame 0 | |
| Crash cymbal | N | `FEDDCCBBAA99887766554433221` | — | 2, rising to 4 by the end | |
| Ride cymbal | T + N | `D975432` | Tone about 5 kHz | 1 | The high tone gives the "ping" |
| Hand clap | N | `F2F2E963` | — | 5 | Two quick bursts, then the tail |

### 4.2 Orchestra

| Sound | Mix | Volume | Release | Pitch | Noise | Range | Notes |
|---|---|---|---|---|---|---|---|
| Violin | T + B12 follows | Frames 0–3 T only `579B`, then buzz | fade 1 on T | Vibrato 20 cents, 6 Hz, from frame 12 | 2 on frame 0 (bow) | G3–E7 | Lite: T, `579BCD\|D`, fade 2 |
| Viola | As Violin | | | Vibrato 18 cents, 5.5 Hz | | C3–E6 | |
| Cello | B12 follows; T on frames 0–2 | `68A` then buzz | cut | Vibrato 15 cents, 5 Hz, from frame 14 | — | C2–A4 | Lite: T, `68ACD\|D`, fade 3 |
| Double bass (bowed) | B14 follows | buzz | cut | — | — | E1–G3 | Lite: T, `69BC\|C`, fade 3 |
| Pizzicato strings | T | `FC9642` | cut | — | 3 on frame 0 | C2–C6 | Ends by itself |
| String section | T | `3579BCD\|D` | fade 4 | Vibrato 12 cents, 5.5 Hz, from frame 10 | — | C2–C6 | Level 2: add a second channel 8 cents sharp |
| Flute | T | `69BC\|C` | fade 2 | Vibrato 12 cents, 5 Hz, from frame 14 | 1 on frame 0 only (breath) | C4–C7 | Closest above C5. Breath cut from 2 frames to 1: 2 frames clicked when a note started from silence (24 November 2026) |
| Piccolo | As Flute, vibrato 8 cents | `8BD\|D` | fade 1 | | | C5–C7 | Tuning check needed at the top |
| Clarinet | T | `8BD\|D` | fade 2 | None | — | E3–C6 | The square wave already has a clarinet's hollow tone |
| Oboe | T + B8 follows | buzz | cut | Vibrato 10 cents, 5.5 Hz, from frame 10 | — | B♭3–G6 | Nasal. Lite: T, `ADD\|D` with chord pattern 0, 12 at 1 frame |
| Bassoon | T + B8 follows −12 | buzz | cut | — | — | B♭1–E4 | Lite: T, `9CD\|D` |
| Trumpet | T + B8 follows | Frame 0 T `F`, then buzz | cut | Rises from −30 cents over 2 frames; vibrato 15 cents, 5.5 Hz, from frame 16 | — | F♯3–C6 | Lite: T, `DFFE\|E` |
| Trombone | B8 follows | buzz | cut | Slide in from −1 semitone over 4 frames | — | E2–B♭4 | Lite: T, `BDEE\|E` |
| French horn | B10 follows; T on frames 0–1 | `79` then buzz | cut | — | — | B1–F5 | Soft and distant. Lite: T, `579AB\|B`, fade 4 |
| Tuba | B14 follows −12 | buzz | cut | — | — | D1–F3 | Lite: T, `ACC\|C` |
| Harp | T | `FDBA98765433221` | fade 2 | — | — | C2–G6 | Runs: chord pattern at 3 frames |
| Glockenspiel | T | `FB976543221` | fade 1 | +12 on frame 0 | — | G5–C7 | |
| Tubular bell | T + B10, buzz period 2.76 × the tone's (not in tune) | buzz | cut | — | — | C4–G5 | The clash between tone and buzz makes the clang. Lite: T, `FDCBA99887766554433221` |
| Choir "aah" | T | `2468ABC\|C` | fade 5 | Vibrato 18 cents, 5 Hz, from frame 8 | 1 on frames 0–2, quiet | C3–C6 | Level 2: three channels, ±10 cents |

**Orchestra percussion**

| Drum | Mix | Volume | Pitch | Noise | Notes |
|---|---|---|---|---|---|
| Timpani | T, N on frames 0–1 | `FFEDCBA98765432` | Starts 2 semitones high, settles over 3 frames; follows the note | 20 | Range D2–A3 |
| Concert bass drum | T, N on frame 0 | `FEDCBA8642` | 70 Hz falling to 45 Hz | 25 on frame 0 | |
| Orchestral snare | T on frame 0, N | `FDB9B97531` | 220 Hz | 5 | The second peak is the snare wires |
| Snare roll | N | `\|C8` | — | 5 | Loops while held |
| Cymbal clash | N | `FFEEDDCCBBAA9988776655443322` | — | 3 | |
| Triangle | T | `E98877665544332211` | About 4.4 kHz | — | |
| Tambourine | N | `E5C4` | — | 2 | |
| Wood block | T | `F71` | About 1.2 kHz | — | |
| Gong | T + N | `8ACDEEDDCCBBAA998877665544332211` | About 90 Hz, drifting down 20 cents | 28 | Swells, then a long fade |

### 4.3 Folk

| Sound | Mix | Volume | Release | Pitch | Noise | Range | Notes |
|---|---|---|---|---|---|---|---|
| Nylon guitar | T | `FDBA98776655443` | fade 2 | — | — | E2–B5 | Warm, quick fade |
| Steel-string guitar | T | `FEDCBA99887766554` | fade 3 | +12 on frame 0 | 4 on frame 0 | E2–E6 | The octave blip is the bright pick attack |
| Banjo | T | `FFB8642` | cut | +12 on frames 0–1 | 3 on frame 0 | C3–C6 | Twangy and short |
| Mandolin | T | `\|FB8` | fade 1 | — | — | G3–E6 | The loop re-plucks the note 16 times a second |
| Fiddle | T + B12 follows | Frames 0–1 T `9C`, then buzz | fade 1 on T | Slide in from −50 cents over 2 frames; vibrato 15 cents, 6 Hz, from frame 10 | 2 on frame 0 | G3–E7 | A faster, rougher Violin. Lite: T, `9CDD\|D` |
| Tin whistle | T | `ACD\|D` | fade 1 | Vibrato 8 cents, 6 Hz, from frame 10 | 1 on frame 0 | D5–D7 | Trills: chord pattern 0, 2 at 3 frames |
| Recorder | T | `8BC\|C` | fade 2 | None | 1 on frame 0, quiet | C4–D6 | |
| Pan pipes | T | `7ACB\|B` | fade 2 | Falls from +30 cents over 2 frames | 1 on frames 0–2 | G4–G6 | Breathy start |
| Accordion | T + B12 follows | buzz | cut | Vibrato 6 cents, 6 Hz, from frame 0 | — | F2–A5 | Reedy and full. Lite: T, `BDD\|D`, chord pattern 0, 12 at 1 frame |
| Harmonica | T + B10 follows | buzz | cut | Bends up from −60 cents over 4 frames; vibrato 20 cents, 5 Hz, from frame 12 | — | C4–C7 | Lite: T, `9CD\|D`, same pitch |
| Bagpipe | T + B8 follows | buzz | cut | — | — | G4–A5 | Never stops between notes. Level 2: add a drone channel on the low A |
| Upright bass | T | `FDBA9876\|5` | fade 2 | +12 on frame 0 | 5 on frame 0 | E1–G3 | Plucked, woody |
| Hammered dulcimer | T | `FCA\|97` | fade 2 | +12 on frame 0 | — | D3–D6 | The loop gives a slight shimmer |
| Sitar | T + B8, buzz detuned +2 periods | buzz | cut | Falls from +40 cents over 3 frames | — | C3–C6 | The detune gives the string buzz. Lite: T, `FECB\|A`, same pitch |

**Hand percussion**

| Drum | Mix | Volume | Pitch | Noise | Notes |
|---|---|---|---|---|---|
| Bodhrán / frame drum | T, N on frame 0 | `FEC9642` | 110 Hz falling to 80 Hz | 16 on frame 0 | |
| Conga (high) | T | `FDA741` | 330 Hz falling to 300 Hz | — | |
| Conga (low) | T | `FDB8531` | 220 Hz falling to 190 Hz | — | |
| Bongo | T | `FB62` | 440 Hz | — | |
| Shaker | N | `58B4` | — | 1 | Rises then stops, like a wrist flick |
| Tambourine | N | `E5C4` | — | 2 | |
| Claves / wood block | T | `F71` | 1.5 kHz | — | |
| Cowbell | T, chord pattern 0, 7 at 1 frame | `FDB97531` | About 560 Hz | — | The fifth gives the clank |
| Spoons | T + N | `F3` | 2 kHz | 2 | |
| Foot stomp | T, N on frame 0 | `FDA63` | 90 Hz falling to 55 Hz | 22 on frame 0 | |

### 4.4 Keys & mallets

| Sound | Mix | Volume | Release | Pitch | Noise | Range | Notes |
|---|---|---|---|---|---|---|---|
| Piano | T | `FEDCBA998877766655544433` | fade 2 | — | 3 on frame 0 (hammer) | A1–C7 | Lower notes should fade more slowly: the compiler stretches the fade below C3 |
| Honky-tonk piano | As Piano | | | Level 2: second channel 15 cents sharp | | A1–C7 | Single-channel version: vibrato 10 cents at 8 Hz from frame 0 |
| Harpsichord | T | `FDB98765432` | cut | +12 on frame 0 | 2 on frame 0 | C2–C6 | Bright pluck, no loud or soft: always full strength |
| Church organ | T, chord pattern 0, 12, 24 at 1 frame | `BDD\|D` | fade 4 | None | — | C2–C6 | Three "pipes" from one channel |
| Soft organ | T | `ACC\|C` | fade 2 | Vibrato 5 cents, 6 Hz, from frame 0 | — | C3–C6 | |
| Celesta | T | `FC9765432` | fade 1 | +12 on frame 0 | — | C4–C7 | |
| Music box | T | `FB8654321` | fade 1 | +24 on frame 0 | — | C5–C7 | The two-octave blip is the comb "ting" |
| Marimba | T | `FD9631` | cut | — | 6 on frame 0 | C3–C6 | Woody thump |
| Xylophone | T | `FC741` | cut | +12 on frame 0 | 3 on frame 0 | F4–C7 | |
| Vibraphone | T | `FEDC\|CBAB` | fade 4 | — | — | F3–F6 | The loop pulses the loudness about 6 times a second, like the motor |
| Steel drum | T + B10, buzz period 1.5 × the tone's | buzz | cut | — | — | C4–C6 | Lite: T, `FDBA\|98`, +12 on frame 0 |
| Kalimba | T | `FB864321` | fade 1 | +12 on frame 0 | 8 on frame 0 | C4–C6 | |
| Toy piano | T | `FA7531` | cut | +12 on frames 0–1 | — | C5–C7 | |

The Keys & mallets set uses the Rock kit or Orchestra percussion; it has no kit of its own.

## 5. Variants

- **YM:** every buzz preset is re-checked in YM mode, where the buzz has 32 steps instead of 16 and sounds smoother. Tone presets get a YM volume table so they fade at the same perceived rate.
- **Next / TurboSound (Level 2):** each sustained instrument (strings, organ, choir, brass, accordion) gets a layered version that spreads across two or three channels. With three chips there are three separate buzzes, so a violin, a trumpet and a bass guitar can all buzz at once.
- **Lite swap:** when two buzz sounds play together on one chip, the part lower in the "keep" order uses its Lite version for those notes. In Simple view this is automatic and reported; in Pro it is a warning with a one-click fix.

## 6. In the app

- The Sounds stage lists families: Band, Orchestra, Folk, Keys & mallets, Chip classics. Each sound shows its name, a small waveform, its range and badges ("uses buzz", "uses hiss").
- A sound played outside its range is flagged by the sound check ("Better · flute sounds thin this low").
- Each sound has hover help in the usual form: what it imitates, how it's made, and the terms explained.
- Style starters (`docs/design/simple-mode.md` section 5) pick from these sets.

## 7. Tuning by ear (required before release)

1. When the engine can render audio, every preset is rendered at three notes across its range.
2. Each is compared with a public-domain (CC0) reference recording of the real instrument, by ear and with the spectrogram-similarity score already planned for sample analysis (docs/08).
3. The frames, vibrato and noise values are adjusted until neither improves further. The "Make from audio" analyser may propose alternatives; the best one wins.
4. D0k signs off each set by listening. Any instrument that can't be made convincing at Level 1 is renamed honestly (for example "Reed lead" instead of "Saxophone") or kept only at Level 2 or 3.
5. Reference sources are recorded in `docs/design/presets/SOURCES.md` with their licences. Reference recordings are used only for comparison and are never shipped, unless they are CC0 and chosen for Level 3.
