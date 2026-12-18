# Simple mode: FrenzAY for beginners

> **Current rule (D0k, 17 December 2026; foundation.md overrides this file where they differ):** Simple is a simple, DAW-style way to work the tracker, not a second kind of song; there is one song structure and one save method, and every display edits every song (foundation.md 1.1 to 1.3). Parts, the chord track and the drum grid are labels on tracker data (1.5). See `docs/design/foundation.md`, which overrides this file where they disagree.

D0k's decision (12 November 2026): FrenzAY must be usable by a complete beginner, intuitively, while keeping the full feature set. Nothing is removed; everything stays reachable in Pro and through "Show more".

Requirements: BGN-001 to BGN-018 (`docs/01-requirements.md`). This file is the detailed spec. Boards for the new Simple screens follow in `docs/design/mockups/`.

## 1. Rules

1. **Two depths, one song.** Simple and Pro are two views of the same song. There is no third mode.
2. **Simple is the default** for every new user on every device. The choice is remembered. The switch covers the whole app, not just Write.
3. **Show more, in place.** Every Simple panel ends with a "Show more" link that reveals the next layer of controls where you are, without switching to Pro.
4. **Sound first.** Every click that can make a sound does. A new user hears music within 10 seconds of opening the app.
5. **Limits are handled, then explained.** In Simple, FrenzAY fixes chip clashes itself and says what it did. In Pro it shows the warning and lets the user choose.
6. **No tracker words in Simple** (section 3).
7. **Nothing can be broken.** Everything can be undone (the history is kept, 10 to 600 steps by the user's choice, default 100: UIX-029), autosave and snapshots; the first lesson says so.

## 2. Stages in Simple

Pro keeps seven stages. Simple shows four; the other three appear when needed.

| Simple stage | Contains | Pro stages it covers |
|---|---|---|
| **Write** | Piano roll, drum grid, chord track, record | Write |
| **Sounds** | Sound library, drum kits, simple sound shaping, chord patterns | Sound, Chords |
| **Song** | Sections as blocks (Intro, Verse…), "Add a part", song length | Arrange |
| **Share** | "Play on a Spectrum", "Share", "More formats" | Export |
| *Convert* | Appears only after importing a file | Convert |
| *Check my song* | A button on the Song and Share stages, not a stage | Polish |

### 2.1 Write (Simple)
- **Piano roll** with scale lock (section 4.1).
- **Drum grid** under the roll: one row per drum in the kit, 16 boxes per bar. Click a box to add a hit. A "Beats" menu fills the grid with ready-made patterns.
- **Chord track** above the roll (section 4.2).
- **Record** button with metronome and count-in (section 4.4).
- Parts are shown by name and colour ("Tune", "Bass", "Chords", "Drums"), **and always with the chip channel they play on** (D0k, 7 December 2026, UIX-027): the chip has three channels, and music cannot be written well without knowing which one a part uses. Each part shows "Channel A" (B, C) and where it is heard (Left, Centre, Right, from the song's spread); a note the planner places on another channel shows that channel on the note.
- Note settings in plain words: Loudness, Length, and "Add movement" (Vibrato, Slide in, Fade out, Echo).

### 2.2 Sounds (Simple)
- **Library first:** a grid of named sounds grouped by family (section 5 and `docs/design/presets/real-instruments.md`). Hovering or tapping plays the sound; clicking assigns it to the selected part.
- **Drum kits** are one choice ("Rock kit", "Orchestra percussion"), not seven separate instruments.
- **Shape it:** up to six large sliders, labelled by what you hear: Punch (attack), Fade (decay), Hold (sustain), Tail (release), Brightness, Wobble (vibrato). The live waveform stays visible.
- **Chord patterns** (arpeggios) appear here as "Make it a chord": pick a chord and a speed.
- "Show more" opens the Draw lanes; Pro opens the full Instrument Studio.

### 2.3 Song (Simple)
- The song is a row of named blocks. Drag to reorder, pull the edge to repeat, right-click or long-press to copy.
- **Add a part** adds a fourth or fifth part. FrenzAY fits it in using virtual channels without showing the machinery. If notes had to be dropped, a line says "12 notes couldn't fit: see them" and links to the lane view.
- **Tempo changes** (D0k, 26 November 2026): the tempo can change at the start of any block, and at any step inside one.
  - **At a block:** the block's menu has **Change tempo here**, which opens the Tempo box (help text AI) for that block's start. A block that changes tempo shows "From here: {bpm} bpm" under its name.
  - **At any step (Write):** the Tempo box gains a choice: **The whole song** (the default when the cursor is on the first step of the song) or **From here on** (the default anywhere else), which sets the new tempo from the cursor's step. A tempo change shows as a small flag on the step row above the roll, "{bpm} bpm"; clicking it opens the Tempo box for that change, and the box has **Remove this tempo change**. Each change is one undo step.
  - A tempo holds until the next change. The top bar's Tempo shows the tempo where the cursor is. Tap tempo works the same in both.
  - Underneath, each change is the speed command on that row, the same as Pro's `B` effect (`pro-grid.md`) and Pro Tracker 3's speed command, so PT3, XAY and every other export carry it with nothing extra. Tempos are the ones the Spectrum can play (whole frames per step), as everywhere else.
- **Check my song** runs the sound check and applies every safe fix, then lists what's left in plain words.

### 2.4 Share (Simple)
- Two large buttons:
  - **Play on a Spectrum** saves a .tap that loads and plays on a 128K or an emulator. A "Hear the file" button plays the song through the normal sound engine; there is no built-in Spectrum.
  - **Share** saves an MP3 (WAV until MP3 export ships).
- **Get it onto your Spectrum**: under the first button, plain numbered steps for the chosen machine: copy the file to an SD card (DivMMC or similar), or open it in an emulator on this computer (BGN-020). Steps for the Next's SD card arrive with v2.
- **More formats** opens the full Export screen.
- "Your music is yours" stays on screen.

### 2.5 Importing (Simple)
Dropping a MIDI or MOD file opens the best-matching conversion straight away, with a line: "FrenzAY chose 'Merge drums into bass' (91% match). Compare other ways." The link opens the Conversion Lab.

## 3. Plain language

The same control uses these labels in Simple and Pro. Hover help (docs/17) uses the Simple word first and gives the Pro word in "What the words mean", so beginners learn the real terms as they go. All labels come from one string table (NFR-007).

| Pro label | Simple label | Notes |
|---|---|---|
| Speed 6 · 50 Hz · 125 bpm | Tempo 125 bpm | Speed and player rate hidden; changing tempo picks the nearest speed |
| Position 03 · P07 · 0C | Verse 1 · bar 3 | Patterns show their names; numbers are decimal and start at 1 |
| Pattern | Block | "Verse 1", "Chorus"; auto-named from the section |
| Row | Step | |
| Instrument, sample | Sound | |
| Ornament, arpeggio | Chord pattern | |
| Channel A / B / C / D | The part's name | Letters appear only in "Show more" |
| Virtual channel | Extra part | |
| Hardware envelope, buzzer | Buzz | |
| Noise | Hiss | |
| Volume E (14) | Loudness 14 of 15 | Decimal |
| C-4, C#4 | C4, C♯4 | |
| Effect codes (1xx, 4xy…) | Add movement | Codes shown only in Pro |
| Mute / Solo | Mute / Only this | |
| Export | Share | |
| Polish, sound check | Check my song | |
| Octave, Step (transport) | Hidden | The roll and keyboard show the octave directly |

Hex is never shown in Simple.

## 4. Making music without theory

### 4.1 Scale lock
- A **Key** chooser in Write (default C major / A minor; "Happy" and "Sad" shortcuts for major and minor).
- With the lock on, the piano roll shows only the notes of the key, the on-screen and computer keyboards skip the others, and notes dragged or recorded snap to the nearest note in the key.
- A padlock button turns it off. Notes outside the key that already exist are kept and marked.
- The key is the same `key` value used by notation (docs/15).

### 4.2 Chord track
- A row above the piano roll with one slot per bar (or half bar). Click a slot to choose from the chords that fit the key, shown as pads with plain names ("C · home", "G · tension", "Am · sad"). Each pad plays when hovered.
- **Chord sets:** ready-made progressions ("Pop", "Sad ballad", "Adventure", "Boss fight").
- **Fill for me:** writes editable notes from the chords into chosen parts: a bass line (root notes, a few pattern choices) and a chord part (a chord pattern on one part). The notes are ordinary notes; nothing is hidden or locked.
- Changing a chord later rewrites the notes {app} wrote for it at once, with no question, and keeps anything the user has edited (D0k, 3 December 2026; help text BD).

### 4.3 Drum grid and beats
- 16 steps per bar by default (follows rows per beat). Rows come from the chosen kit.
- Loudness per hit by click-and-drag up or down; three levels are enough (soft, normal, accent).
- **Beats** library: at least 24 patterns by style (rock, disco, march, waltz, breakbeat, game loop, fill-ins), each one bar or two, all original.
- Drum hits are ordinary notes on the drum part, so they show in Pro and export as usual. Clashes with other parts are handled by rule 5.

### 4.4 Record
- **Record** arms the selected part. A count-in of one bar (clicks, with the bar number shown), then notes played on the computer keyboard, touch keyboard or a MIDI keyboard are written as they're played, snapped to the Snap setting.
- **Metronome** button: click on each beat, accent on the first. Never included in exports.
- Recording over existing notes asks once: Replace or Add.
- **Tidy timing** is on for recordings in Simple: notes land on the grid. A "Keep my timing" switch beside Record turns it off (BGN-019). "Tidy timing" can also be applied later to any selected notes, fully or half-way (EDT-011).

### 4.5 Everyday tools (added 13 November 2026)
- **Play from here:** Play starts from the selected bar; a second button plays the selection. **Repeat** loops the block or the selection (EDT-008).
- **Tap tempo:** tap the Tempo box (or a key) in time; FrenzAY sets the nearest tempo it can play and shows the real figure (EDT-010).
- **Move up / Move down:** shifts the selected notes, part or whole song by one note or one octave. With scale lock on, notes stay in the key. Notes that leave the chip's range are listed (EDT-009).
- **Restore your work:** if FrenzAY closed with unsaved work, the next start shows "Restore your work" with the song name and time, before the Start screen (PLT-018).

## 5. Sounds and styles

- **Real-instrument sets:** Band, Orchestra, Folk, and Keys & mallets, each with a matching drum or percussion kit (`docs/design/presets/real-instruments.md`, SND-012).
- **Chip classics:** the existing chiptune presets (buzz bass, sync lead, arpeggio pads, chip drums) stay as their own family.
- **Style starters** on the Start screen: each loads sounds, a kit, a beat, a chord set and a tempo together, with four named blocks that already have their chords, the beat and Fill for me's bass and chords, so Play makes music at once; only the Tune is empty (26 November 2026). The Start screen shows all ten starters at once, with no More styles card (D0k, 11 December 2026; boards desktop-78, desktop-79, tablet-57, tablet-58 and phone-55 to phone-58).

| Style | Sounds | Feel |
|---|---|---|
| Game loop | Chip classics | Fast, 8 bars, loops cleanly |
| Demo tune | Chip classics: buzz bass and rippling chords | Driving, 125 bpm |
| Sci-fi | Synthwave pads with chip classics and sci-fi sounds | Slow drones or driving alarms (added 26 November 2026) |
| Drum and bass | Chip classics | Fast broken beats on the hiss, deep buzz bass (added 26 November 2026) |
| Italo disco | Synthwave sounds and chip classics | Octave bass, bright arpeggios, handclaps (added 26 November 2026) |
| Blues | Band set | 12-bar form, shuffle (added 26 November 2026) |
| Reggae and ska | Band set | Offbeat chords, one-drop beat (added 26 November 2026) |
| Metal | Band set with buzz overdrive | Riffs, fast double kick (added 26 November 2026) |
| Lo-fi beats | Keys & mallets set | Slow swing, soft detuned keys (added 26 November 2026) |
| Empty | Chip classics | Nothing written |

D0k, 26 November 2026: all the starters above are release 1; jazz and swing and ambient were considered and dropped (three notes at once and no long effects). Each new starter needs its sounds, kit, beat and chord set from the design side before slice 8.

D0k, 11 December 2026: the starters are the ten above, simple styles only, each as it stood that day. Four-chord pop is the first lesson's song, not a card (`lessons.md`). Rock band, Little orchestra, Folk tune, Lullaby, Trance, Baroque, Spooky, Fanfare and Funk are out of the starters and lessons, as Synthwave and Darkwave were on 10 December 2026. Their sounds, kits and beats stay in the library. No genre is rewritten for now.

## 6. The first ten minutes

1. **First open:** a short demo song is already loaded. One big Play button. No dialogs before sound (touch devices show "Tap to start sound" first, as browsers require).
2. **First lesson**: the Four-chord pop lesson, offered once, and every lesson from Help > Lessons (8 December 2026: `lessons.md` is the design; this table keeps the seven core steps, and each lesson inserts its style's skill as step 7, so "Play on a Spectrum" becomes step 8). It is interactive: each step moves on by itself as soon as the user has done the thing.

| Step | The user does | FrenzAY shows |
|---|---|---|
| 1 | Presses Play, then Stop | Where the music is on screen |
| 2 | Changes three notes of the tune | Scale lock: "any note you pick will fit" |
| 3 | Swaps the tune's sound | The library with preview on hover |
| 4 | Clicks four boxes in the drum grid | The beat changing as it loops |
| 5 | Adds a Chords note on a dotted place of the room map | A fourth part joining in on a three-voice chip, and the hover card saying how it fits |
| 6 | Picks a different chord for bar 3 | The bass following the chord |
| 7 (8 in every lesson: the lesson's own skill is step 7) | Presses "Play on a Spectrum" | The file being saved, and how to load it on a Spectrum or an emulator |

Steps 5 and 6 set by D0k on 23 November 2026 (step 5 shows the four-parts feature, VCH-007 and VCH-009; step 6 keeps the chord track, now release 1).

3. **Example songs:** at least four short original songs, one per main style, opened from Start or Help. Each has notes in the margin ("this bass uses Buzz: here's why") that link to the control.
4. The four first-run tips (UIX-008) remain as a quick tour for people who skip the lesson.

## 7. Automatic clash handling (Simple)

When two parts need the shared hiss or buzz at the same moment:
1. FrenzAY applies the gentlest safe fix (move a drum hit by one step, shorten a hiss, or let the louder part win), using the same rules as the sound check.
2. A small line appears in the status bar: "FrenzAY adjusted 2 notes so they don't clash. See what changed." It opens a list with Undo for each.
3. The original placement is remembered, so switching to Pro shows the notes where the user put them, with the fix marked.

## 8. Proving it works

- **First-tune test (automated):** an end-to-end test performs the eight steps of the Four-chord pop lesson (`lessons.md`) at desktop, tablet and phone sizes, each moving on by itself with no Skip, and checks that sound was produced and a valid .tap came out.
- **Label test (automated):** no element visible in Simple contains hex, or any Pro-only word from section 3. Chord names ("Am", "C", "F♯m") are chord symbols, not channel letters, and are allowed inside a chord name only (25 November 2026). Channel letters are allowed, and expected, where they name the channel a part or note plays on (UIX-027).
- **Beginner sessions (a goal, not a release check; BGN-018):** about five people who have never used a tracker try this task with no help: "Make a short tune you like and save it for a Spectrum." The aim is that most finish in about 15 minutes [A]. Every point where someone stops for more than 30 seconds [A] is logged and fixed or explained. The release check is the automated lesson run-through.

## 9. What stays the same

Pro view, the tracker, effect codes, all seven stages, every format, the Conversion Lab, virtual-channel controls, hover help and all existing requirements are unchanged. Simple is a layer on top.
