# The scene's features in our own sounds and songs (SND-028)

Version 0.2 · 9 December 2026 (keep the slide) · spec writer session · requirement SND-028.

Built from our own pt3-spec.md (sections 3, 6 and 7) and our format audit of the scene's songs (8 December 2026). Prose and tables only; no code. Names are our own.

## 1. What this is for

D0k (8 December 2026): "the scene features MUST be available to us in our own system, we must find a way to make them work", in "all of our song modes, edit modes, and any other method of use". A sound or a part that uses one of these features plays it in the app **exactly as a PT3 player plays it**, so the app, WAV, XAY, .tap, .asm and PT3 all give the same frames, and the PT3 file carries it as the same feature, which other trackers show and edit.

Our own cents-based effects (vibrato, slide in cents, glide) stay. A sound chooses, per effect, **cents** (the same on every note) or **steps** (PT3's period steps: changes in character across the keyboard, as scene sounds do).

## 2. The features, as fields of a sound or a note

Each row names: where it lives (on the **sound**, so every note plays it; or on a **note**, as a per-note effect, like a tracker's effect column), its fields, and its exact behaviour (pt3-spec section given). Periods are tone periods of the chip; "step" means a whole number added to the period.

| Feature | Where | Fields | Behaviour (exact) | Share of scene PT3 songs [M] |
|---|---|---|---|---|
| Channel volume | note (and part default) | level 1-15 | the sound's levels are scaled by PT3's volume table for that level (pt3-spec 9); a part's level is this | 98.2% |
| Tone slide (period steps) | sound or note | delay (frames), step (signed whole periods) | every `delay` frames the step is added to a running slide amount, added to the period; never stops by itself; a new note without the effect cancels it (pt3-spec 6, 7 step 2; version 6 rules) | 81.3% down in period, 63.4% up |
| Portamento (period steps) | note | delay, step size | from the previous note's period towards this note's, by the step every `delay` frames, stopping on the note; the leftover slide carried over as version 6 does (pt3-spec 6) | 59.8% |
| Volume slide in a sound | sound, per frame of its volume line | up / down / none | a running offset moves one level up or down on each frame so marked, within -15 to +15, added to that frame's level, the sum held to 0-15 (pt3-spec 7 step 3) | 71.4% down, 33.0% up |
| Accumulating pitch | sound, per frame | the frame's tone offset (periods) and "accumulates" | the frame's offset plus the running total; when marked, the sum becomes the new total, so pitch walks on each loop of the sound (pt3-spec 7 step 1) | 50.0% |
| Accumulating noise or buzz offset | sound, per frame | 5-bit signed offset and "accumulates" | as pitch, on the noise period, or on the buzz (envelope) period when the frame has no noise (pt3-spec 7 step 5) | 39.3% |
| Buzz (envelope) offset in a sound | sound, per frame | signed offset | added to the song's buzz period for that frame | 22.3% |
| Base noise | note (song-wide) | noise period 0-31 | the song's base noise period from this note on; the sounds' noise offsets are added to it (pt3-spec 7 step 3) | 62.5% |
| Buzz slide | note (song-wide) | delay, step (signed periods) | every `delay` frames the step is added to the buzz period (pt3-spec 6, 7 step 3) | 46.4% |
| On/off | note | frames on, frames off | the note sounds and is silenced in turn (pt3-spec 7, after step 2); cancels a tone slide | 15.2% |
| Ornament and sample position | note | step or line to start from | the sound (or its chord pattern) starts at that frame | (in the audit's byte forms) |
| Keep the slide | note (cells only) | on or off | the note starts without clearing the slide amount built up so far, as SQ-Tracker's player does when a note is changed without its sample; set by SQT import only (version 0.2, 9 December 2026) | (SQT) |

**Steps against cents.** A sound may carry the existing cents fields or the step fields for the same job, not both at once; the sound editor's choice is "Same on every note (cents)" or "Like a tracker (steps)". A sound imported from a PT3, STC, SQT or STP file comes in with steps.

**One effect at a time on a note**, as in every tracker (one effect column a channel): where a note asks for two, the editor says so and keeps the later one.

## 3. Playing them

The planner plays each feature frame by frame as pt3-spec section 7 says, on top of the part's note and sound, for every machine (its own clock and note table). Song-wide features (base noise, buzz slide) belong to the song, not a part, and the planner keeps one value per frame as PT3 does. The one-buzz and one-hiss rules apply as now. Every export follows by playing the planner's frames; PT3 writes each feature as its own effect or sample bit (the PT3 fitter's feature writers), so the file shows them.

## 4. Every way of working (test matrix)

Each cell must pass a test: **E** shows, plays and edits it; **S** shows and plays it, edits it elsewhere with a link there ("Edit in the Sound stage"); **P** plays it and says it is there. No cell may drop a feature silently.

| Way of working | Sound features (slide, volume slide, accumulation, offsets) | Note features (channel volume, portamento, on/off, base noise, buzz slide, positions) |
|---|---|---|
| Simple: Sounds stage (library, cards, Shape it) | E | - |
| Simple: Write (tune, chords, bass, drums) and the roll | S | E (a note's effect in the note menu) |
| Simple: Fill for me, starters, lessons, example songs | P | P (and a starter or lesson may use them) |
| Pro: tracker (effect column, Classic, Standard) | S | E |
| Pro: piano roll and Timeline roll | S | E (note menu; a mark on the note) |
| Pro: notation | P (a footnote symbol) | S (articulation marks where one exists, else the mark and a link) |
| Pro: tab | P | S |
| Pro: Split | as each pane | as each pane |
| Sound stage: Draw, Lanes, Advanced | E (lanes for volume slide and accumulation; the steps choice) | - |
| My sounds, Copy a sound, Draw a wave | E (kept with the sound; Copy a sound may pick steps when the copied sound behaves so) | - |
| Arpeggio Builder | E (ornament position) | - |
| Import: PT3, STC, SQT, STP, VTX/PSG/YM and others | kept as features where the format has them, never baked into frames | as features |
| Export: PT3 | as the same features | as the same features |
| Export: XAY, compact, stream, .tap, .asm, WAV, stems | the same frames | the same frames |
| Export: MIDI, MusicXML, tab text | P (pitch bends where a slide moves pitch; else a text mark) | P |
| Clash report and Pro warnings | names a feature lost to a clash | names a feature lost to a clash |

## 5. Decided (D0k, 9 December 2026)

1. **Words:** Simple "Same on every note" / "Like other trackers"; Pro "Cents" / "Steps (PT3)"; default the first (help text BU).
2. **Showcase starters:** Demo tune (portamento between the lead's notes and a volume slide on the lead), Game loop (on/off on the lead and a quick downward tone slide on a few notes), Drum and bass (a buzz slide on the bass). Notes and chords unchanged; a before and after page.
3. **A Pro lesson "Tracker effects"**, after the screens are approved.
4. **Boards** for the Sound stage's choice and lanes and Simple's note-menu effect row: drawn by the design side, for D0k's approval before those screens are built.
