# More style starters

D0k's decision (26 November 2026): twelve more style starters in release 1 (`simple-mode.md` section 5): Sci-fi, Trance, Drum and bass, Italo disco, Baroque, Spooky, Fanfare, Funk, Blues, Reggae and ska, Metal, Lo-fi beats. Jazz and swing and ambient were dropped. Requirement SND-024.

{app}'s own original designs (CC0 1.0, no conditions). Styles, grooves and chord progressions are building blocks anyone may use; nothing here is taken from a particular recording. **Status: version 1, designed on paper, 26 November 2026.** Every sound value is a starting point [A] to be tuned by ear before release (`real-instruments.md` section 7). Tables read as `real-instruments.md` section 3; beats as `beats.md` section 1; chord sets as `chord-sets.md` section 1.

Figures: tempo ranges are [P] from published genre guides (sources at the end), each starter's single default tempo is [A] chosen inside that range; sound values are [A].

## 1. The starters

Each starter loads its sounds, kit, beat, chord set, Fill for me patterns, tempo and key together, with four empty named blocks (`simple-mode.md` section 5).

| Style | Sounds (Tune · Chords · Bass) | Kit | Beat | Chord set | Bass · Chords | Tempo range | Default | Key |
|---|---|---|---|---|---|---|---|---|
| Sci-fi | Beacon lead · Star pad · Space drone | Sci-fi kit | Sci-fi pulse | Sci-fi | Steady roots · Held | 85 to 140 [A] | 90 [A] | A minor |
| Trance | Arp pluck · Gated pad · Pulse bass | Synthwave kit | Four on the floor | Trance | Offbeat · Pulse | 130 to 140 [P] | 136 [A] | A minor |
| Drum and bass | Arp pluck · Cold pad · Buzz chorus | Chip kit | Drum and bass 1 | Drum and bass | Rolling · Held | 160 to 180 [P] | 172 [A] | F minor |
| Italo disco | Sunset bell · Arp pluck · Octave bass | Synthwave kit | Disco 2 | Italo | Octave pulse · Pulse | 110 to 125 [A] | 118 [A] | A minor |
| Baroque | Harpsichord · Pizzicato strings · Cello | none | none | Baroque | Walking · Held | 60 to 110 [A] | 96 [A] | D major |
| Spooky | Ghost wail · Church organ · Space drone | Chip kit | Spooky walk | Spooky | Root and fifth · Held | 60 to 100 [A] | 76 [A] | D minor |
| Fanfare | Trumpet · String section · Upright bass | Orchestra percussion | March | Fanfare | Root and fifth · Stabs | 100 to 125 [A] | 116 [A] | B♭ major |
| Funk | Clean guitar · Electric piano · Slap bass | Rock kit | Funk 1 | Funk | Funky · Stabs | 95 to 115 [P] | 104 [A] | E minor |
| Blues | Harmonica · Honky-tonk piano · Upright bass | Rock kit | Shuffle | 12-bar blues | Boogie · Held | 60 to 110 [P] | 92 [A] | A major |
| Reggae and ska | Rock organ · Clean guitar · Bass guitar (fingered) | Rock kit | One drop (reggae), Ska (ska) | Reggae | Root and fifth · Stabs (offbeats) | 60 to 90 reggae [P]; 130 to 160 ska [A] | 80 [A] | G major |
| Metal | Lead guitar · Power chord · Bass guitar (picked) | Rock kit | Metal 1 | Metal | Eighth pulse · Stabs | 100 to 160 [P] | 150 [A] | E minor |
| Lo-fi beats | Lo-fi keys · Vibraphone · Upright bass | Lo-fi kit | Lo-fi swing | Lo-fi | Root and fifth · Held | 70 to 90 [P] | 80 [A] | C major |

- **Reggae and ska** is one starter with two beats: the tempo control's default is reggae; picking the Ska beat sets 150 bpm [A].
- **Blues** chord set is 12 bars, not 4 (section 4); the four named blocks are the first, second and third four bars of the form, then an empty Outro.
- **One buzz a song:** in every starter only the Bass (or Space drone) uses the buzz; Tune and Chords are tone sounds, so nothing is swapped for a Lite stand-in. Trance lead stays in the library for songs with a tone-only bass.
- Sounds named here and not in section 2 come from the existing families: `real-instruments.md`, `chip-classics.md`, `synthwave-darkwave.md`. One buzz for the chip still applies: each buzz sound uses its Lite stand-in when two would clash.

