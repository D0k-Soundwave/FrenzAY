# Demo song and example songs

Status: **design-side plan, 23 November 2026.** D0k decided the same day: the design side writes the demo song and the example songs, and may base them on existing music that is free to adapt (BGN-014). The tune list in section 2 awaits D0k's choice.

## 1. Rules for borrowed music

Everything that ends up in a user's song must be ours and carry no condition: CC0 1.0 (LIC-006). Music that is still in copyright, or offered under a licence with conditions (CC BY, for example), cannot be used. What can:

- **Public-domain compositions:** music whose composer died more than 70 years ago, and traditional tunes. The melody is free to arrange; the arrangement we write is new work of our own, which we release as CC0 [P: Making Music; ArrangeMe guide].
- **From old sources only.** A modern printed edition of an old piece can carry its own copyright, so the notes are taken from an old edition (for example a 19th-century print or the first publication) or written down by ear from the melody alone, never copied from a modern edition [P: Making Music; Steinberg and CPDL forums].
- **No famous modern arrangement is followed** (for example a pop or game version of the same tune): our harmony, bass line, rhythm and sounds are our own.
- **No tune tied to a trademark or a famous game** (Korobeiniki, for instance, is out).
- **Users decide for themselves (LIC-007):** the app never judges or blocks what users make, including chip versions of other people's songs. This rule is only about what {app} ships.
- **No covers of songs still in copyright in what we ship,** even though the app is free: shipping a cover needs the songwriter's licence whether or not it is sold, the UK has no general "fair use", and we could not release someone else's melody as CC0 [P: Musosoup on mechanical licences; UCL copyright guide]. What is free to borrow from modern songs: **chord progressions, song structure (verse, chorus, bridge), grooves and styles** [P: songwriting and copyright guides]. So "in the style of" originals are allowed: a familiar progression, form and feel with a melody of our own.
- **Each song records its source** in the project file's notes and in `docs/design/presets/SOURCES.md`: the composer or "traditional", the old edition used, and its year.

## 2. Proposed tunes

| Song | Style starter it shows | Melody | Source | Shows |
|---|---|---|---|---|
| **Demo song** (loaded on first open) | Demo tune | "In the Hall of the Mountain King", Grieg | Peer Gynt, 1875 | Four parts on one chip, buzz bass, drums taking turns, the tempo rising |
| Example 1 | Little orchestra | "Ode to Joy", Beethoven | Symphony No. 9, 1824 | Real-instrument sounds, the chord track and Fill for me |
| Example 2 | Folk tune | "The Irish Washerwoman", traditional jig | Printed in the 1790s | 6/8 time, fiddle and whistle, hiss on top for the hand drum |
| Example 3 | Lullaby | "Wiegenlied" (Lullaby), Brahms | Op. 49 No. 4, 1868 | Music box sound, soft bass, echo inside one channel |
| Example 4 | Rock band | Toccata in D minor (opening), attributed to J. S. Bach | BWV 565, before 1750 | Overdriven guitar, power chords, the room map with a busy drum part |
| Example 5 (optional) | Game loop | "Infernal Galop" (the can-can), Offenbach | Orpheus in the Underworld, 1858 | A fast loop that repeats cleanly, attack-only drums |
| Example 6 (optional) | Chip classics | An original tune of our own | | Buzz basses and the envelope sounds (no acid bass: SND-016) |

Each example is short (about 30 to 60 seconds), loops cleanly, and carries margin notes that link to the controls they explain (`simple-mode.md` section 6).

### 2.1 Modern styles (D0k, 26 November 2026)

D0k: "we need more modern style tunes as well, some synthwave, some sci fi style, some game style." Modern music is still in copyright, so these are **original tunes of our own** (section 1: progressions, structure, grooves and styles are free to borrow; melodies are not). **Approved by D0k, 26 November 2026**, with the classical tunes of section 2 and Mountain King as the demo:

| Song | Style starter | Sounds | Shows |
|---|---|---|---|
| Example 7 · Neon drive | Synthwave | Synthwave sounds and kit | Octave bass, arpeggio pad, gated snare, a lead that slides |
| Example 8 · Cold city | Darkwave | Darkwave sounds and kit | Post-punk bass, ride on the eighths, minor key |
| Example 9 · Deep space | Sci-fi (new starter) | Synthwave pads with chip classics | Slow drones on the buzz, hiss swells, echo inside one channel |
| Example 10 · Red alert | Sci-fi (new starter) | Chip classics with Synthwave lead | Pulsing bass, alarm arpeggios, a fast fourth part |
| Example 11 · Press start | Game loop | Chip classics | A title tune: bright, major key, fanfare ending that loops |
| Example 12 · Level 1 | Game loop | Chip classics | A level loop that repeats cleanly, attack-only drums |
| Example 13 · Boss fight | Game loop | Chip classics with buzz bass | Fast, minor key, drums taking turns with the bass |

**A new style starter, Sci-fi** (approved) (`simple-mode.md` section 5): synthwave pads and chip classics, slow 90 bpm or driving 140 bpm, minor and whole-tone chord sets. It needs a small set of sci-fi sounds (drone, sweep, alarm, laser-style hit), written by the design side in `presets/` before slice 8.

## 3. Order of work

1. D0k picks or changes the tunes above.
2. The design side writes each as note data for the four parts, with the chosen sounds, after the planner and the sounds it relies on exist (they need the room map, the chord track and the real-instrument sets to show off).
3. D0k listens and approves each one.

The notes are written: `songs.md` (26 November 2026).
