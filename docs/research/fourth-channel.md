# A fourth part on one AY or YM chip

Status: **research, 23 November 2026. Decided by D0k the same day:** the free ways (2.1 and 2.4) in release 1, always on in Simple view (VCH-007, roadmap M4.23); the Showcase ways (2.2) later, Pro view only (VCH-008, M8.1). Each way is judged by ear first (`docs/design/four-parts-listening.md`). D0k (23 November 2026): a fourth part on a single AY or YM chip is to be the essential feature of {app}. This file lists every known way to get one, what each costs, and where each can be used.

Figures are marked [M] measured, [P] published, [C] computed, [A] assumed.

## 1. What the chip has

One AY-3-8912 or YM2149 has three tone generators, one noise generator and one envelope generator. Each of the three outputs has one volume. So there are five sound sources but only three outputs, and the noise and the envelope are shared by every channel that uses them [P: General Instrument data manual]. When tone and noise are both switched on in one channel, the two are combined with AND, not added [P: CPC wiki, PSG]. The envelope's repeating shapes (8, 10, 12, 14) can run fast enough to be a pitched note, so the envelope is a sixth possible voice in practice [P: Wikipedia, AY-3-8910; Battle of the Bits AY tutorial].

Every 128K, +2, +2A, +3 and Pentagon also keeps the 1-bit beeper, a sound source outside the AY [P: zx-kit audio notes; Habr article on Spectrum sound]. The Spectrum 128K has no programmable timer: the only regular interrupt is once a frame, 50.02 times a second [P: World of Spectrum 128K reference].

## 2. The ways, grouped by what they cost

### 2.1 Free: no extra processor time, every export, every player

These change only where notes go. The result is ordinary three-channel music, so it plays from the .tap, the .asm, the binary and PT3 alike, and the players need no change [C: from the player specs, which play three channels of notes and one envelope].

| Way | How it works | Good for | Cost to the music |
|---|---|---|---|
| **Taking turns** | Drum hits interrupt another part's channel; that part plays its note again after each hit | Drums with Chords or Bass | The interrupted note restarts after each hit. Used by other MIDI-to-PT3 converters [P: spectrumizer] |
| **Hiss on top** | A hiss-only drum (hi-hat, snare body, cymbal) is mixed into a channel that keeps playing its tone | Hi-hats and snares over a bass or pad | During the hit the tone is ANDed with the hiss and shares its volume, so the tone is roughened for a moment |
| **Buzz voice** | The envelope plays a bass note while the same channel's tone plays another note | A buzz bass under a tune or chord note | Clean only where the two notes are related (octave, fifth); other pairs sound rough [A: to be judged by ear] |
| **Gap filling** | A part plays in the quiet moments of another part's channel | Echoes, answers, short fills | Notes that find no gap are dropped and listed (`07` step 6) |
| **Chord folding** | A chord part becomes a chord pattern on one channel | Pads, guitar chords | Sounds as a fast arpeggio, the classic Spectrum chord |
| **Fast sharing** | Two parts alternate on one channel every frame | Pads, quiet background parts | At 50 frames a second the alternation is heard as a rough trill |

Taking turns, gap filling and chord folding are already in `07`. Hiss on top is `07` step 4. Buzz voice is `07`'s "envelope + tone" option. Fast sharing is `07` step 7.

### 2.2 Showcase: needs most of the processor, .tap only

These need the processor while the music plays, so a game cannot use them. A .tap that only plays music can.

| Way | How it works | Good for | Cost |
|---|---|---|---|
| **Faster player rate** | The player runs 2, 3 or 4 times a frame from timed code, as there is no timer | Smooth fast sharing, smoother effects | Timed code in the player; the slowest frame multiplied by the rate |
| **Beeper part** | The 1-bit beeper plays a fourth part beside the three AY channels | Drums, a fourth line | The processor toggles the beeper continuously. A 4 ms drum click takes about 14,200 T-states, 20% of a frame [C: 3,546,900 T-states a second x 0.004] |
| **Digital part** | 4-bit samples written to one channel's volume many thousand times a second | Real drums, voice | About one write every 440 T-states at 8,000 samples a second [C: 3,546,900 / 8,000], so the processor does little else. The channel is taken; mixing two voices into it in software gives four parts in all (VCH-006) |
| **Envelope timbres** | The envelope or volume rewritten at audio rate ("sync buzzer", "SID voice") | New timbres | On the Atari ST these run from timers [P: ST-Sound library]; on the 128K they need timed code. New sounds, not a new part |

Digital parts on the AY are proven on the Spectrum: SampleTracker plays three digital channels and Alone Coder's Chip-Tracker four [P: chipmusic.org, Yerzmyey].

### 2.3 Extra hardware (not one chip)

TurboSound (two chips, six channels), Covox and Soundrive digital ports on Pentagon-type machines [P: zx-pk.ru, Soundrive entry on Spectrum Computing], and the ZX Spectrum Next's three chips (release 1.1). Out of scope for "one chip", listed for completeness.

### 2.4 The "resonant" acid sound (researched 23 November 2026)

An Atari ST effect that sounds like an overdriven acid synthesiser with a sweeping filter, though the chip has no filter [P: Alive issue 9, "YM303" article]. It is a timbre on one channel, not a fourth part.

