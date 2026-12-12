# Synthwave and darkwave

D0k's request (23 November 2026): synthwave and darkwave sounds. A family of its own in the sound library, two style starters, and beats (SND-023).

These are {app}'s own original designs (CC0 1.0, no conditions). **Status: version 1, designed on paper;** every value is a starting point [A] to be tuned by ear before release (`real-instruments.md` section 7). Tables read as `real-instruments.md` section 3. Frames assume 50 a second; at 125 bpm one step is 6 frames [C].

## 1. What makes the styles, and how the chip does it

| Hallmark | On the chip |
|---|---|
| Wide, chorused, slightly detuned pads [P: synthwave production guides] | A slow chord pattern with gentle vibrato, plus a detuned second layer added by Thicken when there is room (SND-019) |
| Arpeggiated or pulsing octave bass | A buzz bass whose chord pattern alternates the note and its octave every 12 frames (an eighth note at 125 bpm) |
| Gated reverb snare: a big tail that stops dead [P: same guides] | A long noise burst at near-full loudness that is cut off sharply: the chip does this naturally |
| Punchy electronic kick, crisp sixteenth hats | Falling-tone kick; very short high hiss |
| Bright saw leads with glide | Tone with buzz, slides between notes, late vibrato |
| Darkwave: cold minor pads, chorused post-punk bass, organ-like leads, metallic percussion, ride on the eighths | Minor chord patterns, tone over a detuned triangle buzz, octave-and-fifth flicker, tone ANDed with hiss |

## 2. Synthwave

| Sound | Mix | Volume | Release | Pitch | Noise | Range | Notes |
|---|---|---|---|---|---|---|---|
| Neon pad | T, chord pattern 0, 7, 12 at 2 frames; Thicken (detuned +6 cents) | `3579BB\|B` | fade 6 | Vibrato 8 cents, 4 Hz | — | C3–C6 | Slow swell, wide when there is room |
| Chorus pad | T, chord pattern 0, 4, 7 at 2 frames; Thicken (detuned +10 cents) | `579AA\|A` | fade 6 | Vibrato 12 cents, 5 Hz | — | C3–C6 | The "a little seasick" pad |
| Pulse bass | B8 follows | buzz | cut | — | — | C1–C3 | Short, punchy; for eighth-note bass lines. Lite: T, `FEC9\|8`, fade 1 |
| Octave bass | B8 follows, chord pattern 0, 12 at 12 frames | buzz | cut | — | — | C1–C3 | Holds one note and pulses note, octave, note, octave in eighths at 125 bpm |
| Outrun lead | T + B8 follows x2 | buzz | cut | Glide between notes over 4 frames; vibrato 20 cents, 6 Hz, from frame 20 | — | C3–C6 | Bright, singing; the night-drive lead |
| Arp pluck | T | `FC97\|5` | fade 1 | — | 3 on frame 0 | C3–C6 | For sixteenth-note sequences; pairs with echo inside one channel |
| Sunset bell | T, chord pattern 0, 12 at 1 frame for frames 0–2 | `FDB9876\|5` | fade 4 | — | — | C4–C7 | Glassy top line |

**Synthwave kit**

| Drum | Mix | Volume | Pitch | Noise | Notes |
|---|---|---|---|---|---|
| Electro kick | T, N on frame 0 | `FFEC963` | Falls from 180 Hz to 45 Hz over 5 frames | 12 on frame 0 | Deep and punchy |
| Gated snare | T on frames 0–1, N throughout | `FEEEEEEEEEE` then cut | Tone about 220 Hz | 5 | Eleven frames near full, then silence: the gated tail |
| Gated clap | N | `F3FEEEEEEE` then cut | — | 4 | Hiss only |
| Sixteenth hat | N | `A4` | — | 1 | Very short; hiss only |
| Open hat | N | `CBA987` | — | 1 | |
| Synth tom | T | `FEEDDCCBA98` | Falls an octave over 10 frames | — | The long electronic tom for fills |
| Riser | N | `1234566789ABCDEF` | — | Falls from 20 to 2 over the sound | Builds into a chorus |

## 3. Darkwave

| Sound | Mix | Volume | Release | Pitch | Noise | Range | Notes |
|---|---|---|---|---|---|---|---|
| Cold pad | T, chord pattern 0, 3, 7 at 3 frames | `2468AA\|A` | fade 8 | Vibrato 6 cents, 3 Hz | — | C2–C5 | Minor, slow, distant |
| Post-punk bass | T + B10 follows -12, buzz +1 period | buzz | cut | — | — | E1–A3 | Chorused, slightly out-of-tune low end |
| Cathedral organ | T, chord pattern 0, 12, 19 at 1 frame | `CEEE\|E` | fade 4 | — | — | C2–C5 | Octave and fifth flicker: organ-like |
| Dark lead | T + B10 follows | buzz | cut | Slide in from −1 semitone over 4 frames; vibrato 15 cents, 4.5 Hz, from frame 16 | — | C3–C5 | Hollow, mournful |
| Drone | B10 follows | buzz | cut | Buzz period drifts ±1 every 25 frames | — | C1–C3 | A held bed under the pads |
| Metallic hit | T + N, tone fixed near 3 kHz | `FC964` | — | — | 2 | — | Tone ANDed with hiss: clanging, industrial |

**Darkwave kit**

| Drum | Mix | Volume | Pitch | Noise | Notes |
|---|---|---|---|---|---|
| Heavy kick | T, N on frame 0 | `FFEDB975` | Falls from 140 Hz to 40 Hz over 6 frames | 14 on frame 0 | |
| Cold snare | T on frame 0, N throughout | `FDDDDDDD` then cut | Tone about 180 Hz | 7 | Shorter gate, darker hiss |
| Ride | T + N | `C987654` | Tone about 5 kHz | 1 | For eighth-note rides |
| Metallic hit | as above | | | | Shared with the sounds |
| Reverse swell | B13 | buzz | One slow rise over the note | — | From Chip classics section 6 |

## 4. Style starters (add to `simple-mode.md` section 5)

| Style | Sounds | Feel |
|---|---|---|
| Synthwave | Neon pad, Octave bass, Sunset bell as the Tune (Outrun lead under Show more), Synthwave kit | 100 to 118 bpm, minor key, kick on every beat, gated snare on 2 and 4, sixteenth hats [P: synthwave production guides] |
| Darkwave | Cold pad, Post-punk bass, Cathedral organ as the Tune (Dark lead under Show more), Darkwave kit | 110 to 130 bpm, minor key, ride on the eighths, sparse kick [A] |

Beats for both are added to the drum-grid library (at least two each).

**One buzz a song (26 November 2026):** the chip has one buzz, so a starter's Tune is a tone sound whenever its Bass uses the buzz; the buzz leads stay in the library for songs whose bass is tone only.
