// SPDX-License-Identifier: GPL-3.0-or-later
// The "How songs work" guide's wording (BGN-021), in English: the seven pages
// under Help and the words of their examples, from the design side's words
// (docs/design/how-songs-work.md) with the rulings of 1 January 2027 applied:
// pages are titled by their full topic names, examples point at bars and beats,
// and the tempo, "many songs", "Often," and pre-chorus wording.
// **word** in a line marks a term in bold. {app} is the name from the identity file.
// Loaded with the guide, and with command search (which finds each page), on first use (NFR-008).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  ui.addStrings('en', {
    'guide.name': 'How songs work',
    'guide.pages': 'Pages',
    'guide.play': 'Play',
    'guide.stop': 'Stop',
    'guide.open': 'Open in the editor',
    'guide.example': 'Example',
    'guide.opened': 'Opened "{title}" in the editor.',
    'guide.failed': 'That example could not be made: {reason}',

    // Page 1
    'guide.notes.title': 'Notes and scales',
    'guide.notes.p1': 'Music is made of notes. Each note has a name from A to G. Between most of them sit in-between notes called sharps and flats, written # and b. C# ("C sharp") is a little higher than C. Db ("D flat") is a little lower than D, and is the same note as C#. That makes 12 different notes. Then the names start again.',
    'guide.notes.p2': 'When the names start again you have gone up an **octave**: from C4 to C5, say. The number tells you which octave. The higher note shakes the air twice as fast, so the two sound like the same note, one higher.',
    'guide.notes.p3': 'A **scale** is a set of notes from the 12 that sound right together. Most songs keep to the notes of one scale. That scale is the song\'s **key**. Its first note is the key note, or "home".',
    'guide.notes.l1': 'The **major** scale sounds bright and happy. In C it is C D E F G A B, the white keys of a piano.',
    'guide.notes.l2': 'The **minor** scale sounds darker or sadder. A minor uses the same seven notes as C major, but starts and ends on A.',
    'guide.notes.l3': 'The **pentatonic** scale keeps just five notes: C D E G A in C major, or A C D E G in A minor. It leaves out the two notes most likely to clash, so it is hard to play a wrong note with it.',
    'guide.notes.p4': 'In {app}, scale lock keeps the notes you write inside the song\'s key. You can turn it off whenever you want a note from outside.',
    'guide.notes.p5': 'Try it: play the C major scale below, then the A minor one. They share every note, but each one feels as if it has a different home.',
    'guide.notes.a': 'The C major scale, up one octave.',
    'guide.notes.b': 'The A minor scale: the same notes, a new home.',
    'guide.notes.c': 'A minor pentatonic, up and back.',
    'guide.notes.d': 'An octave.',

    // Page 2
    'guide.rhythm.title': 'Rhythm and beats',
    'guide.rhythm.p1': 'The **beat** is the steady pulse you tap your foot to. Beats are grouped into **bars**. Most songs count four beats a bar. Waltzes and lullabies count three. Jigs count two big beats, each split into three.',
    'guide.rhythm.p2': '**Tempo** is how fast the beats go, counted in beats a minute. Roughly 120 feels like walking briskly. Roughly 80 feels calm.',
    'guide.rhythm.p3': 'In {app} each bar is split into 16 **steps**, four to a beat. A note can last any number of steps:',
    'guide.rhythm.l1': '16 steps: the whole bar.',
    'guide.rhythm.l2': '8 steps: half a bar.',
    'guide.rhythm.l3': '4 steps: one beat.',
    'guide.rhythm.l4': '2 steps: half a beat.',
    'guide.rhythm.l5': '1 step: a quarter of a beat.',
    'guide.rhythm.p4': 'Some steps count more than others. Step 1, the start of the bar, is the strongest. Step 9, halfway, comes next, then steps 5 and 13. Notes on strong steps sound important. Notes between the beats sound lighter.',
    'guide.rhythm.p5': '**Drums** give a song its rhythm. Most beats are built from three sounds:',
    'guide.rhythm.l6': 'the **kick**, a low thump, often on beat 1;',
    'guide.rhythm.l7': 'the **snare** or clap, a sharp crack, often on beats 2 and 4 (steps 5 and 13);',
    'guide.rhythm.l8': 'the **hi-hat**, a short tick that keeps time between them.',
    'guide.rhythm.p6': 'Change where those hits land and you change the style. A kick on every beat is dance music. Kick and snare taking turns, with a busy hi-hat, is rock. A **shuffle** splits each beat into three and plays long-short, long-short, so the music swings.',
    'guide.rhythm.p7': 'The drum grid under the roll has a box for each step. Click a box to add a hit. Or pick a ready-made beat from the Beats menu and change it.',
    'guide.rhythm.a': 'Note lengths in one bar.',
    'guide.rhythm.b': 'A rock beat: the built-in beat Rock 1.',
    'guide.rhythm.c': 'Four on the floor: the built-in beat Disco 1.',
    'guide.rhythm.d': 'A shuffle: the built-in song Blues, block A, bars 1 and 2. Listen to the Tune\'s long-short pairs (2 steps then 1) over the Shuffle beat.',

    // Page 3
    'guide.chords.title': 'Chords and how they fit together',
    'guide.chords.p1': 'A **chord** is two or more notes played together. The simplest chord has three notes. Start on any note of the scale, skip one, take the next, skip one, take the next. For C that gives C, E and G. The first note is the chord\'s **root** and gives it its name.',
    'guide.chords.p2': 'Chords come in two main colours:',
    'guide.chords.l1': '**Major** chords sound bright. C major is C E G.',
    'guide.chords.l2': '**Minor** chords sound darker. A minor, written Am, is A C E.',
    'guide.chords.p3': 'Only the middle note makes the difference. In a major chord it is four small steps (semitones) above the root; in a minor chord it is three.',
    'guide.chords.p4': 'You can build a chord on every note of the key. In C major the chords are C, Dm, Em, F, G, Am and a tense one, Bdim. Musicians often number them with Roman numerals: C is I (one), F is IV (four), G is V (five), Am is vi (six; small letters mean minor). The numbers let the same pattern work in any key.',
    'guide.chords.p5': 'A row of chords is a **progression**. Most songs repeat a few chords every two, four or eight bars. How the row ends matters:',
    'guide.chords.l3': 'ending on G then C (V then I) sounds finished, like a full stop;',
    'guide.chords.l4': 'ending on G (V) sounds like a question, waiting for an answer.',
    'guide.chords.p6': 'Add one more note to a chord and you get a **seventh** chord: G7 is G B D F. Sevenths sound richer, and blues, funk and lo-fi use them a lot.',
    'guide.chords.p7': 'In {app} the chord track above the roll holds one chord a bar. Click a chord to change it, and Fill for me rewrites the Bass and Chords parts to fit.',
    'guide.chords.a': 'Major, then minor.',
    'guide.chords.b': 'Four chords that many songs use: the built-in song Four-chord pop, block A, bars 1 to 4: C, G, Am, F (I, V, vi, IV). Then block B, bars 1 to 4: the same four chords turned round, Am, F, C, G, start on the minor chord and sound sadder.',
    'guide.chords.c': 'Open, then closed. Bars 1 to 4 end open, on G. Bars 5 to 8 end closed, G then C.',
    'guide.chords.d': 'Seventh chords: the built-in song Blues, block A, bars 1 to 4: A7, E7, D7, D7.',

    // Page 4
    'guide.bass.title': 'Bass lines',
    'guide.bass.p1': 'The **bass** is the lowest part of a song. It does two jobs at once. It tells your ear which chord is playing, and it locks in with the drums to push the rhythm along.',
    'guide.bass.p2': 'The safest bass note is the chord\'s **root**: C under a C chord, A under an Am. Playing the root at the start of the bar, on step 1, makes the chord clearest. The next safest note is the **fifth**, the chord\'s top note: G under C.',
    'guide.bass.p3': 'From those two notes come most bass lines:',
    'guide.bass.l1': '**Steady roots**: the root on every beat.',
    'guide.bass.l2': '**Root and fifth**: the root for half a bar, then the fifth.',
    'guide.bass.l3': '**High and low pulse**: the root and the same note an octave up, taking turns quickly.',
    'guide.bass.l4': '**Walking**: one note a beat, moving through the chord, with the last note of the bar one step away from the next chord\'s root, so the bass seems to walk into it.',
    'guide.bass.p4': 'That last trick works with any pattern. Just before the chord changes, play a note one step above or below the new root. The ear hears it lean into the next bar. Often, a step of one semitone leans hardest.',
    'guide.bass.p5': 'Keep the bass low and the tune high, so they do not get in each other\'s way. A bass line can also be a tune of its own, answering the main one.',
    'guide.bass.p6': 'In {app}, Fill for me writes a bass line for every bar from the chord track. Pick a pattern from its list, then change any note by hand. Notes you change are kept when the chords change.',
    'guide.bass.intro': 'All four over C, one bar, Bass.',
    'guide.bass.a': 'Steady roots.',
    'guide.bass.b': 'Root and fifth.',
    'guide.bass.c': 'High and low pulse: the built-in song Game loop, block A, bar 1.',
    'guide.bass.d': 'Walking into the next chord. E2 is one semitone below F2.',
    'guide.bass.e': 'Leaning in: the built-in song Four-chord pop, block A, bars 1 to 5. Each bar\'s last Bass note leans into the next root: A1 into G1, B1 into A1, G1 into F1, B1 into C2 (a semitone).',

    // Page 5
    'guide.melody.title': 'Writing a melody',
    'guide.melody.p1': 'The **melody**, or tune, is the part people remember and hum. In {app} it is the Tune part. Chip music leans on its tune more than most, because the chip\'s sounds are plain. A good tune does a lot of the work.',
    'guide.melody.p2': 'A few habits make tunes easier to write and to remember:',
    'guide.melody.l1': '**Mostly steps, a few leaps.** Moving to the next note of the scale sounds smooth. A jump sounds bold. Often, after a big jump, the tune turns back the other way.',
    'guide.melody.l2': '**Chord notes on strong steps.** On step 1 and step 9, pick a note from the chord underneath. Between them, any note of the scale can join them up.',
    'guide.melody.l3': '**Repeat, then change the end.** Play a short idea, play it again, then change only its last bar. A repeated rhythm is what people remember first.',
    'guide.melody.l4': '**Question and answer.** Write four bars that end on a note away from home, like a question. Then write four that end on the home note, like an answer.',
    'guide.melody.l5': '**Leave gaps.** Rests let the other parts, and the listener, breathe. A tune that never stops is hard to remember.',
    'guide.melody.p3': 'A good place to start: pick your chords first, put a chord note on step 1 of each bar, and join them with short steps. Then play it back and change whatever you do not like. You cannot break anything: Undo brings back what you had.',
    'guide.melody.a': 'Question and answer. Bar 1 (C) then bar 2 (G) ask; bar 3 (C) then bar 4 (C) answer. The question ends on D, a note of G (open); the answer ends on C, home (closed).',
    'guide.melody.b': 'Chord notes on strong steps: the built-in song Four-chord pop, block A, bars 1 to 4. On beat 1 and beat 3 of each bar (steps 1 and 9) the Tune plays a note of that bar\'s chord: G4 and E5 over C, D5 and D5 over G, C5 and A5 over Am, F5 and C5 over F.',
    'guide.melody.c': 'Repeat, then change the end: the same song, block A, bars 5 to 8. Bar 5 is bar 1 again; bar 6 starts like bar 2 and ends differently; bars 7 and 8 climb higher, to C6, and settle on C5, the home note.',
    'guide.melody.d': 'Leaps, then steps: the built-in song Game loop, block A, bars 1 and 2. Bar 1 jumps between the notes of the C chord (C5, E5, G5, E5, C6, G5, E5); bar 2 comes down by step (E5, D5, C5), does it again, and ends with a leap up to G5.',

    // Page 6
    'guide.structure.title': 'Song structure: intro, verse, chorus and the rest',
    'guide.structure.p1': 'A song is built from **sections**, each a few bars long, played in an order. Sections are usually 8 bars, sometimes 4 or 16. In {app} each section is a block on the Song stage, and you can drag blocks into any order.',
    'guide.structure.p2': 'You can label any block, or any stretch of a part, with what it is. A label never changes a note. It tells {app}\'s tools what each part of the song is for, so Fill for me and Check my song can help in the right way. The ready-made labels are:',
    'guide.structure.l1': '**Intro**: the start, often lighter, with fewer drums.',
    'guide.structure.l2': '**Verse**: the main part that comes back, steady.',
    'guide.structure.l3': '**Chorus**: the big moment with the catchiest tune, played the same each time.',
    'guide.structure.l4': '**Bridge**: something new, played once, often before the last chorus.',
    'guide.structure.l5': '**Build-up**: bars that get busier and lead into a big section. It also marks a pre-chorus, the short lift into a chorus.',
    'guide.structure.l6': '**Breakdown**: bars with parts taken away, often the drums or bass.',
    'guide.structure.l7': '**Ending**: the close, finishing on the home chord. Some people call it the outro.',
    'guide.structure.l8': '**Fill**: a short drum run, or a few notes, at the end of a section.',
    'guide.structure.p3': 'For a part, you can also label the **hook** (the bit people sing back), the **melody**, the **bass line**, the **chords** and the **drums**. Or type a name of your own.',
    'guide.structure.p4': 'A common order is verse, chorus, verse, chorus, bridge, chorus. Game music often just loops one or two sections round and round.',
    'guide.structure.p5': 'The quickest way to make a section feel bigger is to take something away just before it, then bring it back. If every section plays every part, the song has nowhere to go.',
    'guide.structure.a': 'A song plan. Seven sections, 48 bars, made from the Four-chord pop song\'s two blocks (A as the verse, B as the chorus) plus a 4-bar intro and a 4-bar bridge of their own: intro, verse, chorus, verse, chorus, bridge, chorus.',
    'guide.structure.b': 'A loop for a game: the built-in song Game loop. Block A then block B, then back to A for ever. Listen to the join: block B\'s last bar leads back into block A\'s first.',
    'guide.structure.c': 'A fill: the same song, block A, bar 8. The Drums play a snare roll to mark the end of the section. The built-in song Four-chord pop does the same in block B, bar 8.',
    'guide.structure.d': 'Take away, then bring back. The song plan with the Bass and Drums off for the last 2 bars of the second chorus, so the bridge after it feels fresh, then everything back for the last chorus.',

    // Page 7
    'guide.channels.title': 'Getting more from three channels',
    'guide.channels.p1': 'The sound chip inside the Spectrum has three **channels**, called A, B and C. Each channel plays one note at a time. On top of that there is one **hiss** maker, for drums, and one **buzz** maker, which can play a deep bass. All three channels share those two.',
    'guide.channels.p2': 'So how does a song play a tune, a bass, chords and drums on three channels? Composers found some tricks, and {app} uses them for you.',
    'guide.channels.l1': '**Chords as a fast run.** Play the chord\'s notes one after another, so fast they blur into one chord. On a 128K a three-note chord goes round about 17 times a second. That leaves two channels free for the tune and the bass.',
    'guide.channels.l2': '**Taking turns.** When the tune rests, another part can fill the gap. Two ideas share the time instead of the space.',
    'guide.channels.l3': '**Drums borrow a channel.** A drum hit takes a channel for a moment, then gives it back. There is only one hiss maker, so hiss drums take turns too.',
    'guide.channels.l4': '**Echo.** Copy the tune to another channel a few steps later and quieter. It sounds like the tune answering itself.',
    'guide.channels.l5': '**Buzz bass.** The buzz maker plays a rich, deep bass. There is only one, so one part at a time can buzz.',
    'guide.channels.l6': '**A note that moves.** A held note that slides or wobbles keeps a single channel interesting for longer.',
    'guide.channels.p3': 'In Simple view you write four parts: Tune, Chords, Bass and Drums. {app} works out how to fit them into the three channels. When two parts need the same channel at once, it picks what to keep and tells you what it changed.',
    'guide.channels.a': 'A chord as a fast run. First bar: the chord C played as a fast run of its notes, one a frame. Second bar: the same notes played slowly, 2 steps a note, so they turn back into a tune.',
    'guide.channels.b': 'Taking turns. The Tune rests in the second half of the bar, and the Bass climbs into the gap.',
    'guide.channels.c': 'Echo. A quieter copy of the Tune on a second channel, 3 steps late.',
    'guide.channels.d': 'Buzz bass: the built-in song Blues, block A, bars 1 and 2. The Bass is a buzz sound, a Boogie line: A1, C#2, E2, F#2, then E1, G#1, B1, C#2.'
  });
})();
