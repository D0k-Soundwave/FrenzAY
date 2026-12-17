# Demo song and example songs: the notes

> **Current rule (D0k, 17 December 2026; foundation.md overrides this file where they differ):** Every starter, lesson, example and beats-library song converts to the one format with every frame unchanged (foundation.md 1.6). See `docs/design/foundation.md`, which overrides this file where they disagree.

The demo song and the thirteen example songs D0k chose on 26 November 2026 (`demo-and-examples.md` sections 2 and 2.1), written as note data for the four Simple parts. {app}'s own arrangements, CC0 1.0. Classical and traditional melodies are written down by ear from the melody alone (`demo-and-examples.md` section 1); every other melody here is new. **Status: version 1, on paper, 26 November 2026; each song is heard and approved by D0k before release** (`demo-and-examples.md` section 3, step 3).

Figures: every tempo, key and length here is [A], chosen to suit the style starter's range (`presets/more-styles.md` section 1, `simple-mode.md` section 5); song lengths are [C] from bars, steps and tempo.

## 1. How to read them

- **Head:** style starter, key, time, tempo, and the four parts' sounds and kit. Anything not stated is the starter's.
- **Order:** the blocks in play order, with "x2" for a block played twice in a row. "Repeats from" is the Song stage's setting.
- **A block** lists its bars. Each bar gives the **chord** (the chord track, one a bar), then the **Tune** as `note:steps` (16 steps a bar in 4/4, 12 in 3/4 and 6/8; `-` is a rest). Notes are named with the octave, middle C = C4.
- **Chords and Bass** are written by **Fill for me** from the chord track with the patterns named in the head, unless a block says otherwise. **Drums** play the beat named in the head on every bar unless a block says otherwise. "Tune off", "Drums off" and so on mean that part has no notes in that block.
- Every bar's steps add up to the bar's length; the implementer's test checks this.

## 2. Demo song · In the Hall of the Mountain King (Grieg, Peer Gynt, 1875)

