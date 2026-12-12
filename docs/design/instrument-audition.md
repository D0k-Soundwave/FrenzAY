# Instrument audition (dev tool)

Status: design, 30 November 2026, from D0k's review of the first page ("I don't know which is playing which part; choose a category and play one at a time; play the instrument's own part on its own; names and types where possible"). A dev tool under `capture-out/` (git-ignored); the script that builds it is committed under `scripts/`. Figures: [M] measured, [P] published, [C] computed, [A] assumed.

## 1. The way of working

1. Choose a **category** on the left: Bass, Lead, Pad, Kick, Snare, Hat, Effect, Unsorted. Each shows "left to hear · kept".
2. The middle shows **one sound at a time**, large. Nothing else plays. Next and Back (or Down and Up) move one sound; moving stops the sound and plays the new one in the default way (section 3).
3. For each sound D0k can hear it several ways (section 3), play any note (section 4), then judge it (section 5).
4. When a category is done, **Compare** ranks the kept ones against each other (section 6).

Sounds come in order of how likely they are to be good: used in the most songs first, then the higher-rated song [A: a proxy for quality]. Duplicates stay grouped as now (95 [A]; drums at C-4); "+N similar" opens a list where each can be heard the same ways.

## 2. What the card shows

- **Name:** a working name made from what the sound is, for example "Short plucked bass, buzz", "Long breathy pad", "Tight closed hat" [the words chosen from the traits below]. PT3 and STC keep no instrument names [P: neither format has a name field for samples], so the name field is editable and D0k's name is kept with his picks.
- **Type:** the category, changeable from a list; the guess and the rule that made it shown small.
- **Traits** in plain words: tone / buzz / hiss; short or held; loops or dies away; pitch falls, rises or wobbles; uses an arpeggio (and which).
- **Where it comes from:** song title, author, ZX-Art rating, sample number, how many songs use it.
- **Status line while playing:** what is playing, in words: "Its own part, on its own · channel B · bars 9 to 16 of Song title", or "Test bassline with backing", or "Note C3".

## 3. Ways to hear it (buttons, each also a key)

| Key | Way | What plays |
|---|---|---|
| 1 | **Its own part, solo** (default) | The notes this sound played in its scene song, only its channel, the others muted: the 8 bars [A] where it plays most, looped. This is the sound used as its composer meant. |
| 2 | **Its own part, in the song** | The same bars with all channels, its channel marked in the status line. |
| 3 | **Test part, solo** | Its type's test phrase (the 4-bar C minor phrases of the first listening page: bassline, melody, held notes, beat part, hits) with only this sound. |
| 4 | **Test part with backing** | The same phrase with the fixed backing, as on the first page. |
| 5 | **Range sweep** | One note per beat from C1 to C7 [A] (drums: one hit per beat at C-2 to C-6), so the notes where it works are heard; the note playing is lit on the keyboard. |

The playing way is shown lit. Space stops and starts the last way. Everything plays live through our own engine from the folder.

## 4. Play any note

- An on-screen keyboard of two octaves with Octave down and up (shown as "C2 to C4"), and the computer keys in two rows (Z S X D C V G B H N J M for the lower octave, Q 2 W 3 E R 5 T 6 Y 7 U for the upper), as in the app.
- A note plays for as long as it is held; Hold note keeps it until pressed again.
- **Its notes in its song** are marked on the keyboard (the lowest and highest it played, and the ones it played most).

## 5. Judging

- **Keep**, **Drop**, **Not sure** (K, D, U). Keep and Drop move to the next sound and play it; Not sure stays.
- **Good from / to:** two buttons set the lowest and highest good note from the last note played (or click a key with Shift). Filled in from its song's range at first.
- **Type** and **Name** as section 2.
- **Stars** 1 to 5 (keys F1 to F5 or clicks), optional.
- Picks are saved as he goes; **Save my picks** downloads `picks.tsv`: group id, type, name, choice, stars, good from, good to, traits, provenance and similar sources.

## 6. Compare (finding the best)

For a category with kept sounds: two at a time, A and B, each playing the same thing (the test part solo by default, or one note held at a chosen note, switchable). A, B, Same. Each pick moves on; the ranking is a simple tournament [A: about n log n pairs, so 40 keepers take about 200 picks; D0k can stop at any time and the ranking so far is kept]. "Same" marks the two as near copies and keeps the higher-ranked one. The result is a ranked list per category, saved with the picks.

## 7. Checks the builder makes

- The solo part plays only the sound's channel (the others' registers stay silent) [test].
- The status line names what plays [test].
- Every key in sections 3 to 6 does what the table says [browser test from the folder].
- Opening the page from the folder works with no server.
