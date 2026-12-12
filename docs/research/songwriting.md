# How songs are made, style by style

A research document on how songs are built and what makes each of the app's styles sound like itself, written for beginners and for the people who write the app's starter tunes and lessons. Finished 6 December 2026 from a draft of 5 December 2026. Nothing in the app was changed to write it.

**Rules kept.** Published sources only, each listed in Appendix A with its address and the date it was read. Everything is in our own words: no lyric, tune or passage from any existing song is quoted, and nothing comes from any tracker's or player's code. Song titles appear only where a source names them as examples of a pattern, never as material, and none is repeated here. The tiny examples in sections 1 and 3 are generic scale and chord fragments written for this document. The style recipes describe a melody's shape, not its notes.

**Tags.** Every figure carries one.
- **[P Sn]** published, source n in Appendix A.
- **[C]** computed, with the working shown.
- **[A]** assumed: common practice we could not tie to a source we read, or a choice made for this document. A guess, marked as one.
- **[M]** measured on the machine. None in this document: nothing here was timed or measured by ear.
- **(ours)** a value the app's own design already sets. That is a decision, not a claim about music.

Appendix A says which sources were read in full and which only as a search engine's extract. Appendix B lists every figure.

**How to read the examples.**
- Note names in plain ASCII: C4 is middle C, C#4 a semitone above it, Bb3 a semitone below B3. The app shows the sharp and flat signs itself.
- `C4 1-4` means C4 sounds from step 1 to step 4 of the bar. A bar of 4/4 has 16 steps; the beats start on steps 1, 5, 9 and 13 (ours). `|` separates bars.
- Drum lines use the app's beat letters: `X` accent, `x` normal, `o` soft, `.` nothing; K kick, S snare, H closed hat, O open hat, P clap, R ride, T high tom, L low tom, C crash.
- Chords as numerals: upper case major, lower case minor, `b` a semitone lower, `7` adds the seventh.

---

## 1. How a song is built

A song is a few simple layers stacked up: a **key** (which notes belong), a **beat** (when things happen), **chords** (the notes underneath), a **bass** (the lowest chord note, locked to the drums), a **tune** on top, and a **form** (which sections come in which order). Each layer below, in a few lines.

### 1.1 Notes, octaves and scales