## 2. New sounds (9 sounds, 6 drums)

### 2.1 Sci-fi family (new family in the library)

| Sound | Mix | Volume | Release | Pitch | Noise | Range | Notes |
|---|---|---|---|---|---|---|---|
| Space drone | B10 follows | buzz | cut | Buzz period drifts ±2 every 30 frames | — | C1–C3 | A low, slowly moving bed. Lite: T, `8\|8`, vibrato 10 cents 0.5 Hz |
| Star pad | T, chord pattern 0, 7, 14 at 3 frames | `13579BD\|D` | fade 10 | Vibrato 6 cents, 2 Hz | — | C3–C6 | Open fifths and a ninth: distant, unresolved |
| Sweep | T | `9ABBBBBA\|A` | fade 6 | Glides up an octave over the note's first 25 frames | — | C2–C5 | Rising whoosh for intros and changes |
| Alarm | T | `DDDD\|D` | cut | Alternates the note and a tritone above every 8 frames | — | C4–C6 | Red-alert two-tone |
| Beacon lead | T | `FDB\|A` | fade 3 | Slide in from +1 semitone over 3 frames; vibrato 25 cents, 6 Hz, from frame 12 | — | C4–C6 | Thin, eerie, singing |
| Transmission | T + N | `C8C8C8\|8` | cut | — | 1 | C4–C7 | Tone ANDed with fine hiss, gated: a radio blip |

**Sci-fi kit**

| Drum | Mix | Volume | Pitch | Noise | Notes |
|---|---|---|---|---|---|
| Pulse kick | T, N on frame 0 | `FFDB97` | Falls from 200 Hz to 50 Hz over 5 frames | 10 on frame 0 | |
| Laser snare | T on frames 0–2, N throughout | `FEC9753` | Tone falls 2 octaves over 3 frames | 5 | The "pew" inside the snare |
| Blip hat | T | `A5` | Fixed near 4 kHz | — | Tone-only hat: frees the hiss for the snare |
| Airlock | N | `3579BCDDCB97531` | — | 20 falling to 4 | Hiss swell for changes |

### 2.2 Other new sounds

| Sound | Family | Mix | Volume | Release | Pitch | Noise | Range | Notes |
|---|---|---|---|---|---|---|---|---|
| Trance lead | Synthwave | T + B8 follows, tone 1 period sharp | buzz | cut | Vibrato 15 cents, 5 Hz, from frame 24 | — | C3–C6 | Bright, beating "wide" lead. Lite: T, `FEE\|E`, chord pattern 0, 12 at 1 frame for frames 0–3 |
| Ghost wail | Chip classics | T | `3579BCC\|C` | fade 8 | Slide in from −2 semitones over 10 frames; vibrato 40 cents, 4 Hz | — | C4–C6 | Theremin-like |
| Lo-fi keys | Keys & mallets | T, chord pattern 0, 12 at 2 frames for frames 0–3 | `EB98877\|6` | fade 6 | Pitch wobble ±8 cents, 0.7 Hz (worn tape) | — | C3–C6 | Electric piano with a warble |

**Lo-fi kit**

| Drum | Mix | Volume | Pitch | Noise | Notes |
|---|---|---|---|---|---|
| Soft kick | T | `CB975` | Falls from 120 Hz to 50 Hz over 4 frames | — | Round, no click |
| Dusty snare | N | `B97654321` | — | 9 | Soft, long, hiss only |

Kits counted: Sci-fi kit (4 drums) and Lo-fi kit (2 drums; the rest of its roles fall back to the Rock kit's by `beats.md` section 1's nearest-role rule) [C: 6 drums].

## 3. New beats (add to `beats.md`)

