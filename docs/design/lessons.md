# Lessons

The design for the lessons (BGN-015, BGN-021, BGN-022). Written 8 December 2026 from the lessons draft of 6 December 2026, the check of that draft against the app, and D0k's rulings of 7 December 2026. Words are in help text sections BP, BQ and BS.

**Tags.** [M] measured, [P] published or read from the code, [C] computed (working shown), [A] assumed.

## 1. What there is

- **10 Simple lessons**, one for each style starter except Empty: the 9 styles of `simple-mode.md` section 5 and Four-chord pop [C: 9 + 1] (D0k, 11 December 2026; 21 until 10 December 2026).
- **2 Pro lessons**: one for the tracker (Classic layout) and one for the Timeline (BGN-022). **v2** (D0k, 11 December 2026): not built for release 1 (section 8).
- **Four-chord pop is the first-run lesson** (D0k, 7 December 2026).
- One engine and one card for all of them. A lesson is data: its starter, its song changes, its skill and its guide page. Everything else is shared.

## 2. The lesson song

1. **Every lesson opens its own song** (D0k, 7 December 2026). It never changes the open song: the open song is kept by autosave and stays in Recent.
2. **A Simple lesson's song is its style's starter as it opens** (D0k, 8 December 2026), with the starter's own approved tune (starters open with their tune, D0k, 6 December 2026). The lesson's data may change a few notes or one setting of that song so that its skill is not already done when the skill step begins (for example Italo disco's Chords sound, or Reggae and ska's chord fill). Each change is listed in the lesson's data and checked by the data test.
3. **The Pro lessons use one song of their own, written in cells** (channel cells, not parts), with the same tune and chords as the Four-chord pop starter, two or more instruments and two or more blocks. It is fixed data in the lessons file, so a test can check it. A song built from a starter keeps its music in parts, which the Classic grid and the Timeline do not show, so it cannot serve.
4. Lesson songs and their data are our own, CC0 (BGN-022), in one file of their own loaded on first use with the lesson.

## 3. The Simple lesson: eight steps

The seven core steps of BGN-015 stay, in their order. The style's own skill is step 7, so the file saved at step 8 has it in [C: 7 + 1 = 8].

| # | The person does | The check (on the block on screen when the step began) | Stage |
|---|---|---|---|
| 1 | Presses Play, then Stop | play and stop seen | Write |
| 2 | Changes three notes of the tune | three tune notes differ from the step's start | Write |
| 3 | Swaps the tune's sound | the Tune sound differs | Sounds |
| 4 | Clicks four boxes in the drum grid | four more drum hits than at the step's start | Write |
| 5 | Adds a Chords note on a dotted place of the room map | more own Chords notes than at the step's start | Write |
| 6 | Picks a different chord for bar 3 | bar 3's chord is set and differs | Write |
| 7 | The style's skill (section 4) | the skill's check | as the skill |
| 8 | Presses "Play on a Spectrum" | a .tap saved | Share |

- **The soft drum step** (D0k, 7 December 2026: Lullaby and Baroque kept the drum step with four soft hits, its body in its own words, `lesson.step4.body.soft`): neither is a lesson since 11 December 2026, so no lesson uses the soft words now.
- The card says "step {n} of {total}"; the total comes from the lesson (8 for every Simple lesson), never from the words.

## 4. The skills

Each skill has one check kind. A check reads the song (and, where named, a flag); it counts up as the person works and back down on Undo.

| Lesson | Skill | Check | Lesson data needed so it is not already done |
|---|---|---|---|
| Four-chord pop | Turn the four chords round to start on the sad chord | `chordOrder`: bars 1 to 4 are vi, IV, I, V | none (the starter is I, V, vi, IV) |
| Game loop | Set where the song loops back to | `loop`: the loop's start or end differs from the starter's | none |
| Demo tune | Give four tune notes an echo | `move`: four more Tune notes with the Echo movement | none |
| Sci-fi | A drone that moves | `move`: a Bass note with any movement | none |
| Drum and bass | A broken beat | `beat`: the block's beat is another of the style's beats (compared with the starter's beat, not the step's start) | none |
| Italo disco | Bright arpeggio chords | `sound`: the Chords sound is one of the arpeggio pads | the lesson song's Chords sound starts as a plain pad |
| Blues | The turnaround: bar 4 on the fifth chord | `chordIs`: bar 4's chord is on the V degree, any kind | none |
| Reggae and ska | Chords on the offbeats | `fillPattern`: chords fill is stabs | the lesson song's chords fill starts as held |
| Metal | Double kick | `hits`: four more kick hits | none |
| Lo-fi beats | Make one chord a seventh | `chordIs`: any bar of the block has a seventh, major seventh or minor seventh chord | none (seventh chords are release 1, 7 December 2026) |

Check kinds [C]: chordOrder, loop, move, order, fillPattern, endsOnHome, octave, hits (with an optional bar, drum and roll), beat, sound, ownNotes, sameChord, chordIs (with an optional bar, degree and kind): 13. Used by the ten lessons [C]: chordOrder, loop, move, beat, sound, chordIs, fillPattern, hits: 8. The other five (order, endsOnHome, octave, ownNotes, sameChord) stay built and tested.

## 5. How a lesson moves on