- **Notes** are named A to G, with sharps and flats between most of them: 12 different notes, then the names repeat [P S38].
- **An octave** is the distance from one note to the next note with the same name, such as C4 to C5. The higher one vibrates twice as fast, which is why the two sound like the same note, higher [P S38].
- **A scale** is a choice of notes from the 12 that belong together. Songs mostly use the notes of one scale, called the **key** (the app's scale lock keeps you on it).
  - **Major** (happy, bright): in C, C D E F G A B [P S38].
  - **Natural minor** (sad, dark): in A, A B C D E F G - the same seven notes as C major, starting from A. That pair is "relative" major and minor [P S38].
  - **Pentatonic** (five notes; folk, blues, rock): major pentatonic leaves the 4th and 7th out of the major scale (C D E G A); minor pentatonic leaves the 2nd and 6th out of the natural minor (A C D E G). They are the same five notes from a different start. The two notes left out are the ones most likely to clash, which is why beginners find "no wrong notes" on pentatonic [P S37].
- Tiny example, the C major scale up one octave in one bar, two steps a note:
  `C4 1-2, D4 3-4, E4 5-6, F4 7-8, G4 9-10, A4 11-12, B4 13-14, C5 15-16`
- Tiny example, A minor pentatonic up and back:
  `A3 1-2, C4 3-4, D4 5-6, E4 7-8, G4 9-10, E4 11-12, D4 13-14, C4 15-16`

### 1.2 Beat, bar, tempo and note lengths

- **The beat** is the pulse you tap your foot to. **A bar** groups beats: most songs count four (4/4), waltzes and lullabies three (3/4), jigs two big beats of three (6/8) [P S38, S11, S32].
- **Tempo** is beats a minute (bpm). At 125 bpm one step lasts 120 ms [C: 60 / 125.05 / 4 = 0.120 s, which is 6 frames of about 20 ms].
- **Note lengths** on the app's 16-step bar [P S38 for the names; C for the steps]:

| Length | Steps | Name |
|---|---|---|
| Whole bar | 16 | whole note |
| Half bar | 8 | half note |
| One beat | 4 | quarter note |
| Half a beat | 2 | eighth note |
| Quarter of a beat | 1 | sixteenth note |
| Dotted beat (beat and a half) | 6 | dotted quarter |

- **Strong and weak steps:** step 1 is the strongest, step 9 next, then 5 and 13; the steps between beats are weak. Notes on strong steps are heard as more important [P S17].
- Tiny example, one bar mixing lengths (beat, half, half, two beats):
  `G4 1-4, G4 5-6, A4 7-8, B4 9-16`

### 1.3 Chords and how they are built

- **A chord** is notes sounding together. The basic chord, a **triad**, stacks root, third and fifth: every other note of the scale from the root [P S38].
- **Major or minor** depends only on the third: a major third (4 semitones above the root) makes a major chord, a minor third (3 semitones) a minor chord; the fifth (7 semitones) is the same in both [P S38].
- **The chords of a key** are the triads built on each scale note. In C major: I C, ii Dm, iii Em, IV F, V G, vi Am, vii dim Bdim [P S38]. The numerals let one progression work in any key.
- **A seventh chord** adds a fourth note, the seventh (G7 = G B D F). Funk, blues and lo-fi lean on them [P S24, S27, S26].
- **On the chip** a part plays one note at a time, so a chord is either spread over parts or played as a fast **chord pattern** (arpeggio) on one part (section 1.8).
- Tiny example, C major then A minor, each as a held chord pattern on the Chords part for one bar:
  `C4 1-16 with chord pattern 0, 4, 7 (heard as C E G) | A3 1-16 with chord pattern 0, 3, 7 (heard as A C E)`

### 1.4 Chord progressions: finished and open

- **A progression** is the order of chords. Most songs use a few chords that repeat every 2, 4 or 8 bars [P S18].
- **Finished (closed):** ending on V then I, home, sounds final; it is called an authentic cadence and is the strongest ending [P S12, S13].
- **Open:** ending on V sounds unfinished, a question; composers usually follow it with a phrase that ends on I [P S12].
- **Soft finish:** IV to I (the "amen" ending) closes more gently than V to I [P S12, S13].
- **Surprise:** V to vi instead of V to I (a deceptive cadence) sets up home and swerves [P S12].
- Tiny example, the same three chords, open and then closed (one chord a bar):
  `C | F | C | G` (ends open) then `C | F | G | C` (ends closed).

### 1.5 Bass lines

- The bass plays the chord's lowest note and the rhythm the drums lock to. The safest note is the chord's **root**; the next safest the **fifth** [P S14].
- **Root:** one note a beat on the root. `C2 1-4, C2 5-8, C2 9-12, C2 13-16` (the app's Steady roots, `R...R...R...R...`).
- **Root and fifth:** `C2 1-8, G2 9-16` (Root and fifth, `R.......5.......`).
- **Octave:** root and the root an octave up, in eighths: `C2 1-2, C3 3-4, C2 5-6, C3 7-8, C2 9-10, C3 11-12, C2 13-14, C3 15-16` (Octave pulse).
- **Walking:** one note a beat, chord notes on beats 1 and 3, and the last note of the bar a step (often a semitone) away from the next chord's root, so it "walks" into it [P S14].
  Over C, then F: `C2 1-4, E2 5-8, G2 9-12, E2 13-16 | F2 1-4 ...` (E2 is a semitone below F2).

### 1.6 Melody

- **Steps and leaps:** moving to the next scale note (a step) sounds smooth; a jump (a leap) sounds bold. Most memorable tunes are mostly steps with a few leaps, and a leap is often followed by a step back the other way [A].
- **Repetition and change:** a repeated rhythm is what people remember first [P S17]; repeat a short idea, then change only its end [P S36].
- **Call and answer:** a phrase that ends open (on a note that is not home, over V) followed by one that ends closed (home, over I). The same idea as the cadences in 1.4, in the tune [P S12; A for the transfer to melody].
- **Land on chord notes:** on strong steps, use notes of the chord underneath; notes outside the chord add tension that the next chord note resolves [P S17].
- **Leave space:** rests let the other parts, and the listener, breathe; a tune that never stops is hard to remember [P S36].
- Tiny example, call and answer over two bars of `C | G` then two of `C | C`:
  call `E4 1-2, G4 3-4, A4 5-6, G4 7-12 | D4 1-8` (ends on D, a note of G: open), answer `E4 1-2, G4 3-4, A4 5-6, G4 7-12 | C4 1-8` (ends on C: closed). Steps 13-16 of each first bar are a rest.

### 1.7 Song structure

- **Sections:** intro; verse (the story, often the same music with new words); chorus (the hook, repeated, usually the biggest moment); bridge (something new, once, before the last chorus); outro (the end, often the chorus fading or a new closing part) [P S18].
- **A common order** is verse, chorus, verse, chorus, bridge, chorus (ABABCB) [P S18].
- **Lengths:** sections are usually 8 bars, with 4 and 16 common [P S18]; dance music thinks in multiples of 8 bars, and the ear notices when a section breaks that [P S19].
- **Building and dropping:** a build adds parts or speeds up a drum figure (a snare roll) over 4 to 16 bars; the drop brings everything back at once; a breakdown takes the drums or bass away to leave the tune [P S19, S21]. Taking parts away is the quickest way to make the next section feel bigger [P S19].
- Tiny example, a 48-bar plan as Song blocks (bars in brackets): `Intro (4) | Verse (8) | Chorus (8) | Verse (8) | Chorus (8) | Bridge (4) | Chorus (8)`.

### 1.8 Three parts that sound like more

The AY chip has three tone channels, one hiss (noise) generator shared by them, and one buzz (envelope) generator shared by them [P S4]. These are the classic ways round that.

- **Arpeggio chords:** a chord played as its notes in turn, fast, on one part; the standard chip way to suggest a chord with few channels [P S15]. Played slowly it turns back into an ordinary arpeggio [P S15b]. At one frame a note, a three-note chord cycles about 16.7 times a second on the 128K [C: 50.02 / 3].
  Example: `Chords: C4 1-16, chord pattern 0, 4, 7, one frame a note`.
- **Parts taking turns:** when the tune rests, another part fills the gap, so two ideas share the time instead of the space [A].
  Example: `Tune: E4 1-2, G4 3-4, C5 5-8, rest 9-16 | Bass: C2 1-8, then a run D2 9-10, E2 11-12, F2 13-14, G2 15-16`.
- **Drums sharing a channel:** a drum hit can take a channel for a few frames and hand it back; with one hiss generator on the chip, all hiss drums share one hiss pitch at a time [P S4; A for the hand-back practice, which the app's planner already does].
  Example: `Bass: C2 1-16` with a kick at step 1 that sounds for its first frames, then the bass carries on.
- **Echo by a second quiet voice:** copy the phrase to another part a few steps later and quieter; each extra echo is another copy, quieter again [P S16].
  Example: `Tune: C5 1-3, E5 5-7, G5 9-15 | Echo: C5 4-6, E5 8-10, G5 12-16, loudness about half the Tune's` [A for the loudness].
- **The buzz as bass:** the envelope run fast enough to be a pitch gives a sawtooth- or triangle-like bass [P S4, S5]. Its pitch steps are coarse, so high notes drift out of tune, which is why it is used for bass; and there is only one, so only one part can buzz at a time [P S5] (ours: one buzz a song).
  Example: `Bass (buzz): C2 1-8, G1 9-16`.

---

## 2. The tempos the Spectrum can play

Every recipe has to be playable by the app, so this comes before the styles.

- A step lasts a whole number of frames. On the 128K a frame is 1/50.02 s [C: 3,546,900 / 70,908 = 50.021 frames a second, from the published processor clock and frame length]; on the Pentagon 1/48.83 s [C: 3,500,000 / 71,680 = 48.828].
- At 4 steps a beat: tempo = frames a second x 60 / (frames a step x 4). That is 750.3 / frames a step on the 128K [C: 50.021 x 60 / 4] and 732.4 / frames a step on the Pentagon [C: 48.828 x 60 / 4].
- The same step length plays about 2.4% slower on the Pentagon [C: 1 - 48.83 / 50.02 = 0.024].

**Tempo when every step has the same length:**

| Frames a step | 4 steps a beat, 128K [C: 750.3 / f] | 4 steps a beat, Pentagon [C: 732.4 / f] | 3 steps a beat (12-step shuffle bars), 128K [C: 1000.4 / f] | 3 steps a beat, Pentagon [C: 976.6 / f] |
|---|---|---|---|---|
| 3 | 250.1 | 244.1 | 333.5 | 325.5 |
| 4 | 187.6 | 183.1 | 250.1 | 244.1 |
| 5 | 150.1 | 146.5 | 200.1 | 195.3 |
| 6 | 125.05 | 122.1 | 166.7 | 162.8 |
| 7 | 107.2 | 104.6 | 142.9 | 139.5 |
| 8 | 93.8 | 91.6 | 125.05 | 122.1 |
| 9 | 83.4 | 81.4 | 111.2 | 108.5 |
| 10 | 75.0 | 73.2 | 100.0 | 97.7 |
| 11 | 68.2 | 66.6 | 90.9 | 88.8 |
| 12 | 62.5 | 61.0 | 83.4 | 81.4 |
| 13 | 57.7 | 56.3 | 77.0 | 75.1 |
| 14 | 53.6 | 52.3 | 71.5 | 69.8 |

- **6/8 jig on 12 steps:** a felt beat (dotted quarter) is 6 steps, so tempo in felt beats = 500.2 / frames a step on the 128K [C: 50.02 x 60 / 6]; 5 frames gives 100.0, 4 gives 125.05.
- **Tempos between the rows.** With equal steps there is nothing between 107.2 and 125.05, or between 125.05 and 150.1 [C, table]. The app now keeps a song at its true tempo by mixing step lengths a frame apart (ours: the shortest run of speeds that fits within 0.1%, else 0.25%, else the closest). For example, 120 bpm needs 6.25 frames a step on the 128K [C: 750.3 / 120 = 6.253]; a run such as 6, 6, 6, 7 averages 6.25 and gives 120.05 [C: 750.3 / 6.25]. On the Pentagon it needs 6.10 [C: 732.4 / 120 = 6.104]; a run such as nine 6s and one 7 averages 6.1 and gives 120.07 [C: 732.4 / 6.1]. Both are within 0.1%. These are example runs; which run the app picks is its own business.
- Older worked examples, kept: alternating 5 and 6 frames gives 136.4 [C: 750.3 / 5.5]; 4, 4 and 5 frames gives 173.2 [C: 750.3 / 4.333].
- **The cost of a mixed run:** neighbouring steps differ by one frame (about 20 ms), which may be heard as a slight swing [A: not listened for].
- **The lesson tempos in section 3 use one step length each** (a row of the table), so every step in a lesson is the same length. Where a starter's tempo is between rows, section 5 lists it.

---

## 3. The styles

Each style gives its recipe: **tempo range, scales and key, chords, bass, drums, melody, form**, and **what makes it sound like that style on a three-channel chip**. Then an **8-bar lesson recipe**: key, tempo (from section 2's table), chords bar by bar, the bass rule (by the app's Fill for me pattern names), the drums (by the app's beat names), and the melody's shape. Where the app's starter sets something different, section 5 says so; the recipes give the research's answer.

**Ten minutes** [A]: a lesson recipe asks a beginner to pick or check 8 chords (or one chord set twice), press Fill for me once, pick one beat (plus at most one fill), and enter a tune of about 16 to 32 notes. It has not been timed with a person; it should be, before the lessons ship (section 5, point 17).

### 3.1 The four-chord pop song

**The idea**
- **I - V - vi - IV**: in C, `C | G | Am | F`, one chord a bar, repeated [P S1]. The app's Pop chord set.
- **Its turns**, the same four chords from a different start [P S1]:
  - `V - vi - IV - I` (G Am F C)
  - `vi - IV - I - V` (Am F C G): the sad-sounding turn, a minor start; sometimes called the "sensitive female" progression [P S1].
  - `IV - I - V - vi` (F C G Am)
- **A close cousin:** the 1950s progression `I - vi - IV - V` uses the same four chords in another order [P S1].
- It has been in pop since at least the 1950s, and a well-known comedy medley showed how many hits share it [P S1].

**Why it works**
- **It holds the whole key.** C (C E G) + G (G B D) + Am (A C E) + F (F A C) between them contain all seven notes of C major [C], so any note of the scale fits at least one bar, and scale lock never fights it.
- **It mixes three bright chords and one sad one.** I, IV and V are the key's three major chords; vi adds the minor colour [P S1 extract, S1b].
- **Its loop never quite closes.** G to Am is a deceptive move: the ear expects home after V and gets vi [C from S12's deceptive cadence]. The loop ends on IV, which leads softly back to I (the plagal move) [C from S12]. So each pass sounds like it is going somewhere and the restart is welcome; one source describes it as never fully resolving and never hanging in mid-air [P S1c].
- **Every rotation works**, so a verse can start on I and a chorus on vi with the same chords [P S1].

**How melodies sit on it**
- **Chord notes on step 1 of each bar**, and usually on step 9 [P S17]. In C: bar 1 C E G, bar 2 G B D, bar 3 A C E, bar 4 F A C.
- **The home note C fits three bars out of four** (C, Am, F) [C from the chord notes]. Over the G bar, move to B or D; holding C over G is a deliberate rub that wants to fall to B [A].
- **The high point** of the tune usually comes in bar 3 or bar 4 of a four-bar loop, then it falls back to start again [A].
- Tiny example in C (generic, for the basics only):
  `E4 1-4, D4 5-6, C4 7-8, E4 9-12, G4 13-16 | D4 1-8, B3 9-12, D4 13-16 | C4 1-4, E4 5-8, A4 9-16 | A4 1-4, G4 5-6, F4 7-8, C4 9-16`
  Steps 1 and 9 of every bar are chord notes [C: E/E over C, D/B over G, C/A over Am, A/C over F].

**Three keys that suit the app's note range.** The tune sounds sit at about C4 to C6 and the bass sounds at about C1 to C4 (ours, the sound library's ranges); the buzz detunes as it rises [P S5], so bass roots are kept low, in octave 2 or below [A]. Keys with no or one sharp or flat keep scale lock's picture simple for a beginner [A].

| Key | Chords (I V vi IV) | Chord notes | Bass roots | Home note for the tune |
|---|---|---|---|---|
| C major | C G Am F | C E G / G B D / A C E / F A C | C2 G2 A2 F2 | C4 or C5, tune C4 to C6 |
| G major | G D Em C | G B D / D F# A / E G B / C E G | G2 D2 E2 C2 | G4, tune D4 to G5 |
| F major | F C Dm Bb | F A C / C E G / D F A / Bb D F | F2 C2 D2 Bb2 | F4, tune C4 to F5 |

- **The sad version** for the app's "Sad" key shortcut: start on vi. In A minor, `Am F C G` - the same chords as C major [P S1, C].
- The three keys are [A]: chosen for the reasons above, not from a source. D major (one more sharp) would also fit the ranges [C: D4 to D6 inside C4 to C6 apart from the top tone].

**The recipe**
- **Tempo:** 120 (ours: D0k's ruling, 6 December 2026). No published range for pop was read for this document.
- **Key:** C major (ours, the starter's).
- **Chords:** I V vi IV, one a bar; the vi turn for a second section.
- **Bass:** the root on beats 1 and 3, with a pickup note a step from the next bar's root (ours, the starter tune's habit; the pickup follows the walking idea in 1.5 [P S14]).
- **Drums:** Rock 1, a plain backbeat (ours).
- **Form:** an 8-bar A and an 8-bar B that answers it (ours); verse, chorus, verse, chorus, bridge, chorus for a full song [P S18].
- **On the chip:** a clear steady lead on one tone channel, the chords as a short chord pattern on the second, the bass on the third; the drums ride on the channels between notes [A].
- **Lesson recipe:**
  - Key C major; tempo 120 is not a row of section 2's table, so the lesson either plays it by a mixed run or uses 125.05 (6 frames) [C: 120 / 125.05 = 0.96]; see section 5, point 3.
  - Chords: `C | G | Am | F | C | G | Am | F` (Pop twice).
  - Bass: Steady roots, or Root and fifth. Drums: Rock 1.
  - Melody shape: chord notes on steps 1 and 9; bars 1-4 a phrase that peaks in bar 3 and ends on a note of F; bars 5-8 the same start, higher in bar 7, ending on C held.

### 3.2 Game loop

- **Tempo:** 120 to 160 [A]. Ours: "fast, 8 bars, loops cleanly".
- **Scales:** major and major pentatonic for open-air levels; natural minor for caves and danger [A].
- **Chords:** `I - bVII - IV - I` (the app's Adventure); `I - IV - V - I`; `vi - IV - V - I` [A].
- **Bass:** walking or octave jumps, busy and bouncy (Walking) [A].
- **Drums:** Game loop 1, K `X...X...X...X...` S `....X.......X...` H `.x.x.x.x.x.x.x.x` (ours).
- **Melody:** a short catchy idea, repeated; the end of the loop must flow back into its start in key, metre and tempo [P S34]; a short loop tires the ear, so give it some contrast inside, tense against calm [P S34].
- **Form:** one 8- or 16-bar loop, or A and B parts that loop together; the join should be hard to hear [P S34].
- **On the chip:** arpeggio chords, a square lead, drums riding on the other parts; short loops were also how games saved memory [P S34].
- **Lesson recipe:**
  - Key C major; tempo 150.1 (5 frames a step).
  - Chords: `C | C | Bb | F | C | C | Bb | G` (Adventure, with bar 8 on V so the loop pulls back to bar 1) [A].
  - Bass: Walking. Drums: Game loop 1 all eight bars.
  - Melody shape: a 2-bar bouncy idea (short notes, one leap up), played again in bars 3-4 with its end changed; bars 5-6 repeat bars 1-2; bars 7-8 climb in steps and stop one step below the tune's first note, so the loop joins.

### 3.3 Demo tune

- **Tempo:** 125 (ours); 6 frames a step at 50 Hz is the trackers' familiar default speed [A for "familiar"; C: 125.05].
- **Scales:** natural minor, with the raised seventh borrowed for a major V [A].
- **Chords:** `i - bVI - bVII - V` (the app's Boss fight); `i - bVI - bIII - bVII`; `i - iv - bVII - bIII` [A].
- **Bass:** buzz bass in octave jumps (Octave pulse).
- **Drums:** Breakbeat 2, K `X.....x...X.....` S `....X.......X.o.` H `xoxoxoxoxoxoxoxo` (ours).
- **Melody:** long lead notes with vibrato and slides, broken by fast runs; an echo part behind the lead [A; echo P S16].
- **Form:** an intro of arpeggios alone, then bass, then drums; 16-bar sections; a breakdown before the last section [A; build P S19].
- **On the chip:** this is the chip's home style: buzz bass, arpeggio chords, a lead with echo, drums sharing channels. The AY scene of the Spectrum 128K and its clones still makes this music [P S35].
- **Lesson recipe:**
  - Key A minor; tempo 125.05 (6 frames).
  - Chords: `Am | F | G | E | Am | F | G | E` (Boss fight twice).
  - Bass: Octave pulse. Drums: Breakbeat 2 in bars 1-7, Snare roll in bar 8.
  - Melody shape: bars 1-4 two long notes a bar, climbing from the root towards the fifth; bars 5-8 the same start, then bars 7-8 break into quick runs down to the E chord's G# (allowed under that chord) and stop.

### 3.4 Rock band

- **Tempo:** 100 to 140 [A].
- **Scales:** major; minor pentatonic for riffs; major with a flat seventh (Mixolydian) for a bluesy major [A].
- **Chords:** `I - V - vi - IV` (Pop) [P S1]; `I - IV - V - I`; `I - bVII - IV - I` [A].
- **Bass:** eighth notes on the root, locked to the kick (Eighth pulse) [A].
- **Drums:** Rock 1, K `X.......x.x.....` S `....X.......X...` H `x.x.x.x.x.x.x.x.` (ours); a crash on the first beat of a chorus (Crash in).
- **Melody:** a 1- or 2-bar riff repeated; the chorus tune sits higher, with longer notes, than the verse [P S36].
- **Form:** intro, verse, chorus, verse, chorus, bridge, chorus, outro [P S18].
- **On the chip:** a guitar chord as root, fifth and octave (a power chord, no third) in a chord pattern [P S25 for the chord; A for the chip voicing]; buzz bass; crash and snare on the hiss.
- **Lesson recipe:**
  - Key G major; tempo 125.05 (6 frames).
  - Chords: `G | D | Em | C | G | D | C | G` (Pop, then a closing turn) [A].
  - Bass: Eighth pulse. Drums: Rock 1, Crash in at bar 5.
  - Melody shape: bars 1-2 a riff of short notes around the root and the note below it, repeated in bars 3-4; bars 5-8 higher and longer notes, falling back to land on G at bar 8.

### 3.5 Little orchestra

- **Tempo:** 70 to 120 [A].
- **Scales:** major, sometimes minor [A].
- **Chords:** `I - bVII - IV - I` (Adventure); `I - IV - V - I`; `I - vi - IV - V` [A].
- **Bass:** root and fifth (cellos and basses); timpani on the key's I and V notes, since they have a pitch and support the harmony [P S41].
- **Drums:** March, K `X.......X.......` S `x.x.xxx.x.x.xxx.` (ours), or timpani alone.
- **Melody:** strings carry the tune; a flute doubling it an octave higher adds weight [P S41]. Phrases in question-and-answer pairs (1.4) [P S12].
- **Form:** A B A, 8-bar phrases [A].
- **On the chip:** slow held chord patterns as the string section; a doubled lead (chord pattern 0, 12) for flute and strings [A].
- **Lesson recipe:**
  - Key C major; tempo 93.8 (8 frames).
  - Chords: `C | F | C | G | C | F | G | C` (bar 4 open, bar 8 closed) [P S12 for the pairing].
  - Bass: Root and fifth. Drums: March, or none with a timpani hit on step 1 of bars 4 and 8.
  - Melody shape: a singing line of mostly steps and long notes; bars 1-4 rise and stop on a note of G (open); bars 5-8 start the same and fall to C on step 1 of bar 8, held (closed).

### 3.6 Folk tune

- **Tempo:** jigs felt in two beats a bar; 100 to 125 felt beats a minute [A].
- **Metre:** jigs 6/8, six eighths felt as two beats; reels 4/4 in running eighths [P S32].
- **Scales:** major and major pentatonic; the Dorian and Mixolydian modes are common in Irish and Scottish tunes [A: not confirmed by the sources read].
- **Chords:** `I - IV - I - V`; `I - IV - V - I`; `I - bVII - I` for a Mixolydian tune [A].
- **Bass:** a drone, or root and fifth (Root and fifth; 6/8 form `R.....5.....` [A]).
- **Drums:** Jig (12 steps), K `X.....X.....` S `...o.....o..` H `x.x.x.x.x.x.` (ours).
- **Melody:** running notes in groups of three, mostly steps; long-short (4 steps + 2) figures [A].
- **Form:** two 8-bar parts, A and B, each played twice (AABB) [P S32].
- **On the chip:** fiddle and whistle sounds with a quick slide-in as an ornament; drone bass [A].
- **Lesson recipe** (12 steps a bar, 6/8):
  - Key G major; tempo 100 felt beats (5 frames a step) [C: 500.2 / 5].
  - Chords: `G | C | G | D | G | C | D | G` [A]; this is the A part, played twice.
  - Bass: Root and fifth (6/8). Drums: Jig.
  - Melody shape: running groups of three, mostly up and down the scale; bars 1-4 end on D (open); bars 5-8 start like bars 1-2 and then step down to G.

### 3.7 Lullaby

- **Tempo:** slow, 60 to 80 [P S40, low authority; S11 "slow"].
- **Metre:** usually 3/4 or 6/8, a rocking motion [P S11].
- **Scales:** major; a narrow range, mostly within an octave and often within a fifth or sixth, mostly steps [P S11, S40].
- **Chords:** mostly tonic and dominant: `I - V - I`; `I - IV - V - I` [P S11, S40].
- **Bass:** root and fifth, soft (Root and fifth; 3/4 form `R...5...5...`).
- **Drums:** none or very soft: the Lullaby beat, or Waltz at low loudness.
- **Melody:** short, simple, repeated phrases; long pauses between them [P S11].
- **Form:** a short verse sung again and again, with a returning refrain [P S40].
- **On the chip:** music box and soft bass; no buzz needed [A].
- **Lesson recipe** (3/4, 12 steps a bar, 4 steps a beat):
  - Key C major; tempo 75.0 (10 frames).
  - Chords: `C | C | G | G | C | F | G | C` [A].
  - Bass: Root and fifth (3/4). Drums: Waltz at soft, or none.
  - Melody shape: rocking two-note sways (a step down and back) within a sixth; bars 1-4 end on D (open); bars 5-8 the same sway, ending on C held for the whole of bar 8; a rest at the end of bars 2 and 6.

### 3.8 Synthwave

- **Tempo:** sources differ: 85 to 110, 95 to 135, 100 to 140 [P S28].
- **Scales:** natural minor, almost always [P S28].
- **Chords:** `i - bVI - bIII - bVII` (the app's Synthwave; called the classic move) [P S28]; `i - bVI - bVII` [A]; `i - iv - bVI - bVII` [A].
- **Bass:** a steady pulsing or arpeggiated synth bass (Octave pulse) [P S28].
- **Drums:** kick four on the floor or on 1 and 3, a big gated snare on 2 and 4 [P S28]. Synthwave 1, K `X...X...X...X...` S `....X.......X...` H `xoxoxoxoxoxoxoxo` (ours).
- **Melody:** long held lead notes over a moving arpeggio [P S28 for the arpeggio; A for the long notes].
- **Form:** an arpeggio intro, verse, chorus, a lead solo, an outro that fades [A].
- **On the chip:** the arpeggio is a chord pattern; the buzz plays the octave bass; a hiss snare with a hard cut sounds gated by itself [A].
- **Lesson recipe:**
  - Key A minor; tempo 107.2 (7 frames).
  - Chords: `Am | F | C | G | Am | F | C | G` (Synthwave twice).
  - Bass: Octave pulse. Drums: Synthwave 1, Synth tom fill in bar 8.
  - Melody shape: long notes, four to eight steps each; bars 1-4 a slow rise from the root to the fifth; bars 5-8 start higher and fall, ending on a note of G (B or D) so the loop sounds open.

### 3.9 Darkwave

- **Tempo:** 110 to 140 [A].
- **Scales:** natural minor; melancholy [P S29].
- **Chords:** `i - bVI - iv - v` (the app's Darkwave); `i - bVII - bVI - bVII`; a two-chord `i - v` [A].
- **Bass:** melodic, often carrying the tune, high on the instrument and driving [P S29].
- **Drums:** a dry drum machine [P S29, low authority]. Darkwave 1, K `X.......X.......` S `....X.......X...` R `x.x.x.x.x.x.x.x.` (ours).
- **Melody:** sparse, few notes, low, repeated; the bass is the hook [P S29; A for "sparse"].
- **Form:** a bass riff intro, verse, chorus, an instrumental with the bass riff [A].
- **On the chip:** the bass in octave 3 so it reads as a tune; a cold pad as a slow chord pattern [A].
- **Lesson recipe:**
  - Key A minor; tempo 125.05 (6 frames).
  - Chords: `Am | F | Dm | Em | Am | F | Dm | Em` (Darkwave twice).
  - Bass: Eighth pulse, then the learner moves every fourth note up an octave to make it sing [A].
  - Drums: Darkwave 1.
  - Melody shape: the Tune comes in only at bar 5: one long note a bar, falling slowly by steps.

### 3.10 Sci-fi

- **Tempo:** 85 to 140 (ours, [A]).
- **Sound:** electronic and unfamiliar timbres; the theremin's gliding, wavering line still says robots and spaceships [P S31].
- **Scales:** natural minor with a flattened second for strangeness (the Sci-fi set's bII) [A]; the tritone (6 semitones) for unease [P S30].
- **Chords:** `i - bII - i - bVII` (the app's Sci-fi); `i - bVI` held for long stretches; `I - II` (a major chord a step up, a floating effect) [A].
- **Bass:** a low drone that moves rarely (Steady roots, or a held note) [A].
- **Drums:** Sci-fi pulse, K `X.......X.......` S `....X.......X...` H `xxxxxxxxxxxxxxxx` (ours, blip hat).
- **Melody:** slow notes that slide in and waver (vibrato); a few wide leaps; long silences [P S31 for the theremin; A for the rest].
- **Form:** drone and pad first, the pulse joins later, an alarm or sweep marks each change [A].
- **On the chip:** the slowly moving buzz drone, the open-fifth Star pad, Transmission blips (ours).
- **Lesson recipe:**
  - Key A minor; tempo 93.8 (8 frames).
  - Chords: `Am | Bb | Am | G | Am | Bb | Am | G` (Sci-fi twice).
  - Bass: Steady roots. Drums: none in bars 1-4, Sci-fi pulse in bars 5-8 (the build).
  - Melody shape: enters at bar 3; held notes with a slide in; a leap up of a fifth, then slow steps down; the Bb chord's Bb as the one strange note in bar 6.

### 3.11 Trance

- **Tempo:** 130 to 140 [P S39]; 125 to 150 [P S21]. Only 125.05 and 150.1 are rows of section 2's table [C].
- **Scales:** natural minor [A].
- **Chords:** `i - bVII - bVI - bVII` (the app's Trance); `i - bVI - bIII - bVII`; `vi - IV - I - V` [A].
- **Bass:** on the offbeats between kicks, or rolling sixteenths; the offbeat bass keeps out of the kick's way [P S21b].
- **Drums:** kick on every beat, open hat on the offbeats [P S21]. Four on the floor, K `X...X...X...X...` P `....X.......X...` H `x.x.x.x.x.x.x.x.` O `..x...x...x...x.` (ours).
- **Melody:** a repeated one-bar figure of fast plucked notes following the chords; an anthem lead in long notes over it [A].
- **Form:** phrases of 16 or 32 beats; a build-up, then a breakdown without drums focused on the tune, then the drop; snare rolls announce the big moments [P S21].
- **On the chip:** the offbeat bass and the kick take turns, so no ducking is needed [C from S21b]; fast arpeggio parts [A].
- **Lesson recipe:**
  - Key A minor; tempo 125.05 (6 frames) for the lesson [A]; the starter's 136 is between rows (section 5, point 3).
  - Chords: `Am | G | F | G | Am | G | F | G` (Trance twice).
  - Bass: Offbeat. Drums: Four on the floor bars 1-7, Build-up in bar 8.
  - Melody shape: one bar of sixteenth-step plucks rising through the chord's notes, repeated in every bar with the same rhythm and moved to fit each chord.

### 3.12 Drum and bass

- **Tempo:** 160 to 180 [P S39]; most around 170 to 176, 174 the usual reference [P S20b].
- **Scales:** natural minor [A].
- **Chords:** `i - i - bVI - bVII` (the app's Drum and bass); `i - bVI`; one chord held for 8 bars [A].
- **Bass:** long, deep notes; the "Reese" bass is two slightly detuned saw waves drifting in and out of phase [P S20b].
- **Drums:** the two-step: kick on beat 1, snare on beats 2 and 4, a second kick just before the second snare [P S20]. Drum and bass 1, K `X.........X.....` S `....X.......X...` H `x.x.x.x.x.x.x.x.` (ours); a half-time feel puts the snare on beat 3 [P S20].
- **Melody:** sparse: pads and long notes over fast drums [A].
- **Form:** a long intro for mixing, a drop, a breakdown, a second drop [A; drops P S19].
- **On the chip:** the Reese is close to a buzz with a tone tuned slightly off it (the app's Buzz chorus); fast hiss for snare and hats [A].
- **Lesson recipe:**
  - Key F minor; tempo 187.6 (4 frames) for the lesson, 7.8% over 174 [C: 187.6 / 174 = 1.078]; the starter's 172 is between rows (section 5, point 3).
  - Chords: `Fm | Fm | Db | Eb | Fm | Fm | Db | Eb` (Drum and bass twice).
  - Bass: Rolling. Drums: Drum and bass 1 in bars 1-4, Drum and bass 2 (2 bars) twice in bars 5-8.
  - Melody shape: very few notes: one long note every two bars, rising slowly, the last one held over bar 8.

### 3.13 Italo disco

- **Tempo:** about 108 to 125; sources call it unhurried [P S22].
- **Scales:** minor keys common, not universal [P S22b].
- **Chords:** `i - iv - bVII - bIII` (the app's Italo); circular minor loops [P S22b]; `i - bVI - bVII` [A].
- **Bass:** sequenced, octave-hopping [P S22b; one source only].
- **Drums:** drum machine, handclaps [P S22, S8]. Disco 2, K `X...x...X...x...` P `....X.......X...` H `xoxoxoxoxoxoxoxo` O `..x...x...x...x.` (ours).
- **Melody:** catchy and simple; bright arpeggios above [P S22].
- **Form:** a sequenced bass intro, verse, chorus, an instrumental break on the arpeggio, long extended versions [A].
- **On the chip:** octave bass on the buzz, a bright arpeggio pattern, clap on the hiss [A].
- **Lesson recipe:**
  - Key A minor; tempo 125.05 (6 frames), the row nearest the starter's 118.
  - Chords: `Am | Dm | G | C | Am | Dm | G | C` (Italo twice).
  - Bass: Octave pulse. Drums: Disco 2.
  - Melody shape: a catchy 2-bar hook of short repeated notes with a jump up on its last note, played four times; the fourth time ends on the root instead of jumping.

### 3.14 Baroque

- **Tempo:** 60 to 110 (ours, [A]).
- **Texture:** a bass line plus chords filled in by a keyboard (the continuo, usually a harpsichord) under one or two tunes [P S33].
- **Scales:** major and minor [A].
- **Chords:** chains of falling fifths, one of the period's commonest patterns: `I - IV - vii - iii - vi - ii - V - I` [P S33]; the falling lament `i - bVII - bVI - V` [P S2]; `I - V - vi - iii` (the app's Baroque) [A].
- **Bass:** steady, moving every beat, often by step (Walking) [A].
- **Drums:** none.
- **Melody:** running notes; a short figure repeated one step lower each time (a sequence) over the falling chords [P S33 for sequences; A for the melodic use]; trills [A].
- **Form:** two halves, each repeated (AABB) [A].
- **On the chip:** pure tones; three independent lines are a natural fit for three channels [A].
- **Lesson recipe:**
  - Key D major; tempo 93.8 (8 frames), the row nearest the starter's 96.
  - Chords: `D | A | Bm | F#m | G | D | A | D` (Baroque, then a closing V-I).
  - Bass: Walking. Drums: none.
  - Melody shape: one 4-step figure, repeated each bar starting one step lower as the chords fall; bars 7-8 climb to D, held.

### 3.15 Spooky

- **Tempo:** 60 to 100 (ours, [A]).
- **Scales:** minor, chromatic notes, the tritone; minor and diminished chords [P S30].
- **Chords:** `i - bVI - iv - V` (the app's Spooky); `i - bVII - bVI - V` [P S2]; `i - bII` [A].
- **Bass:** slow root and fifth, or a creeping line down by semitones [A].
- **Drums:** Spooky walk, K `X.......x.......` L `....x.......x...` O `..............o.` (ours).
- **Melody:** unpredictable; sudden jumps between high and low [P S30]; slow wobble; long silences [A].
- **Form:** short; a hiss intro; a repeated phrase that changes a little each time [A].
- **On the chip:** hiss swells, a wobbling lead, a buzz drone [A].
- **Lesson recipe:**
  - Key D minor; tempo 75.0 (10 frames).
  - Chords: `Dm | Bb | Gm | A | Dm | Bb | Gm | A` (Spooky twice).
  - Bass: Root and fifth. Drums: Spooky walk.
  - Melody shape: one long note every two beats, creeping up; in bar 4 a sudden jump of a tritone up to the A chord's C#, then silence; bars 5-8 the same creep, ending low and alone after a rest.

### 3.16 Fanfare

- **Tempo:** 100 to 125 (ours, [A]).
- **What it is:** a short ceremonial flourish for brass, often with percussion; tunes built on the major triad, with heroic dotted rhythms [P S10].
- **Scales:** major [P S10].
- **Chords:** `I - IV - V - I` (the app's Fanfare); `I - V - I`; `I - bVI - bVII - I` [A].
- **Bass:** root and fifth [A].
- **Drums:** March, with snare rolls (ours); timpani.
- **Melody:** the chord's own notes (1, 3, 5, 8), dotted long-short rhythms (3 steps + 1), repeated notes, a held top note at the end [P S10 for the triad and the dotted rhythm; A for the rest].
- **Form:** short, 8 to 16 bars, often leading into something bigger [A].
- **On the chip:** a square wave already sounds brassy; chord stabs; hiss snare rolls [A].
- **Lesson recipe:**
  - Key Bb major; tempo 107.2 (7 frames).
  - Chords: `Bb | Eb | F | Bb | Bb | Eb | F | Bb` (Fanfare twice).
  - Bass: Root and fifth. Drums: March in bars 1-7, Snare roll in bar 8.
  - Melody shape: only chord notes on strong steps; a dotted figure repeated; bars 1-4 climb the triad and hold; bars 5-8 climb again, higher, ending on a long Bb.

### 3.17 Funk

- **Tempo:** about 100 [P S39]; one tempo table gives 120 to 125 [P S39]; the app's range is 95 to 115 (ours, [A]), leaning to the first.
- **What marks it:** the first beat of the bar ("the One") hit hard, with syncopated sixteenths; a single chord held for a long time, the rhythm doing the work [P S24].
- **Chords:** dominant sevenths and ninths; a minor seventh swapping with a dominant seventh a fourth up (Am7 to D7) [P S24]. Progressions: `i7 - IV7` (the app's Funk, Em to A); one `I7` vamp [P S24]; `i7 - iv7` [A].
- **Bass:** syncopated sixteenths; often the hook [P S24]. The app's Funky.
- **Drums:** sixteenth hats [P S24]. Funk 1, K `X..x..x...x..x..` S `....X..o.o..X..o` H `xxxxxxxxxxxxxxxx` (ours).
- **Melody:** short rhythmic bursts, lots of rests, minor pentatonic [A]. Busy drums and busy bass together tip it towards fusion, so one stays simple [P S24].
- **Form:** a long vamp, then a second section on another chord, a break [A].
- **On the chip:** sixteenth hats keep the hiss busy, so the snare and hats share it; short chord stabs [A].
- **Lesson recipe:**
  - Key E minor; tempo 107.2 (7 frames).
  - Chords: `Em | A | Em | A | Em | A | Em | A` (Funk twice).
  - Bass: Funky, with the note on step 1 at full loudness.
  - Drums: Funk 1.
  - Melody shape: 2- or 3-note stabs from E minor pentatonic in the gaps of the bass; often a rest on step 1; the same 1-bar rhythm all the way, the notes changing in bars 5-8.

### 3.18 Blues

- **Tempo:** 60 to 90 in one guide, 55 to 160 centred on 100 in another [P S39]; the app's range 60 to 110 (ours, [A]) covers both centres.
- **Form:** twelve bars, `I I I I | IV IV I I | V IV I V` [P S3]; the "quick change" puts IV in bar 2 [P S3]. An eight-bar blues also exists; the IV usually arrives in bar 3 [P S3b]; one common form is `I - V - IV - IV - I - V - I - V` [P S3c].
- **Feel:** shuffle, a triplet with the middle note left out (long-short) [P S27].
- **Chords:** dominant sevenths [P S27].
- **Scales:** the blue notes, the flattened third, fifth and seventh, over major chords [P S27].
- **Bass:** boogie, alternating fifths and sixths, from boogie-woogie piano [P S27]. The app's Boogie, `R..3..5..6..`.
- **Drums:** Shuffle (12 steps), K `X.....X.....` S `...X.....X..` H `x.xx.xx.xx.x` (ours).
- **Melody:** a short call, the same call again, an answer: one phrase per four bars [A]. Minor pentatonic over major chords [P S27 for the blue notes].
- **Form in use:** the 12-bar form round and round, solos taking turns [A].
- **On the chip:** the 12-step shuffle grid; boogie bass on the buzz [A].
- **Lesson recipe** (8-bar blues, 12 steps a bar, 3 steps a beat):
  - Key: A major chords, the Tune's scale lock on A minor so the blue C is allowed (section 5, point 4); tempo 90.9 (11 frames), the row nearest the starter's 92.
  - Chords: `A | E | D | D | A | E | A | E` [P S3c].
  - Bass: Boogie. Drums: Shuffle.
  - Melody shape: a short call in bars 1-2, then a rest; a similar call in bars 3-4; the call again in bars 5-6; bars 7-8 answer it and land on A.

### 3.19 Reggae and ska

- **Tempo:** reggae 60 to 90 [P S39]; one guide gives 105 to 140 [P S23], probably counting double time [A]; one drop is slower than ska, and the encyclopedia's own example is set at 80 [P S6]. Ska 130 to 160 (ours, [A]).
- **Drums:** one drop: kick and snare (often a cross-stick click) together on beat 3, beat 1 left empty [P S6]. One drop (reggae), K `........X.......` S `........X.......` H `x.x.x.x.x.x.x.x.` (ours); Ska, K `X.......X.......` S `....X.......X...` H `..x...x...x...x.` (ours).
- **Chords:** short, clipped chords on the offbeats (the "skank") [P S23, S7]. Progressions: `I - IV - V - IV` (the app's Reggae); `I - IV`; `I - V` [A].
- **Bass:** reggae sparse and syncopated; ska walking, accented on the offbeat [P S23, S7].
- **Melody:** relaxed, starting after beat 1, lots of space [A]; in ska the horns lead [P S7].
- **Form:** verse and chorus, long instrumental versions with parts dropping out [A].
- **On the chip:** offbeat stabs (Stabs, offbeats) on the Chords; a deep buzz bass [A].
- **Lesson recipe** (reggae):
  - Key G major; tempo 83.4 (9 frames), the row nearest the starter's 80.
  - Chords: `G | C | D | C | G | C | D | C` (Reggae twice); Chords pattern Stabs on the offbeats.
  - Bass: Root and fifth. Drums: One drop.
  - Melody shape: a short phrase that starts after step 1 and leaves the second half of the bar empty; repeated in bars 3-4 a little higher; bars 5-8 repeat bars 1-4 with a longer last note.

### 3.20 Metal

- **Tempo:** 100 to 160 [P S39]; faster styles go well beyond [P S25b].
- **Chords:** power chords, root and fifth with no third, so they stay clear under distortion [P S25].
- **Scales:** mostly minor modes [P S25]; Phrygian, a minor scale with a flattened second, is the one most tied to metal [P S25].
- **Progressions:** `i - bVI - bVII - i` (the app's Metal); `i - bII - i` (Phrygian) [P S25]; `i - bVII - bVI - V` [P S2].
- **Bass:** doubles the guitar riff [A].
- **Drums:** the gallop, an eighth then two sixteenths, often on a double kick [P S9]. Metal 1, K `XxXxXxXxXxXxXxXx` S `....X.......X...` C `X...............` (ours).
- **Melody:** a low riff on the root with gallop rhythm; a lead with fast runs [P S9; A for the lead].
- **Form:** riff intro, verse, chorus, solo, a heavy slow section [A].
- **On the chip:** power chords as chord pattern 0, 7, 12; buzz bass for weight; a tone kick so the hiss stays free for the snare and crash [A].
- **Lesson recipe:**
  - Key E minor; tempo 150.1 (5 frames).
  - Chords: `Em | C | D | Em | Em | C | D | Em` (Metal twice).
  - Bass: Eighth pulse, then edited into the gallop (notes on steps 1, 3 and 4 of each beat) [P S9 for the rhythm].
  - Drums: Metal 1.
  - Melody shape: a 1-bar riff in gallop rhythm low around E, G and A, repeated; bar 4 and bar 8 end on a high held note. The Phrygian F needs scale lock off (section 5, point 5).

### 3.21 Lo-fi beats

- **Tempo:** 60 to 85, about 80 the sweet spot [P S26b]; 70 to 90 [P S39].
- **Chords:** seventh and ninth chords from jazz; `ii7 - V7 - Imaj7` the commonest; `I - vi - ii - V` turnarounds [P S26]. Progressions: `ii - V - I - vi` (the app's Lo-fi); `ii7 - V7 - Imaj7`; `Imaj7 - vi7 - ii7 - V7` [P S26].
- **Bass:** root and fifth, laid back [A].
- **Drums:** dusty boom-bap drums [P S26]; swung (ours). Lo-fi swing (12 steps), K `X.....x.X...` S `...X.....X..` H `x.ox.ox.ox.o` (ours).
- **Melody:** a few notes, repeated; the sevenths and ninths of the chords [A].
- **Form:** a 4- or 8-bar loop repeated with small changes [A].
- **On the chip:** a seventh chord needs four notes, so a 4-note chord pattern on one part; warbling keys (ours, Lo-fi keys) [A].
- **Lesson recipe** (12 steps a bar, 3 steps a beat):
  - Key C major; tempo 77.0 (13 frames).
  - Chords: `Dm | G | C | Am | Dm | G | C | Am` (Lo-fi twice).
  - Bass: Root and fifth. Drums: Lo-fi swing.
  - Melody shape: two or three notes a bar, each where possible the chord's seventh or ninth (the note that makes it sound jazzy); a rest on step 1 in most bars; bars 5-8 repeat bars 1-4 with one note changed.

---

## 4. What beginners get wrong first

| Mistake | One-line cure |
|---|---|
| The tune wanders and nothing repeats [P S36] | Play your first two bars again, and change only the ending. |
| Every step has a note [P S36] | Leave the end of each phrase empty: that gap is where the answer goes. |
| Clashing notes on the beat [P S17] | Put a note of the chord on step 1 of every bar. |
| Verse and chorus sound the same [P S36] | Make the chorus higher, with longer notes. |
| Everything busy at once [P S36] | Let one part be busy at a time; the others hold or rest. |
| The song stops on a chord that does not sound finished [P S12] | End on the home chord, with the tune on the home note. |
| The loop has a bump where it repeats [P S34] | Make the last bar lead into the first: the same key, and a note near the first one. |
| Tune and bass in the same octave [A] | Keep the tune at least an octave above the bass. |
| A buzz bass that sounds out of tune [P S5] | Keep buzz notes low; the buzz drifts as it goes up. |
| Every note at full loudness [A] | Loud on the beat, softer between; echoes softer still. |

---

## 5. Where the app and the research disagree

Read from the app's starters (their key, tempo, metre, chord set and Fill for me patterns) and its first five starter tunes, as they stand on 6 December 2026. Each point says what the research says, what the app does, and what a ruling would settle.

**Notes, scales and chords**

1. **Lullaby: major research, minor chord set.** The sources give 3/4 or 6/8, a major key and mostly I and V [P S11, S40]. The Lullaby starter is now 3/4 in C at 72, with no beat (ours), which agrees on metre, tempo (60 to 80 [P S40]) and drums. The app's own beat notes still give the Lullaby a 16-step (4/4) beat, while the starter itself is 3/4 with none. Its chord set is still Sad ballad, `i - iv - i - V`, a minor set, under a key written as C major. Ruling wanted: a major tonic-dominant set (for example `I - IV - V - I`, or the recipe's `C | C | G | G | C | F | G | C` [A]), or keep minor and say the key is C minor.
2. **Rock band: key and chord set disagree.** The starter is E minor with the Pop set, which is a major set (I V vi IV). The research's rock is major or minor pentatonic over major-key chords [A]; the recipe uses G major. Ruling wanted: a major key (G, or E major) for the Pop set, or a minor set for E minor.
3. **Tempos between the rows of section 2.** The app now plays any tempo by mixing step lengths (section 2), so a starter between rows keeps its exact tempo. But the lesson recipes use one step length, so lesson and starter differ:
   - Four-chord pop: D0k ruled 120 (6 December 2026); its starter tune still plays at 107.2, and 120 needs a mixed run on both machines (section 2: 120.05 on the 128K, 120.07 on the Pentagon [C]).
   - Trance 136 (lesson 125.05), Drum and bass 172 (lesson 187.6), Italo disco 118 (lesson 125.05), Baroque 96 (lesson 93.8), Reggae 80 (lesson 83.4), Lullaby 72 (lesson 75.0), Synthwave 108 (lesson 107.2), Little orchestra 108 (lesson 93.8), Fanfare 116 (lesson 107.2), Funk 104 (lesson 107.2), Spooky 76 (lesson 75.0), Sci-fi 90 (lesson 93.8), Rock band 120 (lesson 125.05), Darkwave 120 (lesson 125.05) (ours for the starters).
   - At 3 steps a beat: Blues 92 (lesson 90.9; the rows are 90.9 and 100.0 [C: 1000.4 / 11 and / 10]) and Lo-fi beats 80 (lesson 77.0; the rows are 77.0 and 83.4 [C: 1000.4 / 13 and / 12]). Folk tune's 116 in 6/8 is also between rows (point 10).
   - The Reggae starter tune itself plays at 83.4, and the Synthwave tune at 107.2, while their starters say 80 and 108.
   - Ruling wanted: lessons follow the starters' exact tempos (mixed runs, with a possible slight swing [A] that nobody has listened for yet), or starters move to a row.
4. **Blue notes against scale lock.** Blues sources put the flattened third, fifth and seventh over major chords [P S27]. In A, those are C, Eb and G. None is a note of the A, D or E triads, so scale lock on A major blocks all three, and the rule that a chord's own notes are allowed under it (ours) does not save them. G would be saved only by an A7 chord, and the chord sets have no sevenths (point 6). The blues recipe sets the Tune's lock to A minor while the chords stay major: that allows C and G, but still not Eb. Ruling wanted: a blues scale for scale lock (A C D Eb E G), the lock on A minor as the recipe says, or the lock off for the Blues tune.
5. **Phrygian F in metal.** Metal's most typical mode has a flattened second [P S25]: F in E minor. Scale lock on E minor blocks it, and no Metal chord contains it. The Metal starter tune uses F#, so it agrees with the lock. Ruling wanted on whether a lesson may ask for the lock to be off.
6. **No seventh chords in the chord sets.** Lo-fi, funk and blues sources centre on sevenths and ninths [P S26, S24, S27]; every chord set holds major and minor triads only (ours). A 4-note chord pattern can play a seventh by hand. Ruling wanted: add seventh qualities to the Lo-fi, Funk and Blues sets, or leave sevenths to the melody (as the Lo-fi recipe does).

**Starters against the recipes**

7. **Darkwave:** starter E minor at 120; recipe A minor at 125.05. The research does not prefer either key; the darkwave tempo range 110 to 140 is [A]. Low weight.
8. **Little orchestra:** starter D major at 108 with Adventure (`I - bVII - IV - I`); recipe C major at 93.8 with `I - IV - I - V / I - IV - V - I`, built on the question-and-answer pairing [P S12]. The orchestra progressions are all [A], so this is a choice, not a correction.
9. **Folk tune: chord set.** The starter uses the Pop set (I V vi IV); the research's folk progressions are `I - IV - I - V` and `I - IV - V - I` [A]. Low weight, as both are [A].
10. **Folk tune: what 116 counts.** The starter is 6/8, 2 steps a beat, at 116 (ours). If 116 counts felt (dotted quarter) beats, it is inside the research's 100 to 125 [A] and between the rows 100.0 and 125.05 [C: 500.2 / 5 and 500.2 / 4]. If it counts eighths, a felt beat is 38.7 a minute [C: 116 / 3], far too slow for a jig. Question: which does the Tempo box count in 6/8?
11. **Reggae and ska starter tune, B part.** Its B part is the ska answer "at twice the feel" of 83.4, which is 166.8 felt [C: 2 x 83.4], just above the app's own ska range of 130 to 160 [A]. Low weight; worth a listen.
12. **Bass octave.** The research keeps bass roots in octave 2 or below [A]; the first five starter tunes put many roots in octave 1. That agrees with the reason (the buzz drifts as it rises [P S5]). No conflict; noted only because the recipes' tables show octave 2.

**Sources that disagree with each other, or are thin**

13. **Reggae tempo:** 60 to 90 [P S39] against 105 to 140 in one guide [P S23]; the gap is probably half-time against double-time counting [A]. Kept 60 to 90.
14. **Funk tempo:** about 100 [P S39] against 120 to 125 in another table [P S39]. The app's 95 to 115 [A] follows the first.
15. **Italo disco's octave bass** is not on the encyclopedia page (S8); it comes from one genre guide (S22b). Kept, as one source.
16. **Folk modes and lo-fi swing amounts** were not found in the sources read; marked [A].

**Not yet measured**

17. **Ten minutes a lesson** has never been timed. One beginner entering one recipe while timed would settle it; until then each recipe is kept to 8 chords, one Fill for me, one beat and about 16 to 32 tune notes [A].
18. **Tempo shown for 12-step bars.** A 12-step bar is 4 steps a beat in 3/4, 6 in 6/8 (felt) and 3 in a shuffle. The recipes give frames a step and the felt-beat tempo; how the Tempo box shows them needs deciding (and point 10 depends on it).

---

## Appendix A. Sources

All read 5 December 2026 unless marked. "Full" means the page itself was read; "extract" means only the search engine's extract of it was read.

| Id | Source | Address | Read |
|---|---|---|---|
| S1 | Wikipedia, I-V-vi-IV progression | https://en.wikipedia.org/wiki/I%E2%80%93V%E2%80%93vi%E2%80%93IV_progression | full |
| S1b | Open Music Theory, chord schemas (pop) | https://viva.pressbooks.pub/openmusictheory/chapter/4-chord-schemas/ | extract |
| S1c | Musician Goods, why pop songs use the same four chords | https://musiciangoods.com/blogs/music-theory/why-pop-songs-use-same-four-chords | extract |
| S2 | Wikipedia, Andalusian cadence | https://en.wikipedia.org/wiki/Andalusian_cadence | full |
| S3 | Wikipedia, Twelve-bar blues | https://en.wikipedia.org/wiki/Twelve-bar_blues | full |
| S3b | Wikipedia, Eight-bar blues | https://en.wikipedia.org/wiki/Eight-bar_blues | extract |
| S3c | MuseScore chord progression player, 8-bar blues | https://musescore.com/tools/chord-progression-player/8-bar-blues | extract |
| S4 | Wikipedia, General Instrument AY-3-8910 | https://en.wikipedia.org/wiki/General_Instrument_AY-3-8910 | full |
| S5 | Furnace documentation, AY envelope guide | https://tildearrow.org/furnace/doc/latest/9-guides/envelope.html | full (prose guide; no code read) |
| S6 | Wikipedia, One drop rhythm | https://en.wikipedia.org/wiki/One_drop_rhythm | full |
| S7 | Wikipedia, Ska | https://en.wikipedia.org/wiki/Ska | full |
| S8 | Wikipedia, Italo disco | https://en.wikipedia.org/wiki/Italo_disco | full |
| S9 | Wikipedia, Heavy metal gallop | https://en.wikipedia.org/wiki/Heavy_metal_gallop | full |
| S10 | Wikipedia, Fanfare | https://en.wikipedia.org/wiki/Fanfare | full |
| S11 | Wikipedia, Lullaby | https://en.wikipedia.org/wiki/Lullaby | full |
| S12 | Musicnotes, cadences in music theory | https://www.musicnotes.com/blog/cadences-in-music-theory-the-4-types-explained/ | extract |
| S13 | Wikipedia, Cadence; Plagal cadence | https://en.wikipedia.org/wiki/Cadence ; https://en.wikipedia.org/wiki/Plagal_cadence | extract |
| S14 | Yamaha Hub, how to construct walking basslines | https://hub.yamaha.com/guitars/bass/how-to-construct-walking-basslines | extract |
| S15 | Wikipedia, Chiptune | https://en.wikipedia.org/wiki/Chiptune | extract |
| S15b | MusicRadar, chiptune-style arpeggio | https://musicradar.com/how-to/how-to-create-an-insanely-fast-chiptune-style-arpeggio | extract |
| S16 | Renoise forum, 90s composer tricks: echoes | https://forum.renoise.com/t/90s-composer-tricks-echos-etc/46181 | extract |
| S17 | iZotope, writing a melody for a chord progression; LANDR, melody | https://www.izotope.com/en/learn/how-to-write-a-melody-for-your-chord-progression.html ; https://blog.landr.com/melody | extract |
| S18 | Wikipedia, Song structure; MusicRadar, anatomy of an arrangement | https://en.wikipedia.org/wiki/Song_structure ; https://musicradar.com/tuition/tech/anatomy-of-an-arrangement-song-sections-explained-636608 | extract |
| S19 | Cymatics, EDM song structure; SampleFocus, EDM song structure | https://cymatics.fm/blogs/production/edm-song-structure ; https://samplefocus.com/blog/edm-song-structure-an-essential-guide/ | extract |
| S20 | MusicRadar, six jungle and drum and bass grooves | https://www.musicradar.com/how-to/how-to-program-6-different-jungle-and-drum-n-bass-grooves | extract |
| S20b | EDMProd, what is drum and bass | https://www.edmprod.com/what-is-drum-and-bass/ | extract |
| S21 | Wikipedia, Trance music | https://en.wikipedia.org/wiki/Trance_music | extract |
| S21b | The Producer School, five bass patterns of hard house and trance | https://theproducerschool.com/blogs/featured-blogs/5-essential-bass-patterns-that-define-hard-house-and-trance-music | extract |
| S22 | Bandcamp Daily, Italo-disco starter kit; Red Bull Music Academy, Italo disco | https://daily.bandcamp.com/lists/italo-disco-list ; https://daily.redbullmusicacademy.com/2013/06/italo-disco-feature/ | extract |
| S22b | Melodigging, deep Italo disco | https://www.melodigging.com/genre/deep-italo-disco | extract |
| S23 | Soundbrenner, one drop | https://www.soundbrenner.com/blogs/articles/one-drop | extract |
| S24 | Wikipedia, Funk; Soundbrenner, funk groove | https://en.wikipedia.org/wiki/Funk ; https://www.soundbrenner.com/blogs/articles/funk-groove | extract |
| S25 | Guitar World, the Phrygian mode in metal; Berklee Today, basics of metal bass lines | https://guitarworld.com/lessons/metal-life-how-use-dark-sound-phrygian-mode-s-flatted-intervals ; https://www.berklee.edu/berklee-today/fall-2015/The-Basics-of-Metal-Bass-Lines | extract |
| S25b | Wikipedia, Power metal; Thrash metal | https://en.wikipedia.org/wiki/Power_metal ; https://en.wikipedia.org/wiki/Thrash_metal | extract |
| S26 | Splice, lo-fi chord progressions | https://splice.com/blog/lo-fi-chord-progressions/ | extract |
| S26b | Native Instruments, lo-fi hip hop beats | https://www.native-instruments.com/blogs/blog/lo-fi-hip-hop-beats | extract |
| S27 | Wikiversity, Blues basics; Guitar World, shuffle rhythm patterns | https://en.wikiversity.org/wiki/Blues_basics ; https://www.guitarworld.com/lessons/blues-power-shuffling-shuffle-rhythm-patterns | extract |
| S28 | EDMProd, what is synthwave; Orphiq, what is synthwave | https://www.edmprod.com/what-is-synthwave/ ; https://orphiq.com/resources/what-is-synthwave | extract |
| S29 | Melodigging, dark wave; Sweetwater, post-punk bass lines | https://www.melodigging.com/genre/dark-wave ; https://www.sweetwater.com/insync/killer-post-punk-bass-lines/ | extract |
| S30 | Splice, horror music elements; Scientific American, horror movie music | https://splice.com/blog/music-production-elements-horror-themes ; https://www.scientificamerican.com/article/how-composers-make-horror-movie-music-sound-terrifying/ | extract |
| S31 | ACMI, electric sound in sci-fi; Minnick, Distant Ecologies (UC Davis, 2022) | https://www.acmi.net.au/stories-and-ideas/electric-sound-sci-fi/ ; https://escholarship.org/uc/item/9jc8m1mm | extract |
| S32 | FolkWorks, guide to Irish tune types; McNeela, five types of Irish tunes | https://folkworks.org/article/guide-to-irish-tune-types/ ; https://blog.mcneelamusic.com/understanding-the-five-main-types-of-irish-tunes/ | extract |
| S33 | Wikipedia, Basso continuo; Gettysburg College, falling-fifth sequence; Puget Sound, circle of fifths | https://en.wikipedia.org/wiki/Basso_continuo ; https://musictheory.sites.gettysburg.edu/?p=1792 ; https://musictheory.pugetsound.edu/mt21c/CircleOfFifths.html | extract |
| S34 | Game Developer, rethinking the audio loop; conference slides, compositional techniques of chiptune music | https://gamedeveloper.com/audio/rethinking-the-audio-loop-in-games ; https://de.slideshare.net/snazzyhoppy/compositional-techniques-of-chiptune-music | extract |
| S35 | Spectrum museum, beeper music; World of Spectrum, Project AY | https://spectrum.sncmuseum.org/en/history/beeper-music-one-channel-many-notes/ ; https://worldofspectrum.org/projectay/index.htm | extract |
| S36 | Sonicbids, songwriting errors; Thomann, ten songwriting mistakes; Secrets of Songwriting, common mistakes | https://blog.sonicbids.com/7-songwriting-errors-that-could-ruin-your-song ; https://www.thomann.de/blog/en/learn/songwriting-10-common-mistakes-and-how-to-avoid-them/ ; https://www.secretsofsongwriting.com/2016/07/29/songwriting-round-up-5-most-common-mistakes-to-avoid/ | extract |
| S37 | MusicRadar, quick guide to pentatonic scales; Fender, A minor pentatonic | https://musicradar.com/how-to/a-super-quick-guide-to-pentatonic-scales ; https://www.fender.com/articles/scales/a-minor-pentatonic-guitar-scale | extract |
| S38 | musictheory.net lessons; Columbia, major and minor triads; Open Music Theory fundamentals | https://www.musictheory.net/lessons ; https://ccnmtl.columbia.edu/projects/majmin/lessons/10217.html ; https://pressbooks.nebraska.edu/openmusictheory/part/fundamentals/ | extract |
| S39 | Genre tempo guides: Mubert's genre BPM guide, Orphiq's BPM chart and BeatKitchen's genre landscape (trance 130 to 140, drum and bass 160 to 180, lo-fi 70 to 90); Musical U's tempo tables (reggae 60 to 90, metal 100 to 160, funk 120 to 125); Digital DJ Pool's 2026 BPM guide, after Native Instruments (funk about 100); Envato Tuts+ (blues 60 to 90); Audiotool's lexicon (blues 55 to 160, centre 100) | addresses not recorded with the app's style notes | read 26 November 2026, not re-read |
| S40 | Melodigging, lullaby | https://www.melodigging.com/genre/lullaby | extract, low authority |
| S41 | GameDev.net, brief guide to orchestration; Alan Belkin, orchestration notes | https://gamedev.net/tutorials/audio/music-and-sound-fx/a-brief-guide-to-orchestration-r2718 ; https://alanbelkinmusic.com/?p=624 | extract |

Machine figures (frame rates and frame lengths) come from the app's own hardware reference, which cites the published processor clocks and frame lengths of the 128K and the Pentagon.

**Not used:** tracker manuals, player source code, any song's notes or words. Songs named by sources (S1, S2) are not quoted here. No web search was made to finish this document: every figure below was either carried from the draft with its tag or computed from figures already published.

---

## Appendix B. Figures register

| Figure | Value | Tag | Working or source |
|---|---|---|---|
| **Machine and tempo** | | | |
| 128K frame rate | 50.02 a second | C | 3,546,900 / 70,908. Was tagged P (citing the app's register) in the draft |
| Pentagon frame rate | 48.83 a second | C | 3,500,000 / 71,680 |
| Pentagon slower than 128K at the same step length | 2.4% | C | 1 - 48.83 / 50.02. Was A ("slightly slower, not looked up") in the draft |
| Tempo at 4 steps a beat, 128K | 750.3 / frames a step | C | 50.02 x 60 / 4 |
| Tempo at 4 steps a beat, Pentagon | 732.4 / frames a step | C | 48.83 x 60 / 4 |
| Tempo at 3 steps a beat, 128K | 1000.4 / frames a step | C | 50.02 x 60 / 3 |
| Tempo at 3 steps a beat, Pentagon | 976.6 / frames a step | C | 48.83 x 60 / 3 |
| Jig felt-beat tempo, 128K | 500.2 / frames a step | C | 50.02 x 60 / 6 |
| Step at 125 bpm | 120 ms | C | 6 / 50.02 |
| 120 bpm, frames a step, 128K | 6.253 | C | 750.3 / 120 |
| 120 bpm by a run of 6, 6, 6, 7, 128K | 120.05 | C | 750.3 / 6.25 |
| 120 bpm, frames a step, Pentagon | 6.104 | C | 732.4 / 120 |
| 120 bpm by nine 6s and one 7, Pentagon | 120.07 | C | 732.4 / 6.1 |
| Alternating 5 and 6 frames, 128K | 136.4 bpm | C | 750.3 / 5.5 |
| Alternating 4, 4, 5 frames, 128K | 173.2 bpm | C | 750.3 / 4.333 |
| Mixed-run unevenness heard as swing | possibly | A | not listened for |
| Drum and bass lesson against 174 | 7.8% fast | C | 187.6 / 174 |
| Pop lesson at 125.05 against 120 | 4% fast | C | 125.05 / 120 = 1.042 |
| Folk 116 read as eighths | 38.7 felt beats | C | 116 / 3 |
| Reggae tune's B part felt tempo | 166.8 | C | 2 x 83.4 |
| Arpeggio cycle, 3 notes, 1 frame each, 128K | 16.7 a second | C | 50.02 / 3 |
| **Note ranges** | | | |
| Tune range | C4 to C6 | ours | the sound library's ranges |
| Bass range | C1 to C4 | ours | the sound library's ranges |
| Bass roots in octave 2 or below | C2 to B2 and lower | A | the buzz detunes as it rises [P S5] |
| Echo loudness | about half the Tune's | A | to be tuned by ear |
| **Published tempo ranges** | | | |
| Trance | 130-140; 125-150 | P | S39; S21 |
| Drum and bass | 160-180; 170-176, 174 usual | P | S39; S20b |
| Synthwave | 85-110, 95-135, 100-140 | P | S28 |
| Italo disco | about 108-125 | P | S22 |
| Funk | about 100; 120-125 | P | S39 (two guides) |
| Blues | 60-90; 55-160, centre 100 | P | S39 (two guides). The draft gave "60 to 110 [P]"; 60-110 is the app's own range [A] |
| Reggae | 60-90; 105-140; example at 80 | P | S39; S23; S6 |
| Metal | 100-160 | P | S39 |
| Lo-fi | 60-85 (80 sweet spot); 70-90 | P | S26b; S39 |
| Lullaby | 60-80 | P | S40 (low authority) |
| **Assumed tempo ranges** | | | |
| Game loop | 120-160 | A | |
| Rock | 100-140 | A | |
| Little orchestra | 70-120 | A | |
| Folk (felt beats) | 100-125 | A | |
| Darkwave | 110-140 | A | |
| Sci-fi 85-140, Baroque 60-110, Spooky 60-100, Fanfare 100-125, Ska 130-160, Funk 95-115, Blues 60-110, Italo 110-125 | as listed | A | ours, the app's style ranges |
| Four-chord pop | 120 | ours | D0k's ruling, 6 December 2026; no published range read |
| **Lessons** | | | |
| Ten-minute entry | 8 chords, 1 fill, 1 beat, 16-32 notes | A | not timed |

**The guesses that carry weight.**
- **Ten minutes a lesson** decides how big every lesson is, and it has never been timed (section 5, point 17).
- **The rock, darkwave and game loop tempo ranges** are [A] and set the lesson tempos for three starters.
- **Whether a mixed run of step lengths is heard as swing** [A] decides whether lessons can simply follow the starters' exact tempos (section 5, point 3). One listen at 120 and 136 on each machine would settle it.
- **The echo loudness** (about half) is a guess the Echo sound will want tuned by ear.
