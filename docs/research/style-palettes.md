# Style palettes: what each style needs, and what our sounds give it

D0k's request (8 December 2026): research every style {app} offers to the same depth as synthwave and darkwave (common features, instruments, likely sound types), apply it to the sounds already in the app, say where we need more or better instruments, how the starter music can carry each style's hallmarks, and prune the library of sounds that do the same job.

Sources: published genre guides, music-education texts and production guides, searched 8 December 2026 [P]; our own designs in `docs/design/presets/` (real-instruments, chip-classics, synthwave-darkwave, more-styles, beats); the shipped starters in `src/presets/starter-tunes.js` and kits in `src/presets/part-sounds.js` [M: read 8 December 2026]. Figures are tagged [P] published, [M] measured, [C] computed, [A] assumed.

## 1. What the chip allows (applies to every style)

| Rule | What it means for a palette |
|---|---|
| Three tone channels, one shared hiss, one buzz | A style gets at most three voices at once plus drums that borrow a channel. Pick the three voices that carry the style; the rest are implied by rhythm. |
| One buzz a song; the Bass keeps it first | Where the Bass uses the buzz, the Tune and Chords sounds must sound right as tone only (their Lite). A buzz lead only when the Bass is tone only. |
| Whole-note hiss (8 December 2026) | A melodic note that loses the hiss on any frame plays its whole length without it. Breathy or noisy melodic sounds therefore lose their hiss in any song with hats on every step. **Melodic sounds in starters should be tone only**; hiss belongs to the drums. |
| On the Chords part an arpeggio sound plays the chord's own notes; only its speed is used | The chip library's "Minor pad", "Major pad", "Steady fifth pad" etc. sound the same chord on the Chords part, differing only in speed and level shape. Their names mislead in Simple. |
| No harsh hiss in our own songs (D0k, 8 December 2026) | No starter, example, lesson or demo uses a sound or drum whose hiss swells up (level rising). Loud is good: no level cap (D0k, 21:18). |
| A song holds its own copy of every sound it uses | Taking a sound out of the library never changes a saved song. Pruning is safe. |

## 2. Headline findings

1. **Every one of the 21 starters uses only the chip library's generic sounds** (lead, pad, bass). None uses the 117 style designs we wrote for exactly these styles (harpsichord, trumpet, music box, church organ, slap bass, neon pad, octave bass, cold pad...). The Synthwave and Darkwave design (`synthwave-darkwave.md` 4) named Neon pad, Octave bass, Sunset bell, Cold pad, Post-punk bass and Cathedral organ for their starters; the shipped starters use none of them. This is the single biggest upgrade.
2. **Eight starters lead with a breathy or noisy sound** (Reggae, Rock band, Little orchestra, Spooky, Fanfare, Drum and bass, Lo-fi, Synthwave), and two more with a noise start (Sci-fi, Blues). Under the whole-note hiss rule these lose most of their hiss under the hats (Rock band 94%, Neon drive 82%, Sci-fi 87%, Spooky all of it on the 128K [M: whole-note hiss check, 8 December 2026]). They should lead with tone-only sounds.
3. **The 117 style designs have never been tuned by ear** (`real-instruments.md` 7). Before starters use them, each needs the same treatment the scene sounds had: measured level, no hiss in melodic sounds, buzz only where in tune, no clicks.
4. **Kit gaps:** the Darkwave kit has no hat and no crash; the Synthwave kit's gated snare is 6 frames (`CCCBBB`), not the designed 11 frames near full then cut; the Orchestra kit's timpani is one fixed pitch, not tuned to the key.
5. **The library has many sounds that do the same job** (section 5).

## 3. The styles

Each style: its hallmarks and usual instruments [P], how the chip can do them, what the starter uses now [M], and the upgrade. Sound ids are those in `sound-library.js` (style designs) and `chip-library.js` (scene sounds). "Now" lists Tune / Chords / Bass sounds and kit.

### 3.1 Four-chord pop
- **Hallmarks** [P]: I–V–vi–IV loop, verse/chorus, steady backbeat on 2 and 4, 90–130 bpm, a singable stepwise melody with a repeated hook.
- **Instruments** [P]: piano or guitar chords, bass guitar on roots, drum kit, a bright lead (the voice).
- **Now**: Steady lead / Minor pad (arp) / Soft bass; Rock kit, 120 bpm.
- **Upgrade**: Tune `softLead` or `squareLead` (tone only, light vibrato late in the note); Chords `piano` or `electricPiano` in a pulse rhythm; Bass `bassFingered`. Keep Rock kit. The hook repeats twice in each section.

