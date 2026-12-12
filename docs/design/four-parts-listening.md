# Four parts: listening pieces

Status: **design-side specification, 23 November 2026; pieces 11 to 16 added the same day for the whole-song planner (VCH-010).** D0k decided on 23 November 2026 that a fourth part on one chip is the essential feature of {app}: the free ways work automatically in Simple view in release 1, and the Showcase ways come to Pro view later (`docs/research/fourth-channel.md`, VCH-007, VCH-008). Before any way is built into the allocator, D0k judges each one by ear. This file defines the pieces to render.

Figures are marked [M] measured, [P] published, [C] computed, [A] assumed.

## 1. How the pieces are made

- **One short tune, the same in every piece,** so only the way changes. 4 bars, played twice.
- **Tempo:** 125 bpm, 4 steps a beat, 16 steps a bar, 6 frames a step [C: 50 x 60 / (125 x 4) = 6]. One pass is 384 frames, 7.7 seconds on a 128K [C: 384 / 50.02].
- **Machine:** ZX Spectrum 128K, chip clock 1,773,400 Hz, 50.02 frames a second, ACB stereo.
- **Rendered by the app's own engine,** as WAV 44,100 Hz 16-bit, once with the AY and once with the YM, so D0k hears both chips. File names `lp-NN-name-ay.wav` and `lp-NN-name-ym.wav`.
- **Written by hand,** as ordinary songs or register frames, by a test tool that is never shipped. No allocator is needed yet.
- **Sounds** from `docs/design/presets/real-instruments.md`: Tune = Flute; Bass = Bass guitar (picked); Chords = Electric piano; Drums = Rock kit (Kick, Snare, Closed hi-hat).
- **Chords** are played as a chord pattern on one channel (root, third, fifth, 1 frame each) in every piece, the usual Spectrum way, unless the piece says otherwise.

## 2. The tune

Steps count from 0 within each bar. "Start, length" in steps.

| Bar | Chord | Tune | Bass |
|---|---|---|---|
| 1 | Am: A3 C4 E4 | A4 0,4 · C5 4,2 · E5 6,2 · D5 8,4 · C5 12,4 | A2 at 0,3 · 6,2 · 8,3 · 12,2 |
| 2 | F: F3 A3 C4 | A4 0,6 · F4 6,2 · A4 8,2 · C5 10,2 · D5 12,4 | F2 at the same steps |
| 3 | C: C3 E3 G3 | E5 0,4 · D5 4,2 · C5 6,2 · G4 8,4 · E4 12,4 | C3 at the same steps |
| 4 | G: G3 B3 D4 | D5 0,6 · B4 6,2 · G4 8,4 · rest 12,4 | G2 at the same steps |

The chord lasts the whole bar. Drums in every bar: Kick on steps 0 and 8; Snare on 4 and 12; Closed hi-hat on every even step. Loudness: Tune 13, Chords 10, Bass 14, Drums as the kit [A: a starting balance].

## 3. The pieces

