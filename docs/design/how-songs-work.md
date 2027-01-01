# How songs work: the guide's words (BGN-021)

1 January 2027. Accepted by the design side; the rulings of 1 January 2027 (page titles, bar and beat references, the pre-chorus line, "roughly", "many songs", "Often," and the lesson links) apply over the text below. The words of the seven short guide pages under Help, in the order BGN-021 gives, each with its examples written as data a build job can turn into a song, then the table of lesson links.

How to read this file:

- **The page text** is what the user reads. It is in plain words, UK English, short sentences; `{app}` is the name. Word counts are for the page text only (title, subtitle and prose), not the example tables or the notes under them.
- **Page titles are the lessons' own words** ("Read more: Chords" opens the page titled Chords), with a subtitle that carries the fuller BGN-021 topic.
- **Every example plays on the page and opens in the editor.** Each is either a short pattern (a table of notes) or a built-in song with the bars and tracker rows to look at.
- **Example tables.** Step is the step in the bar where the note starts (1 to 16, or 1 to 12 in a three-steps-a-beat bar). Length is in steps. Note names are as the song data writes them (C4, F#2; C4 is the C an octave below C5). Part is the Simple part (Tune, Chords, Bass, Drums). Rows count 16 a bar from row 0 (12 a bar for a three-steps-a-beat song); see question 2.
- **Sources.** Facts come from `music-theory.md` and `song-making.md` (research, 19 December 2026), as corrected by `research-2026-12-review.md`, and from `docs/research/songwriting.md` section 1, which both research files build on. The source lines under each page are for the design side and are not shown to the user. Every note and chord was checked against those files and against the song data in `src/presets/starter-tunes.js` and `src/presets/beats.js` (read 1 January 2027).

---

## Page 1. Notes

*Notes and scales*

Music is made of notes. Each note has a name from A to G. Between most of them sit in-between notes called sharps and flats, written # and b. C# ("C sharp") is a little higher than C. Db ("D flat") is a little lower than D, and is the same note as C#. That makes 12 different notes. Then the names start again.

When the names start again you have gone up an **octave**: from C4 to C5, say. The number tells you which octave. The higher note shakes the air twice as fast, so the two sound like the same note, one higher.

A **scale** is a set of notes from the 12 that sound right together. Most songs keep to the notes of one scale. That scale is the song's **key**. Its first note is the key note, or "home".

- The **major** scale sounds bright and happy. In C it is C D E F G A B, the white keys of a piano.
- The **minor** scale sounds darker or sadder. A minor uses the same seven notes as C major, but starts and ends on A.
- The **pentatonic** scale keeps just five notes: C D E G A in C major, or A C D E G in A minor. It leaves out the two notes most likely to clash, so it is hard to play a wrong note with it.

In {app}, scale lock keeps the notes you write inside the song's key. You can turn it off whenever you want a note from outside.

Try it: play the C major scale below, then the A minor one. They share every note, but each one feels as if it has a different home.

*Words: 294 (counted with awk, whitespace-separated, subtitle included).*

### Examples (plays on the page, opens in the editor)

**1a. The C major scale, up one octave.** One bar, Tune.

| Step | Note | Length |
|---|---|---|
| 1 | C4 | 2 |
| 3 | D4 | 2 |
| 5 | E4 | 2 |
| 7 | F4 | 2 |
| 9 | G4 | 2 |
| 11 | A4 | 2 |
| 13 | B4 | 2 |
| 15 | C5 | 2 |

**1b. The A minor scale: the same notes, a new home.** One bar, Tune.

| Step | Note | Length |
|---|---|---|
| 1 | A3 | 2 |
| 3 | B3 | 2 |
| 5 | C4 | 2 |
| 7 | D4 | 2 |
| 9 | E4 | 2 |
| 11 | F4 | 2 |
| 13 | G4 | 2 |
| 15 | A4 | 2 |

**1c. A minor pentatonic, up and back.** One bar, Tune.

| Step | Note | Length |
|---|---|---|
| 1 | A3 | 2 |
| 3 | C4 | 2 |
| 5 | D4 | 2 |
| 7 | E4 | 2 |
| 9 | G4 | 2 |
| 11 | E4 | 2 |
| 13 | D4 | 2 |
| 15 | C4 | 2 |

**1d. An octave.** One bar, Tune: C4 at step 1 for 8 steps, C5 at step 9 for 8 steps.

Sources: songwriting.md 1.1 (names, 12 notes, octave, major, natural minor, relative pair, pentatonic, examples 1a and 1c); music-theory.md 5.1 (major 0 2 4 5 7 9 11, natural minor 0 2 3 5 7 8 10, pentatonics 0 2 4 7 9 and 0 3 5 7 10; checked: 1b is A plus 0 2 3 5 7 8 10 = A B C D E F G). C# and Db as one note: the chip plays equal-tempered notes only (music-theory.md 9.2). The mood words are descriptions, not rules (music-theory.md 5.1). Scale lock and turning it off: BGN-006.

---

## Page 2. Rhythm

*Rhythm and beats*

The **beat** is the steady pulse you tap your foot to. Beats are grouped into **bars**. Most songs count four beats a bar. Waltzes and lullabies count three. Jigs count two big beats, each split into three.

**Tempo** is how fast the beats go, counted in beats a minute. Around 120 feels like walking briskly. Around 80 feels calm.

In {app} each bar is split into 16 **steps**, four to a beat. A note can last any number of steps:

- 16 steps: the whole bar.
- 8 steps: half a bar.
- 4 steps: one beat.
- 2 steps: half a beat.
- 1 step: a quarter of a beat.

Some steps count more than others. Step 1, the start of the bar, is the strongest. Step 9, halfway, comes next, then steps 5 and 13. Notes on strong steps sound important. Notes between the beats sound lighter.

**Drums** give a song its rhythm. Most beats are built from three sounds:

- the **kick**, a low thump, often on beat 1;
- the **snare** or clap, a sharp crack, often on beats 2 and 4 (steps 5 and 13);
- the **hi-hat**, a short tick that keeps time between them.

Change where those hits land and you change the style. A kick on every beat is dance music. Kick and snare taking turns, with a busy hi-hat, is rock. A **shuffle** splits each beat into three and plays long-short, long-short, so the music swings.

The drum grid under the roll has a box for each step. Click a box to add a hit. Or pick a ready-made beat from the Beats menu and change it.

*Words: 279 (counted with awk, whitespace-separated, subtitle included).*

### Examples (plays on the page, opens in the editor)

**2a. Note lengths in one bar.** One bar, Tune, at 120 beats a minute.

| Step | Note | Length |
|---|---|---|
| 1 | G4 | 4 |
| 5 | G4 | 2 |
| 7 | A4 | 2 |
| 9 | B4 | 8 |

**2b. A rock beat: the built-in beat Rock 1.** One bar, Drums, 16 steps (x = hit).

| Drum | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Kick | x | | | | | | | | x | | x | | | | | |
| Snare | | | | | x | | | | | | | | x | | | |
| Hi-hat | x | | x | | x | | x | | x | | x | | x | | x | |

(The kick at step 1 is the beat's loud hit, X in `src/presets/beats.js`; steps 9 and 11 are its softer hits.)

**2c. Four on the floor: the built-in beat Disco 1.** One bar, Drums.

| Drum | Steps |
|---|---|
| Kick | 1, 5, 9, 13 |
| Snare | 5, 13 |
| Closed hi-hat | 1, 5, 9, 13 |
| Open hi-hat | 3, 7, 11, 15 |

**2d. A shuffle: the built-in song Blues, block A, bars 1 and 2** (rows 0 to 23; 12 steps a bar, three a beat). Listen to the Tune's long-short pairs (2 steps then 1) over the Shuffle beat.

Sources: songwriting.md 1.2 (beat, bar, 4/4, 3/4, 6/8, the 16-step bar, the lengths table, strong steps 1, 9, 5, 13, example 2a); music-theory.md 8 (16-step grid with beats on 1, 5, 9, 13; four on the floor with kick on 1, 5, 9, 13, clap on 5 and 13, open hat on 3, 7, 11, 15; rock as kick and snare alternating with running eighth hat; shuffle as a triplet feel). The walking and calm tempo words are descriptive, not sourced figures (see the figures note at the end).

---

## Page 3. Chords

*Chords and how they fit together*

A **chord** is two or more notes played together. The simplest chord has three notes. Start on any note of the scale, skip one, take the next, skip one, take the next. For C that gives C, E and G. The first note is the chord's **root** and gives it its name.

Chords come in two main colours:

- **Major** chords sound bright. C major is C E G.
- **Minor** chords sound darker. A minor, written Am, is A C E.

Only the middle note makes the difference. In a major chord it is four small steps (semitones) above the root; in a minor chord it is three.

You can build a chord on every note of the key. In C major the chords are C, Dm, Em, F, G, Am and a tense one, Bdim. Musicians often number them with Roman numerals: C is I (one), F is IV (four), G is V (five), Am is vi (six; small letters mean minor). The numbers let the same pattern work in any key.

A row of chords is a **progression**. Most songs repeat a few chords every two, four or eight bars. How the row ends matters:

- ending on G then C (V then I) sounds finished, like a full stop;
- ending on G (V) sounds like a question, waiting for an answer.

Add one more note to a chord and you get a **seventh** chord: G7 is G B D F. Sevenths sound richer, and blues, funk and lo-fi use them a lot.

In {app} the chord track above the roll holds one chord a bar. Click a chord to change it, and Fill for me rewrites the Bass and Chords parts to fit.

*Words: 294 (counted with awk, whitespace-separated, subtitle included).*

### Examples (plays on the page, opens in the editor)

**3a. Major, then minor.** Two bars, Chords, each chord held a whole bar as a fast run (see Channels).

| Bar | Chord | Notes heard | Part |
|---|---|---|---|
| 1 | C | C4 E4 G4 | Chords |
| 2 | Am | A3 C4 E4 | Chords |

**3b. Four chords that make hundreds of songs: the built-in song Four-chord pop, block A, bars 1 to 4** (rows 0 to 63): C, G, Am, F (I, V, vi, IV). Then **block B, bars 1 to 4** (rows 0 to 63 of B): the same four chords turned round, Am, F, C, G, start on the minor chord and sound sadder. This is the Four-chord pop lesson's own skill.

**3c. Open, then closed.** Eight bars, one chord a bar, Chords held, Bass on the root.

| Bar | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|---|
| Chord | C | F | C | G | C | F | G | C |
| Bass (root, whole bar) | C2 | F2 | C2 | G2 | C2 | F2 | G2 | C2 |

Bars 1 to 4 end open, on G. Bars 5 to 8 end closed, G then C.

**3d. Seventh chords: the built-in song Blues, block A, bars 1 to 4** (rows 0 to 47): A7 (A C# E G), E7 (E G# B D), D7, D7 (D F# A C).

Sources: songwriting.md 1.3 (triad as root, third, fifth; major third 4 semitones, minor 3, fifth 7 in both; the chords of C major with numerals; G7 = G B D F; sevenths in funk, blues, lo-fi; example 3a) and 1.4 (progressions repeat every 2, 4 or 8 bars; V to I finished; ending on V open; example 3c). music-theory.md 6 (tonic and dominant; V7 strengthens a cadence). Four-chord pop is I V vi IV in A and vi IV I V in B (starter-tunes.js). Blues chords as stored: A7, E7, D7, D7 (starter-tunes.js). "Hundreds of songs" is the page's plain way of saying the four-chord loop is one of the two most studied named patterns (music-theory.md 6); see question 5.

---

## Page 4. Bass

*Bass lines*

The **bass** is the lowest part of a song. It does two jobs at once. It tells your ear which chord is playing, and it locks in with the drums to push the rhythm along.

The safest bass note is the chord's **root**: C under a C chord, A under an Am. Playing the root at the start of the bar, on step 1, makes the chord clearest. The next safest note is the **fifth**, the chord's top note: G under C.

From those two notes come most bass lines:

- **Steady roots**: the root on every beat.
- **Root and fifth**: the root for half a bar, then the fifth.
- **High and low pulse**: the root and the same note an octave up, taking turns quickly.
- **Walking**: one note a beat, moving through the chord, with the last note of the bar one step away from the next chord's root, so the bass seems to walk into it.

That last trick works with any pattern. Just before the chord changes, play a note one step above or below the new root. The ear hears it lean into the next bar. A step of one semitone leans hardest.

Keep the bass low and the tune high, so they do not get in each other's way. A bass line can also be a tune of its own, answering the main one.

In {app}, Fill for me writes a bass line for every bar from the chord track. Pick a pattern from its list, then change any note by hand. Notes you change are kept when the chords change.

*Words: 271 (counted with awk, whitespace-separated, subtitle included).*

### Examples (plays on the page, opens in the editor)

All four over C, one bar, Bass.

**4a. Steady roots.** C2 at steps 1, 5, 9 and 13, 4 steps each.

**4b. Root and fifth.** C2 at step 1 for 8 steps, G2 at step 9 for 8 steps.

**4c. High and low pulse: the built-in song Game loop, block A, bar 1** (rows 0 to 15): C2 and C3 taking turns, 2 steps each, eight notes.

**4d. Walking into the next chord.** Two bars, C then F, Bass.

| Bar | Chord | Step | Note | Length |
|---|---|---|---|---|
| 1 | C | 1 | C2 | 4 |
| 1 | C | 5 | E2 | 4 |
| 1 | C | 9 | G2 | 4 |
| 1 | C | 13 | E2 | 4 |
| 2 | F | 1 | F2 | 16 |

E2 is one semitone below F2.

**4e (optional). Leaning in: the built-in song Four-chord pop, block A, bars 1 to 5** (rows 0 to 79). Each bar's last Bass note leans into the next root: A1 into G1, B1 into A1, G1 into F1, B1 into C2 (a semitone).

Sources: songwriting.md 1.5 (bass plays the chord's lowest note and locks with the drums; root safest, fifth next; steady, root and fifth, octave and walking patterns with their examples; E2 a semitone below F2). music-theory.md 3 (root on beat one outlines the chord most clearly; approach notes a whole step or a half step from the target). song-making.md 7 (the bass implies harmony and rhythm; a bass line can act as a second melody). The list names are the app's own (strings-write-en.js: Steady roots, Root and fifth, High and low pulse, Walking; songwriting.md calls the third one "Octave pulse", its old name). "Bass and tune in the same octave" is a beginner mistake in songwriting.md 4 (as listed in song-making.md 0). "Notes changed by hand are kept": BGN-007. "A semitone leans hardest" is the page's plain form of the chromatic approach note in music-theory.md 3; see question 6.

---

## Page 5. Melody

*Writing a melody*

The **melody**, or tune, is the part people remember and hum. In {app} it is the Tune part. Chip music leans on its tune more than most, because the chip's sounds are plain. A good tune does a lot of the work.

A few habits make tunes easier to write and to remember:

- **Mostly steps, a few leaps.** Moving to the next note of the scale sounds smooth. A jump sounds bold. After a big jump, the tune usually turns back the other way.
- **Chord notes on strong steps.** On step 1 and step 9, pick a note from the chord underneath. Between them, any note of the scale can join them up.
- **Repeat, then change the end.** Play a short idea, play it again, then change only its last bar. A repeated rhythm is what people remember first.
- **Question and answer.** Write four bars that end on a note away from home, like a question. Then write four that end on the home note, like an answer.
- **Leave gaps.** Rests let the other parts, and the listener, breathe. A tune that never stops is hard to remember.

A good place to start: pick your chords first, put a chord note on step 1 of each bar, and join them with short steps. Then play it back and change whatever you do not like. You cannot break anything: Undo brings back what you had.

*Words: 242 (counted with awk, whitespace-separated, subtitle included).*

### Examples (plays on the page, opens in the editor)

**5a. Question and answer.** Four bars, Tune, with a held Chords part. Bar 1 (C) then bar 2 (G) ask; bar 3 (C) then bar 4 (C) answer.

| Bar | Chord | Step | Note | Length |
|---|---|---|---|---|
| 1 | C | 1 | E4 | 2 |
| 1 | C | 3 | G4 | 2 |
| 1 | C | 5 | A4 | 2 |
| 1 | C | 7 | G4 | 6 |
| 2 | G | 1 | D4 | 8 |
| 3 | C | 1 | E4 | 2 |
| 3 | C | 3 | G4 | 2 |
| 3 | C | 5 | A4 | 2 |
| 3 | C | 7 | G4 | 6 |
| 4 | C | 1 | C4 | 8 |

Steps 13 to 16 of bars 1 and 3, and 9 to 16 of bars 2 and 4, are rests. The question ends on D, a note of G (open); the answer ends on C, home (closed).

**5b. Chord notes on strong steps: the built-in song Four-chord pop, block A, bars 1 to 4** (rows 0 to 63). On step 1 and step 9 of each bar the Tune plays a note of that bar's chord: G4 and E5 over C, D5 and D5 over G, C5 and A5 over Am, F5 and C5 over F.

**5c. Repeat, then change the end: the same song, block A, bars 5 to 8** (rows 64 to 127). Bar 5 is bar 1 again; bar 6 starts like bar 2 and ends differently; bars 7 and 8 climb higher, to C6, and settle on C5, the home note.

**5d. Leaps, then steps: the built-in song Game loop, block A, bars 1 and 2** (rows 0 to 31). Bar 1 jumps between the notes of the C chord (C5, E5, G5, E5, C6, G5, E5); bar 2 comes down by step (E5, D5, C5), does it again, and ends with a leap up to G5.

Sources: song-making.md 7 (chip music relies on melodies because the timbres are plain), 6 (chord tones on strong beats, passing notes on weak beats; pick chords, chord tones on strong beats, connect with scale notes, repeat a rhythm; the 8 bars as a question that ends unsettled and an answer that ends firmly). songwriting.md 1.6 (steps and leaps; repeated rhythm remembered first; repeat an idea and change its end; call and answer; land on chord notes on strong steps; leave space; example 5a, checked: D is a note of G, G B D). music-theory.md 7 (after a large leap listeners expect a turn back, gap-fill; period as two 4-bar phrases). Note: songwriting.md tags "most memorable tunes are mostly steps" as [A]; the page gives it as a habit, not a rule, and the turn-back after a leap is the sourced part (music-theory.md 7, S19). 5b checked in starter-tunes.js: every step-1 and step-9 note is in its bar's chord.

---

## Page 6. Song structure

*Song structure: intro, verse, chorus and the rest*

A song is built from **sections**, each a few bars long, played in an order. Sections are usually 8 bars, sometimes 4 or 16. In {app} each section is a block on the Song stage, and you can drag blocks into any order.

You can label any block, or any stretch of a part, with what it is. A label never changes a note. It tells {app}'s tools what each part of the song is for, so Fill for me and Check my song can help in the right way. The ready-made labels are:

- **Intro**: the start, often lighter, with fewer drums.
- **Verse**: the main part that comes back, steady.
- **Chorus**: the big moment with the catchiest tune, played the same each time.
- **Bridge**: something new, played once, often before the last chorus.
- **Build-up**: bars that get busier and lead into a big section.
- **Breakdown**: bars with parts taken away, often the drums or bass.
- **Ending**: the close, finishing on the home chord. Some people call it the outro.
- **Fill**: a short drum run, or a few notes, at the end of a section.

For a part, you can also label the **hook** (the bit people sing back), the **melody**, the **bass line**, the **chords** and the **drums**. Or type a name of your own.

A common order is verse, chorus, verse, chorus, bridge, chorus. Game music often just loops one or two sections round and round.

The quickest way to make a section feel bigger is to take something away just before it, then bring it back. If every section plays every part, the song has nowhere to go.

*Words: 286 (counted with awk, whitespace-separated, subtitle included).*

### Examples (plays on the page, opens in the editor)

**6a. A song plan.** Seven blocks, 48 bars, made from the Four-chord pop song's two blocks (A as the verse, B as the chorus) plus two short new ones.

| Block | Label | Bars | Made from |
|---|---|---|---|
| 1 | intro | 4 | Four-chord pop A, bars 1 to 4, Tune and Drums off |
| 2 | verse | 8 | Four-chord pop A |
| 3 | chorus | 8 | Four-chord pop B |
| 4 | verse | 8 | Four-chord pop A |
| 5 | chorus | 8 | Four-chord pop B |
| 6 | bridge | 4 | Four-chord pop B, bars 1 to 4, Drums off |
| 7 | chorus | 8 | Four-chord pop B |

**6b. A loop for a game: the built-in song Game loop.** Block A then block B, then back to A for ever. Listen to the join: block B's last bar (rows 112 to 127 of B) leads back into block A's first.

**6c. A fill: the same song, block A, bar 8** (rows 112 to 127). The Drums play a snare roll to mark the end of the section. The built-in song Four-chord pop does the same in block B, bar 8.

**6d. Take away, then bring back.** The song plan 6a with the Bass and Drums off for the last 2 bars of block 5 (chorus), so the bridge after it feels fresh, then everything back for block 7.

Sources: songwriting.md 1.7 (sections intro, verse, chorus, bridge, outro; ABABCB; usually 8 bars, 4 and 16 common; taking parts away is the quickest way to make the next section bigger; the 48-bar plan, used as 6a). song-making.md 1.1 (pre-chorus; sections usually 8 bars), 1.3 (game loops: loop an exact number of bars, last bar leading into the first), 2 (hook as the bit people sing back), 3 (subtract to lift, often two bars before the new section; a song whose density never changes leaves the listener nowhere to go), 4 (fills at the end of a section). FMT-041 for the ready-made kinds, and the song-labels draft (role table) for each kind's one-line job and "a label never changes a note". The research's "outro" is the app's "ending". The pre-chorus is not a ready-made kind, so the page does not name it; see question 3. "Two bars before" in 6d rests on one guide (song-making.md S21).

---

## Page 7. Channels

*Getting more from three channels*

The sound chip inside the Spectrum has three **channels**, called A, B and C. Each channel plays one note at a time. On top of that there is one **hiss** maker, for drums, and one **buzz** maker, which can play a deep bass. All three channels share those two.

So how does a song play a tune, a bass, chords and drums on three channels? Composers found some tricks, and {app} uses them for you.

- **Chords as a fast run.** Play the chord's notes one after another, so fast they blur into one chord. On a 128K a three-note chord goes round about 17 times a second. That leaves two channels free for the tune and the bass.
- **Taking turns.** When the tune rests, another part can fill the gap. Two ideas share the time instead of the space.
- **Drums borrow a channel.** A drum hit takes a channel for a moment, then gives it back. There is only one hiss maker, so hiss drums take turns too.
- **Echo.** Copy the tune to another channel a few steps later and quieter. It sounds like the tune answering itself.
- **Buzz bass.** The buzz maker plays a rich, deep bass. There is only one, so one part at a time can buzz.
- **A note that moves.** A held note that slides or wobbles keeps a single channel interesting for longer.

In Simple view you write four parts: Tune, Chords, Bass and Drums. {app} works out how to fit them into the three channels. When two parts need the same channel at once, it picks what to keep and tells you what it changed.

*Words: 282 (counted with awk, whitespace-separated, subtitle included).*

### Examples (plays on the page, opens in the editor)

**7a. A chord as a fast run.** One bar, Chords: C4 held 16 steps with the chord pattern 0, 4, 7 (heard as C E G), one frame a note. Then the same bar with the pattern played slowly, 2 steps a note, so it turns back into a tune.

**7b. Taking turns.** One bar.

| Part | Step | Note | Length |
|---|---|---|---|
| Tune | 1 | E4 | 2 |
| Tune | 3 | G4 | 2 |
| Tune | 5 | C5 | 4 |
| Tune | 9 | rest | 8 |
| Bass | 1 | C2 | 8 |
| Bass | 9 | D2 | 2 |
| Bass | 11 | E2 | 2 |
| Bass | 13 | F2 | 2 |
| Bass | 15 | G2 | 2 |

**7c. Echo.** One bar. Tune: C5 at step 1 for 3 steps, E5 at 5 for 3, G5 at 9 for 7. Echo on a second channel, quieter: C5 at 4 for 3, E5 at 8 for 3, G5 at 12 for 5. In the editor this opens as the Tune with Add movement, Echo, as in the Demo tune lesson.

**7d. Buzz bass: the built-in song Blues, block A, bars 1 and 2** (rows 0 to 23). The Bass is a buzz sound, a Boogie line: A1, C#2, E2, F#2, then E1, G#1, B1, C#2.

Sources: songwriting.md 1.8 (three tone channels, one shared noise and one shared envelope; arpeggio chords; slow arpeggio turns back into an ordinary one; parts taking turns [A there, common practice]; drums borrowing a channel [A for the hand-back, which the planner does]; echo by a quieter copy; buzz bass, one at a time; examples 7a, 7b, 7c). music-theory.md 2.2 (three-note chord at one frame a note cycles 16.7 times a second on the 128K [C: 50.02 / 3]; the page says "about 17") and 2.3 (tune, arpeggio, bass as the standard chip layout). song-making.md 7 (one-voice arpeggios leave two voices for bass and melody). The Blues Bass sound is bassBuzz8 with the Boogie pattern (starter-tunes.js). "Tells you what it changed": the planner's report (VCH-010, foundation 1.4). "A note that moves" is the Sci-fi lesson's skill (Add movement on a held Bass note). The echo loudness ("about half") in songwriting.md is [A], so the page says only "quieter".

---

## Lesson links

Each Simple lesson's done card says "Read more: {page}" (`lesson.done.guide`); the page name comes from `lesson.guide.<topic>` (`src/ui/strings-lessons-en.js`), the topic from `src/presets/lessons.js` (read 1 January 2027).

| Lesson | Its topic | "Read more" page name | Guide page it links to |
|---|---|---|---|
| Four-chord pop | chords | Chords | Page 3. Chords |
| Game loop | structure | Song structure | Page 6. Song structure |
| Demo tune | channels | Channels | Page 7. Channels |
| Sci-fi | channels | Channels | Page 7. Channels |
| Drum and bass | rhythm | Rhythm | Page 2. Rhythm |
| Italo disco | chords | Chords | Page 3. Chords |
| Blues | chords | Chords | Page 3. Chords |
| Reggae and ska | chords | Chords | Page 3. Chords |
| Metal | rhythm | Rhythm | Page 2. Rhythm |
| Lo-fi beats | chords | Chords | Page 3. Chords |
| The tracker (Pro) | none | none | none (Pro lessons carry no guide topic) |
| The timeline (Pro) | none | none | none |

**Gaps (a lesson page name with no guide page):** none. All seven names in `lessons.guides` (Notes, Rhythm, Chords, Bass, Melody, Song structure, Channels) have a page.

**The other way round (not gaps, for the design side):** Notes, Bass and Melody are linked from no lesson. Chords is linked from five of the ten.

---

## Figures note (design side)

| Figure | Where | Tag | Working or source |
|---|---|---|---|
| 12 different notes | page 1 | P | songwriting.md 1.1 (S38) |
| Octave: twice as fast | page 1 | P | songwriting.md 1.1 (S38) |
| 16 steps a bar, four a beat | page 2 | P | songwriting.md 1.2; music-theory.md 8 (S20) |
| Strong steps 1, 9, then 5 and 13 | pages 2, 5 | P | songwriting.md 1.2 (S17) |
| "Around 120 feels like walking briskly; around 80 feels calm" | page 2 | A | descriptive words, no source; see question 4 |
| Major third 4 semitones, minor 3 | page 3 | P | songwriting.md 1.3 (S38) |
| Progressions repeat every 2, 4 or 8 bars | page 3 | P | songwriting.md 1.4 (S18) |
| Sections usually 8 bars, 4 and 16 common | page 6 | P | songwriting.md 1.7 (S18); song-making.md 1.1 (S1) |
| Three-note run about 17 times a second, 128K | page 7 | C | 50.02 / 3 = 16.7, music-theory.md 2.2, rounded for the page |
| 48-bar song plan | example 6a | C | 4 + 8 + 8 + 8 + 8 + 4 + 8 = 48 |
| Take away 2 bars before | example 6d | P | song-making.md 3 (S21, one guide) |
| Rows per bar 16 (12 for Blues), counted from 0 | examples | A | assumed display; see question 2 |

No A figure above is a constraint. The two that carry weight on the page are the tempo feel words (page 2) and the row numbering the build job will point at (every song example).

---

## Questions for the design side

1. **Page titles.** The pages are titled with the lessons' words (Notes, Rhythm, Chords, Bass, Melody, Song structure, Channels) so "Read more" and the page match, with BGN-021's fuller topic as a subtitle. Keep that, or title them "Notes and scales", "Rhythm and beats" and so on and change the seven `lesson.guide.*` words to match?
2. **Rows.** The examples give tracker rows counted 16 a bar from row 0 (12 a bar for Blues), in decimal. If the editor shows rows another way (hex, from 1, per block or per song), the build job should restate them; the bars are the firm reference.
3. **Pre-chorus.** The research names the pre-chorus as the usual lift into a chorus (song-making.md 1.1, 5), but it is not one of FMT-041's ready-made kinds. The page leaves it out. Add a line ("a short lift into the chorus; label it with your own name"), or leave it out?
4. **Tempo feel words.** "Around 120 feels like walking briskly. Around 80 feels calm" has no source in the research files. Keep as plain description, find a source, or cut to "Tempo is how fast the beats go, counted in beats a minute"?
5. **"Four chords that make hundreds of songs"** (example 3b title) paraphrases "one of the two most studied named patterns"; the research gives no count. Soften to "four chords that many songs use"?
6. **Two lines rest on thinner ground:** "a step of one semitone leans hardest" (page 4, from the chromatic approach note, music-theory.md 3) and "after a big jump, the tune usually turns back" (page 5, music-theory.md 7, which notes the expectations are partly learned). Keep as habits, or cut?
7. **Example 6a** builds a 48-bar plan from the Four-chord pop blocks with parts switched off. That needs per-block part on/off in the song the page opens. If the song model cannot switch a part off for one block, the build job could write the intro and bridge as new blocks with those parts empty instead. Which?
8. **Pages with no lesson link.** Notes, Bass and Melody are linked from no lesson. Should any lesson point to them (for example Reggae and ska to Bass, or Demo tune to Melody), or is reaching them from Help enough?
