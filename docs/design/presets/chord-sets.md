# Chord sets and "Fill for me" patterns

For the chord track (BGN-007, `simple-mode.md` section 4.2; release 1, roadmap M4.26, Simple slice 4b). {app}'s own work, CC0 1.0. Common chord progressions are musical building blocks that anyone may use; none of these is taken from a particular song. **Status: version 1, 23 November 2026.**

## 1. Chord sets

Each set is four bars, one chord a bar, written as steps of the song's key (Roman numerals: upper case major, lower case minor; `b` = a semitone lower). The examples are in A minor or C major. The feel words are the ones the chord pads show (help text N.3).

| Set | Key type | Chords | Example | Feel words |
|---|---|---|---|---|
| Pop | major | I · V · vi · IV | C · G · Am · F | home · tension · sad · lift |
| Sad ballad | minor | i · iv · i · V | Am · Dm · Am · E | home · sad · home · pull |
| Adventure | major | I · bVII · IV · I | C · B♭ · F · C | home · bright · lift · home |
| Boss fight | minor | i · bVI · bVII · V | Am · F · G · E | home · lift · tension · pull |
| Synthwave | minor | i · bVI · bIII · bVII | Am · F · C · G | home · lift · bright · tension |
| Darkwave | minor | i · bVI · iv · v | Am · F · Dm · Em | home · lift · sad · tension |

- A set in a major key used in a minor song (or the other way) is offered in the song's key type by moving to its relative key, so it always fits scale lock.
- Picking a set fills the chord track; every chord stays editable with the pads.

## 2. Fill for me

"Fill for me" writes ordinary notes into two parts from the chord track. The user chooses one pattern for each; the default is first.

**Bass patterns** (one bar, 16 steps; R = root, 5 = fifth, 8 = root an octave up, `.` = rest; each note lasts until the next or the bar's end):

| Pattern | Steps | Suits |
|---|---|---|
| Steady roots | `R...R...R...R...` | Most styles; the default |
| Root and fifth | `R.......5.......` | Ballads, folk, waltz (3/4: `R...5...5...`) |
| Eighth pulse | `R.R.R.R.R.R.R.R.` | Rock, synthwave |
| Octave pulse | `R.8.R.8.R.8.R.8.` | Synthwave, disco |
| Walking | `R...3...5...6...` (3 and 6 are the chord's third and sixth) | Swing, game loops |

**Chord part patterns** (the chord's notes as a chord pattern on one part):

| Pattern | Rhythm | Suits |
|---|---|---|
| Held | One chord per bar | Pads, ballads; the default |
| Stabs | On steps 5 and 13 (beats 2 and 4), short | Rock, reggae (offbeats: steps 3, 7, 11, 15) |
| Pulse | Every eighth note, short | Synthwave, disco |

- The notes are placed through the planner (VCH-010), so the room map applies to them like any other notes.
- Changing a chord later offers to rewrite only the notes Fill for me wrote and the user has not edited (`simple-mode.md` 4.2).

## 3. Which style starter uses which set

| Style starter | Chord set | Bass | Chords |
|---|---|---|---|
| Game loop | Adventure | Walking | Stabs |
| Demo tune | Boss fight | Octave pulse | Pulse |
| Rock band | Pop | Eighth pulse | Stabs |
| Little orchestra | Adventure | Root and fifth | Held |
| Folk tune | Pop | Root and fifth | Held |
| Lullaby | Sad ballad | Root and fifth | Held |
| Synthwave | Synthwave | Octave pulse | Held |
| Darkwave | Darkwave | Eighth pulse | Held |
| Empty | none | | |

Twelve more chord sets, four more bass patterns and the twelve new starters' choices (26 November 2026): `more-styles.md` sections 1, 4 and 5.