| Beat | Lines |
|---|---|
| Sci-fi pulse | K `X.......X.......` · S `....X.......X...` · H `xxxxxxxxxxxxxxxx` (blip hat) |
| Drum and bass 1 | K `X.........X.....` · S `....X.......X...` · H `x.x.x.x.x.x.x.x.` |
| Drum and bass 2 (2 bars) | K `X.........X.....` / `X.x.......X.....` · S `....X..o.o..X...` / `....X.......X.oo` · H `x.x.x.x.x.x.x.x.` / `x.x.x.x.x.x.x.x.` |
| Spooky walk | K `X.......x.......` · L `....x.......x...` · O `..............o.` |
| Funk 1 | K `X..x..x...x..x..` · S `....X..o.o..X..o` · H `xxxxxxxxxxxxxxxx` |
| Shuffle (12 steps a bar, triplet feel) | K `X.....X.....` · S `...X.....X..` · H `x.xx.xx.xx.x` |
| Ska | K `X.......X.......` · S `....X.......X...` · H `..x...x...x...x.` |
| Metal 1 | K `XxXxXxXxXxXxXxXx` · S `....X.......X...` · C `X...............` |
| Lo-fi swing (12 steps a bar, triplet feel) | K `X.....x.X...` · S `...X.....X..` · H `x.ox.ox.ox.o` |

That brings the library to 34 beats [C: 25 + 9].

**Which starter uses which beat:** as section 1's table.

## 4. New chord sets (add to `chord-sets.md`)

| Set | Key type | Chords | Example | Feel words |
|---|---|---|---|---|
| Sci-fi | minor | i · bII · i · bVII | Am · B♭ · Am · G | home · strange · home · tension |
| Trance | minor | i · bVII · bVI · bVII | Am · G · F · G | home · bright · lift · bright |
| Drum and bass | minor | i · i · bVI · bVII | Fm · Fm · D♭ · E♭ | home · home · lift · tension |
| Italo | minor | i · iv · bVII · bIII | Am · Dm · G · C | home · sad · bright · bright |
| Baroque | major | I · V · vi · iii | D · A · Bm · F♯m | home · tension · sad · sad |
| Spooky | minor | i · bVI · iv · V | Dm · B♭ · Gm · A | home · lift · sad · pull |
| Fanfare | major | I · IV · V · I | B♭ · E♭ · F · B♭ | home · lift · tension · home |
| Funk | minor | i · IV · i · IV | Em · A · Em · A | home · bright · home · bright |
| 12-bar blues (12 bars) | major | I · I · I · I · IV · IV · I · I · V · IV · I · V | A · A · A · A · D · D · A · A · E · D · A · E | home · · · · lift · · home · · tension · lift · home · pull |
| Reggae | major | I · IV · V · IV | G · C · D · C | home · lift · tension · lift |
| Metal | minor | i · bVI · bVII · i | Em · C · D · Em | home · lift · tension · home |
| Lo-fi | major | ii · V · I · vi | Dm · G · C · Am | sad · tension · home · sad |

- **Chords outside the key's scale** (Sci-fi's bII, Funk's IV in minor, Spooky's V) are offered exactly as Boss fight's V already is: the chord's notes are allowed by scale lock while that chord is under them.
- **12-bar blues** is the only set longer than four bars; the chord row shows it over the first 12 bars. Feel words show only where the chord changes.

## 5. New Fill for me bass patterns (add to `chord-sets.md` section 2)

| Pattern | Steps | Suits |
|---|---|---|
| Offbeat | `..R...R...R...R.` | Trance |
| Rolling | `R..R..R.R..R..R.` | Drum and bass |
| Funky | `R..R.8..R.R.8...` | Funk |
| Boogie (12 steps, triplet feel) | `R..3..5..6..` | Blues, a bar of it under each chord |

## 6. Sources for the published tempo ranges [P, read 26 November 2026]
- Trance 130 to 140, drum and bass 160 to 180, lo-fi 70 to 90: Mubert's genre BPM guide; Orphiq's BPM chart; BeatKitchen's genre landscape.
- Reggae 60 to 90, metal 100 to 160: Musical U's tempo tables.
- Funk about 100: Digital DJ Pool's 2026 BPM guide (after Native Instruments); funk 120 to 125 in Musical U's table, so the starter's range 95 to 115 [A] leans to the first.
- Blues 60 to 90 (Envato Tuts+), 55 to 160 with a 100 centre (Audiotool's lexicon); the starter's 60 to 110 [A] covers both centres.
- Italo disco, baroque, spooky, fanfare, ska and sci-fi ranges: not found in these guides; [A], to be set by ear.