| No. | Name | What is heard |
|---|---|---|
| 00 | ideal | **The target:** all four parts with a second chip for the drums (Tune A, Chords B, Bass C on chip 1; Drums on chip 2). What a real fourth channel sounds like |
| 01 | three-parts | Tune, Chords, Bass on one chip; no drums. One chip with no tricks |
| 02 | taking-turns | Drums interrupt the Chords channel; the chord restarts after each hit |
| 03 | hiss-on-top | Hi-hats and a hiss-only Snare mixed into the Bass channel while the bass plays on; the Kick takes turns with the Chords |
| 04a | buzz-voice-related | The bass moves to the envelope (shape 8) inside the Chords channel, whose tone plays the chord pattern over it; the freed channel C plays the drums |
| 04b | buzz-voice-unrelated | The bass on the envelope inside the Tune channel, whose tone plays the tune; Chords on B, drums on C. The worst case |
| 05 | gap-filling | An Echo part (the tune 3 steps later, loudness 9) fitted into gaps of the Chords, played as stabs on steps 0 to 1, 6 to 7 and 10 to 11. Echo notes that find no gap are left out and listed |
| 06a, 06b, 06c | chord-speed | The chord pattern at 1, 2 and 3 frames a note |
| 07 | fast-sharing | The Chords channel alternates every frame between the chord pattern and the Echo part |
| 08a | buzz-bass | The bass on the envelope alone (shape 8, tone off) on channel C |
| 08b | buzz-restart | As 08a, the envelope restarted every frame |
| 08c | buzz-sweep | As 08a, the envelope period rising 3% over the first half of each note and falling back over the second |
| 08d | buzz-beating | As 08a with the tone on at the bass note, one period sharp |
| 09 | acid | A sixteenth-note bass line on A2 (every step, length 1) on channel C: envelope shape 8 at the note; tone starting S semitones above and dropping 3 semitones a frame until it is 12 above, then holding. S = 32 in bar 1, 36 in bar 2, 40 in bar 3, 48 in bar 4 |
| 11b | tail-sharing-strict | As 11, but a tail counts as free only below loudness 2 |
| 11 | tail-sharing | The Echo part placed in the faded tails of the Tune and the Electric piano chords (below loudness 5), not only in silence |
| 12 | attack-only | The drums kept to their first 2 frames where they would otherwise take the Chords channel, against piece 02 |
| 13 | shared-chord-notes | The chord pattern leaves out notes the Tune or the Bass already plays at that moment |
| 14a, 14b, 14c | envelope-ratio | The Bass on its own channel C as tone plus buzz: the tone plays the bass note and the buzz (shape 8) is locked to it at the same pitch (14a), an octave down (14b, period twice) and two octaves down (14c, period four times). Tune on A, Chords on B, no drums. A buzz-bass timbre test, not a fourth part |
| 15 | self-echo | The tune's echo played in the Tune channel's own rests before any other channel |
| 16 | hop-mid-note | A long Chords note moving from channel A to C part-way, against A to B |
| 10 | best-by-hand | Tune on A; Chords on B with the Kick and Snare taking turns; Bass on C with the hi-hats as hiss on top. What the allocator should reach |

## 4. What comes back

- **Each render is a batch in its own folder** (D0k, 23 November 2026): `capture-out/listening/batch-NN-YYYY-MM-DD/`, numbered from 01, holding only that render's WAV files and its own `listing.txt`, plus a copy of piece 00 (AY and YM) for comparison. A new render never adds files to an earlier batch folder.
- D0k listens and marks each way: keep, keep with changes, or drop. The marks decide what the release 1 allocator uses.
- A way is judged on both chips; it can be kept for one and not the other.

## 5. Settled after the first render (23 November 2026)