- **How it works:** one channel with tone and envelope both on. The envelope plays the note as a buzz; the square tone starts 32 to 48 semitones above it and is lowered by a set number of semitones every frame. The two interact like ring modulation. Moving the whole sweep up or down acts as the "cutoff".
- **Cost:** written once a frame, no timer [P: same article, which says it should work on the Spectrum and Oric]. So it is free: every export, games included.
- **On the AY:** the same registers and the same once-a-frame writes. The AY's envelope has 16 steps against the YM's 32 [P: Wikipedia, AY-3-8910], so it should sound grittier [A: to be judged by ear]. Tuning differs with the chip clock, which the engine already handles.
- **The sweep:** a fixed slide bends the harmony over a long sweep; the ST fix is a logarithmic table and a divide each frame. In {app} the app works out every frame's value, so the Spectrum does no sums: the stream player plays it as written, and the compact player holds it or the song falls back to the stream player.
- **Limit:** it uses the one envelope, so nothing else can use the envelope while it sounds.

## 3. Proposal

1. **"Four parts" becomes a release 1 feature.** The allocator of `07` moves from M8.1 into release 1, using the six free ways of section 2.1. It works on a plain 128K, in games, and in every export. In Simple view the user sees four whole parts; in Pro view the lane view shows where each note went (VCH-005).
2. **Prove each way by ear before building it in.** The engine and WAV render exist, so a set of short listening pieces (one per way, the same tune each time) can be rendered and judged by D0k first. Any way that does not sound good enough is left out.
3. **Showcase ways (section 2.2) come after,** for the .tap only, starting with the beeper part, which adds a real fourth sound source without taking an AY channel. Decide after the listening pieces.

## 5. Managing the parts better (decided by D0k, 23 November 2026: release 1, VCH-010)

**The hard limit:** the chip has three outputs, each with one volume. Every extra part must either share an output in time (turns, gaps, sharing) or ride inside one output with another generator (tone with envelope, tone with hiss). So the gain comes from finding more shareable moments, not more outputs. `07` places notes one at a time in start order (greedy). Proposed instead:

| Idea | What it adds | Cost |
|---|---|---|
| **Plan the whole song at once** | The app searches for the arrangement with the least audible damage over the whole song, not note by note, so an early choice never blocks a better later one. The Spectrum does nothing extra | App time only |
| **Tail sharing** | A note's channel counts as free once its sound has died down below what can be heard under the other parts, not only when it is silent. Most plucked, struck and drum sounds are loud for a few frames and quiet after, so this frees far more room than gaps alone | The faded tail is cut short; judged by ear |
| **Attack-only sounds** | Drums and plucks are recognised by their first frames. The allocator may keep only those frames when room is tight | Shorter tail |
| **Shared chord notes** | A chord note already played by the tune or the bass (same note or an octave) is left out of the chord pattern, so a chord often needs only one or two notes | None heard: the note is still sounding |
| **Doubled notes merged** | Two parts on the same note or an octave apart are played once (`07` step 1) | None heard |
| **Hopping mid-note** | A long note can move to another channel part-way, to make room. The centre was expected to hide the move best, but by ear a hop to the centre was heard more (16a, jump 3) than a hop across from left to right (16b, jump 4). No clicks either way. A last resort, with no preferred direction | The move is audible (listening marks, 24 November 2026) |
| **Hiss and buzz frame by frame** | The one hiss and the one buzz are handed out frame by frame to the part that needs them most, not held for a whole note | None |
| **Soft parts** | Echoes and fills are marked as parts that may lose notes gracefully (a shorter echo, a missing repeat) before anything else gives way | Partial echoes |
| **Suggestions** | Where there is no room, the editor offers the smallest change that makes room: one step later, one step shorter, an octave that the buzz can carry, or the Lite version of a buzz sound | None until chosen |

The damage score that decides between choices comes from D0k's marks on the listening pieces, then from measured masking (a quiet note under a loud one in the same range counts as cheap to lose).

## 6. More free tricks from other platforms (23 November 2026)

| Trick | Where it comes from | Use in {app} |
|---|---|---|
| Envelope tuned to the note by a fixed ratio | Furnace's "auto-envelope", the envelope period set from the channel's note times a fraction [P: Furnace AY-3-8910 docs] | The buzz voice and buzz timbres stay in tune on every note |
| Echo inside one channel | A quieter repeat of a note in the same channel's own rests [P: MusicRadar, A-Z of chiptune] | Gap filling within a part's own channel, before using another |
| Tone and hiss blended for a drum's first frames | Vortex Tracker practice [P: Battle of the Bits tutorial] | Drums built to be attack-only |
| Envelope restart per note or per frame | Furnace's "phase reset" macro [P: Furnace AY8930 docs] | Frame-rate envelope sounds (2.4) |
| Echo and arpeggio chords as "the classic AY tricks" | Used by a MIDI-to-PT3 converter and Tim Follin's music [P: spectrumizer] | Already in the free ways |

Showcase only (processor-heavy), for later: three channels combined for samples of much finer resolution than 4 bits [P: MSX Assembly Page, PSG samples]; Atari ST effects on the Spectrum (DigiSid) [P: Spectrum Computing forum].

## 7. Sources

- General Instrument AY-3-8910/8912 data manual
- CPC wiki, PSG page (mixer behaviour)
- Wikipedia, General Instrument AY-3-8910 (envelope used as a bass voice)
- Battle of the Bits, AY tutorial for Vortex Tracker II (envelope shapes as a melodic channel)
- spectrumizer demos page (drums interrupting a chord channel)
- World of Spectrum, 128K reference (timing, no timer)
- zx-kit audio notes; Habr article on Spectrum sound (beeper kept on the 128K)
- chipmusic.org posts by Yerzmyey (SampleTracker, Chip-Tracker)
- ST-Sound library source (Atari timer effects)
- Alive issue 9, "YM303" (the resonant acid sound)
- Furnace documentation: AY-3-8910 and AY8930 (auto-envelope, phase reset)
- MusicRadar, A-Z of chiptune (one-channel echo)
- MSX Assembly Page, playing samples on the PSG
- zx-pk.ru Soundrive thread; Spectrum Computing Soundrive entry