1. **Each step moves on by itself** as soon as its check is met (D0k, 7 December 2026). No Next button, no timer. Skip stays as a way past a step; Leave closes the lesson.
2. Checks look at the block on screen when the step began; `order` and `loop` look at the whole song.
3. Counted steps show their count on the card and count back down on Undo.
4. The step opens its stage. If the person goes elsewhere the card stays and its status line says where to go.
5. If the song has been changed so far that a step cannot be done (no tune notes left, no dotted place free), the card says so and offers Skip; Start again (section 6) gives a fresh copy.
6. **A finished lesson is recorded as done and the next lesson in the list follows** (D0k, 7 December 2026): the done card names the skill learned, links to its guide page (BGN-021) and offers the next lesson.
7. Progress is kept between visits.

## 6. Coming back to a lesson

Reopening a lesson that was left part way resumes at the step reached, with the lesson's song as it was left (D0k, 7 December 2026). The lesson card offers **Carry on from step {n}** and **Start again** (help text BQ). Start again begins at step 1 with a fresh copy of its song; the person's other songs are not changed.

## 7. Where lessons are chosen

- **Help > Lessons** in Simple and Pro, every layout and size (help text BP, `help.lessons`); **File > Start page** opens the first page, where the lesson button opens the same list.
- **The list:** Four-chord pop first ("Start here"), then the other nine in the starters' order. The two Pro lessons ("For the tracker and the timeline") join the list in v2, first in Pro (section 8). Finished lessons carry a tick; a lesson part way shows its step.
- **First run:** the Four-chord pop lesson is offered once (BGN-015), beside the first-run tips (UIX-008).
- The guide pages (BGN-021) link to the lessons that use them.

## 8. The Pro lessons

**v2** (D0k, 11 December 2026): the two Pro lessons and their screens are not built for release 1; the ten Simple lessons and the first-run lesson cover release 1. The Pro lesson song (section 2 point 3) stays in as an example song. The design below is kept for v2.

Same engine, card and rules, shown in Pro too (today's card closes outside Simple: that changes). Pro words are allowed. Eight steps each.

**Tracker (Classic layout)**

| # | The person does | Check |
|---|---|---|
| 1 | Plays and stops the pattern, watching the cursor row follow | play and stop seen |
| 2 | Types three notes with the computer keys in channel A | three channel A cells differ |
| 3 | Sets a different instrument number on one note | a cell's instrument differs |
| 4 | Sets a volume on one note | a volume cell differs |
| 5 | Adds vibrato (7) to a held note, for example 7104 | a cell with vibrato |
| 6 | Puts a note in the virtual channel | more virtual-channel notes |
| 7 | Adds a pattern to the order list and plays the song | more positions, then play seen |
| 8 | Saves a .tap from Export and plays it on a Spectrum or an emulator | a .tap saved from Export (a new save signal) |

PT3 is not offered at step 8: after step 5 the song holds a move, which PT3 cannot hold.

**Timeline**

| # | The person does | Check |
|---|---|---|
| 1 | Plays and stops; reads bar and beat beside the tempo | play and stop seen |
| 2 | Drags a clip to a new place | the order differs |
| 3 | Copies a clip from its menu | more blocks |
| 4 | Sets where the loop starts and ends | the loop differs |
| 5 | Pulls a clip's edge so it plays twice | that block plays more times |
| 6 | Mutes a track and hears the rest | a track muted (a flag from the mixer) |
| 7 | Switches to Classic and back: the same song, the same place | both layouts seen |
| 8 | Saves a WAV that plays the loop twice | a WAV saved with two times through the loop (a new save signal) |

## 9. Tests

- **Unit:** each check kind (not done at the start, done after the change, back down after Undo); the lessons data (every lesson's starter exists, the song builds, every listed change applies, every skill's check is not already done on the fresh song, every word id exists); the Pro lesson song (cells on A to C, two or more instruments and blocks); the total of steps comes from the lesson; resume and Start again keep and reset the right things.
- **Browser:** the Four-chord pop lesson walked through all 8 steps at desktop, tablet and phone sizes, each step moving on by itself with no Skip, sound produced and a valid .tap saved; every lesson opened from Help > Lessons at desktop size, skipped to step 7, its skill done, step 8 shown; Lessons from File > Start page and Help in Simple and Pro; ticks and part-way steps kept across a reload; the open song left unchanged in Recent; the two Pro lessons walked through at desktop size (v2, with their build).
- **Label test:** the 10 Simple lessons' words (no hex, no tracker terms).
- `simple-mode.md` sections 6 and 8 follow this document (eight steps; the Spectrum step is step 8).

## 10. Figures register

| Figure | Value | Tag | Working or source |
|---|---|---|---|
| Simple lessons | 10 (21 until 10 December 2026, 19 on 10 December) | C | 9 styles + Four-chord pop (D0k, 11 December 2026) |
| Steps a Simple lesson | 8 | C | 7 core + 1 skill |
| Pro lessons | 2, in v2 | P | BGN-022; moved to v2 by D0k, 11 December 2026 |
| Steps a Pro lesson | 8 | A | matched to the Simple lessons |
| Check kinds | 13 | C | section 4 |
| Minutes a lesson | 10 | A | never timed; the beginner sessions (simple-mode.md 8) will time it |
