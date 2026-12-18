# My sounds: keeping, importing and exporting sounds

Requirements: SND-011, SND-026 (D0k, 2 December 2026, release 1). Also NFR-006 (nothing sent anywhere), NFR-009 (the name and extension from the identity file), BGN (sound first, plain words in Simple).

## 1. What it is

My sounds is the user's own library of sounds, beside the built-in library on the Sounds stage. It already exists for sounds made in Make a sound, Copy a sound, Draw a wave and kept kits (`sounds.copy.keep`, `drums.keep-kit`, `draw.keep`). This adds three things:

1. **Keep any sound**, from any song, into My sounds.
2. **Import sounds** from songs and from sound files.
3. **Export sounds**, one at a time or as one complete file.

## 2. Keeping it in the browser (only if the user chooses)

- My sounds is kept in the browser's own storage (the same storage the app uses for its settings and autosave). Nothing leaves the computer (NFR-006).
- The first time the user keeps a sound, the app asks once: "Keep your sounds in this browser, so they are here next time?" with **Keep them here** and **Only for now**. Only for now keeps them until the page is closed. The choice can be changed in Settings.
- A browser can clear its storage (private windows, clearing site data, low disk space). The first time sounds are kept here, a single line says so and offers **Save a copy of all my sounds** (section 5). It is not repeated.

## 3. Browsing My sounds

On the Sounds stage, My sounds is the first family in the library list.

| | Simple | Pro |
|---|---|---|
| Grouped by | Favourites first, then by category (section 3.1), newest first in each | Category, favourites first in each |
| Each sound | Plays on click; name; heart | The same, plus where it came from (Made, Copied, Imported from {file}), and its resource badges |
| Actions | Use for this part, heart, rename, change category, remove | The same, plus choose several (checkboxes, Shift-click), export chosen |
| Search | By name | By name and category |

- The category is set when a sound is kept, imported or made (3.1), and can be changed in Simple and Pro.

### 3.1 Categories (D0k, 2 December 2026: "categorised if and when possible")

Every sound gets a category whenever one can be told, in My sounds, in the import sheet and in the built-in library alike:

| Category | Simple words | Told from |
|---|---|---|
| Lead | Tunes | Tone, played high or in the Tune |
| Bass | Basses | Played low or in the Bass; buzz basses |
| Pad | Pads | Long, slow-starting, held |
| Chord | Chords | An arpeggio ornament, or played in the Chords |
| Pluck | Plucks | Short tone that falls away |
| Kick | Kick drums | Falling tone or low noise, short, on beat lines |
| Snare | Snares | Noise with a short tone, on beats 2 and 4 |
| Hat | Hi-hats and cymbals | Short or ringing high noise |
| Tom | Toms | Falling tone, mid pitch, short |
| Effect | Effects | Anything else that moves a lot in pitch or noise |
| Kit | Drum kits | A kept kit |

- **How it is told:** from the sound itself (its volume shape, tone, noise, buzz, ornament and pitch moves), and, for a sound taken from a song, from how the song used it (its part or channel, note range, how often it falls on beat lines), as the harvest does.
- **When it cannot be told** with confidence, the sound goes under **Other** ("Not sorted yet" in Simple) rather than a guess; the user can sort it.
- **The user's choice wins:** a category set by hand is never changed by the app.
- In the import sheet, sounds are grouped by category within each song, and "Keep the ticked sounds" keeps their categories.
- Removing a sound asks first, and can be undone for the rest of the session.
- Hearts are shown in the built-in library too: a built-in sound with a heart is listed under Favourites in My sounds as well, without a copy.

### 3.2 Hear it, and play it (D0k, 2 December 2026)

Every sound, in My sounds, the import sheet and the built-in library, can be heard two ways:

1. **Hear an example:** a short pattern written for its category, so the sound is heard doing its job, at the song's tempo (or 120 bpm with no song), in the sound's own good range:

| Category | The example |
|---|---|
| Lead | A short tune of one bar, steps and a leap, ending on a held note |
| Bass | A one-bar bass line on the root and fifth, with an octave jump |
| Pad | Two held chords, one bar each |
| Chord | One bar of chords as the sound plays them (its arpeggio) |
| Pluck | A one-bar broken chord |
| Kick, snare, hat, tom | One bar of a plain beat with this drum in its usual place, the rest silent |
| Effect | The sound played once, then once more a fifth higher |
| Kit | One bar of a plain beat on the whole kit |
| Other | Three notes, low, middle and high in its range |

The examples are short (one or two bars), loop while the button is held on, and stop on a second click. They are our own and live with the presets (CC0).

2. **Play it yourself:** a **Play it** button opens the small keyboard (the computer keys, a connected MIDI keyboard, or the on-screen keys on touch) with this sound on it, without putting the sound into any part. Drums map one per key as on the drum grid. Nothing is written into the song; it only sounds.

Simple: both buttons on every sound. Pro: the same, plus the example's notes can be dropped into the part as a starting point ("Put this example in the {part}").

## 4. Importing sounds

**From the Sounds stage:** an **Import sounds** button (and File > Import sounds…) opens the file chooser. It accepts:

- songs: PT3, STC, MOD, and the app's own project file, one or many at once;
- sound files: one sound or a complete sound file (section 5).

Then an import sheet lists every sound found, grouped by song, each playing on click:

- in Simple: a tick on each (all ticked), **Keep the ticked sounds**;
- in Pro: the same, plus each sound's category and how often the song used it, **Tick all**, **Tick none**, and "Leave out sounds I already have" (on by default; the same test as the harvest: the same lines, or lines differing only by a constant volume or pitch offset, with the same ornament).

**From an open song:** every sound of the open song, wherever it came from, has **Keep in My sounds** in its menu (the existing `sounds.copy.keep` words).

A sound from a PT3 or STC song is its sample and the ornament the song plays it with most (as the harvest takes it). A MOD sound is the chip sound fitted at import.

## 5. Exporting sounds

- **One sound:** its menu has **Save this sound…** (a file of one sound).
- **Several:** in Pro, choose them and **Save the chosen sounds…** (one file).
- **All:** **Save a copy of all my sounds…** (one file). This is also the backup.
- **Pro, and in Simple under Show more:** **Save as Vortex Tracker text…** for one sound: a sample and its ornament in Vortex Tracker's text form, for use in that tracker.

The sound file is the app's own: one file holding one or many sounds with their names, categories and hearts. Its extension and the mark inside it come from the identity file (NFR-009); it is never named after the app in code. Opening a sound file anywhere in the app (drop, File > Open, Import sounds) goes to the import sheet.

## 6. Built-in sounds and the scene library

The built-in library (the chip sounds chosen from the scene harvest) is read-only. Any built-in sound can be hearted, and kept as a copy to change.

## 7. Not in this feature

- Sharing sounds online, or any account: never (NFR-006).
- STP and SQT songs: when their readers exist (FMT-014, FMT-022).

## 8. Wording

The words are in `help-text.md` section AX.