Starter Demo tune. B minor, 4/4. Tune Square lead · Chords Minor arpeggio · Bass Saw buzz bass · Chip kit. Bass Octave pulse · Chords Pulse · Beat Breakbeat 2.
**Tempo rises block by block** (Change tempo here, `simple-mode.md` 2.3): 94, 107, 125, 150, 188 bpm, the playable tempos at 8, 7, 6, 5 and 4 frames a step [C: 50 frames a second x 60 / (4 steps a beat x frames a step); the 128K's 50.08 Hz moves each by under 0.2%]. Order: Intro (94) · Theme (107) · Theme (125) · Theme up (150) · Theme (188) · Outro (188). Repeats from Intro. Length about 0:40 [C: 4 bars at 94, 4 at 107, 4 at 125, 4 at 150, 5 at 188, four beats a bar = 10.2 + 9.0 + 7.7 + 6.4 + 6.4 s].

**Theme** (4 bars)
1. Bm · B3:2 C#4:2 D4:2 E4:2 F#4:2 D4:2 F#4:4
2. F# · F4:2 C#4:2 F4:4 E4:2 C4:2 E4:4
3. Bm · B3:2 C#4:2 D4:2 E4:2 F#4:2 D4:2 F#4:2 B4:2
4. F# · A4:2 F#4:2 D4:2 F#4:2 A4:8

**Intro** (4 bars): the Theme's notes with Chords off and Drums off; Bass Root and fifth.

**Theme up** (4 bars)
1. F# · F#4:2 G#4:2 A#4:2 B4:2 C#5:2 A#4:2 C#5:4
2. Bm · D5:2 A#4:2 D5:4 C#5:2 A#4:2 C#5:4
3. F# · F#4:2 G#4:2 A#4:2 B4:2 C#5:2 A#4:2 C#5:2 F#5:2
4. F# · E5:2 C#5:2 A#4:2 C#5:2 E5:8

**Outro** (1 bar): Bm · B4:16; Bass B1:16; Drums: Crash in.

## 3. Example 1 · Ode to Joy (Beethoven, Symphony No. 9, 1824)

Starter Little orchestra. D major, 4/4, 108. Tune Clarinet · Chords String section · Bass Cello · Orchestra percussion. Bass Root and fifth · Chords Held · Beat March. Order: A · A2 · B · A2. Repeats from A. Length about 0:36 [C: 16 bars at 108].

**A**
1. D · F#4:4 F#4:4 G4:4 A4:4
2. A · A4:4 G4:4 F#4:4 E4:4
3. D · D4:4 D4:4 E4:4 F#4:4
4. A · F#4:6 E4:2 E4:8

**A2**: bars 1 to 3 as A; 4. D · E4:6 D4:2 D4:8

**B**
1. A · E4:4 E4:4 F#4:4 D4:4
2. D · E4:4 F#4:2 G4:2 F#4:4 D4:4
3. A · E4:4 F#4:2 G4:2 F#4:4 E4:4
4. A · D4:4 E4:4 A3:8

## 4. Example 2 · The Irish Washerwoman (traditional jig, printed in the 1790s)

Starter Folk tune. G major, 6/8 (12 steps a bar), 116 [A] counted as the app counts a 12-step bar. Tune Fiddle · Chords Mandolin · Bass Upright bass · Hand percussion. Bass Root and fifth · Chords Held · Beat Jig. Order: A x2 · B x2. Repeats from A. Length about 0:33 [C: 32 bars of two beats at 116]. **Loudness:** stored at the levels one Rebalance pass settles on (it lowers the louder parts), so Check my song finds no quiet part (29 November 2026).

**A**
1. G · B4:2 G4:2 G4:2 D4:2 G4:2 G4:2
2. G · B4:2 G4:2 B4:2 D5:2 C5:2 B4:2
3. Am · C5:2 A4:2 A4:2 E4:2 A4:2 A4:2
4. D · C5:2 B4:2 C5:2 E5:2 D5:2 C5:2
5. G · B4:2 G4:2 G4:2 D4:2 G4:2 G4:2
6. G · B4:2 G4:2 B4:2 D5:2 C5:2 B4:2
7. D · C5:2 B4:2 C5:2 A4:2 D5:2 C5:2
8. G · B4:2 G4:2 G4:2 G4:4 -:2

**B**
1. D · F#5:2 D5:2 D5:2 A4:2 D5:2 D5:2
2. D · F#5:2 D5:2 D5:2 F#5:2 G5:2 A5:2
3. C · E5:2 C5:2 C5:2 G4:2 C5:2 C5:2
4. C · E5:2 C5:2 C5:2 E5:2 F#5:2 G5:2
5. D · F#5:2 D5:2 D5:2 A4:2 D5:2 D5:2
6. D · F#5:2 D5:2 D5:2 F#5:2 G5:2 A5:2
7. Em · B5:2 G5:2 E5:2 F#5:2 G5:2 A5:2
8. G · G5:2 D5:2 B4:2 G4:4 -:2

## 5. Example 3 · Lullaby (Brahms, Wiegenlied Op. 49 No. 4, 1868)

Starter Lullaby. C major, 3/4 (12 steps a bar), 72. Tune Music box (with echo inside one channel) · Chords Vibraphone · Bass Upright bass. Bass Root and fifth (3/4) · Chords Held · Drums off. Order: Song (17 bars). Repeats from Song. Length about 0:43 [C: 17 bars of three beats at 72].

**Song**
1. C · -:8 E5:2 E5:2
2. C · G5:8 E5:2 E5:2
3. C · G5:8 E5:2 G5:2
4. G · C6:4 B5:6 A5:2
5. G · A5:4 G5:4 D5:2 E5:2
6. G · F5:4 D5:4 D5:2 E5:2
7. G · F5:8 D5:2 F5:2
8. G · B5:2 A5:2 G5:4 B5:4
9. C · C6:8 C5:2 C5:2
10. F · C6:8 A5:2 F5:2
11. C · G5:8 E5:2 C5:2
12. F · F5:4 G5:4 A5:4
13. C · G5:8 C5:2 C5:2
14. F · C6:8 A5:2 F5:2
15. C · G5:8 E5:2 C5:2
16. G · F5:4 E5:4 D5:4
17. C · C5:12

## 6. Example 4 · Toccata in D minor, opening (attributed to J. S. Bach, BWV 565, before 1750)

Starter Rock band. D minor, 4/4, 120. Tune Lead guitar (range A3 to E6) · Chords Power chord · Bass Bass guitar (picked) · Rock kit. Bass Eighth pulse · Chords Stabs · Beat Rock 1. Order: Intro · Riff x2 · Big · Riff · Outro. Repeats from Riff. Length about 0:46 [C: 23 bars at 120].

**Intro** (the opening, Chords off, Bass held roots, Drums off)
1. Dm · A5:1 G5:1 A5:12 -:2
2. A · G5:1 F5:1 E5:1 D5:1 C#5:8 D5:4
3. Dm · A4:1 G4:1 A4:12 -:2
4. A · G4:1 F4:1 E4:1 D4:1 C#4:8 D4:4
5. Dm · A4:1 G4:1 A4:12 -:2
6. Dm · E4:4 F4:4 C#4:4 D4:4; Drums: Crash in on this bar

**Riff** (new)
1. Dm · D4:2 D4:2 A4:2 D4:2 C5:2 A4:2 G4:2 A4:2
2. A · F4:2 E4:2 D4:2 C#4:2 D4:8
3. Dm · D4:2 D4:2 A4:2 D4:2 C5:2 A4:2 G4:2 A4:2
4. A · F4:2 G4:2 A4:2 G4:2 F4:2 E4:2 C#4:4

**Big** (the opening an octave down, full band)
1. Dm · A4:1 G4:1 A4:12 -:2
2. A · G4:1 F4:1 E4:1 D4:1 C#4:8 D4:4
3. Dm · A4:1 G4:1 A4:12 -:2
4. A · G4:1 F4:1 E4:1 D4:1 C#4:8 D4:4; Drums: Snare roll

**Outro** (1 bar): Dm · D4:16; Drums: Crash in.

## 7. Example 5 · Infernal Galop, the can-can (Offenbach, Orpheus in the Underworld, 1858)

Starter Game loop. C major, 4/4, 160. Tune Square lead · Chords Major arpeggio · Bass Round buzz bass · Chip kit. Bass Walking · Chords Stabs · Beat Game loop 1 (attack-only drums). Order: A x2 · B x2 · A x2. Repeats from A. Length about 0:36 [C: 24 bars at 160].

**A**
1. C · C5:4 C5:2 D5:2 F5:2 E5:2 D5:2 G5:2
2. G · G5:4 G5:2 A5:2 E5:2 F5:2 D5:4
3. G · D5:4 D5:2 F5:2 E5:2 D5:2 C5:2 C6:2
4. C · B5:2 A5:2 G5:2 F5:2 E5:2 D5:2 C5:4

**B** (new)
1. C · C5:2 E5:2 G5:2 C6:2 G5:2 E5:2 C5:4
2. G · B4:2 D5:2 G5:2 B5:2 G5:2 D5:2 B4:4
3. F · A4:2 C5:2 F5:2 A5:2 F5:2 C5:2 A4:4
4. G · G4:2 B4:2 D5:2 G5:2 F5:4 -:4

## 8. Example 6 · Envelope dance (new)

Starter Demo tune (chip classics). A minor, 4/4, 125. Tune Square lead · Chords Minor arpeggio · Bass Saw buzz bass · Chip kit. Bass Octave pulse · Chords Pulse · Beat Breakbeat 2. Order: Groove · A x2 · B · A · B · Outro. Repeats from A. Length about 0:40 [C: 21 bars at 125].

**Groove** (4 bars): chords as A, Tune off.

**A**
1. Am · A4:4 C5:2 E5:2 A5:4 G5:2 E5:2
2. F · F5:4 E5:2 C5:2 A4:8
3. G · G4:4 B4:2 D5:2 G5:4 F5:2 D5:2
4. E · E5:6 D5:2 C5:2 B4:2 G#4:4

**B**
1. Am · E5:2 E5:2 -:2 E5:2 D5:2 C5:2 D5:4
2. F · C5:2 C5:2 -:2 C5:2 B4:2 A4:2 C5:4
3. G · B4:2 B4:2 -:2 D5:2 G5:4 F5:2 D5:2
4. E · E5:12 -:4

**Outro** (1 bar): Am · A4:16; Drums: Crash in.

## 9. Example 7 · Neon drive (new)

Starter Synthwave. A minor, 4/4, 108. Tune Sunset bell · Chords Neon pad · Bass Octave bass · Synthwave kit. Bass Octave pulse · Chords Held · Beat Synthwave 1. Chord set Synthwave (Am · F · C · G) in every block. Order: Intro · Verse · Chorus x2 · Verse · Chorus · Outro. Repeats from Verse. Length about 0:56 [C: 25 bars at 108].

**Intro** (4 bars): Tune off.

**Verse**
1. Am · E5:6 D5:2 C5:4 A4:4
2. F · C5:6 A4:2 F4:8
3. C · G4:4 C5:4 E5:4 G5:4
4. G · F5:6 E5:2 D5:8

**Chorus**
1. Am · A5:8 G5:4 E5:4
2. F · F5:8 E5:4 C5:4
3. C · E5:4 G5:4 C6:4 B5:4
4. G · B5:8 G5:4 D5:4; Drums: Synth tom fill on the second time

**Outro** (1 bar): Am · A5:16; Drums: Crash in.

## 10. Example 8 · Cold city (new)

Starter Darkwave. E minor, 4/4, 120. Tune Cathedral organ · Chords Cold pad · Bass Post-punk bass · Darkwave kit. Bass Eighth pulse · Chords Held · Beat Darkwave 1. Chord set Darkwave (Em · C · Am · Bm). Order: Intro · A x2 · B · A · B · Outro. Repeats from A. Length about 0:50 [C: 25 bars at 120]. **Loudness:** stored at the levels one Rebalance pass settles on (it lowers the louder parts), so Check my song finds no quiet part (29 November 2026).

**Intro** (4 bars): Tune off, Chords off.

**A**
1. Em · B4:8 G4:4 E4:4
2. C · C5:8 B4:4 G4:4
3. Am · A4:6 B4:2 C5:4 A4:4
4. Bm · B4:8 F#4:4 D4:4

**B**
1. Em · E4:4 D4:4 B3:8
2. C · E4:4 G4:4 E4:8
3. Am · C4:4 B3:4 A3:4 C4:4
4. Bm · B3:16

**Outro** (1 bar): Em · E4:16; Drums off.

## 11. Example 9 · Deep space (new)

Starter Sci-fi (slow). A minor, 4/4, 90. Tune Beacon lead · Chords Star pad · Bass Space drone · Sci-fi kit. Bass Steady roots · Chords Held · Beat Sci-fi pulse. Chord set Sci-fi (Am · B♭ · Am · G). Order: Intro · A · B · A · Outro. Repeats from Intro. Length about 0:48 [C: 18 bars at 90]. **Loudness:** Star pad holds at level 13 (more styles, Sci-fi family), so the Chords are not drowned by the buzz Bass; Check my song finds no quiet part (29 November 2026).

**Intro** (4 bars): Tune off, Drums off; chords as A.

**A**
1. Am · E5:12 D5:4
2. B♭ · F5:12 E5:2 D5:2
3. Am · E5:8 A4:8
4. G · B4:8 D5:4 G5:4

**B**
1. Am · A5:16
2. B♭ · B♭5:8 A5:4 F5:4
3. Am · E5:16
4. G · D5:8 B4:8

**Outro** (2 bars): Am, Am · A4:32 across both bars; Drums off.

## 12. Example 10 · Red alert (new)

Starter Sci-fi (driving). D minor, 4/4, 140. Tune Beacon lead · Chords Minor arpeggio · Bass Pulse bass · Sci-fi kit. Bass Eighth pulse · Chords Pulse · Beat Sci-fi pulse. Chord set Sci-fi (Dm · E♭ · Dm · C). Order: Intro · A x2 · B · A · Outro. Repeats from A. Length about 0:33 [C: 19 bars at 140].

**Intro** (2 bars): Dm, E♭; Tune off, Chords off.

**A**
1. Dm · D5:2 D5:2 -:2 D5:2 F5:2 D5:2 A5:4
2. E♭ · E♭5:2 E♭5:2 -:2 E♭5:2 G5:2 E♭5:2 B♭5:4
3. Dm · D5:2 D5:2 -:2 D5:2 F5:2 D5:2 A5:2 F5:2
4. C · E5:4 C5:4 G4:8

**B**
1. Dm · A5:8 F5:8
2. E♭ · G5:8 E♭5:8
3. Dm · F5:4 E5:4 D5:4 A4:4
4. C · C5:8 E5:8

**Outro** (1 bar): Dm · D5:16; Drums: Crash in.

## 13. Example 11 · Press start (new)

Starter Game loop. C major, 4/4, 140. Tune Square lead · Chords Major arpeggio · Bass Round buzz bass · Chip kit. Bass Walking · Chords Stabs · Beat Game loop 1. Chord set Adventure (C · B♭ · F · C). Order: A x2 · B. Repeats from A. Length about 0:21 [C: 12 bars at 140], a title loop.

**A**
1. C · G4:2 C5:2 E5:2 G5:6 E5:2 G5:2
2. B♭ · F5:4 D5:4 B♭4:8
3. F · A4:2 C5:2 F5:2 A5:6 G5:2 F5:2
4. C · E5:4 G5:4 C6:8

**B** (fanfare that leads back round)
1. C · C6:2 C6:2 C6:2 G5:2 C6:8
2. B♭ · B♭5:2 B♭5:2 B♭5:2 F5:2 B♭5:8
3. F · A5:2 G5:2 F5:2 A5:2 G5:2 F5:2 E5:2 D5:2
4. C · C5:4 G4:4 C5:8; Drums: Build-up

## 14. Example 12 · Level 1 (new)

Starter Game loop. G major, 4/4, 150. Tune Square lead · Chords Chord stab · Bass Buzz pluck bass · Chip kit. Bass Walking · Chords Stabs · Beat Game loop 2 (attack-only drums). Chord set Pop (G · D · Em · C). Order: A x2 · B x2 · A. Repeats from A. Length about 0:32 [C: 20 bars at 150].

**A**
1. G · B4:2 D5:2 G5:2 D5:2 B4:2 D5:2 G5:4
2. D · A4:2 D5:2 F#5:2 D5:2 A4:2 D5:2 F#5:4
3. Em · G4:2 B4:2 E5:2 B4:2 G4:2 B4:2 E5:4
4. C · E5:2 D5:2 C5:2 B4:2 A4:4 D5:4

**B**
1. G · G5:4 F#5:4 E5:4 D5:4
2. D · F#5:6 E5:2 D5:8
3. Em · E5:4 D5:4 B4:4 G4:4
4. C · A4:6 B4:2 C5:4 D5:4

## 15. Example 13 · Boss fight (new)

Starter Game loop. E minor, 4/4, 165. Tune Square lead · Chords Power arpeggio · Bass Saw buzz bass · Chip kit. Bass Octave pulse · Chords Pulse · Beat Breakbeat 1. Chord set Boss fight (Em · C · D · B). Order: Intro · A x2 · B · A. Repeats from A. Length about 0:26 [C: 18 bars at 165]. The drums and the buzz bass take turns where the room map says so.

**Intro** (2 bars): Em, Em; Tune off, Chords off.

**A**
1. Em · E5:2 E5:2 G5:2 E5:2 B5:4 A5:2 G5:2
2. C · E5:2 E5:2 G5:2 E5:2 C6:4 B5:2 A5:2
3. D · D5:2 F#5:2 A5:2 D6:4 C6:2 B5:2 A5:2
4. B · B5:4 A5:2 G5:2 F#5:4 D#5:4

**B**
1. Em · E6:8 D6:4 B5:4
2. C · C6:8 B5:4 G5:4
3. D · A5:4 F#5:4 D5:4 A5:4
4. B · B5:16; Drums: Snare roll

## 16. Readings for the implementer

0. **One buzz a song** (26 November 2026): the chip has one buzz, so in every song only one of Tune, Chords and Bass uses a buzz sound (here, the bass or the strings); the others are tone sounds. Songs that paired two buzz sounds made the planner swap one for its Lite stand-in on nearly every note.

1. **Tempo per block:** settled by D0k, 26 November 2026: any block may change tempo (`simple-mode.md` 2.3, Change tempo here), stored as the speed command on the block's first row.
2. **Echo inside one channel** (Lullaby): the Music box sound with the echo the room map allows; if no free room, played without.
3. **Notes outside a sound's range:** none (checked by script against each Tune sound's range on 26 November 2026, after the Lullaby went up an octave, the Toccata moved to Lead guitar, Cold city's lead came down and Boss fight moved to Square lead). The app's test should check the same.
4. **Reggae and ska, Italo disco, Baroque, Spooky, Fanfare, Funk, Blues, Metal and Lo-fi beats** have no example songs yet; they open as starters only. More songs can follow after D0k hears these.

## 17. Margin notes (27 November 2026)

Each example song opens with its notes in a margin strip beside the stage (Write, unless a note names another). A note is one or two sentences; the underlined words (here in **bold**) link to the control they name: clicking one opens it and lights it for two seconds. Two or three notes a song. Ids `example.<song>.<n>`; `{app}` where the name is meant.

| Song | Notes |
|---|---|
| Mountain King (demo) | 1. The bass uses **Saw buzz bass**: the chip's buzz gives a deep, growling bass that a plain tone can't. 2. The music speeds up at each block: open **Song** and see "From here" under each block (**Change tempo here**). 3. Four parts play on a chip with three voices: the **room map** shows where the drums take turns with the bass. |
| Ode to Joy | 1. The **Clarinet** is the chip's square tone, which is already hollow like a real clarinet. 2. The chords come from the **chord track**; **Fill for me** wrote the strings and the cello from them. |
| The Irish Washerwoman | 1. This is a jig: three steps to a beat, set in **Key and time**. 2. The hand drum is hiss only, so it can sit on top of another part: see the **room map**. |
| Lullaby | 1. The **Music box** starts each note with a quick high blip, the "ting" of a real music box. 2. The echo you hear is a second, quieter copy of each note played in the same voice, where the song leaves room: the **room map** shows it as "Room by a trick". |
| Toccata | 1. The opening uses the slide-in of **Lead guitar** for the organ's ornament. 2. The band's power chords are **Stabs** from **Fill for me**. |
| The can-can | 1. The drums are short hits only, so they never hold a voice for long: good for game loops. 2. Press **Repeat** to hear how cleanly the loop joins. |
| Envelope dance | 1. The bass is the chip's buzz, its **envelope**, used as a sound: one buzz a song, so the tune is a plain tone (**Sounds**). 2. **Describe it** "More buzz" on the bass to hear it grow. |
| Neon drive | 1. The **Octave bass** jumps between a note and the same note higher, the synthwave pulse. 2. The snare is cut off sharply: the "gated" sound of 1980s records (**Synthwave kit**). |
| Cold city | 1. A minor key and a ride cymbal on every half beat give darkwave its cold drive (**Beats**). 2. The **Cathedral organ** flickers between octave and fifth to sound like pipes. |
| Deep space | 1. The **Space drone** is the buzz moving slowly: one long sound under everything. 2. The chord set leans on a strange chord a step above home (**Chord here**). |
| Red alert | 1. The bass pulses on every half beat (**Fill for me**: Eighth pulse). 2. **Tap tempo** and try it faster. |
| Press start | 1. A title tune: bright, major, ending on a fanfare that leads back to the start (**Repeats from**). 2. The **Walking** bass moves through each chord's notes. |
| Level 1 | 1. Eight bars that loop without a join: game music has to play for minutes. 2. Try **Change kit**: every kit plays the same beat. |
| Boss fight | 1. Fast and minor; the drums and the buzz bass take turns where the **room map** shows. 2. Use **Move up** on the tune to hear it climb an octave with Shift. |

## 18. Thicken in the example songs (27 November 2026)

Measured on the planner (all four parts fill Ode to Joy, so it gets no layer and is not marked). Marked **Thicken when there is room**: the demo's Tune, the Toccata's Tune, and the Bass of Neon drive, Cold city and Red alert (each with a layer on about a quarter or more of its notes). Every other part is unmarked. The layer plays one volume step quieter than the part [A, to be set by ear], with the sound's own detune or 6 cents [A].