- The implementer's readings 1 to 13 in the first render's report are accepted, with these changes:
- **Piece 14** is the buzz-bass timbre test above (14a to 14c).
- **08c** sweeps the envelope period by 12%, not 3%, so the change is audible with whole-number periods.
- **Echo placement (05, 11, 15):** an Echo note may start up to one step (6 frames) late if that finds it a free channel; the listing names every note moved.
- **Piece 09:** notes too short to reach 12 above simply end higher; accepted as the sound.
- **New 11b:** tail sharing with a stricter threshold, to compare with 11.
- **After batch 02:** 11b (threshold 2) placed nothing, because the held Electric piano never falls below 4: with a sustaining sound the threshold is all or nothing. Tail sharing is tested instead on a sound that fades away (11c). 14a to 14c lock exactly only on A2; 14d tunes the tone to the buzz instead, so the lock is exact and the pitch is a fraction off.
- **Batch 03:** 11c (Chords as a plucked sound fading to silence, `FDB97531` then 0, threshold 2) and 14d (as 14b, the tone's period set from the buzz period so the two lock exactly).

## 6. D0k's marks, first half (23 November 2026)

Scored by ear, B against A, each part on a five-step scale: 5 no difference or better, 4 different but not a problem, 3 a slight problem, 2 a clear problem, 1 ruins it. The verdict follows the lowest part. Pieces without drums are judged against 01, not 00. Every piece up to batch 06 was marked by 24 November 2026. The planner's rules that follow are in `planner-rules.md`. The fixed 10 is not re-marked: piece 10c below replaces it.

| Piece | AY | YM | Reading |
|---|---|---|---|
| 01 three parts | Change (bass 2) | Change (bass 2) | Bass heard as "a slight rasp". The bass is played exactly as in 00, so the Bass guitar sound itself is too thin; the kick hides it in 00 |
| 02 taking turns | Change (tune 3, clicks 3) | Keep (4s) | AY: a wobble between notes. YM: the muting sounds fuller |
| 03 hiss on top | 1s | 3s | Drums thin and hissy, bass overpowering; very poor on the AY |
| 04a buzz voice, related | Change (roughness 2) | Drop (1s) | AY rough "like a broken speaker cone". The YM is far worse than the AY: to be explained |
| 04b buzz voice, unrelated | Keep | Keep | Judged against 04a |
| 05 gap filling | Change (clicks 3) | Change (echo 3, clicks 3) | Echo clear on the AY; a click as the echo comes in; on the YM the echo's loudness is uneven |
| 06a, 06b, 06c chord speed | Keep | Keep | 2 and 3 frames a note as good as 1; preferred on the YM |
| 07 fast sharing | Drop (echo 2) | Drop (echo 2) | The echo sounds out of time (AY) or like a vibrato buzz (YM) |
| 08a buzz bass | Change (roughness 3) | Change (roughness 3) | Usable; the ordinary bass preferred |
| 08b buzz restart | Drop | Drop | |
| 08c buzz sweep | Drop | Drop | |
| 08d buzz beating | Drop | Drop | The bass fades away at points |
| 09 acid | Drop | Drop | |
| 10 best by hand | Change (2s) | Change (3s) | The tune and bass sound distorted, the drums barely there, clicks and pops. No sample reaches full scale, so this is not plain overload: to be explained before the other marks are relied on |
| 11 tail sharing | Keep (all 5) | Keep (all 5) | Preferred to gap filling on the AY |
| 11c tail sharing, fading chords | Keep (tails 4) | Keep (tails 4) | Works; gap filling (05) preferred to it on both chips |
| 12 attack only | Keep (all 5) | Keep (all 5) | Preferred to full drums taking turns (02) on both chips |
| 13 shared chord notes | Keep (all 5) | Keep (all 5) | Nothing lost |
| 14a tone plus buzz, 1:1 | Keep (4s) | Keep (4s) | The ordinary bass preferred |
| 14b tone plus buzz, octave below | Keep (4s) | Keep (all 5) | Preferred to 1:1 on both chips |
| 14c tone plus buzz, two octaves below | Keep (4s) | Keep (4s) | No preference against 1:1 |
| 14d as 14b, locked exactly | Keep (all 5) | Keep (all 5) | No difference from 14b, so the exact lock is not needed; 14b keeps every note in tune |
| 15 self echo | Keep (4s) | Keep (4s) | No preference against gap filling |
| 01b new Bass guitar | Keep (4s) | Keep (4s) | The bass holding at B is accepted |
| 02b only Kick and Snare take turns | Keep (all 5) | Keep (all 5) | Preferred to 02: the AY wobble came from the full-length hi-hats |
| 05b Flute breath on frame 0 | Keep (all 5) | Keep (all 5) | The click is gone; preferred to 05 |
| 10b Kick and Snare on the Bass channel | Drop (2s) | Drop (2s) | Drums "abrasive", the whole mix worse than 10 |
| 10c kept ways, against 00 | Change (Bass 3, Drums 3) | Change (Bass 3, Drums 3) | The best one-chip four parts so far; Tune and Chords 4 |
| 10d | (same as 10c) | (same as 10c) | No Echo placed |
| 10e chord carries on after each drum | Change (Chords 3) | Change (Drums 3) | 10c (chord restarts) preferred on both chips |
| 10f 10e with Echo | Change (Echo 3) | Change (Echo 3) | "The echo sounds more like a delay that is slightly off than an actual echo" |
| 16a hop mid-note, left to centre | Change (jump 3) | Change (jump 3) | The move is heard; no clicks |
| 16b hop mid-note, left to right | Keep (jump 4) | Keep (jump 4) | Heard less than a hop to the centre, and preferred. Hopping is a last resort with no preferred direction |

**To be explained by measurement before more re-renders:** the distortion and clicks in 10; the wobble in 02 on the AY; the click as the Echo starts in 05 and its uneven loudness on the YM; why 04a is so much worse on the YM than on the AY; and that chip 1 in 00 plays exactly what 01 plays.

**Design side:** the Bass guitar (picked) sound in `presets/real-instruments.md` is to be made fuller.

## 7. What the measurements found (24 November 2026)

- **10:** a fault in the test tool, now fixed. When the Snare took the noise generator, the hi-hat lost its hiss but the Bass was still raised to the hat's loudness: a bare bass blip 27 dB louder for one frame, 16 times [M]. Re-rendered in batch 03. What remains is the trick: the hat's hiss gates the bass tone (heard as a rasp on the bass, not a hat), and the Kick and Snare sit on B, the right side only in ACB.
- **02:** no fault. A hi-hat on every other step restarts the chord every 12 frames; the AY's uneven volume steps make the fall lumpy and the restart 2.8 dB bigger than on the YM [M]. This is the trick as specified.
- **05:** no fault. The click is the Flute's 2-frame breath: noise gates the tone, so the note is about 11 dB quieter for 2 frames, then jumps [M]. Heard here because each Echo note starts from silence. The Flute's breath is now frame 0 only (`presets/real-instruments.md`).
- **04a:** no fault; the same frames on both chips. On the YM the full-level buzz stands 7.0 dB above the Tune against 5.4 dB on the AY [M], because the YM's fixed volumes below 15 are lower against full level. A buzz has no volume control, so a buzz part can be too loud for the others; the planner must count that.
- **00 against 01:** chip 1 of 00 is exactly 01 [M]. The thin bass is the Bass guitar (picked) sound, which held at 7. It now holds at B (`presets/real-instruments.md`).

## 8. Batch 04

Each piece changes one thing from the piece it is judged against. All other sounds stay as before, so the earlier marks still compare.

| No. | Name | Against | What changes |
|---|---|---|---|
| 01b | three-parts-new-bass | 01 | The Bass guitar (picked) as now written: `FEEDDCCB` holding at B |
| 05b | gap-filling-new-flute | 05 | The Flute's breath on frame 0 only |
| 02b | taking-turns-kick-snare | 02 | Only the Kick and the Snare take turns with the Chords; no hi-hats |
| 10b | best-by-hand-centre-drums | 10 (batch 03) | Tune on A; Chords on B with the hi-hats kept to 2 frames, taking turns; Bass on C with the Kick and the Snare taking turns, so the main drums are in the centre |

## 9. What batch 04 showed, and batch 05

- **Drums:** every drum taking turns with the Chords, kept to its first 2 frames (piece 12), is the only drum way marked Keep on both chips with nothing lost. Hiss on top (03, 10) and the Kick and Snare on the Bass channel (10b) are poor. Full-length hi-hats taking turns (02) make the AY wobble; short ones do not (12, 02b).
- **So the best mix by hand is piece 12's way with the fixed sounds,** judged against 00, not against 02.

| No. | Name | Against | What it is |
|---|---|---|---|
| 10c | kept-ways | 00 | Tune on A (Flute, breath on frame 0); Chords on B with every drum taking turns, each kept to its first 2 frames, as in 12; Bass on C (Bass guitar holding at B). The Snare before a hi-hat for the noise, as in batch 04 |
| 10d | kept-ways-with-echo | 10c | As 10c, with the Echo placed in faded tails first (as 11), then in gaps (as 05). A fifth part, to hear whether it still fits |

## 10. What batch 05 showed, and batch 06

- **10d placed no Echo at all** [M]: with every drum taking turns, the Chords restart from their attack after each hit, so they never fall below loudness 5; the Tune rests only at the end of bar 4; the Bass is never silent. The Echo needs the Chords to settle into their held level (4, as in 11) between hits.
- **Batch 06 tests the chord carrying on instead of restarting.** After a drum's 2 frames, the Chords come back at the point of their own volume shape they would have reached had the drum not played, not from the attack.

| No. | Name | Against | What it is |
|---|---|---|---|
| 10e | kept-ways-chord-carries-on | 10c | As 10c, but the Chords carry on after each drum instead of restarting |
| 10f | kept-ways-chord-carries-on-echo | 10e | As 10e, with the Echo in faded tails first (below loudness 5, as 11), then in gaps. Every Echo note placed or left out is listed |

## 11. Batch 07: settings by ear (D0k, 25 November 2026)

The values the app chose for movement, hit strength and Fill for me are guesses [A]. D0k judges them by ear here and they are adjusted before the app is finished. Every piece is the tune of section 2, one chip (128K), with the new Flute and Bass guitar and piece 12's drums unless it says otherwise; each changes one thing from the piece it is judged against.

| No. | Name | Against | What changes |
|---|---|---|---|
| 20a | vibrato-narrow | 20b | Vibrato on every Tune note: 12 cents at 5.5 a second, from frame 4 |
| 20b | vibrato-medium | 01b | Vibrato as the app has it now: 25 cents at 5.5 a second, from frame 4 |
| 20c | vibrato-wide | 20b | 40 cents at 5.5 a second, from frame 4 |
| 20d | vibrato-late | 20b | 25 cents at 5 a second, from frame 14 (the Flute's own) |
| 21a | slide-in-now | 01b | Slide in on every Tune note as the app has it now: from 100 cents below over 6 frames |
| 21b | slide-in-quick | 21a | From 100 cents below over 3 frames |
| 21c | slide-in-wide | 21a | From 200 cents below over 6 frames |
| 22a | hits-now | 12 | Rock 2 with strong 15, normal 13, soft 10, as the app has it now |
| 22b | hits-wider | 22a | Strong 15, normal 12, soft 8 |
| 22c | hits-closer | 22a | Strong 15, normal 14, soft 12 |
| 23a | fill-now | 10c | The Bass and Chords written by Fill for me from the chords of section 2: bass roots F2 to E3, chord roots G3 to F♯4 |
| 23b | fill-bass-lower | 23a | Bass roots an octave lower (F1 to E2) |
| 23c | fill-chords-higher | 23a | Chord roots an octave higher (G4 to F♯5) |
| 24a | buzz-bass-plain | 01b | The Bass as the Saw buzz bass (chip classics) |
| 24b | buzz-bass-wobble | 24a | The Bass as the Wobble buzz bass: buzz period vibrato 30 cents at 4 a second |

## 12. Batch 07 marks and the values set from them (D0k, 25 November 2026)

| Pieces | Marks | Value set |
|---|---|---|
| 20a to 20d, vibrato | Narrow (12 cents) too quiet; medium (25) all 5 but "very quiet"; wide (40) preferred less on the AY (4s), the same on the YM; starting late no different | **30 cents at 5.5 a second, from frame 4** [C: between the 25 D0k kept and the 40 he heard as slightly too much on the AY] |
| 21a to 21c, slide in | Slide preferred to none (YM, 4); quicker (3 frames) preferred less; from further below (200 cents) preferred on both chips | **From 200 cents below over 6 frames** |
| 22a to 22c, hit strengths | All 5; the wider and closer gaps made no difference on either chip; piece 12's even hits preferred to Rock 2's (which also differs in its pattern) | **Kept: strong 15, normal 13, soft 10** |
| 23a to 23c, Fill for me | Fill for me preferred to the hand-made 10c (balance 4); the bass an octave lower preferred on both chips (balance 5); the chords an octave higher made no difference | **Bass roots F1 to E2**; chord roots kept at G3 to F♯4 |
| 24a, 24b, buzz basses | Plain Saw buzz bass Keep (4s), the bass guitar still preferred; the Wobble buzz bass Drop on both chips ("scooping", "more a fat sound than bass") | **Wobble buzz bass withdrawn** |