### 3.2 Game loop (chiptune)
- **Hallmarks** [P]: square and pulse leads, fast arpeggios standing in for chords, short loops, noise percussion, catchy repeated motifs.
- **Now**: Steady lead / Steady fifth pad / Leaping bass; Chip kit, 150 bpm. Already close.
- **Upgrade**: Tune `squareLead` with a short pitch blip at the start; Chords `majorArpeggio` at 1 frame a step (the classic 50 Hz chord flicker); Bass `staccatoPluck` or Leaping bass. No change of kit.

### 3.3 Demo tune (AY scene)
- **Hallmarks** [P]: buzz bass, fast arpeggio chords, a lead with vibrato and slides, drums made of noise bursts, the whole chip used every frame.
- **Now**: Slow fading lead / Low minor pad / Saw bass; Chip kit, 125 bpm.
- **Upgrade**: Tune `vibratoLead` or `slideLead` (the scene's hallmark is the late vibrato and portamento); Chords stay an arpeggio pad; Bass the buzz (`sawBuzzBass` or Saw bass). Fine as it is otherwise.

### 3.4 Rock band
- **Hallmarks** [P]: distorted guitar riffs and power chords, bass locked to the kick, backbeat, crash on section starts, 110–140 bpm [A].
- **Instruments** [P]: lead and rhythm electric guitars, bass guitar, drum kit, sometimes organ.
- **Now**: Noisy lead / Very long pad / Falling saw bass; Rock kit. The Noisy lead lost 94% of its hiss under the rule [M].
- **Upgrade**: Tune `leadGuitar` (tone, bend in with a slide, late vibrato); Chords `powerChord` (root and fifth) in eighths, or `overdrivenGuitar`; Bass `bassPicked` in eighths (the buzz goes to whichever of bass or chords carries the riff, not both).

### 3.5 Little orchestra
- **Hallmarks** [P]: four families (strings, woodwind, brass, percussion); strings carry harmony, woodwinds colour and solo, brass for weight, timpani and cymbal for accents; pizzicato as a light percussive texture.
- **Now**: Swelling lead (hiss) / Slow steady pad / Slow fading bass; Orchestra kit, 93.8 bpm.
- **Upgrade**: Tune `flute`, `oboe` or `violin`; Chords `stringSection` held, or `pizzicatoStrings` in light quarters; Bass `cello` or `pizzicatoStrings`. Percussion sparse: timpani on the tonic at phrase ends, cymbal at the last bar.

### 3.6 Folk tune (Irish jig and reel)
- **Hallmarks** [P]: reels in simple time, jigs in lilting 6/8; relentless quavers; small melodic steps; fast and bouncy; binary form with repeated halves; ornaments added by the player; tonic–dominant alternation; major or modal.
- **Instruments** [P]: fiddle, flute, tin whistle, accordion, bodhrán, uilleann pipes, harp; guitar and bodhrán only joined later.
- **Now**: Falling steady lead / Quick fading pad / Steady bass; Hand percussion (Bodhrán), 6/8.
- **Upgrade**: Tune `fiddle` or `tinWhistle` with grace-note cuts (a one-frame note above at the start of some notes: a "Cut" pitch step); Chords `accordion` on the beats, or a **drone** (root and fifth held, like pipes' drones); Bass `steelGuitar` or root–fifth. AABB form: each half played twice.

### 3.7 Lullaby
- **Hallmarks** [P]: triple time or 6/8 for a rocking motion; slow (about 40–80 bpm); soft; simple I–IV–V harmony; narrow stepwise melody; repetitive.
- **Instruments** [P]: music box, celesta, glockenspiel, harp, soft piano, nylon guitar, warm pads or strings.
- **Now**: Clipped falling lead / Slow fading pad / Slow fading bass; Orchestra kit, 3/4, 75 bpm.
- **Upgrade**: Tune `musicBox` or `celesta`; Chords `harp` as a broken chord (one note per beat); Bass soft root on beat 1 (`softOrgan` low, or `uprightBass` quiet). **No drums**, or a soft triangle on beat 1 only.

### 3.8 Synthwave (with our earlier research)
- **Hallmarks** [P]: wide chorused pads; pulsing octave or arpeggiated bass; gated reverb snare that stops dead; punchy electronic kick on every beat; crisp sixteenth hats; bright saw leads with glide; minor keys; 80s film nostalgia; **a held drone or pad under everything, ducked on each kick** (D0k, 8 December 2026; production guides); 100–118 bpm (design), up to darksynth's faster tempos.
- **Now (Synthwave starter)**: Swelling lead (hiss) / Slow major pad / Saw bass; Synthwave kit, 107 bpm. None of the designed sounds.
- **Upgrade (as designed in `synthwave-darkwave.md` 4)**: Tune `sunsetBell` or `outrunLead`'s tone version; Chords `neonPad` held under the whole section (the drone), pumping on each kick; Bass `octaveBass` (buzz). Kit: gated snare made 11 frames near full then cut.

### 3.9 Darkwave (with our earlier research)
- **Hallmarks** [P]: from post-punk and new wave; minor keys; slower tempos and lower pitches than new wave; cold, icy synths; rigid drum machines; sequencer-driven or chorused post-punk bass that often carries the melody; cavernous reverb; deep drones and cathedral-like keys; detached mood.
- **Now**: Slow fading lead / Clipped slow pad / Long bass; Darkwave kit, 125 bpm.
- **Upgrade (as designed)**: Tune `cathedralOrgan` or `darkLead`; Chords `coldPad` held, with `drone` below it in sections where the bass rests; Bass `postPunkBass` (the bass may carry the tune in the intro). Kit: add a hat and a crash (the kit has only kick, snare, ride, metallic hit).

### 3.10 Sci-fi
- **Hallmarks** [P]: the theremin's warble (aliens, robots, space); bleeps, bloops, hums and whistles; analogue synth pulse basses, evolving pads and arpeggios; often orchestral weight alongside.
- **Now**: Rising lead / Pulsing pad / Ringing buzz bass; Sci-fi kit, 93.8 bpm. Its lead lost 87% of its hiss [M].
- **Upgrade**: Tune `ghostWail` (theremin: slow slide in, wide slow vibrato) or `beacon`; Chords `starPad` or `slowArpeggioPad`; Bass `pulseBass`; `spaceDrone` as a bed in the intro; `transmission` and `alarm` as one-off effects at section changes.

### 3.11 Trance
- **Hallmarks** [P]: four-on-the-floor, around 128–140 bpm; offbeat bass; supersaw leads and plucked arpeggios; long builds with risers into breakdowns and drops.
- **Now**: Falling fading lead / Steady pad / Very long bass; Synthwave kit, 125 bpm, offbeat bass.
- **Upgrade**: Tune `tranceLead`; Chords `arpPluck` in sixteenths in the drop, `neonPad` held in the breakdown; Bass offbeat (as now); `sweep` riser on the last bar before a drop.

### 3.12 Drum and bass
- **Hallmarks** [P]: 160–180 bpm; chopped breakbeats; heavy sub or "reese" bass (detuned, moving); sparse pads or stabs.
- **Now**: Clipped breathy lead / Wobbly major pad / Saw bass; Chip kit, 187.6 bpm.
- **Upgrade**: Bass `buzzChorus` (the reese: buzz and tone a few cents apart, slowly beating); Chords `chordStab` sparse, or `coldPad` held; Tune `softLead` or none (DnB often has little lead); tempo 172–176 [A]. Drums: two-step break (kick 1 and the "and" of 3, snare 2 and 4) with ghost snares.

### 3.13 Italo disco
- **Hallmarks** [P]: octave-jumping bass in eighths, bright synth leads and vocoder-like hooks, claps on 2 and 4, open hats on the offbeat, arpeggios, 110–130 bpm [A].
- **Now**: Full long lead / Breathy pad / Ringing round bass; Synthwave kit, octaves bass. Close.
- **Upgrade**: Bass `octaveBuzzBass`; Tune `squareLead` or `outrunLead` tone; Chords `chordStab` on offbeats, or `majorArpeggio`. Kit: clap with the snare, open hat on every offbeat.

### 3.14 Baroque
- **Hallmarks** [P]: basso continuo (a bass line plus a chord instrument, usually harpsichord and cello); counterpoint; continuous rhythm and one mood per piece; terraced dynamics (sudden loud and soft, no swells); ornaments such as trills and turns; major and minor keys.
- **Instruments** [P]: harpsichord, cello, violin family, oboe, flute, bassoon, organ.
- **Now**: Long lead / Very long pad / Long bass; Orchestra kit, 93.8 bpm, walking bass.
- **Upgrade**: Chords `harpsichord` broken into running quavers; Bass `cello` or `bassoon` walking in quavers; Tune `violin` or `oboe` with trills (a fast alternation with the note above: a "Trill" sound tone only, not the scene's breathy Trill lead). **No drums.** Terraced dynamics: each section a fixed level, changing only at section starts.

### 3.15 Spooky
- **Hallmarks** [P]: minor keys; dissonance that does not resolve; the tritone; repeated short motifs; tremolo (rapid repeated notes); high shrieking strings; pipe organ (gothic) and music box (childhood) in particular; theremin; bells.
- **Now**: Noisy lead / Bending pad / Round bass; Chip kit, Dm, 75 bpm. The lead lost all its hiss on the 128K [M].
- **Upgrade**: Tune `musicBox` (innocent against dark) or `ghostWail` (theremin); Chords `churchOrgan` or `tremoloOrgan` (tremolo); Bass a slow chromatic line on `cello`; `tubularBell` on the first beat of a section. Melody built on the tritone and semitone steps. Drums very sparse (a low tom heartbeat).

### 3.16 Fanfare
- **Hallmarks** [P]: short, bright brass flourish; melody on the major triad and the harmonic series; mostly leaps; heroic dotted rhythms and triplets; repeated notes; often with percussion (timpani, snare rolls, cymbals).
- **Instruments** [P]: trumpets, horns, trombones, tuba, timpani, snare, cymbals.
- **Now**: Quick fading lead (hiss) / Steady pad / Fading bass; Orchestra kit, Bb, 107 bpm.
- **Upgrade**: Tune `trumpet`; Chords `frenchHorn` held, or `trombone` stabs; Bass `tuba`; drums: snare roll into each phrase (the roll feature), timpani on tonic and dominant, cymbal clash on the last chord. Melody on the triad with dotted rhythms and triplets.

### 3.17 Funk
- **Hallmarks** [P]: everything on "the one"; sixteenth-note grooves; syncopated, percussive bass (often slap); choppy muted guitar; horn stabs; tight 16th hats.
- **Now**: Clipped falling lead / Quick fading pad / Falling saw bass; Rock kit, funky bass.
- **Upgrade**: Bass `slapBass`; Chords `mutedGuitar` short on sixteenths (the "chicken scratch"), or a Clavinet (gap, section 4); Tune `trumpet` or `saxophone` stabs, short phrases with rests. Kit: hats on sixteenths, ghost snares.

### 3.18 Blues
- **Hallmarks** [P]: twelve-bar form (AAB), I–IV–V with dominant sevenths; shuffle feel (triplet long–short eighths); walking or boogie bass; blue notes (flattened 3rd, 5th, 7th, bent between minor and major); call and response with a turnaround at bar 12.
- **Instruments** [P]: guitar, harmonica, bass, drums, piano or organ.
- **Now**: Rising lead (hiss start) / Clipped slow pad / Saw bass; Rock kit, triplet steps, boogie bass. The form and feel are right.
- **Upgrade**: Tune `harmonica` or `leadGuitar` with slides into blue notes (a quarter-tone bend is beyond the note tables; a short slide from a semitone below does it); Chords `honkyTonk` or `rockOrgan` comping on the offbeat triplet; Bass as now. Use sevenths on the chords (the seventh chords feature).

### 3.19 Reggae and ska
- **Hallmarks** [P]: offbeat rhythm: staccato "skank" chords on guitar or piano on the offbeats; the organ "bubble"; reggae's one-drop beat (nothing on 1, kick and snare on 3); ska is faster, with a walking quarter-note bass, horns, and kick emphasis different; reggae's bass is thick, deep and leads the song, sparse and syncopated.
- **Instruments** [P]: drums, bass guitar, clean electric guitar, piano, Hammond organ, horn section.
- **Now**: Quick fading lead (hiss) / Bending pad / Round bass; Rock kit, 83 bpm, stab chords.
- **Upgrade**: Chords `mutedGuitar` or `chordStab` on every offbeat (the skank); Bass `uprightBass` or `softBuzzBass`, low and round, sparse; Tune `rockOrgan` or `trumpet` (horn line); beat: one-drop (kick and rim on 3, hats on eighths). A ska version: walking bass, faster (about 140–160 [A]).

### 3.20 Metal
- **Hallmarks** [P]: loud distorted guitars; palm-muted chugging power chords in eighths or sixteenths; emphatic rhythms; dense bass-and-drum sound; double-kick drumming; minor and Phrygian riffs, the tritone; fast guitar solos.
- **Now**: Saw breathy lead (buzz) / Steady fifth pad / Soft bass; Darkwave kit, 150 bpm. The buzz is on the lead, so the riff is tone only.
- **Upgrade**: the **buzz goes on the riff**: Bass a palm-muted chug (gap, section 4) doubling the guitar riff; Chords `powerChord` stabs; Tune `leadGuitar` (tone) for the solo only. Kit: the Rock kit with double-kick runs (sixteenth kicks), crash on accents. The darkwave kit is the wrong kit for metal.

### 3.21 Lo-fi beats
- **Hallmarks** [P]: 70–90 bpm; swung, slightly late "dusty" drums in the boom-bap mould; jazz chords (sevenths, ninths); Rhodes electric piano at the heart; soft melodic phrases; vinyl crackle and tape hiss under the mix; dark, low-passed tone.
- **Now**: Fading breathy lead / Slow fading pad / Soft bass; Lo-fi kit, 77 bpm, triplet steps.
- **Upgrade**: Chords `lofiKeys` or `electricPiano` with seventh chords; Tune `softLead` or `vibraphone`, sparse; Bass `uprightBass` quiet. A quiet vinyl crackle on the drum line (gap, section 4), within the hiss rule since it is a drum.

## 4. Instruments we still need (true gaps)

Most "missing" sounds are in the style designs already, untuned. These are not:

| Sound | For | On the chip [A] |
|---|---|---|
| Palm-muted chug | Metal, Rock | Saw buzz on the bass note, loud for 2–3 frames then cut; Lite: tone `FC8\|0` |
| Clavinet | Funk | Tone, bright, `FDA7\|0` fade 1, a one-frame +12 blip |
| Organ bubble | Reggae | Tone, `EB\|0`, very short, on offbeat eighths |
| Vinyl crackle (drum) | Lo-fi | Hiss only, level 2–4, one frame, at random steps |
| Tuned timpani (drum) | Fanfare, Orchestra, Baroque | The Timpani drum played at the key's tonic and dominant |
| Trill (tone) | Baroque, Folk | Tone, alternating note and note +2 every 2 frames, no hiss |
| Cut (grace note) | Folk | Tone, +2 on frame 0, then the note |

## 5. Pruning the library: one sound per job

Counts [M]: chip library 185 (lead 29, bass 24, pad 18, kick 28, snare 33, hat 26, effect 27); style designs 117. Many do the same job:

- **On the Chords part the eight arpeggio pads are one sound** with eight level shapes and speeds (section 1). Keep three (fast flicker, slow swell, pulsing) and rename them by what they do, not by "minor" or "major".
- **Snares 33, hats 26, kicks 28**: far more than a beginner can tell apart. Keep about 8 of each family, chosen by measure to be clearly different (short/long, bright/dark, tone/hiss/buzz).
- **Breathy and noisy melodic sounds** (`leadToneHiss1` to `10`, `bassToneHiss*`, `leadArp1`, `leadArp9`, `leadArp10`): their hiss is lost in any song with a beat (section 1). Keep two for sparse songs, marked so; take the rest out.
- **Across the two libraries**, the same job twice: `sawLead` and Saw lead; `roundBuzzBass` and Round bass; `sawBuzzBass` and Saw bass; `octaveBass` and `octaveBuzzBass`; `drone` and `spaceDrone`; `churchOrgan` and `cathedralOrgan`; `violin` and `fiddle`; `tinWhistle`, `recorder` and `panPipes`; `celesta`, `musicBox`, `toyPiano` and `glockenspiel`; `bassFingered`, `bassPicked` and `uprightBass`; `piano` and `honkyTonk`; `nylonGuitar` and `steelGuitar`. On the chip several of these may render near the same: keep both only where they measure clearly different.

**Method** (for the pruning job): render every sound as a held 1 s note at C4 (drums at their own pitch) on the 128K; measure its level shape, pitch path, tone/hiss/buzz frames and brightness; group sounds whose measures fall within a set distance [A: to be fixed from the measures]; in each group keep the one the starters or style palettes name, else the cleanest (no hiss in a melodic sound, buzz in tune, no clicks); the rest leave the library (saved songs keep their copies). A listening page plays each group side by side with the keeper marked, for D0k to confirm before anything is removed.

## 6. Work that follows

1. **Tune the style designs**: every sound section 3 names, against the scene sounds, with the no-distortion rules (tone-only melodic sounds, buzz only in tune, no clicks, levels matched to the family). A listening page.
2. **Make the section 4 gaps**, same rules, same page.
3. **Prune the library** (section 5), page first, D0k confirms.
4. **Upgrade the starters** to section 3's palettes, one batch of styles a job, before and after on a page for D0k's marks; notes unchanged unless the section asks for a hallmark (drone, one-drop, skank, double kick).
