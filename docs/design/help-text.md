# FrenzAY help text and glossary

Source of all hover-help text (docs/17-hover-help.md, UIX-016..020). The app mirrors it into `src/ui/help/glossary.js` (section B) and `src/ui/help/registry.js` (sections C onward). The wording is fixed by design: change it here first, never only in the code.

Version 2 · 12 November 2026 · covers all 43 boards in `docs/design/mockups/` (section N covers Simple view).

> **Name placeholder (13 November 2026).** The product name may change (NFR-009). In the app's string table every "FrenzAY" in this file is stored as `{app}` and filled in from the identity file. The name is written out here only so the text reads naturally.

## A. How to read this file

**Entry tables.** Each row is one registry entry:

| Column | Registry field | Notes |
|---|---|---|
| Help id | key and `data-help` value | `area.item`, lower case, dots between parts. One id may serve the same control on every layout (desktop, tablet, phone). |
| Title | `title` | Same words as the on-screen label. `{…}` is the live value. |
| What it does | `what` | 1–3 sentences, effect on the sound first. |
| Real units | `value(state)` / `scale(state)` | Uses the functions named in section A.2. Blank when the item has no unit. |
| Terms | `terms` | Glossary terms the card must list even if the auto-match misses them (for example when the term only appears in the live value). |

**Placeholders** in titles and units: `{n}` the current number; `{note}` a note name such as C-4; `{ch}` a channel letter; `{name}` an instrument, arpeggio or section name.

### A.1 Shared wording for values

These sentences are reused wherever the unit appears. The app builds them with `units.js`; the numbers in brackets are the 128K example from docs/17 section 3.

| Unit | Card sentence | Example (128K) |
|---|---|---|
| Frames | "{n} frames = {ms} ({s}), so {rate} a second." | 4 frames = 80 milliseconds (0.08 seconds), so 12.5 a second. |
| Speed | "Each row lasts {n} frames = {ms} ({s}). That's {rate} rows a second." | Speed 6: 120 milliseconds (0.12 seconds), 8.3 rows a second. |
| Rows | "{n} rows at speed {speed} = {time}. At {rpb} rows a beat that's {beats} beats ({bars} bars of {ts})." | 16 rows at speed 6 = 1.92 seconds, 4 beats, 1 bar of 4/4. |
| Tempo | "{n} beats a minute: one beat every {time}." | 125 bpm: one beat every 0.48 seconds. |
| Player rate | "The music is updated {n} times a second, once every {ms}." | 50 Hz: every 20 milliseconds. |
| Tone period | "Period {n} plays {hz} Hz, closest to {note}, {cents} cents {sharp/flat}." | 4031 = 27.5 Hz = A0, in tune. |
| Envelope period | "Period {n}: the envelope repeats {hz} times a second ({ms} each time). As buzzer bass it plays about {note}." | |
| Noise period | "Period {n}: {word}." Words: 1–4 high fizz, 5–12 hiss, 13–22 rough hiss, 23–31 low rumble. | 6 = hiss |
| Volume 0–15 | "Level {n} of 15: {word}." Words: 0 silent, 1–4 quiet, 5–9 medium, 10–13 loud, 14–15 full. | 14 = full |
| Clock | "{n} million ticks a second. Pitch is worked out from this, so the same song plays slightly higher on a faster clock." | 1.7734 MHz |
| Size | "{n} KB ({bytes} bytes), about {pct}% of a 128K Spectrum's memory." | 6.2 KB = 5% (6,349 / 131,072) |
| Player time | "The music uses {n}% of each frame ({tstates} T-states, {ms}), leaving {100−n}% for the game." | 6% = 4,254 T-states, 1.2 ms, 94% left |
| Semitones | "{n} semitones = {interval name}: {plain}." | +7 = a perfect 5th: the 5th note of the scale |
| Cents | "{n} cents: hundredths of a semitone. Under 5 cents most people can't hear it." | |
| Length (time) | "{m}:{ss} long." | 2:41 |

Notes for the build:
- Volume: don't print a dB figure in the card; say only the level word. "About 3 dB per step" is for the glossary entry `volume` (`more`).
- Size: percentages are a share of the reference machine's memory, a 128K Spectrum's 131,072 bytes (8 banks of 16,384), worded "of a 128K Spectrum's memory" (ENG-010; D0k, 13 November 2026). Show the percentage only for song, player and export sizes.
- Player time: one 128K frame is 70,908 T-states. Pentagon 71,680.
- Machine note (docs/17 section 2): add "On a Pentagon: {value}" to every frame, speed, rows, tempo, rate and period card when the target is 128K, and "On a 128K: {value}" when the target is Pentagon. The times differ by about 2.4%, pitch by about 1.3%. Next timing follows the machine type set on the Next; its notes are added when the Next timing research is finished (before M5).

### A.2 Functions used

`frames`, `speed`, `rows`, `tempo`, `rate`, `tonePeriod`, `envPeriod`, `noisePeriod`, `volume`, `clock`, `size`, `playerTime`, `semitones`, `cents`, `duration`. Names are suggestions; the build may rename them in `units.js` as long as the card text matches section A.1.

## B. Glossary

Format: **term** (aliases) — plain text. *More:* optional extra line for the Help page. Every plain text uses only everyday words or other terms in this list. Alphabetical. Terms marked † are the docs/17 launch minimum.

| Term | Also matches | Plain | More |
|---|---|---|---|
| 128K | Spectrum 128, +2, +3, +2A | The ZX Spectrum models with the AY sound chip built in. FrenzAY's main target machine. | Its sound chip runs at 1.7734 MHz and it updates music 50 times a second. |
| 7th † | seventh, maj7, m7, Minor 7th, Major 7th | A chord with a fourth note added on top, 10 or 11 semitones above the root. It sounds richer or jazzier than a plain chord. | m7 adds the note 10 semitones up; maj7 adds 11. |
| .asm | assembler source | A text file of machine-code instructions that a game programmer can put straight into their game. | Includes FrenzAY's own player, free to use with no conditions. |
| .mod | MOD, Amiga module | A music file from the Amiga computer, usually with 4 parts playing at once and recorded sounds for instruments. | FrenzAY fits it onto the AY's 3 channels in the Conversion Lab. |
| .nex | Next file | A program file the Spectrum Next runs straight from its memory card. FrenzAY puts the song and a player in it. | |
| .psg | register log | A file that records exactly what was sent to the sound chip, frame by frame. It plays exactly but can't be edited as a song. | |
| .pt3 † | PT3, Pro Tracker 3 | The most widely used Spectrum music file. Other music programs such as Vortex Tracker can open and edit it. | It holds 3 channels; anything extra is folded in when exporting. |
| .tap † | tape file | A copy of a Spectrum cassette tape as a file. Load it on a Spectrum or emulator and the music plays by itself. | |
| .vgm | Video Game Music | A common file for recordings of game-console and computer sound chips, frame by frame. | |
| .ym | YM file | A recording of what was sent to the sound chip, frame by frame, as used for Atari ST music. It is compressed to keep it small. | |
| Amiga | | A 1980s home computer whose music files (MODs) used 4 parts and recorded sounds. | |
| Arpeggio † | arp, arpeggio chord | Playing the notes of a chord one after another very fast, so one channel sounds like a chord. | Spectrum music uses this all the time because there are only 3 channels. |
| Attack | | How quickly a sound reaches full loudness when the note starts. Short attack = a sharp click; long attack = it swells in. | |
| AY † | AY-3-8912, AY chip, PSG | The sound chip in the Spectrum 128K and later models. It has 3 channels, one noise maker and one envelope shared between them. | Made by General Instrument. |
| Bar † | measure | A group of beats, usually 4. Music is counted in bars, like lines in a poem. | |
| Bass | bass part, bass clef | The low notes that give music its weight. As a staff, the bass clef is used for low notes. | |
| Beat † | | The steady pulse you tap your foot to. | |
| bpm † | beats per minute | How many beats there are in one minute. Higher bpm = faster music. | |
| Buzzer † | buzz, buzz bass, buzzer bass | Using the chip's envelope so fast that it becomes a note itself. It makes the classic growly Spectrum bass. | Only one channel at a time can use it, because there is one envelope. |
| Byte † | bytes | The smallest amount of memory a computer works with, enough for one letter or a number from 0 to 255. | |
| Capo | | A clamp on a guitar's neck that raises every string by the same amount, so the same finger shapes play higher. | |
| Cents † | cent | Hundredths of a semitone, used to say how far out of tune a note is. Under 5 cents most people can't hear it. | |
| Channel † | voice, A, B, C | One of the chip's sound outputs. Each channel plays one note at a time; the AY has 3 (A, B, C). | The Next has 3 chips, so 9 channels. |
| Chip | sound chip | The part inside the computer that makes the sound. | |
| Chord † | | Several notes played together. | |
| Clock † | chip clock | How fast the sound chip ticks. The same settings play at a slightly different pitch on a faster or slower clock. | 128K 1.7734 MHz, Pentagon 1.75 MHz, Atari ST 2 MHz. |
| Command search | Ctrl+K | A box where you type what you want to do and FrenzAY finds the command. | |
| Conversion Lab | Convert | The screen where an imported song is fitted onto the chip in several ways, so you can listen and pick the one you like. | |
| DAW | | A music program on a computer, such as the ones used in studios. MIDI files open in almost all of them. | Short for "digital audio workstation". |
| Decay | | How quickly a sound fades after it starts. | |
| Delay | delay note | Starting a note a little late, by a few frames. | |
| Diminished | dim | A tense, uneasy chord made of notes 3 semitones apart. | |
| Dot | dotted note | A dot after a note makes it half as long again. | |
| Drum | kick, snare, hi-hat, kit | Short sounds that keep the beat. A kick is the low thud, a snare the sharp crack, a hi-hat the light tick. | On the AY, drums are mostly made from noise. |
| Echo | | A softer copy of a part, played a little later. | |
| Effect | effect code, FX | An instruction on a note that changes how it plays, such as a slide or a wobble. | In Pro view, effects are written as short codes like 1xx. |
| Emulator | | A program that copies how an old computer works, so its software runs on a modern PC or phone. | |
| Envelope † | volume envelope | How a sound's loudness changes over time: how it starts, holds and fades. | |
| Export † | | Saving your song as a file another machine or program can use. | |
| Fade out | | The note gets quieter until it stops. | |
| Flat | ♭ | A note one semitone lower. | |
| Follow | follow playback | The view scrolls by itself to keep the playing note in sight. | |
| Frame † | frames | One "tick" of the music. The Spectrum updates its music 50 times a second, so one frame is 20 milliseconds (0.02 seconds). | Exactly 19.99 ms on a 128K and 20.48 ms on a Pentagon. |
| Fret | | A position on a guitar's neck. Fret 0 is the open string; each fret up is one semitone higher. | |
| Game-safe | | An export setting for games: a small, quick player that keeps one channel free for sound effects. | |
| Glide | 3xyz, glide to note, portamento | The pitch slides smoothly from the last note to the new one. | |
| Hardware envelope † | envelope (chip), shape | A pattern of loudness the chip makes by itself, repeating or once. There is only one, shared by all 3 channels. | Played very fast, it becomes the buzzer bass sound. |
| Hex | hexadecimal, 0A, 0C, 0F | Counting in sixteens, using 0–9 then A–F. Trackers use it to keep numbers short: 0A is 10, 0F is 15, 10 is 16. | |
| Hi-hat | | A light, ticking drum sound. On the AY it is a very short burst of noise. | |
| Hz † | hertz | How many times something happens each second. | |
| Inspector | | The panel on the right that shows the settings of whatever you have selected. | |
| Instrument † | sound | The sound a note plays with, like choosing piano or guitar. In FrenzAY you design how its loudness, pitch and noise change over time. | Some Spectrum tools call these "samples". |
| Interval † | | The distance between two notes, counted in semitones. | |
| KB † | kilobyte | 1,024 bytes. A 128K Spectrum has 128 KB of memory. | |
| Key | | The set of notes a song mostly uses, named after its home note, such as A minor. | |
| Lead | | The main tune you'd hum along to. | |
| Loop † | | Going back and repeating. A song loop repeats from a chosen point; a sound loop repeats part of an instrument while the note is held. | |
| Lossless | | Saved without losing any detail. Lossless audio files are large. | |
| Major † | M3, major chord | A bright, happy-sounding chord. A major third is a gap of 4 semitones. | |
| MHz † | megahertz | A million ticks a second. | |
| MIDI | | A standard way of storing notes (not sound) that almost every music program can open. | |
| Minor † | m, m3, minor chord | A darker, sadder-sounding chord. A minor third is a gap of 3 semitones. | |
| Mixer † | mixer dock | The part of the screen where you set each channel's loudness and switch it on or off. On the chip, the mixer also chooses tone, noise or both for each channel. | |
| ms † | millisecond, milliseconds | One thousandth of a second. 1000 ms = 1 second. | |
| MP3 | | A small sound file, good for sharing. It loses a little detail to save space. | |
| MusicXML | | A standard file for written music that notation programs open. | |
| Mute | | Silence a channel while you work, without deleting anything. | |
| Natural | ♮ | Cancels a sharp or flat, back to the plain note. | |
| Next | Spectrum Next, ZX Spectrum Next | A modern Spectrum-compatible computer with 3 AY chips, so up to 9 channels. | |
| Noise † | | A hissing sound with no pitch, used for drums and effects. The chip has one noise maker shared by all 3 channels. | |
| Notation † | sheet music, score, staff | Music written as dots on five lines, as musicians read it. | |
| Note † | C-4, A-3, note name | A single musical sound with a pitch. FrenzAY writes notes as letter, sharp sign and octave: C-4 is middle C, C#4 is the next note up. | |
| Nudge | | Moving a note a row or two earlier or later to make room. | |
| Octave † | | The jump from one note to the same note higher or lower, such as C-3 to C-4. It is 12 semitones. Notes an octave apart sound alike. | |
| Ornament † | | Spectrum trackers' name for an arpeggio pattern that can be attached to any note. | |
| Pad | | A soft, long sound that fills in the background. | |
| Pattern † | P07 | A block of rows of music, usually 64, for all channels. Songs are built by playing patterns in order. | |
| Pentagon | | A Russian-made Spectrum clone. Its sound chip and timing are slightly slower, so songs play about 2.4% slower and slightly lower. | Chip at 1.75 MHz, one frame every 20.48 ms. |
| Percussion | | Drums and other untuned sounds. As a staff, the percussion clef shows drums. | |
| Period † | tone period, noise period, envelope period | The number the chip uses to set a pitch or rate. A bigger period means a lower, slower sound. | Pitch in Hz = clock ÷ (16 × period). |
| Piano roll † | roll | A view where notes are bars on a grid: higher up is higher pitch, longer bar is longer note. | |
| Player † | player routine | The small program, saved with your song, that plays it on the Spectrum. | FrenzAY's players are its own and free to use with no conditions. |
| Player time | CPU | How much of the Spectrum's time each frame the music player uses. The rest is left for the game. | |
| Pluck | | A sound that starts sharp and fades fast, like a plucked string. | |
| Position † | song order, order list | The list of patterns in the order the song plays them. "Position 03" is the 4th entry (counting from 00). | |
| Power chord | power | A chord of just the root and the note 7 semitones up. Strong and plain, as used in rock. | |
| Pro view | Pro | The view for experienced users: the tracker grid with effect codes. | |
| Register † | | One of the chip's 16 small settings, each holding a number. Changing registers is how a program makes the chip play. | |
| Release | | How long a sound takes to fade after the note ends. | |
| Rest | | A silence of a set length. | |
| Root † | | The note a chord is built on and named after. | |
| Row † | step | One line of a pattern. Each row lasts the number of frames set by Speed. | |
| Sample † | | A short recording of a real sound. In older Spectrum tools, "sample" also means an instrument's settings table. | |
| Second † | s | A normal second of time. | |
| Section | | A named part of the song, such as Intro, Verse or Chorus. | |
| Semitone † | | The smallest step between notes on a piano: from one key to the very next, black or white. | |
| Sharp | #, ♯ | A note one semitone higher. | |
| Showcase | | An export setting that uses every trick for the best sound, for music-only releases. It needs more of the Spectrum's time. | |
| Simple view | Simple | The view for beginners: piano roll and plain-language settings, no effect codes. | |
| Slide | 1xyz, 2xyz, slide up, slide down, slide in | The pitch moves smoothly up or down while the note plays. | |
| Snap | | Notes you place line up with the nearest row or beat. | |
| Solo | | Hear only this channel, so you can check it on its own. | |
| Speed † | | How many frames each row lasts. A smaller speed plays faster. | Speed 6 is the usual default. |
| Split | split view | Two views side by side or above each other, showing the same music. | |
| Staff | stave, staves | The five lines that written notes sit on. | |
| Sus † | sus2, sus4, Sus 4 | A chord with the middle note swapped for one 2 or 5 semitones above the root. It sounds open and unfinished. | |
| Sustain | | How loud a sound stays while the note is held. | |
| Tab † | tablature | Guitar or bass music written as numbers on lines: each line is a string and each number a fret. | |
| Tempo † | | How fast the music goes, counted in beats per minute (bpm). | |
| Tie | | Joins two notes of the same pitch into one longer note. | |
| Time signature | 4/4 | How beats are grouped: 4/4 means 4 beats in each bar. | |
| Tone † | | The chip's plain, buzzy musical note on a channel (a square wave). | |
| Tracker † | | A music editor where the song is a grid of rows read from top to bottom, one column per channel. | The classic way of writing Spectrum music. |
| Transpose | | Move notes up or down by the same amount, so the tune plays higher or lower. | |
| Treble | treble clef | The staff used for higher notes, such as a tune. | |
| T-state † | T-states | The smallest step of the Spectrum's processor. A 128K does about 3.5 million a second; one frame is 70,908. | |
| Tuning | | Which note each guitar string plays when not pressed. Standard guitar tuning is E A D G B E. | |
| Vibrato | wobble | A quick, gentle wobble in pitch that makes a note sound more alive. | Drawn in the instrument's pitch lane. |
| Virtual channel † | D, channel D, 4th channel | An extra part that borrows unused moments on the 3 real channels, so you can have 4 or more parts. | Some notes may be dropped when there is no room; FrenzAY shows them. |
| Volume † | loudness, vol | How loud a channel is, from 0 (silent) to 15 (full). | Each step is about 3 decibels (the unit sound engineers use for loudness), so going up one level sounds like a similar change anywhere on the scale. |
| Volume slide | Axy | The volume rises or falls smoothly while the note plays. | |
| WAV | | A full-quality sound file. Large, but plays anywhere. | |
| YM † | YM2149 | A close relative of the AY chip, used in the Atari ST. Its volume steps and envelope are smoother. | |

## C. Shared workspace (every desktop and laptop board)

These items appear on most boards. One entry each; tablet and phone reuse the same ids where the control does the same job.

### C.1 Menu bar and top bar

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `app.logo` | FrenzAY | FrenzAY, AY music for the ZX Spectrum, from Soundwave.Team. Click for About: version, licence and credits. | | |
| `menu.file` | File | New, open, save, import and export songs. | | export |
| `menu.edit` | Edit | Undo, redo, cut, copy, paste and select. | | |
| `menu.view` | View | Show or hide panels, switch display mode, choose a theme and zoom. | | |
| `menu.song` | Song | Song-wide settings: target machine, chip, speed, timing, key and sections. | | speed, chip |
| `menu.pattern` | Pattern | Work on the current pattern: new, copy, transpose, clear, double or halve its length. | | pattern, transpose |
| `menu.instrument` | Instrument | Create, copy, load and save instruments and arpeggios. | | instrument, arpeggio |
| `menu.tools` | Tools | Helpers: sound check, Conversion Lab, buzzer bass wizard, drum designer. | | buzzer, Conversion Lab |
| `menu.help` | Help | The help pages, glossary, keyboard shortcuts, first-run tips and About. | | |
| `top.search` | Search commands | Type what you want to do and pick it from the list. Faster than hunting through menus. Shortcut Ctrl+K. | | command search |
| `top.song-title` | {name} | The song's name. Click to rename. It is also the default file name when you export. | | |
| `top.saved` | Saved | Your changes are saved. It changes to "Saving…" while saving and "Not saved" if something went wrong (click for why). | | |
| `top.chip` | Chip · {chip} · {machine} | Which sound chip and machine the song is written for. Changing it retunes the song so it still sounds right. | `clock`: "{clock} million ticks a second." | chip, AY, YM, 128K, Pentagon, Next, clock |
| `top.simple-pro` | Simple / Pro | Simple shows the piano roll and plain settings. Pro shows the tracker grid and effect codes. Both edit the same song; switch any time. | | Simple view, Pro view, piano roll, tracker, effect |
| `top.undo` | Undo (Ctrl+Z) | Takes back your last change. Press again to go further back. | | |
| `top.redo` | Redo (Ctrl+Y) | Puts back a change you undid. | | |

### C.2 Transport

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `transport.play` | Play / Playing (Space) | Starts and pauses the music. Green means it is playing. Space does the same. | | |
| `transport.stop` | Stop | Stops the music and goes back to where you started playing. Press twice to go to the start of the song. | | |
| `transport.loop` | Loop pattern | When on, the current pattern repeats instead of carrying on through the song. Handy while you work on one part. | | loop, pattern |
| `transport.position` | Position · {pos} · {pattern} · {row} | Where the music is now: entry {pos} of the song order, pattern {pattern}, row {row}. Numbers are in hex. | `rows`: time from the song start, "{m}:{ss}.{t} into the song." | position, pattern, row, hex |
| `transport.speed` | Speed · {n} | Speed: frames per row. The song plays {hz} frames a second. | `speed`; scale 1–12 with `speed` per option; machine note. | speed, frame, row, ms |
| `transport.rate` | {n}Hz | How many times a second the music is updated (the player rate). 50 Hz is standard on the Spectrum; faster rates allow smoother effects but use more of the Spectrum's time. | `rate`; scale 50, 100, 150, 200 Hz. | Hz, player, frame |
| `transport.tempo` | Tempo · {n} bpm | How fast the music feels, in beats a minute. Any tempo plays true: where it needs it, rows take two neighbouring speeds in turn so the beat stays exact. | `tempo`, plus "Speeds {speeds} at {rate} Hz, {rpb} rows a beat." | tempo, bpm, beat, speed |
| `transport.octave` | Octave · {n} | Which octave the computer keyboard plays. Z plays C-{n}. Higher = higher notes. | "Z = C-{n}, Q = C-{n+1}." | octave, note |
| `transport.octave-step` | Octave and step | The octave new notes go in, and how many rows the cursor moves after each note. | | octave, note, row |
| `transport.step` | Step · {n} | How many rows the cursor jumps down after you type a note. 0 = it stays put. | `rows`: "{n} rows = {time} at the current speed." | row, speed |
| `transport.edit-mode` | Edit mode (on/off) | When on, typing on the keyboard writes notes into the song. When off, the keyboard only plays notes so you can try ideas safely. | | |
| `transport.follow` | Follow playback | When on, the view scrolls to keep up with the playing music. | | follow |
| `transport.channels` | Channels · {real} + {virtual} virtual | How many channels the song uses: {real} real ones on the chip and {virtual} virtual channels that borrow spare space. | | channel, virtual channel |

### C.3 Stage tabs

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `stage.write` | Write (F1 on the tab bar) | Write and edit the notes: tracker, piano roll, notation or tab. | | tracker, piano roll, notation, tab |
| `stage.sound` | Sound (F2) | Design instruments: how each sound's loudness, pitch and noise change over time. | | instrument, noise |
| `stage.chords` | Chords (F3) | Build arpeggios that make one channel sound like a chord. | | arpeggio, chord, channel |
| `stage.arrange` | Arrange (F4) | Put patterns in order, name sections and fit extra parts onto the chip. | | pattern, section, virtual channel |
| `stage.convert` | Convert (F5) | Bring in MOD, MIDI and other songs and compare different ways of fitting them onto the chip. | | .mod, MIDI, Conversion Lab |
| `stage.polish` | Polish (F6) | Check the sound for problems and fix them with one click. | | |
| `stage.export` | Export (F7) | Save the song for a Spectrum, another music program, or to share. | | export |

Build note: on the stage tabs the function keys select stages, but F1 also opens help for a focused item (docs/17 §4). When focus is on a stage tab, F1 opens that tab's help card; the Write stage's shortcut works only when focus is not on a help-bearing item. If that proves unworkable, other keys will be chosen in the design.

### C.4 Project panel (left)

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `project.panel` | Project | Everything in your song: song order, instruments, arpeggios and imported files. | | |
| `project.collapse` | Collapse panel / Expand project panel | Hides the panel to a thin strip to give the editor more room, and shows it again. FrenzAY remembers your choice. | | |
| `project.song-order` | Song order | The patterns in the order they play. Drag to reorder; click to jump there. | | position, pattern |
| `project.song-order.item` | {pos} · {pattern} | Entry {pos} plays pattern {pattern}. Several entries can play the same pattern. | `rows`: "Starts {m}:{ss} into the song, lasts {time}." | position, pattern |
| `project.instruments` | Instruments | Your song's sounds. Drag one onto a channel to use it; double-click to edit it in Sound. | | instrument |
| `project.instrument.item` | {nn} {name} · {type} | Instrument {nn}. Its type says what it's built from: Tone (a plain note), Tone + env (buzzer), Noise, Drum (noise and a pitch drop) or Arp (has an arpeggio). | | tone, buzzer, noise, drum, arpeggio, hex |
| `project.arpeggios` | Arpeggios | Your song's arpeggio patterns. Attach one to an instrument or a note. | | arpeggio, ornament |
| `project.imported` | Imported files | Files you brought in, kept so you can reopen them in the Conversion Lab. | | Conversion Lab |
| `project.find` | Find | Search the song for a note, instrument or effect. | | |
| `project.add` | Add | Add a new pattern, instrument or arpeggio to this list. | | |
| `project.library` | Library | Ready-made instruments and arpeggios you can copy into the song. | | |

### C.5 Display-mode switch and pattern toolbar (Write stage)

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `write.mode.tracker` | Tracker (Alt+1) | Shows the song as a grid of rows, one column per channel. Best for exact control. | | tracker, row, channel |
| `write.mode.roll` | Piano roll (Alt+2) | Shows notes as bars on a grid. Best for drawing tunes with the mouse or a finger. | | piano roll |
| `write.mode.notation` | Notation (Alt+3) | Shows the song as written music on staves, for people who read music or want to print it. | | notation, staff |
| `write.mode.tab` | Tab (Alt+5) | Shows the song as guitar or bass tab. | | tab |
| `write.mode.split` | Split (Alt+4) | Shows two views at once, linked. Ctrl+\ swaps them. | | split |
| `write.cols.notes` | Notes | Show or hide the note column. | | note |
| `write.cols.volumes` | Volumes | Show or hide the volume column. | | volume |
| `write.cols.effects` | Effects | Show or hide the effect column. | | effect |
| `write.pattern.new` | New | Adds a new, empty pattern after this one in the song order. | | pattern, position |
| `fold.more` | More | Tools that do not fit here, and the pattern tools. | | transpose, pattern |

### C.6 Inspector (right)

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `inspector.panel` | Inspector | Settings for whatever you've selected. Select a note, instrument or section to see it here. | | inspector |
| `inspector.collapse` | Collapse panel | Hides the inspector to give the editor more room. | | |
| `inspector.cell` | Row {row} · channel {ch} | The note you've selected: row {row} in channel {ch}. | `rows`: "{time} into this pattern." | row, channel, hex |
| `inspector.note` | Note · {note} | The pitch, as letter, sharp sign (#) or dash, and octave. C-4 is middle C. | `tonePeriod`: "{hz} Hz on this chip." | note, octave, sharp |
| `inspector.instrument` | Instrument · {nn} {name} | The sound this note plays with. | | instrument |
| `inspector.volume` | Volume · {hex} ({n}) | How loud this note is, 0 to 15 (0 to F in hex). Blank means "use the instrument's own volume". | `volume` | volume, hex |
| `inspector.envelope` | Envelope · {shape} · {period} | Switches the chip's hardware envelope on for this channel, with its shape and how fast it repeats. A dot means unchanged. | `envPeriod`: "{hz} Hz." Shape pictures: section C.9 | hardware envelope, period |
| `inspector.ornament` | Ornament · {n} | The short list of pitch steps this note uses, for a quick chord or a trill. 0 means none; a dot means unchanged. | | ornament, arpeggio |
| `inspector.row-shared` | On this row · {kind} | More than one channel sets the {kind} on this row. The chip has only one, so the last channel listed (A, B, C order) is the one you hear. | | hardware envelope, noise, channel |
| `inspector.row-shared.envelope` | envelope (the {kind} word in `inspector.row-shared`) | | | |
| `inspector.row-shared.noise` | noise (the {kind} word in `inspector.row-shared`) | | | |
| `inspector.effect` | Effect · {code} | An extra instruction on this note, such as a slide or wobble. "none" means it plays plainly. | Depends on the effect (section C.7). | effect |
| `inspector.fix` | Fix · {problem} | FrenzAY found a problem here. Click to see why and a one-click fix. | | |
| `inspector.effect-help` | Effect help | The effect codes you can type in Pro view, and what each does. Hover a code for details. | | effect, Pro view |

### C.7 Effect codes (shown in the inspector list and on hover in the tracker)

Rewritten 15 November 2026 to the approved Pro grid (`docs/design/pro-grid.md`), which follows Pro Tracker 3 and Vortex Tracker II. An effect is four characters: the effect number, then three hex digits, written here as x, y and z. A dot means that place is not used. Simple view has no effect column; there these appear as plain options (section D.2).

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `fx.1` | 1xyz · Slide up | The pitch rises while the note plays. x is how many frames pass between steps (1 = every frame); yz is the size of each step. | `frames` for x: "{n} frames = {ms}." | slide, frame, hex |
| `fx.2` | 2xyz · Slide down | The pitch falls while the note plays. x is how many frames pass between steps; yz is the size of each step. | `frames` for x | slide, frame, hex |
| `fx.3` | 3xyz · Glide to note | The pitch slides from the previous note to this one instead of jumping. x is how many frames pass between steps; yz is the size of each step. | `frames` for x | glide, frame |
| `fx.4` | 4.yz · Sample position | Starts the instrument from line yz of its sound instead of the beginning. | | instrument, hex |
| `fx.5` | 5.yz · Ornament position | Starts the ornament from step yz instead of the beginning. | | ornament, hex |
| `fx.6` | 6.yz · On/off | Switches the note on and off over and over: on for y frames, off for z frames. Makes a stutter or tremolo. | `frames` for y and z | frame |
| `fx.9` | 9xyz · Envelope slide up | Raises the hardware envelope's period step by step, so a buzzer bass falls in pitch. x is how many frames pass between steps; yz is the size of each step. | `frames` for x; `envPeriod` | hardware envelope, buzzer, frame |
| `fx.A` | Axyz · Envelope slide down | Lowers the hardware envelope's period step by step, so a buzzer bass rises in pitch. x is how many frames pass between steps; yz is the size of each step. | `frames` for x; `envPeriod` | hardware envelope, buzzer, frame |
| `fx.B` | B.yz · Speed | Changes the song's speed from this row on: yz frames for each row (01 to FF). Smaller is faster. | `frames`: "{n} frames a row = {bpm}." | speed, frame, tempo |

**Place labels** (the name a screen reader gives each box of an effect in the inspector, and the box's hover text; added 21 November 2026). `{effect}` is the effect's name from the table above.

| Help id | Wording |
|---|---|
| `fx.place.x` | {effect}: frames between steps |
| `fx.place.yz-step` | {effect}: size of each step |
| `fx.place.yz-line` | {effect}: line of the instrument to start from |
| `fx.place.yz-orn` | {effect}: step of the ornament to start from |
| `fx.place.y-on` | {effect}: frames on |
| `fx.place.z-off` | {effect}: frames off |
| `fx.place.yz-speed` | {effect}: frames for each row |

Quick chords are not an effect here: they are made with an ornament (the Ornament column) or the Arpeggio Builder. Wobble (vibrato) and getting louder or quieter are drawn in the instrument, not typed as effects. The hardware envelope is switched on in the Envelope column, with its period in the row-wide column.

### C.8 Mixer dock (bottom)

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `mixer.dock` | Mixer | One strip per channel: a live picture of its sound, its level and mute/solo. | | mixer, channel |
| `dock.label` | Bottom panel | The name a screen reader gives the whole bottom area, which holds the Mixer, Keyboard and Registers tabs. The hover title stays `mixer.dock`. | | |
| `mixer.collapse` | Collapse dock / Expand dock | Hides the mixer to give the editor more room, and shows it again. | | |
| `mixer.strip` | {ch} · {name} | Channel {ch}, playing {name}. The trace shows the sound's shape as it plays. | | channel |
| `mixer.strip.virtual` | D · {name} (virtual) · Borrows free space | A virtual channel. It has no chip channel of its own; it plays in gaps on A, B and C. | | virtual channel |
| `mixer.mute` | Mute {ch} | Silences this channel while you work. Nothing is deleted, and the export is not affected. | | mute |
| `mixer.solo` | Solo {ch} | Plays only this channel (and any others on solo). | | solo |
| `mixer.level` | vol {n} | This channel's current volume. | `volume` | volume |
| `mixer.tne` | T · N · E | Lit while this channel is playing tone (T), noise (N) or the hardware envelope (E). They show what is sounding; they are not switches. | | tone, noise, hardware envelope |
| `mixer.noise` | Noise · period {n} · Shared by all channels | The chip's one noise maker. Every channel that uses noise gets the same hiss, so two drums at once can clash. | `noisePeriod` | noise, period, channel |
| `mixer.envelope` | Envelope · shape {n} | The chip's one hardware envelope and the pattern it's making now. Only one sound at a time can really use it. | Shape list (section C.9); `envPeriod` when playing. | hardware envelope |
| `mixer.mute-noise` | Mute Noise | Silences the noise maker on every channel, so you can hear the notes without the drums. | | noise, mute |
| `mixer.solo-noise` | Solo Noise | Plays only the noise maker. | | noise, solo |
| `mixer.mute-envelope` | Mute Envelope | Silences every sound using the hardware envelope. | | hardware envelope, mute |
| `mixer.solo-envelope` | Solo Envelope | Plays only sounds using the hardware envelope. | | hardware envelope, solo |
| `mixer.tab.mixer` | Mixer | Shows the channel strips. | | |
| `mixer.tab.registers` | Registers | Shows the chip's 16 settings as they change each frame, for experts. | | register, frame |
| `mixer.tab.keyboard` | Keyboard | Shows an on-screen piano you can click to play notes. | | |

### C.8a Settled at the mixer review (22 November 2026)

- The envelope shape in the Envelope strip is one hex digit, as in the grid (`shape C`); the board's "shape 10" predates that.
- How mute and solo combine: mute wins over solo on the same channel; with anything on solo, a channel is heard if it is on solo itself, or uses the envelope while Envelope is on solo (its whole sound), or uses noise while Noise is on solo (its noise only); several solos add up; Mute Noise takes noise off every channel; Mute Envelope silences every channel on the envelope.

### C.9 Hardware envelope shapes (used wherever a shape number or picture appears)

| Shape | Plain description |
|---|---|
| 0–3, 9 | Falls from loud to silent once, then stays silent. |
| 4–7, 15 | Rises from silent to loud once, then drops to silent. |
| 8 | Falls from loud to silent, again and again: a saw shape. As a buzzer it sounds bright and raspy. |
| 10 | Falls then rises, again and again: a triangle shape. As a buzzer it sounds softer and rounder. |
| 11 | Falls to silent once, then jumps to loud and stays there. |
| 12 | Rises from silent to loud, again and again: a saw shape the other way up. Bright and raspy. |
| 13 | Rises to loud once and stays there. |
| 14 | Rises then falls, again and again: a triangle shape. Soft and round. |

### C.10 Status bar

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `status.theme` | Theme: {name} | The colour scheme. Click to switch between Dark, Light, High contrast and Retro. | | |
| `status.clock` | {chip} {clock} MHz · {rate} Hz | The chip's speed and how often the music is updated. | `clock`; `rate` | clock, MHz, Hz, AY, YM |
| `status.player-time` | Player time {n}% | How much of the Spectrum's time the music player needs each frame. Lower leaves more for a game. | `playerTime` | player time, frame, T-state |
| `status.song-size` | Song {n} KB | How much memory the song takes on the Spectrum, not counting the player. | `size` | KB, byte, player |
| `status.edit-mode` | Edit mode | Shown while typing writes notes into the song. | | |

## D. Write stage

### D.1 Tracker grid (board 2, Write · Pro; also Laptop, ThemeHC, ThemeRetro)

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `tracker.pattern` | Pattern {nn} | The pattern you're editing. Rows play from top to bottom; each column is one channel. | `rows`: "{rows} rows = {time} at speed {speed}." | pattern, row, channel, speed |
| `tracker.row-number` | Row {hex} | Row number, counted in hex from 00. Brighter rows mark each beat; the brightest mark each bar. | `rows`: "{time} into the pattern; beat {b} of bar {bar}." | row, hex, beat, bar |
| `tracker.channel-head` | {ch} · {part} · {instrument} | Channel {ch}, used for the {part} part, mostly with {instrument}. Click to select the whole column. | | channel, instrument |
| `tracker.channel-head.virtual` | D · {part} · virtual | A virtual channel. Its notes are fitted into gaps on A, B and C when the song plays. Notes that can't fit are marked. | | virtual channel |
| `tracker.cell.note` | {note} | A note: letter, sharp (#) or dash, then octave. `---` is empty; `R--` or `===` stops the sound. | `tonePeriod`: "{hz} Hz, period {p} on this chip." | note, octave, sharp, period |
| `tracker.cell.instrument` | Instrument {nn} | Which instrument plays this note (number in hex). Blank = same as the last one. | | instrument, hex |
| `tracker.cell.volume` | Volume {h} | Volume for this note, 1–F in hex (F = 15 = full). Blank = the instrument's own volume. | `volume` | volume, hex |
| `tracker.cell.effect` | Effect {code} | An effect on this note. Hover for what it does (section C.7). | | effect |
| `tracker.cell.envelope` | Envelope {h} | Switches the chip's hardware envelope on for this channel with shape {h} (1 to E). F switches it off. A dot leaves it as it was. | Shape pictures: section C.9 | hardware envelope, buzzer |
| `tracker.cell.ornament` | Ornament {h} | Which ornament this note uses: a short list of pitch steps that turns one note into a quick chord or a trill. 0 = none. A dot leaves it as it was. | | ornament, arpeggio |
| `tracker.row.env-period` | Envelope period {hhhh} | How fast the hardware envelope repeats on this row. One value for the whole row, because the chip has only one envelope. Smaller = higher buzz. | `envPeriod`: "{hz} Hz." | hardware envelope, period, hex |
| `tracker.row.noise` | Noise {hh} | The pitch of the chip's noise on this row, 00 to 1F. One value for the whole row, because the chip has only one noise maker. Smaller = brighter hiss. | `noisePeriod` | noise, hex |
| `tracker.cursor` | Cursor | Where typing goes. Arrow keys move it; Tab jumps to the next channel. | | |
| `tracker.playhead` | Playhead | The row playing now (amber line). | | |
| `tracker.clash` | Fix · {problem} | Two channels want the shared noise maker or envelope at the same moment, so one cuts the other off. Click for a fix. | | noise, hardware envelope, channel |
| `tracker.hear-it` | Hear it | Plays a short loop around this problem so you can hear it, before and after the fix. | | |
| `tracker.fix.move-hihat` | Move hi-hat | Moves the hi-hat to the next free row so the snare plays in full. You can undo it. | `rows`: "Moves it {n} rows ({time}) later." | hi-hat, snare, row |

### D.2 Piano roll, Simple view (board 3; tablet board 1)

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `roll.draw` | Draw notes | Click or drag on the grid to add notes. Drag a note's end to make it longer. | | |
| `roll.select` | Select | Click or drag a box to pick notes, then move, copy or delete them. | | |
| `roll.snap` | Snap · {value} | New and moved notes line up with this grid. "1 row" is finest; "Beat" lines up with each beat. | `rows`: "1 row = {time}; 1 beat = {time}." | snap, row, beat |
| `roll.show` | Show · {part} | Which parts are shown. Hidden parts still play. | | |
| `roll.part` | {part} | Show or hide this part's notes. Colours match the channels. | | channel |
| `roll.keys` | {note} (piano keys) | Click a key to hear that note. | `tonePeriod` | note |
| `roll.drum-lane` | {drum} | The drum lane: each mark is one hit of this drum. | | drum, kick, snare, hi-hat |
| `roll.note` | {note} · {length} | One note. Higher on the grid = higher pitch; longer = held longer. | `rows`: "{n} rows = {time}." | note, row |
| `roll.selected` | Selected note | Settings for the note you've picked. | | |
| `roll.selected.part` | Part · {part} ({ch}) | Which part and channel this note belongs to. | | channel |
| `roll.selected.sound` | Sound · {name} | The instrument this note plays with. | | instrument |
| `roll.selected.length` | Length · {n} rows | How long the note lasts. | `rows` | row |
| `roll.selected.loudness` | Loudness · {n} | How loud this note is. | `volume` | volume |
| `roll.movement` | Add movement | Makes the note move as it plays. These turn into effect codes in Pro view. | | effect, Pro view |
| `roll.movement.vibrato` | Vibrato | A gentle wobble in pitch. | | vibrato |
| `roll.movement.slide-in` | Slide in | The note slides up into its pitch from slightly below. | | slide |
| `roll.movement.fade-out` | Fade out | The note gets quieter until it stops. | | fade out |

### D.3 Notation (board 25; phone board 7)

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `notation.timing` | {rpb} rows = 1 beat · {ts} · {key} | How rows are shown as written notes, the time signature and the key. Change them in Score settings. | `tempo` | row, beat, time signature, key |
| `notation.paper` | Paper | Shows the score in black on white, as it would print. | | |
| `notation.dur.whole` | Whole note (1) | Next note lasts 4 beats in 4/4. | `rows`: "{rows} rows = {time}." | beat |
| `notation.dur.half` | Half note (2) | Next note lasts 2 beats in 4/4. | `rows` | beat |
| `notation.dur.quarter` | Quarter note (3) | Next note lasts 1 beat. | `rows` | beat |
| `notation.dur.eighth` | Eighth note (4) | Next note lasts half a beat. | `rows` | beat |
| `notation.dur.sixteenth` | Sixteenth note (5) | Next note lasts a quarter of a beat: one row at 4 rows a beat. | `rows` | beat, row |
| `notation.dot` | Dot (.) | Makes the note half as long again. | `rows` | dot |
| `notation.sharp` | Sharp (+) | Raises the note a semitone. | | sharp, semitone |
| `notation.flat` | Flat (-) | Lowers the note a semitone. | | flat, semitone |
| `notation.natural` | Natural | Cancels a sharp or flat. | | natural |
| `notation.rest` | Rest (0) | Adds a silence of the chosen length. | `rows` | rest |
| `notation.tie` | Tie (T) | Joins this note to the next one of the same pitch. | | tie |
| `notation.follow` | Follow | Scrolls the score to keep the playing note in view. | | follow |
| `notation.staff` | {ch} · {part} · {clef} | Channel {ch}'s staff. The clef suits its notes: treble for high, bass for low, percussion for drums. | | staff, treble, bass, percussion, channel |
| `notation.chord-symbol` | {chord} | The chord FrenzAY hears here, written as a name such as Am7. | | chord, minor, 7th |
| `notation.selected` | Selected note · {note} · {duration} | The note you've picked, as pitch and written length. | `rows` | note |
| `notation.bar-beat` | Bar · beat · {bar} · {beat} | Where the note is: bar number and beat in the bar. | `duration` | bar, beat |
| `notation.tracker-ref` | Tracker · row {row} · {ch} | The same note in the tracker grid. Click to jump there. | | tracker, row |
| `notation.time-signature` | Time signature · {ts} | How beats are grouped into bars. Only changes how the music is written, not how it sounds. | | time signature, bar, beat |
| `notation.rows-per-beat` | Rows per beat · {n} | How many tracker rows count as one beat. Only changes how notes are written, never how they sound. | `rows`: "One beat = {time}." | row, beat |
| `notation.key` | Key · {key} | Which sharps or flats the score uses. Found automatically; change it if it looks wrong. | | key, sharp, flat |
| `notation.ornaments` | Show effects as ornaments | Shows slides, wobbles and arpeggios as music symbols. | | effect, slide, vibrato, arpeggio |
| `notation.colour` | Colour notes by channel | Colours each note to match its channel. | | channel |
| `notation.staves` | Staves · {list} | Choose which channels get a staff and which clef each uses. | | staff |
| `notation.print` | Print / PDF | Prints the score, or saves it as a PDF. | | |
| `notation.musicxml` | MusicXML | Saves the score as MusicXML for other notation programs. | | MusicXML |

### D.4 Tab (board 26; tablet board 5)

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `tab.show` | Notation + tab / Tab only | Show written notes above the tab, or tab on its own. | | notation, tab |
| `tab.type-hint` | Type 0–24 fret · ↑↓ string | Type a number to set the fret; use the up and down arrows to change string. | | fret |
| `tab.number` | String {s} ({name}) fret {f} | Play this note on string {s} at fret {f}. FrenzAY picks frets close together so it's easy to play. | "{note}, {hz} Hz." | fret, tab |
| `tab.play-it-on` | Play it on · {instrument} | Which instrument this part's tab is written for. Doesn't change the sound. | | tab |
| `tab.tuning` | Tuning · {name} | The notes the strings play when open. | | tuning |
| `tab.capo` | Capo · {n} | Fret where a capo sits. Tab numbers count from it. | `semitones`: "Raises every string {n} semitones." | capo, semitone |
| `tab.range` | Better · {n} notes out of guitar range | These notes are too high or low for this instrument. Tab shows them an octave nearer; the song isn't changed. | | octave |
| `tab.show-me` | Show me | Jumps to the first out-of-range note. | | |
| `tab.fretboard` | String {name}, fret {f} | Tap to put this note at the cursor. | "{note}." | fret |

### D.5 Split (board 27)

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `split.top` | Top pane · {mode} | What the top half shows. | | split |
| `split.bottom` | Bottom pane · {mode} | What the bottom half shows. | | split |
| `split.link` | Link selection | When on, picking a note in one pane picks it in the other too. | | |
| `split.ref` | {mode} · {where} | Where the selected note is in each view. | | |

### D.6 Touch note entry (tablet and phone)

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `touch.octave-down` | Octave down | The keys play one octave lower. | | octave |
| `touch.octave-up` | Octave up | The keys play one octave higher. | | octave |
| `touch.key` | {note} | Tap to enter this note at the cursor. | `tonePeriod` | note |
| `touch.rest` | Rest | Enters a silence at the cursor. | | rest |
| `touch.delete` | Delete | Removes the note at the cursor. | | |
| `touch.step` | Step {n} | How far the cursor moves after each note. | `rows` | row |
| `touch.hide` | Hide | Hides the keyboard to see more of the music. | | |
| `touch.instrument` | {nn} {name} | The instrument new notes use. Tap to change. | | instrument |
| `touch.channel` | {ch} {part} | Shows and edits this channel. Swipe to switch. | | channel |
| `touch.roll` | Roll | Switches to the piano roll. | | piano roll |
| `touch.next` | Next | Moves the cursor to the next note. | | |
| `touch.dur` | Half / Quarter / Eighth / Sixteenth | Length of the next note you enter. | `rows` | beat |
| `touch.new-pattern` | New pattern | Adds an empty pattern after this one. | | pattern |

## E. Start, hints, command search and history

### E.1 Start (board 1; phone board 1)

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `start.template.empty` | AY · 128K · Empty song | A blank song with 3 channels for the Spectrum 128K. | | AY, 128K, channel |
| `start.template.game` | Game-safe · Game music | A small, quick setup that keeps one channel free for game sound effects. | | Game-safe, channel |
| `start.template.next` | Next · 3×AY · Spectrum Next | Three AY chips, up to 9 channels. | | Next, AY, channel |
| `start.template.ym` | YM2149 · Atari ST / YM | The YM chip at 2 MHz, ready to export as .ym. | `clock` | YM, MHz, .ym |
| `start.recent` | {name} · {when} | A song you worked on recently. Click to open. | | |
| `start.open` | Open… | Open a song file from your computer. | | |
| `start.drop` | Drop a file here · {formats} | Drag in a song file to bring it in. MOD and MIDI open in the Conversion Lab. | | .pt3, .mod, MIDI, .ym, .psg, .vgm |
| `start.start-in` | Start in · Simple / Pro | Which view you start in. Switch any time. | | Simple view, Pro view |
| `start.change-chip` | You can change the chip any time | Picking a template isn't final; the song can be moved to another chip later. | | chip |
| `start.tips` | Show tips while I work | Shows four short tips the first time you use each area. | | |
| `start.tour` | Take the 2-minute tour | A quick guided look round the main screen. | | |
| `start.create` | Create song | Starts a new song with the chosen template. | | |
| `start.tap-to-start` | Tap to start sound | Phones and tablets only play sound after you tap. Tap once to switch sound on. | | |
| `start.import` | Import file | Bring in a song from another program. | | |

### E.2 First-run hints (board 11)

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `hints.card` | Tip {n} of 4 · {title} | A quick tip about this part of the screen. Tips show once; turn them back on from Help. | | |
| `hints.next` | Next | Shows the next tip. | | |
| `hints.skip` | Skip tips | Hides the tips. Turn them back on from Help › Show tips. | | |

### E.3 Command search and history (board 10)

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `palette.box` | Search commands | Type a few letters of what you want; Enter runs the best match, arrows pick another, Tab shows options, Esc closes. | | command search |
| `palette.item` | {command} · {stage} · {shortcut} | A command, the stage it's in and its keyboard shortcut. | | |
| `history.panel` | History | Every change you've made, newest at the bottom. Click a step to go back to how the song was then. Ctrl+Z and Ctrl+Y step through it. | | |
| `history.item` | {change} · {time} | One change and when you made it. Click to return to this point; later changes stay in the list until you make a new one. | | |
| `history.options` | History options | Clear the history or choose how many steps to keep. | | |
| `history.snapshot` | Save a snapshot | Keeps a named copy of the song as it is now, to come back to later. | | |

## F. Sound stage: Instrument Studio (board 4; tablet board 3; phone board 3)

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `sound.title` | {nn} · {name} | The instrument you're editing. Click the name to rename it. | | instrument |
| `sound.start-from` | Start from · {preset} | Load a ready-made sound to change. Your current settings are replaced; Undo brings them back. | | instrument |
| `sound.preset.pluck` | Pluck | Sharp start, quick fade, like a plucked string. | | pluck |
| `sound.preset.buzz-bass` | Buzz bass | The growly Spectrum bass made with the hardware envelope. | | buzzer, hardware envelope |
| `sound.preset.kick` | Kick | A low thud: a fast drop in pitch with a burst of noise. | | kick, noise |
| `sound.preset.snare` | Snare | A sharp crack made from noise and a short tone. | | snare, noise, tone |
| `sound.preset.flute` | Flute | A soft note with a gentle wobble. | | vibrato |
| `sound.preset.pad` | Pad | A soft, slow sound to fill the background. | | pad |
| `sound.tool.draw` | Draw | Draw values on a lane with the mouse, finger or pen. | | |
| `sound.tool.line` | Line | Drag to draw a straight line, for smooth fades and slides. | | |
| `sound.tool.select` | Select | Pick a range of frames to copy, move or loop. | | frame |
| `sound.lane.volume` | Volume · 0–15 | How loud the sound is on each frame. Taller bars = louder. | `volume` per bar; `frames` for the bar's time. | volume, frame |
| `sound.lane.pitch` | Pitch · vibrato · bends | How far the pitch moves from the note on each frame. Draw a wave for vibrato or a slope for a bend. | `semitones` / `cents` per bar. | vibrato, semitone, cents |
| `sound.lane.noise` | Noise · adds hiss / attack | How much hiss is mixed in on each frame. A little at the start gives a sharper attack. | `noisePeriod` per bar. | noise, attack |
| `sound.lane.mix` | Mix · tone · noise · env | Which parts sound on each frame: the note (tone), the hiss (noise) and the envelope. | | tone, noise, hardware envelope |
| `sound.loop-handle` | LOOP | While a note is held, the frames between these handles repeat. Drag to change. | `frames`: "Loops {from}→{to}: {n} frames = {time}." | loop, frame |
| `sound.length` | Length · {n} frames | How long the sound's settings run before it holds or loops. | `frames` | frame |
| `sound.loop` | Loop · {from} → {to} | Which frames repeat while the note is held. | `frames` | loop, frame |
| `sound.step` | {n} frame / step | How long each bar on the lanes lasts. | `frames` | frame |
| `sound.base-volume` | Base volume · {n} | Overall loudness of this instrument. The lanes go up and down from here. | `volume` | volume |
| `sound.hw-envelope` | Hardware envelope · the "buzz" | Uses the chip's envelope for this sound, which gives the buzzy bass. Only one channel can use it at a time. | `envPeriod` | hardware envelope, buzzer, channel |
| `sound.follows-note` | Follows note · {on/off} | When on, the envelope's speed is tuned to each note, so buzz bass stays in tune. | | hardware envelope |
| `sound.used-in` | Used in · {list} | Where this instrument is used. Click to jump there. | | pattern, channel |
| `sound.waveform` | Waveform | A live picture of the sound. Layers show the tone, noise and envelope, and how they add up. | | tone, noise, hardware envelope |
| `sound.env-shape` | Envelope shape {n} | Pick the envelope's pattern (section C.9). | `envPeriod` | hardware envelope |
| `sound.test` | Test {note} | Plays the sound on {note}. Change the note with the keyboard. | `tonePeriod` | note |
| `sound.keyboard-hint` | Play with your computer keyboard · Z is C-4 | The bottom letter row plays white keys, the row above plays black keys. | | note |
| `sound.drag-hint` | Drag from the list onto a channel to use it | Drag this instrument from the Instruments list onto a channel in Write. | | channel |
| `sound.lane-switch` | Volume / Pitch / Mix | Phone only: which lane is shown. | | |

## G. Chords stage: Arpeggio Builder (board 5)

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `arp.title` | {id} · {name} | The arpeggio you're editing. | | arpeggio |
| `arp.chord.*` | Major / Minor / Minor 7th / Major 7th / Sus 4 / Power / Octave / Diminished | Fills the steps with this chord's notes. Major sounds bright, minor darker, 7ths richer, sus open, power plain and strong, octave hollow, diminished tense. | `semitones` for each note in the chord. | chord, major, minor, 7th, sus, power chord, octave, diminished |
| `arp.hear-on` | Hear on {note} | Plays the arpeggio starting from {note}. | | note |
| `arp.row` | {+n} · {interval} | Notes on this line play {n} semitones above the root. | `semitones` | semitone, interval, root |
| `arp.step` | Step {s}, {+n} | Click to switch this step on or off at {+n} semitones. | `frames`: "Step {s} starts {time} after the note." | semitone |
| `arp.speed` | How fast the notes change · {n} frames | The chord moves to its next note every {n} frames. Fewer frames = faster and buzzier; more = slower and clearer. | `frames`; scale 1–4 (docs/17 example); machine note. | frame, ms, arpeggio |
| `arp.plays-as` | Plays as · {notes} | The notes you'll hear, starting from {root}. One channel sounds like a full chord. | | note, channel, chord |
| `arp.steps` | Steps · {n} | How many steps before it repeats. | `frames`: "{n} steps × {speed} frames = {time} per cycle." | frame |
| `arp.loop` | Loop · {whole/from n} | Which steps repeat while the note is held. | | loop |
| `arp.direction` | Direction · {up/down/up-down/random} | The order the chord notes play in. | | |
| `arp.attach` | Attach to {nn} | Adds this arpeggio to instrument {nn}, so every note it plays becomes this chord. | | instrument |
| `arp.insert` | Insert in pattern | Puts this arpeggio on the selected note in Write. | | pattern |
| `arp.use-hint` | Use it | Attach to an instrument, or put it on a note in a pattern as an ornament, for a quick chord. | | ornament |

## H. Arrange stage: song and virtual channels (board 6; tablet board 4)

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `arrange.song` | Song · {n} positions · {length} · loops to {pos} | The whole song: how many entries, how long it plays and where it goes back to when it repeats. | `duration` | position, loop |
| `arrange.sections` | Sections | Named parts of the song. Drag their edges to change where they start and end. | | section |
| `arrange.section` | {name} | One section. Click to select its patterns; drag to move it. | `duration` | section |
| `arrange.snap` | Snap to position | Section edges line up with song entries. | | snap, position |
| `arrange.add-section` | Add section | Name a new section from the selected entries. | | section |
| `arrange.duplicate` | Duplicate (Ctrl+D) | Copies the selected entries. The copies play the same patterns. | | pattern |
| `arrange.block` | {pattern} | One entry in the song. Right-click (or long-press) for options. | `rows`: "{time} long." | pattern, position |
| `arrange.free-space` | Free space for D | Moments where a real channel is silent, so the virtual channel can play there. | | virtual channel |
| `arrange.menu.open` | Open in editor (Enter) | Opens this pattern in Write. | | |
| `arrange.menu.unique` | Make unique copy | Turns this entry into its own pattern, so changing it doesn't change the others. | | pattern |
| `arrange.menu.transpose` | Transpose… (Ctrl+T) | Plays this entry higher or lower. | `semitones` | transpose |
| `arrange.menu.move` | Move to channel | Moves this part to another channel. | | channel |
| `arrange.menu.borrow` | Let D borrow this space | Lets the virtual channel play in this block's quiet moments. | | virtual channel |
| `arrange.menu.delete` | Delete (Del) | Removes this entry from the song. The pattern stays in the list. | | |
| `vc.summary` | Channel D · {name} · {pct}% placed | How much of the virtual channel fits. The rest is dropped. | | virtual channel |
| `vc.dropped` | {n} of {total} notes dropped · {where} | Notes that couldn't find room. | | |
| `vc.show-dropped` | Show dropped notes | Marks the notes that won't play. | | |
| `vc.way.gaps` | Fill gaps and rests | Plays the extra part where a channel is silent or a note has faded. Costs nothing on the Spectrum. | | |
| `vc.way.nudge` | Nudge notes ±1 row | Moves a note slightly earlier or later to find room. | `rows`: "1 row = {time}." | nudge, row |
| `vc.way.drums` | Drums play over parts | Short drum hits briefly take over another channel. | | drum |
| `vc.way.merge` | Merge doubled notes | When two parts play the same note, one channel plays it for both. | | |
| `vc.way.loudest` | Keep the loudest parts | When there's no room, the quietest note gives way. | | |
| `vc.way.time-share` | Share by time (fast switching) | Two parts take turns on one channel very fast. Sounds a bit like an arpeggio. | | arpeggio |
| `vc.way.envelope` | Use envelope as a voice | The hardware envelope plays a note as an extra voice. | | hardware envelope |
| `vc.way.faster` | Faster player ({n} Hz) | Updates the music more often for smoother sharing. Uses more of the Spectrum's time; not for every game. | `rate`; `playerTime` change. | Hz, player time |
| `vc.priority` | When space runs out, keep · {order} | Which parts win when there isn't room. Drag to reorder. | | |

## I. Convert stage: Conversion Lab (board 7; phone board 5)

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `lab.source` | {file} · {n} channels → AY 3 | The imported song and how many parts it has, being fitted onto the AY's 3 channels. | | .mod, channel, AY |
| `lab.compare` | Original / A / B / C | Switch what you hear while playing, at the same point in the song. | | |
| `lab.source-part` | {n} · {part} | One part of the original song. | | |
| `lab.col.slot` | Slot | Which switcher button plays this version. | | |
| `lab.col.method` | Method | How the parts are fitted onto 3 channels. | | channel |
| `lab.col.hear` | What you'll hear | The main difference from the original. | | |
| `lab.col.match` | Match · {n}% | How close this version sounds to the original, measured by FrenzAY. Trust your ears too. | | |
| `lab.col.used-in` | Used in · {sections} | Sections that use this method. | | section |
| `lab.method.virtual` | Virtual channels | Keeps all parts; the extra one plays in gaps. | | virtual channel |
| `lab.method.merge-drums` | Merge drums into bass | Drums share the bass channel; hits briefly cut the bass. | | drum |
| `lab.method.priority` | Priority per row | When every part plays, the quietest note gives way. | | row |
| `lab.method.fold` | Fold harmony | Backing chords become a fast arpeggio on one channel. | | arpeggio, chord |
| `lab.method.drop` | Drop a channel | Removes one part. | | |
| `lab.play` | Play {method} | Plays this version. | | |
| `lab.favourite` | Favourite | Marks this version to find it again. | | |
| `lab.per-section` | Per section · drag a method onto a section | Use a different method for each section. | | section |
| `lab.use` | Use this conversion | Opens this version as a normal song you can edit. The original file is kept. | | |
| `lab.samples` | Samples → instruments | The original's recorded sounds and the AY instruments chosen to replace them. | | sample, instrument |
| `lab.sample` | {nn} {name} → {instrument} | Drag an instrument here to change which AY sound replaces this sample. | | sample, instrument |
| `lab.detected` | Detected · {type} | What FrenzAY thinks this sample is. | | sample |
| `lab.root` | Root note · {note} | The note the sample plays at its normal speed. | | root, note |
| `lab.closest` | Closest AY sounds · {name} {n}% | Instruments that sound most like the sample, best first. Click to try one. | | instrument |

## J. Polish stage: sound check (board 8)

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `check.summary` | {n} to fix · {n} better · {n} idea | What the sound check found. Fix = sounds wrong; Better = could sound nicer; Idea = optional. | | |
| `check.recheck` | Re-check | Runs the check again. | | |
| `check.apply-safe` | Apply {n} safe fixes | Applies every fix that can't change your tune. You can undo them. | | |
| `check.location` | {pattern} · {row} · {ch} | Where the problem is. Click to jump there. | `rows` | pattern, row, channel |
| `check.compare` | Compare | Hear before and after the fix. | | |
| `check.noise-clash` | Hi-hat cuts the snare | They share one noise maker, so the second cuts off the first. | | noise, hi-hat, snare |
| `check.out-of-tune` | Out of tune · {n} cents | High notes can't be tuned exactly on the chip. | `cents` | cents |
| `check.fix.octave-down` | Octave down | Moves the note an octave lower, where it's in tune. | | octave |
| `check.too-loud` | Too loud | All channels at full volume sound harsh. | | volume |
| `check.fix.balance` | Balance | Turns parts down a little so they sit together. | | |
| `check.fast-arp` | Fast arpeggio · {n} frames | Changing every frame can buzz. | `frames` | arpeggio, frame |
| `check.fix.slow-down` | Slow down | Sets the arpeggio speed to 2 frames. | `frames` | |
| `check.echo-room` | Room for an echo | A channel is silent here; a soft echo would fill it. | | echo |
| `check.fix.add-echo` | Add echo | Adds a soft, delayed copy of the lead here. | | echo |

## K. Export (board 9; phone board 6)

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `export.where` | {n} · Where will it play? | The machine or program the files are for. | | |
| `export.target.128k` | ZX Spectrum 128K · +2, +3, emulators | Files that play on a real 128K or an emulator. | `clock`, `rate` | 128K, emulator |
| `export.target.pentagon` | Pentagon · Russian clones | Tuned and timed for the Pentagon. | | Pentagon |
| `export.target.next` | Spectrum Next · Up to 3 AY chips | Uses the Next's 9 channels. | | Next |
| `export.target.pc` | PC · Audio and music files | Files for other music programs, or to listen to. | | |
| `export.use` | {n} · How will it be used? | Choose a player for a game or for the best sound. | | player |
| `export.profile.game` | Game-safe | Small, quick player that keeps a channel free for sound effects. (v2. In release 1 the .asm file is always game-safe, and this choice is not shown.) | `playerTime` | Game-safe |
| `export.profile.showcase` | Showcase | Every trick on, for music-only releases. Game sound effects will interrupt it. (v2. In release 1 a .tap is always showcase, and this choice is not shown.) | `playerTime` | Showcase |
| `export.files` | {n} · Files | Tick every file you want. | | |
| `export.fmt.tap` | .tap · Load and play | Loads on a Spectrum and plays by itself. | `size` | .tap |
| `export.fmt.nex` | .nex · For the Next | Runs on the Next from its memory card. | `size` | .nex |
| `export.fmt.asm` | .asm · For your game | Source and player to put in your own game. | `size` | .asm, player |
| `export.fmt.pt3` | .pt3 · Pro Tracker 3 | Opens in Vortex Tracker and other trackers. | | .pt3 |
| `export.fmt.psg` | .psg · Register log | An exact frame-by-frame recording. | | .psg, register |
| `export.fmt.ym` | .ym · Atari ST | For Atari ST players and YM tools. | | .ym |
| `export.fmt.vgm` | .vgm · Video game music | For VGM players and many emulators. | | .vgm |
| `export.fmt.wav` | WAV · Lossless | Full-quality audio. | | WAV, lossless |
| `export.fmt.mp3` | MP3 · Small audio | Smaller audio for sharing. | | MP3 |
| `export.fmt.midi` | MIDI · Any DAW | Notes to open in other music programs. Sounds are not included. | | MIDI, DAW |
| `export.fmt.musicxml` | .musicxml · Sheet music | The notes as a score, to open in notation programs such as MuseScore. Sounds are not included. | | MusicXML, score, notation |
| `export.ready` | Ready check | Checks before export. Each line says what will happen. | | |
| `export.fits` | Fits · {song} KB song + {player} KB player | How much memory the music needs on the Spectrum. | `size` | KB, player |
| `export.timing` | Plays at {n} Hz on {machine} timing | How often the player runs. | `rate` | Hz |
| `export.warn` | {warning} | Something won't come out exactly as you hear it now, and what FrenzAY will do instead. | | |
| `export.filename` | File name | Name for the exported files. Each file gets its own ending. | | |
| `export.yours` | Your music is yours | Exported files contain only your music and FrenzAY's own player, which is free to use with no conditions. No credit needed. | | player |
| `export.go` | Export {n} files | Saves the ticked files. Ctrl+E repeats with the same settings. | | |

## L. Tablet and phone shell

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `touch.project` | Project browser | Opens your song's patterns, instruments and arpeggios. | | |
| `touch.more` | More (⋯) | Other commands, settings and About. | | |
| `touch.inspector` | Inspector | Opens the selected item's settings. | | inspector |
| `touch.close` | Close drawer / Close mixer / Close | Hides this panel. | | |
| `touch.open-sound` | Open sound | Opens this note's instrument in Sound. | | instrument |
| `touch.tab.write` | Write | Notes, one channel at a time. | | channel |
| `touch.tab.sound` | Sound | Design instruments. | | instrument |
| `touch.tab.convert` | Convert | Bring songs in and compare versions. | | |
| `touch.cols` | Roll / Notes / Vol / FX | Switch view or show columns: piano roll, notes, volumes, effects. | | piano roll, volume, effect |
| `touch.mixer.volume` | {ch} volume | Channel loudness. | `volume` | volume |

## M. Not covered yet

- Simple view: see section N.
- Settings and About screens: no boards yet. Entries follow when they're designed.
- Instrument Studio Simple and Advanced views, buzzer bass wizard, drum designer, SFX designer: no boards yet (docs/13 §5.4).
- Next timing machine notes: after the Next timing research.
- Design-only items (Back/Next review bar, "n of 29") are not part of the app and get no help.

## N. Simple view (boards desktop-18 to 23, tablet-06 to 08, phone-08 to 12)

Simple view uses plain words (`docs/design/simple-mode.md` section 3). Each card's "What the words mean" also gives the Pro word, so beginners learn it: for example the Tempo card lists "speed" and "frame". Where a Simple control is the same control as a Pro one, it reuses the Pro help id and only the title changes; those are not repeated here.

### N.1 Glossary additions (add to section B)

| Term | Also matches | Plain | More |
|---|---|---|---|
| Block | | A named piece of the song, such as Verse 1. The song plays its blocks in order. | In Pro view a block is a pattern. |
| Step | steps | One box of time on the grid. Notes start on steps. | In Pro view a step is a row. |
| Part | Tune, Chords, Bass, Drums | One line of the music with its own sound, such as the tune or the bass. | The chip can play three parts at once. |
| Extra part | | A fourth or fifth part. The chip only plays three things at once, so FrenzAY fits an extra part into quiet moments of the others. | In Pro view this is a virtual channel. |
| Sound | sounds | What a part sounds like: flute, bass guitar, drum kit. | In Pro view a sound is an instrument. |
| Chord pattern | | The notes of a chord played one after another very fast, so one part sounds like a chord. | In Pro view this is an arpeggio or ornament. |
| Buzz | uses buzz | A bright, rough tone the chip can make, used for strings, brass and bass. The chip has only one, so one buzz sound plays at a time. | In Pro view this is the hardware envelope. |
| Hiss | uses hiss | A breathy, pitchless sound used for drums and breath. The chip has only one. | In Pro view this is noise. |
| Lite | Lite version | A stand-in for a buzz sound that uses a plain tone, used when two buzz sounds would overlap. | |
| Scale lock | padlock | Keeps every note you enter inside the song's key, so nothing sounds wrong. | |
| Kit | drum kit | A set of drum sounds chosen together. | |
| Beat (pattern) | Beats | A ready-made drum rhythm you can drop into the drum grid. | |
| Metronome | | A click on every beat to help you keep time while recording. It is never saved in the song. | |
| Count-in | | One bar of clicks before recording starts, so you can come in on time. | |
| Style | style starter | A ready-made starting point: sounds, a kit, a beat, chords and a tempo. | |
| Punch | | How sharply a sound starts. | In Pro view: attack. |
| Fade | | How quickly a sound gets quieter after it starts. | In Pro view: decay. |
| Hold | | How loud a sound stays while the note is held. | In Pro view: sustain. |
| Tail | | How long a sound takes to die away after the note ends. | In Pro view: release. |
| Brightness | | How sharp or soft the sound's tone is. | |
| Wobble | | A gentle, regular waver in pitch. | In Pro view: vibrato. |

### N.2 Top bar and play controls

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `simple.find` | Find anything | Type what you want to do and pick it from the list. | | command search |
| `simple.help` | Help | Lessons, example songs, the word list and keyboard shortcuts. | | |
| `simple.record` | Record | Counts you in for one bar, then writes down the notes you play on the keyboard into the selected part. | `tempo`: "Count-in: {beats} beats = {time}." | count-in, part, bar |
| `simple.repeat` | Repeat this block | When on, the block you're working on plays round and round. | `rows`: "This block lasts {time}." | block, loop |
| `simple.where` | Where · {block} · bar {n} | Which block and bar is playing or selected. Click to jump somewhere else. | `duration`: "{m}:{ss} into the song." | block, bar, position |
| `simple.tempo` | Tempo · {n} bpm | How fast the music goes. Higher is faster. | `tempo`; "In Pro view: speeds {speeds}." | tempo, bpm, beat, speed, frame |
| `simple.key` | Key · {key} · {Happy/Sad} | The set of notes the song uses. Major keys sound happier, minor keys sadder. The padlock shows scale lock is on. | "Notes in this key: {list}." | key, major, minor, scale lock |
| `simple.scale-lock` | Scale lock (padlock) | When locked, every note you add fits the key, so nothing sounds wrong. Unlock to use any note. | | scale lock, key |
| `simple.metronome` | Metronome | Clicks on every beat while playing or recording. Never saved in the song. | `tempo`: "One click every {time}." | metronome, beat |
| `simple.made-for` | Made for · {machine} | The computer this song is written for. It decides how many parts can play and how fast. | `clock`, `rate` | chip, 128K, Next, clock |
| `simple.stage.write` | Write | Put notes, chords and drums into the song. | | |
| `simple.stage.sounds` | Sounds | Choose and shape the sound of each part. | | sound |
| `simple.stage.song` | Song | Put the blocks in order and add parts. | | block, part |
| `simple.stage.share` | Share | Save the song for a Spectrum or as a sound file. | | |
| `simple.check` | Check my song | Listens for problems, fixes the safe ones and tells you what it did. | | |
| `simple.show-more` | Show more | Shows more controls for this panel, without leaving Simple view. | | |
| `simple.adjusted` | FrenzAY adjusted {n} notes so they don't clash | Two parts wanted the chip's one hiss or buzz at the same moment, so FrenzAY moved or changed a note. Click to see each change and undo any of them. | | hiss, buzz |

### N.3 Write

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `simple.block-title` | {block} · {n} bars | The block you're editing. Click the name to rename it. | `rows`: "{time} long." | block, bar |
| `simple.bar-nav` | Previous bar / Next bar | Tablet and phone show one bar (or half a bar) at a time. These move along the block. | | bar |
| `simple.snap` | Snap · Step / Beat | New notes line up with every step, or only with each beat. | `rows`: "1 step = {time}; 1 beat = {time}." | step, beat, snap |
| `simple.part-chip` | {part} | Show or hide this part. On a phone, choose which part you're editing. Hidden parts still play. | | part |
| `simple.new-block` | New block | Adds an empty block after this one. | | block |
| `simple.chord-track` | Chords | The chord for each bar. Click one to change it. Chords guide the bass and the chord part. | | chord |
| `simple.chord` | {chord} · {feel} | The chord for this bar. The small word says how it feels in this key: home is restful, tension wants to move on, lift brightens, sad darkens, pull leads back home. | "Notes: {list}." | chord, root, key |
| `simple.chord-pad` | {chord} · {feel} | Tap to hear this chord; tap again to use it for the selected bar. Only chords that fit the key are shown. | "Notes: {list}." | chord |
| `simple.fill` | Fill for me: bass and chords | Writes a bass line and a chord part from the chord track. They are ordinary notes you can change. | | chord, part |
| `simple.roll-row` | {note} | A note in the song's key. With scale lock on, only notes that fit are shown. The home note is brighter. | `tonePeriod` | note, key, scale lock |
| `simple.note` | {note} · {part} | One note. Drag it up or down to change the note, drag its end to change the length. | `rows`: "{n} steps = {time}." | note, step |
| `simple.selected.length` | Length · {n} steps | How long the note lasts. | `rows` | step |
| `simple.selected.loudness` | Loudness · {n} of 15 | How loud this note is. | `volume` | volume |
| `simple.move.echo` | Echo | Adds a quieter copy of the note a little later. Uses a spare moment on another part. | `rows` for the delay | echo |
| `simple.shorter` | Shorter / Longer | Makes the selected note one step shorter or longer. | `rows`: "1 step = {time}." | step |
| `simple.delete-note` | Delete note | Removes the selected note. | | |
| `simple.drums` | Drums · {kit} | The drum grid. Each row is one drum; each box is one step. | | kit, step, drum |
| `simple.drum-box` | {drum}, step {n} | Tap to add or remove a hit. Drag up or down for soft, normal or strong. | `rows`: "Step {n} is {time} into the bar." | step |
| `simple.beats` | Beats: {name} | Fill the drum grid with a ready-made rhythm. Tap one to hear it; tap again to use it. | | beat (pattern) |
| `simple.change-kit` | Change kit | Swap the whole set of drum sounds. Your rhythm stays the same. | | kit |

### N.4 Sounds

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `simple.family` | {family} · {n} | A group of sounds. Chip classics are the traditional Spectrum sounds; the others imitate real instruments as closely as the chip allows. | | sound |
| `simple.sound-card` | {sound} | Hover or tap to hear it. Click to use it for the selected part. The picture shows the shape of the sound. | "Sounds best from {low} to {high}." | sound |
| `simple.badge.buzz` | uses buzz | This sound uses the chip's one buzz. If two buzz sounds overlap, FrenzAY plays the quieter one with its Lite version and tells you. | | buzz, Lite |
| `simple.badge.hiss` | uses hiss | This sound uses the chip's one hiss. Two hiss sounds at the same moment share it. | | hiss |
| `simple.use-for` | Use for · {part} | Which part gets the sound you pick. | | part |
| `simple.find-sound` | Find a sound | Search every family by name. | | |
| `simple.hear-it` | Hear it | Plays the sound. | | |
| `simple.shape.punch` | Punch · {word} | How sharply the sound starts. More = a harder hit. | `frames`: "Reaches full loudness in {time}." | punch, frame |
| `simple.shape.fade` | Fade · {word} | How quickly it gets quieter after the start. More = a shorter, plucked sound. | `frames` | fade |
| `simple.shape.hold` | Hold · {word} | How loud it stays while the note is held. | `volume` | hold, volume |
| `simple.shape.tail` | Tail · {time} | How long it takes to die away after the note ends. | `frames` | tail |
| `simple.shape.brightness` | Brightness · {word} | Sharper and buzzier, or softer and rounder. | | brightness |
| `simple.shape.wobble` | Wobble · {n} a second | A gentle waver in pitch. More = wider; the number is how fast. | `cents` for the width; "{n} a second." | wobble, cents |
| `simple.make-chord` | Make it a chord · {chord} | Makes every note of this sound play as a fast chord pattern. | `frames` for the speed | chord pattern, chord |
| `simple.use-sound` | Use {sound} for {part} | Gives this sound to the part. | | |

### N.5 Song

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `simple.song-summary` | {n} blocks · {length} · repeats from {block} | How many blocks, how long the song plays, and where it goes back to when it reaches the end. | `duration` | block, loop |
| `simple.block` | {block} · plays {once/twice/n times} | One block. Drag to move it; pull its edge to play it more times; right-click or long-press for more. | `rows`: "{time} each time." | block |
| `simple.part-row` | {part} · {sound} | One part across the whole song. A coloured bar means the part plays in that block. Tap a bar to open it in Write. | | part, sound |
| `simple.extra-badge` | extra part | This part is fitted into quiet moments of the other three. Some of its notes may not fit. | | extra part |
| `simple.add-block` | Add a block | Adds a new empty block at the end. | | block |
| `simple.copy-block` | Copy block | Makes a copy of the selected block that you can change separately. | | block |
| `simple.add-part` | Add a part | Adds another line of music. Past three parts, FrenzAY fits the new one into quiet moments. | | part, extra part |
| `simple.dropped` | {n} of {total} notes couldn't fit · See them | Notes of an extra part that had no free moment to play in. "See them" shows where. | | extra part |
| `simple.check.result` | Sounds good / {n} to look at | The result of Check my song. | | |
| `simple.check.fixed` | {what} · {why} · {where} | A change FrenzAY made for you. Click to hear before and after, or undo it. | | |
| `simple.repeats-from` | Repeats from · {block} | Where the song goes back to after the last block. | | loop, block |

Settled 26 November 2026 at the slice 6 review (the implementer's stand-ins, kept or reworded; ids lose `placeholder.`):

| Id | Wording |
|---|---|
| `simple.song-summary.one` | {n} block · {length} · repeats from {block} |
| `song.drag` | Drag blocks to reorder |
| `song.hint` | Drag a block to move it · pull its edge to repeat it |
| `song.this-song` | This song |
| `song.length` | Length |
| `song.blocks` | Blocks of the song (screen-reader name of the block row) |
| `song.parts` | Where each part plays (screen-reader name of the part rows) |
| `song.copy-name` | {block} copy |
| `song.menu` | More for {block} |
| `song.menu.earlier` | Move earlier |
| `song.menu.later` | Move later |
| `song.menu.more` | Play once more |
| `song.menu.fewer` | Play one time fewer |
| `song.menu.rename` | Rename |
| `song.menu.remove` | Take out of the song |
| `song.bar` | {part} in {block}: open in Write |

### N.6 Share, Start and lesson

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `simple.share.spectrum` | Play on a Spectrum | Saves one file that loads and plays by itself on a 128K, +2, +3 or an emulator. | `size` | .tap, 128K, emulator |
| `simple.share.hear` | Hear the file | Plays the song as the saved file will play it. FrenzAY uses the same sound engine for playing and saving, so what you hear is what the Spectrum plays. | | |
| `simple.share.audio` | Share | Saves a sound file anyone can play. | | MP3, WAV |
| `simple.share.mp3` | MP3 · small | A small file, good for sending and posting. | | MP3 |
| `simple.share.wav` | WAV · best quality | A large file with nothing lost. | | WAV, lossless |
| `simple.share.more` | More formats | Every other kind of file FrenzAY can save. | | export |
| `simple.start.demo` | Press Play to hear what FrenzAY can do | Plays the demo song. You can then change it and make it your own. | | |
| `simple.start.lesson` | Your first tune in 5 minutes | A short lesson where you do each step yourself. | | |
| `simple.start.style` | {style} | Starts a new song with sounds, a kit, a beat, chords and a tempo already chosen. The small arrow plays a sample. | `tempo` | style |
| `simple.start.examples` | See the examples | Short songs with notes explaining how they're made. | | |
| `simple.lesson.card` | {lesson} · step {n} of {total} | What to do next. The step moves on when you've done it. | | |
| `simple.lesson.skip` | Skip this step | Moves to the next step without doing this one. | | |
| `simple.lesson.leave` | Leave the lesson | Closes the lesson. Restart it from Help. | | |

## O. Additions, 13 November 2026 (EDT-008 to EDT-011, BGN-019, BGN-020, PLT-018)

Same columns as section N. No boards yet; ids are fixed, placement follows `simple-mode.md` 2.4, 4.4 and 4.5 and the Pro transport.

Release note: the Next entries (`.nex`, `start.template.next`, "Next" in `simple.made-for` and `top.chip`) are shown only from v2.

### O.1 Glossary additions (add to section B)

| Term | Also shown as | Meaning | Note |
|---|---|---|---|
| Tidy timing † | quantise | Moving notes so they start exactly on the beat or a part of it. | † beginner word |
| Tap tempo | | Setting the speed of the song by tapping in time. | |
| Transpose | move up, move down | Moving notes higher or lower by the same amount, so the tune keeps its shape. | |
| SD card | memory card | A small card that holds files. Modern Spectrum add-ons load programs from one. | |
| DivMMC | | An add-on for the Spectrum that loads files from an SD card. | |

### O.2 Controls

| Id | Label | What it does | Units | Terms |
|---|---|---|---|---|
| `play.from-here` | Play from here | Plays from the selected bar or row instead of the start. | `duration`: "Starts {m}:{ss} into the song." | bar, row |
| `play.selection` | Play selection | Plays only what you've selected, then stops. | `rows`: "The selection lasts {time}." | selection |
| `play.loop` | Repeat | When on, the block or selection plays round and round until you stop it. | `rows`: "Each pass lasts {time}." | block, loop |
| `tempo.tap` | Tap tempo | Tap here in time with the speed you want. After four taps {app} sets the tempo you tapped. | `tempo`: "You tapped {n} bpm." | tap tempo, tempo, bpm, speed, frame |
| `edit.transpose.up` | Move up | Moves the selected notes one note higher. Hold Shift for an octave. With scale lock on, notes stay in the key. | "Highest note the chip can play here: {note}." | transpose, octave, scale lock |
| `edit.transpose.down` | Move down | Moves the selected notes one note lower. Hold Shift for an octave. | "Lowest note the chip can play here: {note}." | transpose, octave |
| `edit.transpose.report` | {n} notes out of range | These notes went higher or lower than the chip can play and were left where they were. Click to see them. | | range |
| `edit.tidy` | Tidy timing | Moves the selected notes onto the grid so they sound in time. | `rows`: "Grid: every {time}." | tidy timing, grid, beat |
| `edit.tidy.amount` | How much · {Fully/Half-way} | Fully puts every note exactly on the grid. Half-way keeps some of your own feel. | | tidy timing |
| `edit.tidy.grid` | Grid · {Beat/Half beat/Quarter beat} | The spacing notes are moved to. | `rows`: "{name} = {time}." | beat, grid |
| `simple.record.keep-timing` | Keep my timing | When off, recorded notes are tidied onto the grid for you. Switch on to keep them exactly as played. | | tidy timing |
| `restore.offer` | Restore your work | FrenzAY closed before this song was saved. Restore it to carry on where you left off. | "{song}, last changed {time ago}." | autosave |
| `restore.older` | Older copies | Earlier automatic copies of this song, newest first. | | autosave |
| `restore.discard` | Don't restore | Opens FrenzAY without the unsaved song. The copy is kept until a newer one replaces it. | | |
| `share.onto.title` | Get it onto your Spectrum | Steps for getting the saved file from this computer to the machine you chose. | | |
| `share.onto.sd` | With an SD card | 1. Save the file. 2. Copy it to the SD card. 3. Put the card in the Spectrum's SD add-on and switch on. 4. Choose the file from the list on screen. It loads and plays by itself. | | SD card, DivMMC, .tap |
| `share.onto.emulator` | In an emulator | 1. Save the file. 2. Open your Spectrum emulator and set it to a 128K machine. 3. Open the file from the emulator's File menu. It loads and plays by itself. | | emulator, 128K, .tap |
| `share.onto.next` | On a Spectrum Next (from v2) | 1. Save the file. 2. Copy it to the Next's SD card. 3. Choose it in the Next's file browser. | | Next, SD card, .nex |

## P. PT3 report sentences and placeholder names (14 November 2026)

Wording for the PT3 compatibility report (EDT-005) and for things the user has not named yet. These are strings for the string table, not hover help. `{n}` is this song's figure; `{max}` is the limit.

### P.1 What a PT3 file cannot hold

Shown when saving as PT3, as a list headed **"PT3 can't hold everything in this song"** with the line **"Your own project file keeps all of it. Save as PT3 anyway, and FrenzAY will tell you what was left out."**

| Id | Pro wording | Simple wording |
|---|---|---|
| `pt3.limit.chips` | PT3 holds one chip; this song uses {n}. | PT3 files are for one sound chip. This song uses {n}. |
| `pt3.limit.rate` | PT3 always plays 50 times a second; this song is set to {n}. | PT3 files always play at the normal speed. This song uses a faster setting. |
| `pt3.limit.parts` | PT3 has three channels and no extra parts. The extra parts will be fitted into three channels first. | PT3 files have room for three parts. Your extra parts will be fitted in where there's space. |
| `pt3.limit.speed` | Speed must be 1 to 255; this song's is {n}. | This song's tempo setting is outside what PT3 can store. |
| `pt3.limit.patterns` | PT3 holds {max} patterns; this song has {n}. | PT3 files hold {max} blocks. This song has {n}. |
| `pt3.export.hear` | Hear the PT3 version | Hear the PT3 version |
| `pt3.export.working` | Working out the PT3 file... | Getting your PT3 file ready... |
| `pt3.export.nearest` | PT3 cannot hold every sound exactly; the nearest is written: up to {c} cents and {v} volume steps away. Hear the PT3 version to check. | A few sounds in the PT3 file are very slightly different. Hear the PT3 version to check. |
| `pt3.limit.positions` | PT3 holds {max} positions; this song has {n}. | This song is too long for a PT3 file: {n} steps in the running order, and PT3 holds {max}. |
| `pt3.limit.samples` | PT3 holds {max} samples; this song has {n}. | PT3 files hold {max} sounds. This song has {n}. |
| `pt3.limit.ornaments` | PT3 holds {max} ornaments; this song has {n}. | PT3 files hold {max} chord patterns. This song has {n}. |
| `pt3.limit.sample-length` | Sample {name} has {n} lines; PT3 holds {max}. | The sound "{name}" is too long for a PT3 file. |
| `pt3.limit.ornament-length` | Ornament {name} has {n} steps; PT3 holds {max}. | The chord pattern "{name}" is too long for a PT3 file. |
| `pt3.limit.pattern-rows` | {n} patterns are longer than {max} rows. | {n} blocks are too long for a PT3 file. |
| `pt3.limit.low-notes` | {n} notes are below C-1, the lowest note PT3 holds. | {n} notes are too low for a PT3 file. |
| `pt3.limit.high-notes` | {n} notes are above B-8, the highest note PT3 holds. | {n} notes are too high for a PT3 file. |

Rules: one sentence per limit; singular and plural forms are both needed ("1 note is", "{n} notes are"); every sentence that names a count links to the items it counts.

### P.2 Placeholder names

A new song's first sound, pattern and part have empty names in the song file. The interface shows these in their place, in muted text, until the user types a name. They are never saved into the song.

| Id | Shown as |
|---|---|
| `placeholder.song` | Untitled song |
| `placeholder.sound` | Sound {n} |
| `placeholder.ornament` | Chord pattern {n} |
| `placeholder.ornament.none` | None |
| `placeholder.pattern` | Block {n} |
| `placeholder.part` | Part {n} |
| `placeholder.kit` | Kit {n} |

## Q. Import and export report sentences for PT3 and YM (15 November 2026)

These replace the provisional sentences in the code. Same rules as section P: one sentence per point, singular and plural forms both needed, `{app}` for the product name, and every sentence with a count links to the items it counts.

### Q.1 PT3 import

| Id | Pro wording | Simple wording |
|---|---|---|
| `pt3.import.unset-spacing` | {n} channels end a line before the file has set a line spacing. Other players stay silent on such a channel until a later pattern sets one, and {app} does the same. | Part of this song stays silent in places, the same as in other players. The file left out a setting it needed. |
| `pt3.import.loop-differs` | A channel carries a different line spacing into the loop than it had the first time, so other players change the song after it loops. {app} keeps the first way. | This song would play differently the second time round in other players. {app} keeps the first way. |
| `pt3.import.split-pattern` | {n} patterns play two ways depending on what came before them, so each is kept as two patterns. | {n} blocks were copied so that the song plays as it was written. |

### Q.2 PT3 export

| Id | Pro wording | Simple wording |
|---|---|---|
| `pt3.export.tuning` | Notes are written {n} semitones {higher/lower} and the file names note table {t}, so that it sounds the same in other players. Largest difference in pitch: {c} cents. | The notes are stored a little differently in the PT3 file so that it sounds the same in other programs. You don't need to do anything. |
| `pt3.export.volume-older` | This song uses the older PT3 volume table, and the file is written as version 3.6, which uses the newer one. Quiet sounds may be one step louder or softer. | Very quiet sounds may be slightly louder or softer in the PT3 file. |
| `pt3.export.volume-own` | This song uses {app}'s own volume rule, and a PT3 file of version {v} always uses the older PT3 table. Quiet sounds may be one step louder or softer. | Very quiet sounds may be slightly louder or softer in the PT3 file. |

Songs in PT3-compatible mode with the top two notes export without a warning.

### Q.3 YM import

| Id | Pro wording | Simple wording |
|---|---|---|
| `ym.import.digidrums` | The file holds {n} sampled drum sounds, which the chip cannot play by itself. They are left out. | This file uses {n} recorded drum sounds that a Spectrum can't play. They are left out. |
| `ym.import.timer-effects` | {n} frames carry effects made with the Atari ST's timers, which are not chip registers. They are left out. | This file uses some Atari ST effects that a Spectrum can't play. They are left out. |
| `ym.import.clock-assumed` | The file does not say which chip clock or player rate it was made for. The Atari ST's 2,000,000 Hz and 50 frames a second are assumed. | This file doesn't say which computer it was made for, so {app} treats it as an Atari ST tune. |

The Simple sentence above was shortened on 15 November 2026: there is no machine setting for an imported YM yet. When there is, add "If it sounds too high or too low, change the machine in the song's settings."

### Q.4 Two more PT3 export sentences (added 15 November 2026)

| Id | Pro wording | Simple wording |
|---|---|---|
| `pt3.export.tuning-unmoved` | The file names note table {t} and the notes are written as they are. PT3 players use that table's tuning. Largest difference in pitch: {c} cents. | The PT3 file may sound very slightly higher or lower in other programs. You don't need to do anything. |
| `pt3.export.volume-other` | This song uses a volume table of its own, and a PT3 file of version {v} always uses the {older/newer} PT3 table. Quiet sounds may be one step louder or softer. | Very quiet sounds may be slightly louder or softer in the PT3 file. |

### Q.5 VGM import

| Id | Pro wording | Simple wording |
|---|---|---|
| `vgm.import.rate-assumed` | The file does not say how many frames a second it was made for. {n} is assumed. | This file doesn't say how fast it should play, so {app} uses the usual speed. |
| `vgm.import.same-frame-writes` | {n} chip writes are followed by another to the same register within one frame. Only the last in each frame is kept. | A few very fast changes in this file are simplified. You are unlikely to hear the difference. |
| `vgm.import.other-chips` | The file also holds music for other sound chips. Only the AY or YM part is read. | This file has music for other sound chips too. {app} reads only the part a Spectrum can play. |
| `vgm.import.stray-writes` | {n} writes are not to a sound register of a chip the file has. They are left out. | {n} parts of this file made no sense and are left out. |
| `vgm.import.unknown-command` | The file holds a command {app} does not know ({code}). Everything before it is read. | {app} could not read this file to the end. The music up to that point is kept. |
| `vgm.import.no-end-mark` | The file does not end with an end mark. The music is read all the same. | (not shown in Simple view) |
| `vgm.refuse.no-ay` | This VGM file holds music for other sound chips, not for the AY or YM. | This file is music for a different sound chip, so {app} can't open it. |
| `vgm.refuse.vgz` | This is a compressed VGM file (.vgz), which {app} does not read yet. | This is a compressed VGM file, which {app} can't open yet. Unpack it first, then open the .vgm file. |


### Q.6 More VGM sentences and one for WAV (added 15 November 2026)

| Id | Pro wording | Simple wording |
|---|---|---|
| `vgm.import.cut-short` | The file ends in the middle of a command. Everything before it is read. | This file is cut short. The music up to that point is kept. |
| `vgm.refuse.bad-header` | The VGM file's header is damaged: the music does not start inside the file. | This file is damaged, so {app} can't open it. |
| `vgm.refuse.too-long` | The VGM file is longer than {app} can hold (more than {n} frames). | This file is too long for {app} to open. |
| `vgm.export.text-character` | A text held a character that a VGM file cannot hold. It is left out. | (not shown in Simple view) |
| `wav.export.clipped` | {n} samples were louder than the file can hold and are held at full level. | Some very loud moments in this recording are slightly flattened. Turn the song down a little and save again. |

### Q.7 Status-bar sentences for paste (added 15 November 2026)

| Id | Pro wording | Simple wording |
|---|---|---|
| `paste.cut-short` | Pasted {n} of {m} rows. The rest would run past the end of the pattern. | Only part of what you copied fits here. {n} of {m} rows were pasted. |
| `paste.no-instrument` | {n} pasted notes use instruments this song does not have. They are pasted without an instrument. | {n} of the pasted notes use sounds this song doesn't have, so they have no sound set. Choose one for them. |
| `paste.not-rows` | The clipboard does not hold rows from a pattern. Nothing was pasted. | There's nothing copied that can be pasted here. |
| `paste.cut-short.channels` | Pasted {n} of {m} channels. The rest would run past the last channel. | Only part of what you copied fits here. {n} of {m} parts were pasted. |
| `paste.no-instrument.one` | 1 pasted note uses an instrument this song does not have. It is pasted without an instrument. | 1 of the pasted notes uses a sound this song doesn't have, so it has no sound set. Choose one for it. |
| `paste.no-ornament` | {n} pasted notes use ornaments this song does not have. They are pasted without an ornament. | {n} of the pasted notes use a chord pattern this song doesn't have, so they play as plain notes. |
| `paste.no-ornament.one` | 1 pasted note uses an ornament this song does not have. It is pasted without an ornament. | 1 of the pasted notes uses a chord pattern this song doesn't have, so it plays as a plain note. |
| `paste.more` | {sentence} (+{k} more) | {sentence} (+{k} more) |
| `paste.merge-none` | Nothing has been copied in this window yet. Copy or paste rows here first, then paste and merge. | Copy something here first, then you can paste and merge it. |

When more than one sentence applies, only one is shown, followed by `paste.more` with the number of others. Order of importance: `paste.not-rows`, `paste.cut-short`, `paste.cut-short.channels`, `paste.no-instrument`, `paste.no-ornament`. The full list goes to the report panel when it exists. In `paste.no-instrument`, {n} counts every pasted cell that lost its instrument, including a cell with an instrument and no note.

### Q.8 Status-bar hints (added 16 November 2026)

The line at the left of the status bar. One for each view of the Write stage; more follow as screens are built.

| Id | Pro wording | Simple wording |
|---|---|---|
| `status.hint.write-tracker` | Notes Z–M and Q–I · A note-off · Shift+A a release · Space plays · Enter plays from here · Ctrl+Z undo | (Simple view does not show the tracker; changed 1 January 2027, section CC.3) |
| `tracker.row.period-no-shape` | Give a channel an envelope shape on this row first. | (Simple view does not show the tracker) |

## R. Saving, opening and keeping songs (approved 20 November 2026)

Wording for `docs/design/saving.md`, approved by D0k with that document on 20 November 2026. Where Simple and Pro say the same, one column is filled. `{song}` is the song's name or `placeholder.song`; `{file}` is the file name; `{time ago}` as in `restore.offer`.

### R.1 The top-bar indicator and its panel

| Id | Label | Panel sentence (Pro) | Panel sentence (Simple, if different) |
|---|---|---|---|
| `save.state.saved` | Saved | Saved to {file}. Nothing has changed since. | Your song is saved in a file on this computer. |
| `save.state.kept` | Autosaved | Changes are kept on this computer automatically. Save a file to keep your own copy. | Your changes are kept automatically. Save a file too, so you have your own copy. |
| `save.state.saving` | Saving… | | |
| `save.state.not-kept` | Not saved | This browser isn't keeping automatic copies, so your changes are only on screen. Save a file to keep them. | This song isn't being kept anywhere yet. Save a file to keep it. |
| `save.panel.save-file` | Save a file | | |
| `save.panel.save` | Save | | |
| `save.panel.earlier` | Earlier copies… | | |
| `save.panel.backup` | Keep a backup file… | | |

### R.2 File menu

Labels carry no key. In the File menu the key is shown at the right of the row, in muted text; on buttons it appears only in the hover help. (Changed 21 November 2026: the first version put the key inside the label.)

| Id | Label | Key | Hover help |
|---|---|---|---|
| `file.new` | New song | | Start a new song. The one you're working on stays under "Carry on". |
| `file.open` | Open… | Ctrl+O | Open a song file from your computer. |
| `file.recent` | Open recent | | Songs kept on this computer, newest first. |
| `file.save` | Save | Ctrl+S | Save this song to its file. The first time, choose where it goes. |
| `file.save-as` | Save as… | Ctrl+Shift+S | Save this song to a new file. |
| `file.earlier` | Earlier copies… | | Automatic copies of this song from earlier, newest first. Open one to go back to it. |
| `file.backup` | Keep a backup file… | | Choose a file that {app} rewrites as you work, for browsers that keep nothing themselves. |
| `file.import` | Import… | | Bring in a song from another program or format. |
| `file.export` | Export… | | Make a file for a Spectrum, a player or sharing. |

### R.3 Status-bar sentences

| Id | Pro wording | Simple wording |
|---|---|---|
| `save.saved` | Saved to {file}. | Saved. |
| `save.downloaded` | Saved as a download: {file}. Check your Downloads folder. | Your song was downloaded as {file}. Look in your Downloads folder. |
| `save.failed` | Couldn't save: {reason}. Your changes are still kept on this computer. | That didn't save. Your changes are still kept here; try Save a file again. |
| `save.not-kept` | This browser isn't keeping automatic copies. Save a file to keep your song. | This song isn't being kept anywhere yet. Save a file to keep it. |
| `save.backup.download` | This browser can't keep writing to a backup file, so each save is a download. Save a file to keep your song. | This browser can't keep a backup file for you. Save a file to keep your song. |
| `save.reminder` | Changes are kept on this computer only. Save a file to have your own copy. | Tip: save a file too, so you always have your own copy. |
| `save.open-elsewhere` | {song} is open in another tab. Open a copy here instead? | {song} is already open in another tab. Open a copy here? |
| `save.open-copy` | Open a copy | |
| `save.copy-name` | {song} (copy) | |
| `open.failed` | Couldn't open {file}: {reason}. | That file couldn't be opened. {reason} |
| `open.not-project` | {file} isn't a {app} song file. To bring in a song from another program, use Import. | That isn't a {app} song file. |

### R.4 Questions

| Id | Question | Buttons |
|---|---|---|
| `save.leave-unkept` | This song isn't kept anywhere yet. Save a file before you go on? | Save a file · Don't save · Cancel |

### R.5 Restore dialog additions

| Id | Wording |
|---|---|
| `restore.note` | Copies are kept on this computer only. Saving a file is still the safest way to keep a song. |
| `restore.body` | {app} closed before this song was saved. Nothing is lost: restore it to carry on where you left off. |
| `restore.button` | Restore {song} |
| `restore.changed` | Last changed {time ago} · {length} long |
| `restore.length` | {m} minutes {s} seconds; "{m} minutes" when the seconds are 0; "{s} seconds" under a minute; "1 minute", "1 second" in the singular |
| `restore.changed.short` | Last changed {time ago} (for a copy whose length cannot be measured) |
| `status.hint.restore` | Restore your song, or choose "Don't restore" to start fresh |
| `restore.earlier.none` | There are no earlier copies of this song yet. |
| `recent.none` | No other songs are kept on this computer yet. |

### R.6 Shared words (added 21 November 2026)

| Id | Wording |
|---|---|
| `common.close` | Close |
| `file.description` | {app} song (what the open and save dialogs call a project file) |
| `time.now` | just now |
| `time.minute` | 1 minute ago |
| `time.minutes` | {n} minutes ago |
| `time.today` | Today, {time} |
| `time.yesterday` | Yesterday, {time} |
| `time.date` | {day} {month}, {time} |
| `time.months` | Jan · Feb · Mar · Apr · May · Jun · Jul · Aug · Sep · Oct · Nov · Dec |

`{time}` is the 24-hour clock, as on the boards ("21:40"). The top bar, dialogs and file names all use `placeholder.song` ("Untitled song") for a song with no name.
| `restore.earlier.title` | Earlier copies of {song} |
| `restore.open-copy` | Open this copy |

## S. Import and export, first part (approved 21 November 2026)

Wording for `docs/design/import-export.md`, approved by D0k with that document on 21 November 2026. `{file}` is a file name; `{n}` a count.

| Id | Pro wording | Simple wording |
|---|---|---|
| `import.report.title` | What changed when {file} came in | A few things changed when your song came in |
| `import.done` | Opened {file}. | Your song is in. |
| `import.failed` | Couldn't import {file}: {reason}. | That file couldn't be brought in. {reason} |
| `import.recording` | {file} is a recording of the chip, with no notes to edit. Turning recordings into songs comes in a later version. | That file is a recording, not a song, so it can't be edited yet. |
| `common.ok` | OK | |
| `export.coming` | Coming later | |
| `export.wav.bits` | Bits · 16 / 24 | |
| `export.wav.loop` | Loop · Once / Loop once more and fade out | |
| `export.folder` | Choose a folder for the {n} files | |
| `export.done` | Exported {n} files to {folder}. | Your files are saved. |
| `export.downloaded` | Exported {n} files as downloads. Check your Downloads folder. | Your files were downloaded. Look in your Downloads folder. |
| `export.failed` | Couldn't export {file}: {reason}. Nothing else was changed. | That file couldn't be made. {reason} |

### S.2 Settled at the first export review (22 November 2026)

The Export dialog numbers its sections in the order it shows them (`{n}` above): "2 · Files" while "How will it be used?" is not shown, "3 · Files" once it is.

| Id | Pro wording | Simple wording |
|---|---|---|
| `export.title` | Export "{song}" | |
| `export.group.spectrum` | Plays on the Spectrum | |
| `export.group.other` | Other tools | |
| `export.group.listen` | Listen and share | |
| `export.yours.body` | Exported files contain only your music and {app}'s own player, which is free to use with no conditions. No credit needed. | |
| `export.go.one` | Export 1 file | |
| `export.saved.one` | Exported {file}. | Your file is saved. |
| `export.downloaded.one` | Exported {file} as a download. Check your Downloads folder. | Your file was downloaded. Look in your Downloads folder. |
| `export.cannot` | {file} can't be made: {reason} | That file can't be made. {reason} |
| `export.load-failed` | The export tools could not be loaded: {reason} | Something went wrong getting ready to save. Try again. |
| `export.making` | Making {file}… | Making your file… |
| `pt3.import.unset-spacing.one` | 1 channel ends a line before the file has set a line spacing. Other players stay silent on such a channel until a later pattern sets one, and {app} does the same. | Part of this song stays silent in places, the same as in other players. The file left out a setting it needed. |
| `pt3.import.split-pattern.one` | 1 pattern plays two ways depending on what came before it, so it is kept as two patterns. | 1 block was copied so that the song plays as it was written. |
| `pt3.export.tuning.one` | Notes are written 1 semitone {higher/lower} and the file names note table {t}, so that it sounds the same in other players. Largest difference in pitch: {c} cents. | The notes are stored a little differently in the PT3 file so that it sounds the same in other programs. You don't need to do anything. |
| `wav.export.clipped.one` | 1 sample was louder than the file can hold and is held at full level. | Some very loud moments in this recording are slightly flattened. Turn the song down a little and save again. |
| `pt3.export.title-long` | The title is longer than {max} characters; PT3 keeps the first {max}. | The song's name is too long for this file, so it is cut short. |
| `pt3.export.author-long` | The author is longer than {max} characters; PT3 keeps the first {max}. | Your name is too long for this file, so it is cut short. |
| `pt3.export.plain-letters` | PT3 holds plain English letters only; other characters in the title or author are written as "?". | Some letters in the name can't go in this file and show as "?". |
| `ym.export.plain-letters` | A YM file holds plain English letters only; other characters in the title or author are written as "?". | Some letters in the name can't go in this file and show as "?". |

**Repairs the PT3 reader makes to a damaged or unusual file.** Pro wording as below. In Simple view all of them together give one line, `pt3.import.repaired`: "The file had a few small faults. {app} fixed them so the song plays."

| Id | Pro wording |
|---|---|
| `pt3.import.position-count` | The file says it has {n} positions but lists {list}; the list is used. |
| `pt3.import.loop-past-end` | The loop position ({n}) is past the end of the song; the song loops to its start. |
| `pt3.import.speed-zero` | The file gives a speed of 0; 1 is used. |
| `pt3.import.misaligned` | {n} channels of a pattern do not end on the same line as the pattern does; they are cut or filled to fit. |
| `pt3.import.misaligned.one` | 1 channel of a pattern does not end on the same line as the pattern does; it is cut or filled to fit. |
| `pt3.import.sample-zero` | The song uses sample 0, which PT3 does not normally have; sample 1 is used in its place. |
| `pt3.import.ornament-zero` | Ornament 0 in the file is not empty; {app} always treats ornament 0 as no ornament. |
| `pt3.import.old-glide` | The file was saved by Pro Tracker 3.{v} and uses glides; older versions start a glide slightly differently. |
| `pt3.import.sample-empty` | Sample {n} is empty in the file; a silent sample is used. |
| `pt3.import.sample-loop` | Sample {n} loops to a line it does not have; it loops on its last line. |
| `pt3.import.ornament-empty` | Ornament {n} is empty in the file; an empty ornament is used. |
| `pt3.import.ornament-loop` | Ornament {n} loops to a step it does not have; it loops on its last step. |
| `pt3.import.pattern-long` | Pattern {n} is longer than {max} rows; the rest is left out. |
| `pt3.import.pattern-empty` | Pattern {n} is empty in the file; one empty row is used. |

### S.3 Spectrum exports, first part (22 November 2026)

Ready-check sentences for .tap. Numbers of four or more digits are written with commas ("11,787 bytes"), in every sentence the app shows. Simple view does not show these lines.

| Id | Wording |
|---|---|
| `export.form.compact` | Uses the compact player: {n} bytes smaller than the register stream. |
| `export.form.stream` | Uses the register-stream player: {n} bytes smaller than the compact one. |
| `export.form.stream-cannot` | Uses the register-stream player, because the compact one cannot hold this song: {reason}. |
| `export.form.stream-big` | Uses the register-stream player, because the compact form does not fit in memory. |
| `export.form.asked` | Uses the {form} player, as asked. |
| `export.banks` | Fills {n} memory banks, so load it from the 128K menu (Tape Loader), not from 48 BASIC. |
| `export.loop-unsettled` | The loop does not settle; from the third time round it may sound slightly different from the app. |
| `export.too-long` | {song} is too long for a 128K: it needs {n} bytes and {max} are free. Export PT3 or WAV instead, or shorten it. |

### S.4 More Spectrum export sentences (22 November 2026)

| Id | Wording |
|---|---|
| `export.reason.parts` | it has extra parts, which the compact player cannot hold |
| `export.reason.note-range` | a note is outside C-1 to B-8 |
| `export.reason.differs` | part of it would not play exactly the same |
| `export.form.lite` | Uses the lite compact player ({n} bytes), because the song needs none of its five rarer effects. |

More reasons (added 22 November 2026, from the implementer's stand-ins). Instruments and ornaments are named as the Pro grid shows them: instruments from 01 in hex (`{nn}`), ornaments by their grid digit (`{h}`).

| Id | Wording |
|---|---|
| `export.reason.chips` | it uses more than one chip |
| `export.reason.no-sounds` | it has no instruments |
| `export.reason.positions` | it has more than 255 positions |
| `export.reason.sound-long` | instrument {nn} is longer than 64 lines |
| `export.reason.sound-offset` | instrument {nn} moves the noise or envelope by more than 16 in one line |
| `export.reason.sound-tone` | instrument {nn} moves the pitch further than the chip can |
| `export.reason.ornament-long` | ornament {h} is longer than 255 steps |
| `export.reason.shape` | an envelope shape is not one of 1 to E |
| `export.reason.noise` | a noise value is outside 00 to 1F |
| `export.reason.effect` | it uses an effect the compact player does not hold |
| `export.reason.sounds` | it uses more than 256 instruments |
| `export.reason.ornaments` | it uses more than 255 ornaments |
| `export.reason.volumes` | it uses more than 16 channel volumes |

### S.5 Game exports (22 November 2026)

| Id | Wording |
|---|---|
| `export.asm.binary` | Also make a binary |
| `export.asm.address` | Address |
| `export.asm.work` | Working memory |
| `export.asm.prefix` | Label prefix |
| `export.asm.player` | Player · Smallest / Quickest |
| `export.game.entry` | Call {start} once, then {play} once every frame. {stop} silences it. |
| `export.game.range` | Player and song at {from} to {to}; working memory at {wfrom} to {wto}. |
| `export.game.overlap` | The working memory overlaps the player or the song. Choose another address. |
| `export.game.past-end` | The player and song would run past the end of memory. Choose a lower address. |
| `export.game.rom` | That address is in the ROM, below 16,384. Choose 16,384 or higher. |
| `export.game.screen` | Part of this is on the screen (16,384 to 23,295). Fine if your program does not show that part of the screen. |
| `export.game.system` | Part of this is on the system variables (23,296 to 23,754). Fine if your program does not use BASIC or the ROM routines. |
| `export.game.slow-memory` | Part of this is below 32,768, which is slower on the 128K. The slowest frame above allows for it. |
| `export.game.paged` | Part of this is at 49,152 or above. Your program must have the right memory bank in when it calls {play}. |
| `export.game.song-apart` | The song is saved as a second file, {file}. Load it at {address}; the player finds it there. |
| `export.game.scratch` | Your program may use {from} to {to} between calls to {play}. |
| `export.game-too-big` | {song} is too big for one block in a game: it needs {n} bytes and {max} are free. Export a .tap instead, or shorten it. |
| `export.game-slow` | The player can take {p}% of a frame, more than the 15% a game usually allows. Choose "Quickest" if your game needs the time. |

Game export sentences, final (22 November 2026; the implementer's stand-ins kept as written). The .asm header lines are comments in the exported file: plain text, no product name.

| Id | Wording |
|---|---|
| `export.game.time` | The slowest frame takes {p}% of a frame. |
| `export.game.address-help` | Type the address as a number, such as 32768 or #8000. |
| `export.game.work-help` | Any address, such as 48384 or #BD00. Leave it empty and the smallest place is chosen. |
| `export.asm.song-address` | Song address |
| `export.asm.what` | What to export · Player and song / Player only / Song data only |
| `export.asm.player-for` | Player built for · These songs / Any song |
| `export.game.player-for-help` | "These songs" is the smallest player that plays the songs chosen. "Any song" plays every song {app} exports, and is bigger. |
| `export.game.player-only` | The player alone, at {from} to {to}. Write the song's address at {start} + 15, then call {start}. |
| `export.game.data-only` | The song data alone, {n} bytes. Load it anywhere and give the player its address. |
| `export.game.needs` | This song needs a player with: {features}. The last player you exported {has/doesn't have} them. |
| `export.game.song-address-help` | Leave it empty to keep the song straight after the player, or type an address to keep it apart. |
| `export.game.prefix-help` | A label prefix is 1 to 8 letters, digits or _, starting with a letter. |
| `export.game.quickest-fallback` | The quickest player does not fit, so the {form} player is used. |
| `asm.song` | Song: {song} |
| `asm.machine` | Made for the {machine}: {rate} frames a second, sound chip at {clock} Hz. |
| `asm.start` | {label} (start + 0): call once before playing. Sets the song to the beginning and silences the chip. |
| `asm.play` | {label} (start + 3): call once every frame, from the interrupt routine or after HALT. |
| `asm.stop` | {label} (start + 6): silences the chip. Play can carry on afterwards. |
| `asm.finished` | {label} (start + 9, one byte): 0 while playing, not 0 after a song with no loop has ended. |
| `asm.registers` | Play changes AF, BC, DE and HL only, and uses at most {n} bytes of stack. |
| `asm.work` | Working memory: {n} bytes from {label}, outside this block. |
| `asm.size` | Size: {n} bytes, player and song. |
| `asm.slowest` | Slowest frame: {p}% of a frame. |
| `asm.work-change` | To move the working memory, change this to any address clear of the player and the song. |

## T. Simple view, first slices (23 November 2026)

Build order in `docs/design/simple-build-plan.md`.

| Id | Wording |
|---|---|
| `simple.stage.soon` | This stage is not built yet. |

| `simple.block-default` | Block {n} |
| `simple.key.major` | {note} major |
| `simple.key.minor` | {note} minor |
| `simple.machine.ZX128` | Spectrum 128K |
| `simple.machine.PENTAGON` | Pentagon |
| `simple.status-help` | Hover anything for help |
| `simple.show-less` | Show less |

`simple.show-less` is the word instead of "Show more" while the panel is open, with the chevron turned up.

`export.game.quickest-fallback`: `{form}` is the player's full name as the ready check's player line gives it: "compact", "lite compact" or "stream".

## U. Game extras (23 November 2026, `docs/design/game-extras.md`)

| Id | Wording |
|---|---|
| `export.game.fade` | Music volume and fade |
| `export.game.fade-help` | Lets the game turn the music down or fade it in and out. Adds a little to the size. |
| `export.game.events-in` | Event markers: in. The game can read them at start + 10 and + 11. |
| `export.game.fade-in` | Music volume and fade: in. The game writes start + 12 and + 13 and reads + 14. |
| `export.events.not-kept` | This file cannot hold event markers. They are kept only in the .asm and binary. |
| `asm.event` | {label} (start + 10, one byte): the latest event marker, 0 until the first. |
| `asm.event-count` | {label} (start + 11, one byte): goes up by one at every event marker. |
| `asm.volume-target` | {label} (start + 12, one byte): write the music volume wanted, 0 to 15. |
| `asm.fade-speed` | {label} (start + 13, one byte): write the frames between volume steps; 0 jumps at once. |
| `asm.volume-now` | {label} (start + 14, one byte): the music volume in use, 0 to 15. |

Hover help for the Pro grid column:

| Help id | Title | What it does |
|---|---|---|
| `grid.event` | Event marker · {value} | A value your game or demo can read on the frame this row plays (start + 10, with a count at start + 11), to start pictures and effects in time with the music. Two hex digits, 01 to FF. How to read it: the machine guide, section 5. |
| `tracker.head.row-wide` | Envelope period, noise and event marker for the whole row | (screen-reader name of the row-wide head, 25 November 2026) |

## V. Share stage (24 November 2026, board desktop-26)

Final ids for the Share stage, Simple view. The wording is the implementer's, kept as written, except where shown.

| Id | Wording |
|---|---|
| `share.title` | Share "{song}" |
| `share.spectrum.body.ZX128` | One file that loads and plays by itself on a Spectrum 128K, +2, +3 or an emulator. |
| `share.spectrum.body.PENTAGON` | One file that loads and plays by itself on a Pentagon or an emulator. |
| `share.size` | File size, made as small as possible |
| `share.bytes` | {n} bytes |
| `share.memory.ZX128` | About {n}% of a 128K Spectrum's memory |
| `share.memory.PENTAGON` | About {n}% of a Pentagon's memory |
| `share.memory-small.ZX128` | Less than 1% of a 128K Spectrum's memory |
| `share.memory-small.PENTAGON` | Less than 1% of a Pentagon's memory |
| `share.save` | Save {file} |
| `share.audio.body` | A sound file anyone can play on a phone or computer, or post online. |
| `share.more.open` | See every format |
| `share.hint` | Pick how you want to save it |
| `share.onto.emulator.2.PENTAGON` | Open your Spectrum emulator and set it to a Pentagon machine. |
| `share.onto.sd.3.PENTAGON` | Put the card in your Pentagon's SD card interface and switch on. |

Simple wording for sentences the Share stage reuses from the Export dialog:

| Id | Pro wording | Simple wording |
|---|---|---|
| `export.title` | Export "{song}" | All formats for "{song}" |
| `export.yours.body` | Exported files contain only your music and {app}'s own player, which is free to use with no conditions. No credit needed. | The files contain only your song and {app}'s own player. No credit needed, no conditions. |
| `export.too-long` | {song} is too long for a 128K: it needs {n} bytes and {max} are free. Export PT3 or WAV instead, or shorten it. | {song} is too long to fit in a 128K. Shorten it, or save it as a sound file instead. |

"Checked and ready" under the title returns with Check my song (M6.3). MusicXML joins More formats when it can be made.

The Export dialog as Simple view opens it ("See every format"), settled 24 November 2026:

| Id | Pro wording | Simple wording |
|---|---|---|
| `export.go` | Export {n} files | Save {n} files |
| `export.go.one` | Export 1 file | Save 1 file |
| `export.fmt.pt3` | .pt3 · Pro Tracker 3 | .pt3 · Spectrum music file |
| `export.fmt.pt3` (hover) | Opens in Vortex Tracker and other trackers. | Opens in other music programs made for the Spectrum. |


## W. Room map and making sounds (drawn 25 November 2026, for D0k's approval)

Wording for boards `desktop-27` (room map) and `desktop-28` (make a sound), both approved by D0k on 23 November 2026, Simple view. Settled at the slice 3 review (25 November 2026): the implementer's ids in section X replace the W.1 ids where they differ; `room.fix.octave` waits until a way that carries a note on the bass's buzz exists.

### W.1 Room map (Write, Simple)

| Id | Wording | Hover help |
|---|---|---|
| `room.key.room` | Room | A note placed here is heard on the Spectrum as written. |
| `room.key.trick` | Room by a trick | A note placed here is heard, by sharing a voice: in a quiet tail, in a gap, or taking turns with the drums. "How it fits" names the trick. |
| `room.key.none` | No room | Three parts already use every voice here. Hover to see why and what would fit. |
| `room.always` | Tune, Bass and Drums always have room | The Tune and the Bass each keep a voice; the drums take short turns with the chords. |
| `room.none.title` | No room for {part} at {note} here | |
| `room.none.why` | The {parts} use all three voices. These would fit: | |
| `room.fix.later` | Start {n} steps later | Moves the note to the nearest place with room. |
| `room.fix.shorter` | Make it {n} steps shorter | Ends the note before the voices fill up. |
| `room.fix.octave` | Use {note} · rides on the bass | Plays the note where it shares a voice with the bass. |
| `room.fits.title` | How it fits | |
| `room.fits.tail` | Plays in the {part}'s fading tail. | |
| `room.fits.gap` | Plays in a gap in the {part}. | |
| `room.fits.turns` | Takes turns with the drums: the chord pauses for {n} drum hits. | |
| `room.fits.shared` | {chord}: {notes} already sounding in the {parts}, so only {left} needs a voice. | |
| `room.heard` | Every note you can place will be heard on the Spectrum. | |
| `room.echo.out` | {n} echo notes left out: no room while the drums share the chords. | The echo only uses room the four parts leave free. |

### W.2 Make a sound (Sounds, Simple)

| Id | Wording | Hover help |
|---|---|---|
| `sounds.make` | Make a sound | |
| `sounds.make.new` | New from scratch | Start from a plain tone and shape it. |
| `sounds.make.copy` | Copy a sound | Copy a note or a drum hit from a recording or the microphone. |
| `sounds.make.describe` | Describe it | Change the sound with words: brighter, softer, longer and so on. Each press plays it. |
| `sounds.make.blend` | Blend two | Mix two sounds you already have, from one to the other. |
| `sounds.copy.open` | Open a recording | A sound file on your computer: WAV, MP3 or OGG. |
| `sounds.copy.record` | Record | Records from your microphone. |
| `sounds.copy.take` | Take from the recording | Choose what to copy: everything, only the drums, only the tune, or the note you picked as it goes on. |
| `sounds.copy.take.tune` | The tune | Follows the loudest tune in a mix. |
| `sounds.copy.take.drums` | The drums | Picks out the drum hits in a mix. |
| `sounds.copy.take.follow` | Follow this note | Follows the note you clicked through the recording. |
| `sounds.copy.step1` | Click a note or hit to copy · drag its edges to trim | Pick the note or hit you want, then drag either edge to keep just the part you want. |
| `sounds.copy.step1.touch` | Tap a note or hit to copy · drag its edges to trim | Pick the note or hit you want, then drag either edge to keep just the part you want. |
| `sounds.copy.step1.phone` | Tap a note or hit · drag the edges | Pick the note or hit you want, then drag either edge to keep just the part you want. |
| `sounds.copy.step2` | Listen to both | Play the recording, then the chip's copy, to hear how close they are. |
| `sounds.copy.recording` | The recording | Plays the part of the recording you picked. |
| `sounds.copy.ours` | Ours, on the chip | Plays the chip's copy, exactly as it will sound in the app, in your files and on the Spectrum. |
| `sounds.copy.close` | How close | How near the chip's copy sounds to the recording, by ear-weighted comparison. |
| `sounds.copy.use` | Use it for the {part} | |
| `sounds.copy.keep` | Keep in My sounds | |
| `sounds.copy.same` | Every sound you make plays the same in the app, in every file you save and on the Spectrum. | |
| `sounds.describe.hint` | Each press changes the sound one step and plays it. | |
| `sounds.describe.words` | Brighter · Softer · Longer · Shorter · More breath · More buzz · Wobblier (seven, as on the board and SND-017; Punch is a Shape it slider) | |
| `sounds.thicken` | Thicken when there is room | Adds a second, slightly detuned layer wherever the song leaves a voice free. Never costs a note. |
| `sounds.shape` | Shape it | |
| `sounds.shape.parts` | Hold · Fade · Tail | |

### W.3 Copy a sound, settled stand-ins (29 November 2026)

The implementer's stand-in wording is kept as written. Each `placeholder.` id becomes the same id without that prefix.

| Id | Wording |
|---|---|
| `copy.hit` | hit |
| `copy.mark` | {what} at {at} s |
| `copy.found` | {file} · {seconds} s · {n} notes and hits found |
| `copy.take.everything` | Everything |
| `copy.trim.start` | Start of the part to copy |
| `copy.trim.end` | End of the part to copy |
| `copy.stop` | Stop |
| `copy.mic-name` | Microphone |
| `copy.nothing` | No notes or hits were found in this recording. |
| `copy.at` | copied at {note} |
| `copy.kind.tone` | Plain tone |
| `copy.kind.tone-hiss` | Tone with a little hiss |
| `copy.kind.buzz` | Buzz |
| `copy.kind.buzz-tone` | Buzz with tone |
| `copy.kind.hiss` | Hiss |
| `copy.silent` | There is no sound in this part of the recording. |
| `copy.short` | Choose a longer part of the recording. |
| `copy.cannot-read` | This file can't be read as sound. Try a WAV, MP3 or OGG file. |
| `copy.mic-refused` | The browser was not allowed to use the microphone. Allow it in the browser's site settings and try again. |
| `copy.mic-none` | No microphone was found. Plug one in and try again. |
| `copy.mic-error` | The microphone could not be started. Check it is plugged in and try again. |
| `make.for` | Sound for: {part} |
| `make.blend.mine` | This sound |
| `copy.status` | Click a note in the recording to copy it · Describe it and Shape it change the copy |
| `copy.status.touch` | Tap a note in the recording to copy it · Describe it and Shape it change the copy |

### W.4 Copy a whole song report, and the import balance line (settled 29 November 2026)

The implementer's stand-in wording for `placeholder.copysong.*` and `placeholder.midi.import.balanced` (with `.one`), Pro and Simple, is kept as written. Each id loses its `placeholder.` prefix. Changes:

| Id | Change |
|---|---|
| `copysong.tempo-nearest` (Simple) | Plays at {bpm} bpm, the nearest the Spectrum can play to the {file} bpm heard. |
| `copysong.range-down.one` (new) | Pro: The {part} is moved down an octave into the chip's good range. Simple: The {part} was too high for the chip and is moved down an octave. |
| `copysong.range-up.one` (new) | Pro: The {part} is moved up an octave into the chip's good range. Simple: The {part} was too low for the chip and is moved up an octave. |

### W.5 MusicXML import report (settled 29 November 2026)

The implementer's stand-in wording for `placeholder.musicxml.import.*` (`src/ui/strings-musicxml-en.js`), Pro and Simple, is kept as written, including `import.grace`, `import.cue`, `import.repeats` and `import.staff`. Each id loses its `placeholder.` prefix. Added:

| Id | Pro | Simple |
|---|---|---|
| `musicxml.import.pickup` | The score starts with a pickup of {n} steps. Rests are added before it so the bar lines fall where the score has them. | The score starts with lead-in notes. A short rest is added before them so the bars line up. |
| `import.formats` | PT3, MIDI, MusicXML or a {app} project | |
| `musicxml.import.pickup.one` | Pro: The score starts with a pickup of 1 step. Rests are added before it so the bar lines fall where the score has them. Simple: as `musicxml.import.pickup`. | |
| `notation.refuse.steps-a-beat` | Notation can't show {steps} steps a beat yet. Use Tracker or Piano roll for this song. | |
| `notation.load-failed` | The score couldn't be drawn: {reason}. Try again, or use Tracker or Piano roll. | |
| `display.status` | Alt+1 to 5 switch the display · Ctrl+\ swaps the panes | |
| `notation.status` | Type A to G to enter a note · 1 to 5 set the length · arrows move · Shift+arrows choose · the same song as the tracker | |
| `pro.load-failed` | The Pro view couldn't load: {reason}. Try again, or reload the page. | |
| `import.none` | none | |

### W.6 Command search, History and Look (settled 29 November 2026)

The implementer's stand-in wording for `placeholder.palette.*`, `placeholder.history.*` and `placeholder.look.*` is kept as written. Each id loses its `placeholder.` prefix. Changes:

| Id | Wording |
|---|---|
| `history.step.*` | A step's label names what changed and where, as on desktop-10: "Add notes · Pattern 07", "Move notes · rows 00 to 0F", "Change tempo · 125 bpm", "Import sunset-groove.mod". The generic words (`step.cell` "Edit notes" and so on) stay for edits that give no more. |
| `look.theme-help` | Dark, Light, High contrast or Retro colours. Every one keeps the text easy to read. |

### W.7 Notation entry and inspector (settled 30 November 2026)

The implementer's stand-in wording for notation entry is kept as written (`placeholder.notation.entry`, `.measure`, `.score`, `.selected.value`, `.value.*`, `.clef.*`, `placeholder.split.where.notation`), and the D.3 title splits (`notation.bar-beat`, `notation.tracker-ref`, `notation.staff`, the duration titles) stand. Each id loses its `placeholder.` prefix. `notation.status`, `display.status`, `notation.load-failed` and `notation.refuse.steps-a-beat` take the words in W.5.

### W.8 Tab mode (settled 30 November 2026)

The implementer's stand-in wording for `placeholder.tab.*` is kept as written; each id loses its `placeholder.` prefix. Added:

| Id | Wording | Hover help |
|---|---|---|
| `tab.fretboard.delete` | Delete | Takes out the note at the cursor. |
| `tab.fretboard.next` | Next | Moves the cursor on by the chosen length. |
| `tab.fretboard.hide` | Hide | Hides the fretboard. The Fretboard button brings it back. |
| `tab.fretboard.show` | Fretboard | Shows the fretboard, to enter notes by tapping a string and fret. |
| `tab.range.one` | Better · 1 note out of {instrument} range | |
| `tab.range` | Better · {n} notes out of {instrument} range (for guitar or bass) | |
| `tab.staff.header` | {ch} · {part} → {instrument} | |

### W.9 Pro menu dialogs (settled 30 November 2026)

The implementer's stand-in wording for `placeholder.menu.*` and `menu.choice.radix.*` is kept as written; each id loses its `placeholder.` prefix. The Made for dialog's title is `song.machine` "Made for".

## X. Simple slice 3: the roll, parts, key and room map (settled 25 November 2026)

The implementer's stand-in wording is kept as written. Each `placeholder.` id becomes the same id without that prefix.

| Id | Wording |
|---|---|
| `part.tune` · `part.chords` · `part.bass` · `part.drums` | Tune · Chords · Bass · Drums |
| `part.editing` | {part} · editing |
| `part.chips` | Parts |
| `write.tools` | Tools |
| `write.snap-step` · `write.snap-beat` | Step · Beat |
| `write.bars` · `write.bars.one` | {n} bars · 1 bar |
| `write.block-name` | Block name |
| `write.roll` | Piano roll |
| `write.hint` | Click to add a note · drag a note to move it · drag its end to change its length |
| `write.hint-locked` | Click to add a note · every note fits the key · drag its end to change its length |
| `write.hint-room` | Click where there is room to add a {part} note · dotted places fit by a trick · hatched places have no room |
| `note.part` · `note.sound` · `note.length` | Part · Sound · Length |
| `note.steps` · `note.steps.one` | {n} steps · 1 step |
| `note.shorter` · `note.longer` | Shorter · Longer |
| `note.loudness` · `note.loudness-value` | Loudness · {n} of 15 |
| `note.none` | No note selected. Click the roll to add a {part} note. |
| `note.starts` | Starts in bar {bar}, step {step} |
| `room.for` | Room for {part} |
| `room.room` · `room.trick` · `room.none` | Room · Room by a trick · No room |
| `room.always` | Tune, Bass and Drums always have room |
| `room.title` | No room for {part} at {note} here |
| `room.why` | The {parts} use all three voices. These would fit: |
| `room.nothing-fits` | Nothing close by makes room. Try a place without drums. |
| `room.later` · `room.later.one` | Start {n} steps later · Start 1 step later |
| `room.shorter` · `room.shorter.one` | Make it {n} steps shorter · Make it 1 step shorter |
| `room.notice` | No room for {part} at {note} here. Hover to see why. |
| `room.parts` | Tune, Bass and Drums |
| `fit.title` | How it fits |
| `fit.turns` · `fit.turns.one` | Takes turns with the drums: the chord pauses for {n} drum hits. · …for 1 drum hit. |
| `fit.shared` | {chord}: {notes} already sounding in the {parts}, so only {left} needs a voice. |
| `fit.shared-all` | {chord}: {notes} already sounding in the {parts}. |
| `fit.and` | " and " |
| `fit.with.tune` · `fit.with.bass` | Tune · Bass |
| `fit.own` | This chord has a voice to itself here. |
| `fit.heard` | Every note you can place will be heard on the Spectrum. |
| `key.choose` | Choose a key |
| `export.pt3.parts` | This song's parts can't be saved as PT3 yet |
| `export.pt3.repeat` | Repeat song |
| `export.pt3.repeat.hover` | Off: the song plays once and then stays silent. On: it starts again from the beginning. A PT3 file always loops, so off adds one silent position at the end (EXP-014). |
| `export.pt3.repeat.loop` | This song has a loop point, so it repeats from there. |

Hover help for the four help ids that had none:

| Help id | Title | What it does |
|---|---|---|
| `room.legend` | Where this part has room | Plain places are free. Dotted places fit by sharing a voice. Hatched places have no room: the other parts use all three voices there. |
| `room.why` | Why there is no room | Names the parts using the three voices at that moment, and offers the changes that would make room. |
| `room.fix` | Make room | Moves or shortens the note you are placing so it fits. One undo puts it back. |
| `room.fits` | How it fits | Says which trick lets this note be heard, and which chord notes another part is already playing. |

## Y. Simple slice 4: the drum grid and beats (settled 25 November 2026)

The implementer's stand-in wording is kept. Each `placeholder.` id becomes the same id without that prefix.

| Id | Wording |
|---|---|
| `drums.hint` | {kit} · click a box to add a hit |
| `drums.beats` | Beats |
| `drums.beats-hint` | Click a beat to hear it · click it again to use it |
| `drums.box-level` | {box} · {level} |
| `drums.level.1` · `.2` · `.3` | soft · normal · strong |
| `drums.status` | Click a box to add a hit · drag up or down for soft, normal or strong |
| `drums.editing.panel` | Drums · {kit} |
| `drums.editing.hint` | Click the grid below the roll to add hits. Click a note in the roll to edit that part. |
| `drums.always` | Drums always have room |

## Z. Simple slice 4b: the chord track and Fill for me (settled 25 November 2026)

The implementer's stand-in wording is kept. Each `placeholder.` id becomes the same id without that prefix.

| Id | Wording |
|---|---|
| `chord.panel` | Chord here |
| `chord.empty` · `chord.empty-label` | No chord · Bar {n} · no chord yet |
| `chord.pads` | Chords that fit the key |
| `chord.sets` · `chord.sets-hint` | Chord sets · Click a set to hear it · click it again to use it |
| `fill.bass` · `fill.chords` | Bass line · Chord part |
| `fill.bass.octaves` | High and low pulse |
| `fill.done` | Fill for me wrote {n} notes for the Bass and the Chords. |
| `fill.left-out` | Fill for me wrote {n} notes for the Bass and the Chords. {m} chords had no room and were left out. |
| `fill.no-chords` | Choose a chord for a bar first. Fill for me writes the Bass and the Chords from the chord track. |
| `fill.replace` | Replace your own Bass and Chords notes in these bars? |
| `fill.replace-yes` · `fill.replace-no` | Replace · Keep mine |
| `chord.update` | The chord changed. Update the notes Fill for me wrote for it? |
| `chord.update-yes` · `chord.update-no` | Update · Keep |
| `chord.updated` | Updated {n} notes for the new chord. Notes you changed are kept. |

## AA. Simple slice 5: the Sounds stage (settled 25 November 2026)

Every `placeholder.sounds.*` stand-in in `src/ui/strings-sounds-en.js` is kept as written and becomes the same id without the `placeholder.` prefix (71 ids, listed with their wording in the implementer's report of slice 5). Two notes:

- `sounds.one-buzz` keeps the stand-in that names the order (Bass, then Chords, then Tune), not the board's "plays the quieter one" (the planner decides).
- `sounds.about.*` stay general until each preset gets its own line on what it imitates (a design-side task with the tuning of the sound sets).

## AB. Mixing drums and kits (25 November 2026)

| Id | Wording | Hover help |
|---|---|---|
| `drums.row.swap` | {drum} | Choose another drum for this row, from any kit. The rhythm stays. |
| `drums.row.list` | {kind} from every kit | |
| `drums.row.other` | Another drum… | Any drum from any kit, not only this kind. |
| `drums.custom` | Custom kit | Your own mix of drums. |
| `drums.keep-kit` | Keep this kit | Saves this mix in My sounds, so Change kit offers it. |
| `drums.kept` | Kept "{name}" in My sounds. | |

## AC. PT3 when the song fits it; the reasons when it does not (25 November 2026, EXP-012, roadmap M5.10; narrowed the same day)

D0k: PT3 is for songs that fit it cleanly; songs that need our own player go to XAY. So the .pt3 option is offered only when the file plays exactly as {app} does, and nothing is ever approximated. The `pt3.limit.*` sentences above are reasons in `pt3.export.not-fit`, not warnings on a written file. Pro wording first, Simple second.

| Id | Pro | Simple |
|---|---|---|
| `pt3.export.fits` | This song fits PT3 exactly: every frame plays as in {app}. | The PT3 file sounds exactly the same. |
| `pt3.export.fits-tuned` | This song fits PT3: every note, sound and drum plays as in {app}, in PT3's own tuning (up to {c} cents from {app}'s, as every PT3 plays on this machine). | The PT3 file plays the same notes and sounds, tuned the way PT3 files are. |
| `pt3.export.not-fit` | PT3 can't play this song exactly, so .pt3 is off: | This song uses things a PT3 file can't play, so it can't be saved as PT3. |
| `pt3.export.not-fit-next` | Save it as .xay, or as a .tap or .asm, which carry {app}'s own player and play it exactly. | Save it for the Spectrum instead. It plays exactly the same there. |
| `pt3.reason.between-lines` | {n} changes fall between lines ({part}), which PT3 can't place. | Some {part} sounds change between steps, which PT3 can't do. |
| `pt3.reason.samples` | It needs {n} samples; PT3 holds {max}. | It uses more sounds than PT3 holds. |
| `pt3.reason.ornaments` | It needs {n} ornaments; PT3 holds {max}. | It uses more note patterns than PT3 holds. |
| `pt3.reason.sample-length` | {n} sounds are longer than PT3's {max} lines. | Some sounds are too long for PT3. |
| `pt3.reason.notes` | {n} notes are outside C-1 to B-8. | Some notes are too high or too low for PT3. |
| `pt3.reason.length` | It needs {n} patterns or positions; PT3 holds {max}. | The song is too long for one PT3 file. |
| `pt3.reason.showcase` | {what} needs more than one player call a frame. | {what} can't be played by PT3 players. |
| `pt3.export.tile-off` | PT3 can't play this song exactly. The reasons are listed below. | Can't be saved as PT3. Why? |
| `pt3.export.not-fit-next-tap` | Save it as a .tap or .asm, which carry {app}'s own player and play it exactly. | Save it for the Spectrum instead. It plays exactly the same there. |
| `pt3.export.report-help` | | Shows why, in a list. |

Use `pt3.export.fits-tuned` instead of `pt3.export.fits` whenever the tuning difference is above 0 cents, and show `pt3.export.tuning` with it in the plain (not amber) style: under D0k's ruling of 25 November 2026 the difference is part of fitting, not a warning.

"Why?" in the Simple tile is a link that opens the ready check's reasons and moves focus to the first one; Pro shows the reasons open. Until XAY is built (roadmap M5.11), use `pt3.export.not-fit-next-tap` in place of `pt3.export.not-fit-next`, so no sentence names a format that cannot yet be saved.

`pt3.reason.showcase` `{what}`: one of "the faster player rate", "the beeper part", "the digital part", "the fast envelope effect". Plural forms (`.one`) follow section T.

## AD. Clash fixes (Simple slice 9, 26 November 2026, `docs/design/clash-fixes.md`)

Approved by D0k on 26 November 2026. `simple.adjusted` (section N) is the status line and stays as written.

| Id | Wording | Hover help |
|---|---|---|
| `simple.adjusted-choice` | {n} notes need your choice so they can be heard | Something you changed took the room these notes need, and no safe fix was left. Click to choose one. |
| `fixes.title` | What FrenzAY changed | |
| `fixes.empty` | Nothing to fix | |
| `fixes.needs-choice` | Needs your choice | |
| `fixes.where` | {block}, bar {bar} | |
| `fixes.lite` | {part}: played as {sound} Lite for {time}, so the {hiss/buzz} stays free | |
| `fixes.moved` | {part}: a hit moved one step {earlier/later} | |
| `fixes.shortened` | {part}: a note made {steps} steps shorter | |
| `fixes.left-out` | {part}: a note left out | |
| `fixes.hopped` | {part}: a note moved to another voice halfway through | |
| `fixes.silenced` | {part}: a {drum} left silent, because the hiss was busy | |
| `fixes.hear` | Hear it | Plays this bar with the change, then as you wrote it. |
| `fixes.show` | Show me | Shows this note on the piano roll. |
| `fixes.undo` | Undo | Puts your note back as you wrote it, and tries another way to fit it. |
| `fixes.no-other-way` | There's no other way to fit this note. Choose one of these: | |

Plural forms (`.one`) follow section T: "1 note", "1 step".

## AE. Split this bar (26 November 2026, board desktop-31, approved by D0k the same day)

| Id | Wording | Hover help |
|---|---|---|
| `chord.split` | Split | Split this bar: two chords, half a bar each. |
| `chord.join` | Join | Join: one chord for the whole bar. Keeps the first half's chord. |
| `chord.panel-half` | Chord for this half | |

## AF. XAY 1.5 ready-check lines (26 November 2026; the implementer's stand-ins, finalised)

**Retired 31 December 2026:** `export.xay-items` and every `export.item.*` string below are no longer used: the .xay now holds the one player's song data and the whole song (FMT-042), so its ready check has no "Made smaller with" line.

Pro ready check of .tap and .asm exports. The needs are in `export.needs` below: the app does not record the last player exported, so there is no second half.

| Id | Wording |
|---|---|
| `export.form.trimmed` | The player carries only what this song uses: {n} bytes smaller than the whole player. |
| `export.packed` | The file is packed and unpacks itself when it loads, once, before the music starts: {n} bytes smaller. |
| `export.needs` | This song needs a player with: {features}. |
| `export.xay-items` | Made smaller with: {items}. |
| `export.item.rule` | volume rows worked out at the start |
| `export.item.endings` | shared endings |
| `export.item.shifted` | shifted copies |
| `export.item.numbered` | numbered tracks |
| `export.item.counts` | a shorter header |
| `export.item.loopRegs` | register writes in a loop |
| `export.feature.noise` | noise |
| `export.feature.envelope` | the envelope |
| `export.feature.ornaments` | ornaments |
| `export.feature.effects` | effects |
| `export.feature.volume-slides` | volume slides |
| `export.feature.channel-volumes` | channel volumes |
| `export.feature.many-sounds` | more than 32 instruments |
| `export.feature.many-ornaments` | more than 15 ornaments |
| `export.feature.shared-endings` | shared endings |
| `export.feature.shifted-copies` | shifted copies |
| `export.feature.events` | event markers |
| `export.feature.sound-effects` | sound effects for a game |
| `export.feature.stream-player` | the stream player |
| `export.feature.noise-order` | a noise order |
| `export.feature.lanes` | sound lanes |
| `export.feature.moves` | moves |
| `export.feature.late-events` | events on any frame |
| `export.fmt.xay` | .xay · XAY song file · Our own compact song format: the song data alone, for {app}'s player. Pro view, More formats. |
| `export.tap.not-apart` | The stream player can't keep the song apart, so the song stays straight after the player. Use the compact player to place it apart. |

## AG. Choosing the form, and Settings > Files (26 November 2026, `import-export.md` 3.1)

| Id | Wording | Hover help |
|---|---|---|
| `export.form` | Form · Smallest / Compact (XAY) / Stream | Smallest lets {app} pick whichever form takes the least memory while the music plays (the smaller file when two are equal). Choose a form to always use that one. |
| `export.form-chosen` | Saved in the {form} form, as you chose: it takes {n} bytes more memory than the smallest. | |
| `export.form-cannot` | The {form} form can't play this song exactly: {reason}. Use {nearest} instead? | |
| `settings.files` | Files | |
| `settings.song-form` | Spectrum song form · Smallest / Compact (XAY) / Stream | Used for every Spectrum file you save, until you change it. You can still change it for one export in the Export dialog. |
| `settings.default-files` | Files to export | The files ticked when you open the Export dialog, for each machine. |
| `settings.title` | Settings | |
| `settings.section.look` | Look | |
| `settings.section.sound` | Sound | |
| `settings.section.keys` | Keyboard and MIDI | |
| `settings.section.files` | Files | |
| `settings.section.saving` | Saving | |
| `settings.section.about` | About | |
| `settings.made-for` | Made for · Spectrum 128K / Pentagon | The machine new songs are made for. Each song keeps its own. |
| `settings.ask-where` | Ask where to save · Once per export / Every file | Once per export: choose a folder once and every file goes there, where the browser allows it. Every file: a save box opens for each file, so you can name and place each one. |
| `settings.kept` | Settings are kept on this device. They change nothing in your songs. | |

## AH. Machines: pitch and tempo on each machine (26 November 2026, `docs/design/machines.md`)

| Id | Wording | Hover help |
|---|---|---|
| `machine.same-tempo` | Same tempo on the {machine}. | |
| `machine.speed-change` | The {machine} runs at {rate} frames a second, so the song plays {p}% {faster/slower}. | |
| `machine.retimed` | Re-timed for {rate} frames a second: same tempo, notes and sounds up to {ms} ms from the app. | |
| `machine.keep-frames` | Keep the frames | Plays the same frames as in {app}, so the song runs {p}% {faster/slower} on this machine. |
| `machine.octave` | {n} notes are outside the {machine}'s range and play an octave nearer the middle. | |


## AI. Simple slice 7: Write tools (settled 26 November 2026 at the slice 7 review)

The implementer's stand-ins, kept as written; ids lose `placeholder.`. In Simple, `edit.transpose.up` and `.down` say "Hold Shift to jump twelve notes" ("octave" stays off Simple's word list, `simple-mode.md` section 8); Pro keeps "Hold Shift for an octave".

| Id | Wording |
|---|---|
| `tools.selected` / `.one` | {n} notes selected / 1 note selected |
| `tools.move` | Move |
| `tools.move-hint` | One note at a time. Hold Shift to jump twelve notes. Scale lock keeps every note in the key. |
| `tools.tidy-hint` | Moves the selected notes onto the grid so they sound in time. |
| `tools.grid` | Grid |
| `tools.grid.beat` / `.half` / `.quarter` | Beat / Half beat / Quarter beat |
| `tools.amount` | How much |
| `tools.amount.full` / `.half` | Fully / Half-way |
| `tools.tidy` / `.one` | Tidy {n} notes / Tidy 1 note |
| `tools.tidied` / `.one` | Moved {n} notes onto the grid. / Moved 1 note onto the grid. |
| `tools.already-tidy` | Those notes are already on the grid. |
| `tools.recording` | Recording |
| `tools.keep-off` | Off: notes you record are tidied onto the grid for you. |
| `tools.keep-on` | On: notes you record stay just as you played them. |
| `tools.select-hint` | Drag a box round notes to choose them · Shift-click to add one |
| `tools.status` | Tap in time to set the tempo · select notes to move or tidy them |
| `tempo.title` | Tempo |
| `tempo.hint` | How fast the music goes |
| `tempo.tap` | Tap here in time |
| `tempo.result` | You tapped {tapped} bpm. |
| `tempo.use` | Use {bpm} bpm |
| `tempo.cancel` | Cancel |
| `tempo.taps` | {n} of 4 taps (screen reader) |
| `record.stop` | Stop recording |
| `record.ask` | This part already has notes here. |
| `record.ask.pro` | This channel already has notes here. |
| `record.replace` / `.add` / `.cancel` | Replace / Add / Cancel |
| `record.count` | Count-in · {n} |
| `record.on` | Recording {part} · play the keyboard |
| `record.done` / `.one` | Recorded {n} notes into {part}. / Recorded 1 note into {part}. |
| `record.nothing` | Nothing was played. |
| `record.hint` | Play the keys Z to M and Q to I, or a MIDI keyboard · the keys beside the roll work too |
| `transpose.report.one` | 1 note out of range |
| `song.menu.tempo` | Change tempo here |
| `song.tempo-from` | From here: {bpm} bpm |
| `tempo.scope` | Change the tempo for |
| `tempo.scope.song` | The whole song |
| `tempo.scope.here` | From here on |
| `tempo.flag` | {bpm} bpm (a tempo change on the step row; screen reader: "Tempo changes to {bpm} bpm here") |
| `tempo.remove` | Remove this tempo change |

## AJ. Export forms and Settings (settled 26 November 2026 at the review)

The implementer's stand-ins, kept as written; ids lose `placeholder.`.

| Id | Wording |
|---|---|
| `export.reason.too-big` | it does not fit in memory |
| `export.saved` | Pro: Exported {n} files. · Simple: Your files are saved. |
| `settings.pc` | PC |
| `settings.empty` | Nothing to set here yet. |
| `file.settings` | Settings… |

## AK. What a trimmed player can play (settled 26 November 2026 at the independent check)

The ready check and the .asm headers name the parts a song needs and a player holds. Each part has a short name (used in the .asm header comments, Pro). The sentence on screen groups them, so it never lists more than six words: "This song needs {groups}." / "This player plays {groups}."

| Id | Name in the .asm header | Group on screen |
|---|---|---|
| `export.feature.tone-slides` | tone slides | slides |
| `export.feature.glides` | glides | slides |
| `export.feature.sound-lines` | sound lines | sound shapes |
| `export.feature.ornament-steps` | ornament steps | sound shapes |
| `export.feature.on-off` | sound on and off | sound shapes |
| `export.feature.note-offs` | note offs | sound shapes |
| `export.feature.spacing` | row spacing | timing |
| `export.feature.speed-changes` | speed changes | timing |
| `export.feature.env-slides` | buzz slides | buzz and hiss |
| `export.feature.base-noise` | base hiss | buzz and hiss |
| `export.feature.period-offsets` | pitch offsets | fine tuning |
| `export.feature.two-byte-lines` | two-byte lines | song layout |
| `export.feature.four-byte-lines` | four-byte lines | song layout |
| `export.feature.stored-volume-rows` | stored volume rows | song layout |
| `export.feature.tracks-by-offset` | tracks by offset | song layout |
| `export.feature.header-offsets` | header offsets | song layout |

Group ids: `export.group.slides` "slides", `.sound-shapes` "sound shapes", `.timing` "timing", `.buzz-hiss` "buzz and hiss", `.fine-tuning` "fine tuning", `.layout` "song layout", `.events` "events", `.volume` "volume and fade". The hover card on the sentence lists every part by its header name.

| Id | Wording |
|---|---|
| `export.tap.too-low` | A .tap can't start below {addr}: BASIC and the loader need the memory under it. |
| `export.player-parts` | This player plays: {groups}. |

## AL. Start screen and first lesson (settled 26 November 2026 at the slice 8 review)

The implementer's stand-ins for the lesson steps, tips and Start screen are kept as written; ids lose `placeholder.`. `tempo.tap-here` "Tap here in time" (the box's tap pad) and `tempo.tap` "Tap tempo" (the control's help) are both kept.

| Id | Wording |
|---|---|
| `start.more-styles` | More styles ({n}). Not shown since 11 December 2026: Start shows all ten starters at once (boards desktop-78, tablet-57, phone-55) |
| `start.fewer-styles` | Fewer styles. Not shown since 11 December 2026, as `start.more-styles` |
| `find.none` | Nothing matches |
| `export.tap.address-dropped` | This song is long enough to need the memory banks, so the player goes at {addr}, under them, not at the address you chose. |
| `export.xay.line-starts` | {n} notes start part-way through a longer sound, so their own sounds are not stored. |

## AM. Clash fixes, slice 9 (settled 27 November 2026 at the review)

The implementer's stand-ins, kept; ids lose `placeholder.`.

| Id | Wording |
|---|---|
| `simple.adjusted.one` | {app} adjusted 1 note so it doesn't clash |
| `simple.adjusted-choice.one` | 1 note needs your choice so it can be heard |
| `fixes.buzz` / `fixes.hiss` | buzz / hiss |
| `fixes.earlier` / `fixes.later` | earlier / later |
| `fixes.pro-line` / `.one` | {n} clashes to look at / 1 clash to look at |
| `fixes.apply` | Make this change |
| `fixes.lite-row` | {part} plays a lighter version of {sound} all through: the chip has one buzz. · Use another sound |

## AN. Tablet layouts, slice 10 part 1 (settled 27 November 2026 at the review)

| Id | Wording |
|---|---|
| `touch.bar-of` | bar {n} of {total} |
| `touch.drums-tap` | {kit} · tap a box to add a hit |
| `touch.drums-show` / `touch.drums-hide` | Show drums / Hide drums |
| `fixes.another-sound` | Use another sound |
| `simple.lite-line` / `.one` | {n} sounds play a lighter version · See why / 1 sound plays a lighter version · See why |
| `touch.write-more` | More for this block |
| `touch.drums-more` | More for drums |
| `touch.room-key` | Room map key |
| `work-same-low-byte` | To move the working memory, change this by a multiple of 256, clear of the player and the song: its layout is worked out for this address. | **Retired 1 January 2027** (the old players are gone; the one player's working memory moves freely).
| `touch.hint` / `touch.hint-locked` | Tap to add a note. / Tap to add a note. Every row fits the key. |
| `touch.chord-bar` / `.chord-bar-plain` | {feel} · bar {n} / bar {n} (a middle dot, as on the boards, not a hyphen) |
| `touch.note-value` / `.note-none` | {note} · {length} / Nothing chosen |
| `touch.beats-hint` | Beats · tap to hear, tap again to use |
| `touch.chord-label` | Chord |
| `touch.tip-more` | More for this tip |
| `touch.write-failed` | Write couldn't load. Reload the page to try again. |

## AO. Bank build (settled 27 November 2026; kept without a board by D0k, 29 November 2026)

The .asm details row (Pro) gains **Memory bank · None / 4 / 6** after Address. With 4 or 6 chosen a second field appears, **Part in main memory at · {address}** (default 32768), and the export writes two files: the part for main memory and the block for the bank, named `{song}-main` and `{song}-bank{n}`. The ready check says how much main memory the bank build frees.

| Id | Wording |
|---|---|
| `bank-which` | The player can go in memory bank 4 or 6. |
| `bank-range` | In a memory bank, the player, the song and the working memory go at 49,152 or higher. |
| `bank-stub-range` | The part left in main memory must end below 49,152. Choose a lower address for it. |
| `export.bank` | Memory bank |
| `export.bank.none` | None |
| `export.bank.stub` | Part in main memory at |
| `export.bank.frees` | Frees {bytes} bytes of main memory. |
| `export.bank.hover` | Hover on Memory bank: On a +2A or +3, banks 4 and 6 are slower, so a busy frame may take a little longer there. |
| `asm.bank-stack` | Keep your stack below 49,152 while you call the player. |
| `asm.bank-back` | bank_back: the paging value put back after each call. Start sets it from the 128K's own record; write your own here if your game pages differently. |
| `touch.drums-sub` | Half a bar shown · swipe for more |
| `share.how-open` | How to get it onto your Spectrum |
| `share.tab-sd` / `share.tab-emulator` | SD card / Emulator |
| `share.sd-note` | Works with DivMMC and similar SD add-ons. |
| `share.got-it` | Got it |
| `share.more-formats.short` | More formats (the phone strip's one button) |
| `share.wav.short` | WAV · best (phones, as on the board; other sizes keep the longer words) |
| `bank.part` | The player, the song and the working memory are in memory bank {bank}, from {from} to {to}. |
| `bank.size` | Size: {n} bytes in main memory. |
| `bank.player` | Where the part in the bank starts. |
| `bank.load` | Load this into memory bank {bank} at {address}. The game calls it only through the part in main memory. |
| `export.item.selfState` | the player's state kept in its own code |
| `export.rom-safe` | Retired 1 January 2027: the one complete player writes its own block, so it cannot run from read-only memory; the tick and its words are removed. |
| `thicken.room` | Room to thicken |
| `midi.import.tempo` | Plays at {bpm} bpm, as in the file. |
| `midi.import.tempo-nearest` | Plays at {bpm} bpm, the nearest the Spectrum can play to the file's {file}. |

## AP. Pro menu bar (approved by D0k, 29 November 2026)

The labels for the menu items are in `docs/design/menus.md`, section "Wording (help text AP)". Approved as written.
| `export.stems` / `export.fmt.stems` | Stems / A file per part |
| `export.stems.by` | Split by |
| `export.stems.part` / `.channel` | Per part / Per channel (A, B, C) |
| `export.stems.no-parts` | Stems per part need a song written in parts. Choose Per channel instead. |
| `export.stems.nothing` | No part is heard, so there is no stem to make. |
| `share.stems` / `share.save-stems` | One file per part / Save a file for each part |


### AP.1 Hover help for menu items (30 November 2026)

An item with its own help row elsewhere uses it. These are for the rest.

| Id | Hover help |
|---|---|
| `edit.undo` | Takes back your last change. Press again to go further back. |
| `edit.redo` | Puts back a change you took back. |
| `edit.cut` | Copies what is chosen and clears it. |
| `edit.copy` | Copies what is chosen, ready to paste. |
| `edit.paste` | Puts what you copied at the cursor, over what is there. |
| `edit.paste-merge` | Puts what you copied at the cursor, filling only the empty cells. |
| `edit.select-all` | Chooses everything in the pattern on screen. |
| `edit.clear` | Empties what is chosen. |
| `edit.transpose.up` | Moves the chosen notes up by one note. |
| `edit.transpose.down` | Moves the chosen notes down by one note. |
| `file.settings` | Exports, saving, look and keys. |
| `view.simple` | The beginner's view: four stages and plain words. Same song. |
| `view.pro` | The full editor: tracker, effects and every setting. Same song. |
| `view.display` | How the song is shown: as a tracker grid, a piano roll, written music, or two at once. |
| `view.project` | Shows or hides the list of the song order, sounds and arpeggios on the left. |
| `view.mixer` | Shows or hides the channel strips at the bottom. |
| `view.theme` | The app's colours. |
| `view.note-names` | C-4 is the tracker way of writing a note, C4 the usual music way. |
| `view.radix` | Rows and values in hex (00 to FF) or in ordinary numbers. |
| `play.play` | Plays the song from the start of the pattern on screen. |
| `play.from-here` | Plays from the row the cursor is on. |
| `play.loop` | Plays the pattern on screen again and again. |
| `play.stop` | Stops playing. The cursor stays where it is. |
| `pattern.new` | Adds an empty pattern after this one in the song order. |
| `pattern.copy` | Adds a copy of this pattern after it, to change without touching the first. |
| `pattern.rename` | Gives the pattern a name to find it by. |
| `pattern.insert-row` | Adds an empty row at the cursor and pushes the rows below down. |
| `pattern.delete-row` | Removes the row above the cursor and pulls the rows below up. |
| `pattern.length` | How many rows the pattern has. |
| `pattern.double` | Makes the pattern twice as long: an empty row after every row, so it plays at half the pace. Halve the speed to keep the old pace. |
| `pattern.halve` | Makes the pattern half as long, keeping every other row. Notes on the rows dropped are listed first. |
| `pattern.next` | Goes to the next pattern in the song order. |
| `pattern.prev` | Goes to the previous pattern in the song order. |
| `octave.up` | Notes you type go one octave higher. |
| `octave.down` | Notes you type go one octave lower. |
| `help.lesson` | The short first lesson: a tune in five minutes. |
| `help.tips` | Shows the first-run tips again. |
| `help.keys` | Every key the app uses, on one page. |
| `help.glossary` | What the words in the app mean. |
| `tools.room-map` | Shows which notes the chip has room for, bar by bar, on the Chords part in Simple's Write stage. |
| `tidy.skipped` (report line) | {n} notes stayed where they were: the half-beat they would move to already has a note. |
| `view.display` (label) | Tracker, Piano roll, Notation, Split or Tab |

## AQ. About (approved by D0k, 30 November 2026, with `docs/design/about.md`)

| Id | Wording |
|---|---|
| `about.title` | About {app} |
| `about.version` | Version {version} · {date} |
| `about.tagline` | Music for the ZX Spectrum's sound chip, free and open for everyone. |
| `about.made-by` | Made by {name} (Raww Arse) |
| `about.made-by.name` | D0k |
| `about.yours` | Your music is yours. Files you export hold only your music and {app}'s own player, which you may use for anything, with no credit needed. |
| `about.licence` | {app} is free software under the GNU General Public License, version 3 or later. You may use it, change it and share it. |
| `about.read-licence` | Read the licence |
| `about.source` | Source code |
| `about.built-with` | Built with |
| `about.licence-text` | Licence text |
| `about.thanks` | Thanks |
| `about.version.undated` | Version {version} |
| `about.close` | Close |
| `about.back` | Back |
| `about.licence-of` | {name}: licence text |
| `about.menu` | About {app} |
| `about.gpl-name` | GNU General Public License, version 3 |
| `about.failed` | The About screen couldn't open: {reason} |
| `about.thanks-to` | With thanks, respect and love to Agent-X, LaesQ, oRs, Yerzmyey and Gasman – you guys are the greatest! |

### W.10 Chords in tab (settled 30 November 2026)

The implementer's stand-in wording for `placeholder.tab.chords.*` is kept as written; each id loses its `placeholder.` prefix. Added:

| Id | Wording | Hover help |
|---|---|---|
| `tab.chords.play-as` | Chords play as | How this part's chords sound on the chip: strummed through their notes, or as a power chord of root and fifth. |
| `tab.chords.count` | {n} of {max} chord shapes | Each different chord uses one shape, and a song can hold {max}. The same chord again costs nothing. |
| `tab.chords.as-power` | Play the chords of this part as power chords | Power chords share one shape, so they make room for more chords. |
| `tab.chords.strum-speed` | Strum speed · {n} frames a note | How fast a strum runs through its notes. |
| `tab.header.guitar` | Guitar | |
| `tab.header.guitar-7` | Guitar (7-string) | |
| `tab.header.bass4` | Bass guitar (4-string) | |
| `tab.header.bass5` | Bass guitar (5-string) | |

### W.11 Instrument Studio (settled 30 November 2026)

The implementer's stand-in wording for `placeholder.studio.*`, `placeholder.tidy.skipped.one` and `placeholder.drop-instrument` is kept as written; each id loses its `placeholder.` prefix. Added:

| Id | Wording | Hover help |
|---|---|---|
| `sound.view.simple` | Simple | Six sliders shape the sound for you: loudness, soft start, fade, hiss, wobble and length. |
| `sound.view.draw` | Draw | Draw the sound frame by frame on its lanes: volume, pitch, hiss and mix. |
| `sound.view.advanced` | Advanced | Every line of the sound as a table, with every value. |
| `studio.speed` | Speed | How many frames each step of the lanes covers on screen. It changes the view, not the sound. |

### W.12 Sound stage units (settled 30 November 2026)

The stand-ins of the tablet Sound stage are kept as written; each id loses its `placeholder.` prefix: `studio.group.length` "Length and loop", `studio.unit.frame` "frame", `.frames` "frames", `.loop-to` "→ {to}", `.step.one` "frame / step", `.step.many` "frames / step", `studio.octave` "Octave", `studio.keys.touch-hint` "Tap to play", `studio.lane.volume.sub.touch` "draw with finger or pen". The loop runs from its start to the sound's last frame; the setting shows "{from} → {last}".

### W.13 Instrument envelope (30 November 2026)

| Id | Wording | Hover help |
|---|---|---|
| `studio.env.off` | (no label: the selected shape clicked again) | Click the chosen shape again to turn the buzz off for this instrument. |
| `studio.env.period` | Buzz pitch | How fast the buzz runs when it does not follow the note. Lower is higher. |

### W.14 Buzz shape names (D0k, 30 November 2026)

Shown under each envelope picture, in the Sound stage, Make a sound and anywhere a shape picture appears. Pro also shows the shape number in the hover.

| Shape | Name |
|---|---|
| 0–3, 9 | Fade once |
| 4–7, 15 | Rise once, then silent |
| 8 | Sawtooth down |
| 10 | Triangle |
| 11 | Fade, then loud |
| 12 | Sawtooth up |
| 13 | Rise and hold |
| 14 | Triangle (rising first) |

### W.15 Tab words (30 November 2026)

| Id | Wording | Hover help |
|---|---|---|
| `start.tab.title` | Write in guitar tab | |
| `start.tab.body` | Guitar and bass tab with a drum kit, ready for you to type frets. Tab, notes and tracker are the same song. | |
| `start.tab.go` | Start a tab song | A new song with guitar tab, bass tab and a drum kit, open in Tab. |
| `tab.dur.whole` … `.sixteenth` | (as written: "Whole note (Shift+1)" and the rest) | The length of the next note you type, and how far the cursor moves. |
| `tab.sound` | Sound | The guitar or bass sound this part plays. |
| `tab.text.columns` | How many columns make one beat? | Text tab has no note lengths: tell {app} how many dash columns make one beat. The guess comes from the bar lines. |
| `tab.text.copy` | Copy as text tab | Puts this staff on the clipboard as plain text tab, to paste into a forum or a message. |
| `tab.chords.strum-full` | There's no room for the chord shapes this strum speed needs, so the speed is unchanged. | |
| `tab.chords.strum-speed.one` | Strum speed · 1 frame a note | |
| `tab.sound.changed` | This part now plays {sound}. Undo to keep the one it had. | |
| `tab.text.blocks-added` | {n} blocks were added to fit the tab. | |
| `tab.text.blocks-added.one` | 1 block was added to fit the tab. | |

### W.16 Draw a wave (SND-025, settled 30 November 2026)

The implementer's stand-in words are kept unless changed here. Ids drop the `placeholder.` prefix.

| Id | Wording | Hover help |
|---|---|---|
| `sounds.make.draw` | Draw a wave | Draw the shape of a sound and hear the chip's closest copy of it. |
| `make.draw.sub` | Draw one cycle; the chip finds its closest way to play it | |
| `draw.title` | Draw a wave | |
| `draw.starts` | Start from | |
| `draw.start.square` | Square | Start from a square wave: the chip's plain tone. |
| `draw.start.sawtooth` | Sawtooth | Start from a sawtooth, drawn the way the chip's buzz plays it: a curved, stepped ramp. |
| `draw.start.triangle` | Triangle | Start from a triangle, drawn the way the chip's buzz plays it: curved and stepped. |
| `draw.tools` | Draw with | |
| `draw.tool.freehand` | Freehand | Drag to draw the wave as you go. |
| `draw.tool.line` | Line | Drag from one point to another to draw a straight line. |
| `draw.tool.blocks` | Blocks | Fill in blocks on a grid of the chip's 16 volume levels. Click a column to set its height. |
| `draw.across` | Blocks across | How many blocks make one cycle. More blocks, finer detail. |
| `draw.box` | One cycle of the wave. Draw in it. | Draw, then let go: the wave settles into the nearest shape the chip can play, and that is what you hear. The faint line is what you drew. |
| `draw.note` | Note | The note both sounds play at. Low notes copy the buzz most closely. |
| `draw.hear.chip` | Play | Plays the wave on a loop, as the 128K plays it. |
| `draw.stop` | Stop | |
| `draw.undo` | Undo | Takes back your last stroke. |
| `draw.close` | How close: {n}% | How near the chip got to what you drew. |
| `draw.uses` | {way} · {cost} | The way the chip plays it, and what that takes from the rest of the song. |
| `draw.other` | {way} · {n}% | Another way the chip could play it. Click to hear it and use it instead. |
| `draw.cost.none` | nothing special | |
| `draw.cost.buzz` | uses the one buzz | |
| `draw.cost.hiss` | uses the hiss all three channels share | |
| `draw.way.tone` | Square tone | |
| `draw.way.buzz` | {shape} buzz, following the note | |
| `draw.way.buzz-tone` | {shape} buzz and the tone together | |
| `draw.way.tone+hiss` | Square tone with hiss | |
| `draw.way.octave` | Tone with {shape} buzz an octave below | |
| `draw.way.fifth` | Tone with {shape} buzz a fifth below | |
| `draw.stand-in` | Another part uses the buzz, so this part plays its plain-tone stand-in where they meet. | |
| `draw.out-of-tune` | At this note the buzz is {cents} cents out of tune; lower notes are closer. | |
| `draw.flat` | Draw a wave with some height to hear it. | |
| `draw.use` | Use it for this instrument | Makes this instrument play the chip's way shown. |
| `draw.used` | This instrument now plays the {way}. Undo to keep what it had. | |
| `draw.used.near` | An instrument can't hold the buzz below the note, so this instrument now plays the {way}, the closest way it can hold. Undo to keep what it had. | |
| `draw.keep` | Keep in My sounds | Saves the chip's copy to My sounds, ready to use in any part. |
| `tab.text.none-file` | No guitar or bass tab was found in this file. | |

### W.17 Bringing in text tab (settled 30 November 2026)

The implementer's stand-ins are kept unless changed here. Ids drop the `placeholder.` prefix. Each `{n}` line has a `.one` form for 1.

| Id | Wording | Hover help |
|---|---|---|
| `tab.text.title` | Bring in text tab | |
| `tab.text.bring` | Bring it in | Puts the tab into the song at the cursor. One undo takes it out again. |
| `tab.text.report` | Text tab brought in | |
| `tab.text.read` | Brought in {n} notes for {strings} strings, tuned {tuning}. | |
| `tab.text.read.one` | Brought in 1 note for {strings} strings, tuned {tuning}. | |
| `tab.text.guess` | Guessed from the bar lines: {n}. | |
| `tab.text.none` | No tab was found in what was pasted. | |
| `tab.text.none-file` | No guitar or bass tab was found in this file. | |
| `tab.text.edit` | Turn on Edit to bring in tab. | |
| `tab.text.left` | {n} notes didn't fit, even after adding blocks, and were left out. | |
| `tab.text.left.one` | 1 note didn't fit, even after adding blocks, and was left out. | |
| `tab.text.chords-left` | {n} chords had no room for their shape and play as their lowest note. | |
| `tab.text.chords-left.one` | 1 chord had no room for its shape and plays as its lowest note. | |
| `tab.text.techniques` | {n} technique letters (h, p, b and the like) were played as ordinary notes. | |
| `tab.text.techniques.one` | 1 technique letter (h, p, b or the like) was played as an ordinary note. | |
| `tab.text.skipped` | Line {line} couldn't be read: {text} | |
| `tab.text.copied` | The tab is on the clipboard as text. | |
| `studio.env.chosen` | {name} | The name of the chosen buzz shape. Each picture's name shows when you point at it. |

### W.18 STC import report (settled 30 November 2026)

Ids drop the `placeholder.` prefix. Each `{n}` line has a `.one` form, shown here after the `{n}` form.

| Id | Wording |
|---|---|
| `import.formats` | PT3, STC, MIDI, MusicXML, guitar tab (.txt) or a {app} project |
| `import.stc.approx` | This song may sound slightly different from the original. |
| `import.stc.misaligned` | {n} parts of a block were longer or shorter than the block, so they were cut or filled to fit. |
| `import.stc.misaligned.one` | 1 part of a block was longer or shorter than the block, so it was cut or filled to fit. |
| `import.stc.note-range` | {n} notes were too high or too low, so they play at the nearest note there is. |
| `import.stc.note-range.one` | 1 note was too high or too low, so it plays at the nearest note there is. |
| `import.stc.pattern-long` | {n} blocks were longer than {max} rows; the rest was left out. |
| `import.stc.pattern-long.one` | 1 block was longer than {max} rows; the rest was left out. |
| `import.stc.ornaments-many` | The song needed {n} note patterns (arpeggios), one for each pairing the original used. |
| `import.stc.speed-zero` | The file gave a speed of 0, so 1 is used. |
| `import.stc.loop-differs` | When the song loops, it may sound slightly different from the original. |
| `import.stc.no-sample` | {n} notes played before the song chose a sound, so they use sound 1. |
| `import.stc.no-sample.one` | 1 note played before the song chose a sound, so it uses sound 1. |
| `import.stc.sample-zero` | The song chose sound 0, which STC doesn't have, so sound 1 is used. |

Note: the stand-in picker hint was given a new id; use the settled `import.formats` id with the wording above and drop the new one.

### W.19 Compact transport box (settled 1 December 2026)

| Id | Wording | Hover help |
|---|---|---|
| `transport.compact` | Speed {speed}, Octave {octave}, Step {step} | Speed, octave and step, folded together to fit. Click to change any of them. |
| `transport.compact.title` | Speed, Octave and Step | |
| `buzz.out-of-tune-lite` | Notes this high play without the buzz, to stay in tune. | The buzz can only be tuned in whole steps, so high buzz notes would sound out of tune; those notes use the sound's plain version. |

### W.20 Room map and Arrange lanes (settled 1 December 2026)

The implementer's stand-ins for the room map and lanes are kept as written, without the `placeholder.` prefix, except:

| Id | Wording |
|---|---|
| `lane.cell-block` | Written in the grid: the planner leaves it as it is. |
| `lane.order-note` | The Tune, the Bass and the Drums are placed first; the Chords fit around them and give way. This order is fixed for now. |
| `lane.kept-off-note` | These were turned down when listened to. Switch one on only to try it. |
| `lane.way.acid-help` | Kept off: turned down when listened to. |
| `map.not-heard-why` | This hit isn't heard: the hit before it is still using the hiss. |

### W.21 Copy a whole song: drums (settled 1 December 2026)

| Id | Wording | Hover help |
|---|---|---|
| `copysong.drums-pitched` | No drums were added: most hits had a clear pitch, so they became notes. | |
| `copysong.drums-pitched.one` | No drums were added: the hit had a clear pitch, so it became a note. | |
| `copysong.drums-notes` | {n} hits had a clear pitch, so they became notes. | |
| `copysong.drums-notes.one` | 1 hit had a clear pitch, so it became a note. | |
| `copysong.drums-add` | Add drums anyway | Brings back the drum hits that were kept as notes. |

### W.22 Arrange: order, ways per part, mute and solo (settled 1 December 2026)

The stand-ins of the Arrange order and ways work are kept as written (without the `placeholder.` prefix), with these hover rows and changes:

| Id | Wording | Hover help |
|---|---|---|
| `lane.order-note.pro` | The first three parts each keep a voice; the fourth fits around them and gives way. Drag to change the order. | |
| `lane.mute` | M | Mute this part while you listen. Exports always play every part. |
| `lane.solo` | S | Hear only this part (and any others on solo). Exports always play every part. |
| `lane.give-room` | Give its room to others | While a part is muted, let the other parts use its room. Off: everything else sounds exactly as it will export. |
| `lane.name` | {part} | Choose this part: its ways to make room show on the right, and Write edits it. |
| `lane.ways-none` | No way to make room works on the {part}. | |

### W.23 Copy a whole song: the dialog and report (settled 1 December 2026)

The Copy a whole song stand-ins (`copysong.dialog.*` and `start.copysong.*`) are kept as written, without the `placeholder.` prefix and in both views, with these hover rows, changes and additions:

| Id | Wording | Hover help |
|---|---|---|
| `start.copysong.go` | Choose a recording... | Pick a recording on this computer. Nothing is uploaded. |
| `copysong.dialog.strip` | (no wording) | The whole recording is chosen at first. Drag the handles to copy only part of it. |
| `copysong.dialog.play` | Play | Hear the part you have chosen. |
| `copysong.dialog.part` | {part} | Turn a part off to leave it empty in the song. |
| `copysong.dialog.made-for` | Made for | The machine the song is made to play on. You can change it later. |
| `copysong.dialog.make` | Make the song | Listens to the part you chose and writes it as a new song. The song you were on stays under Carry on. |
| `copysong.dialog.cancel` | Cancel | Close without making a song. |
| `copysong.dialog.stop` | Stop | Stop copying. Your song is as it was. |
| `copysong.dialog.report` | (no wording) | What {app} heard, and what it changed so the song fits the chip. |
| `copysong.dialog.listen-both` | Listen to both | Plays up to 20 seconds of the recording, then the same part of the song, to hear how close they are. |
| `copysong.dialog.undo` | Undo | Go back to the song you had before. The copied song is dropped. |
| `copysong.dialog.ok` | OK | Keep the copied song. Save it to keep it for next time. |
| `copysong.dialog.figures.key` | Key heard: {key} | |
| `copysong.dialog.figures.close` | How close: {percent}% | How alike the recording and the song sound, from 0 to 100. |
| `import.formats` | PT3, STC, MIDI, MusicXML, guitar tab (.txt), a recording or a {app} project | |
| `copysong.dialog.stage.close` | Checking how close it sounds... | |

Pro's figures read, in order: tempo, key heard, notes found, How close, recording and time taken. A line the engine cannot fill is left out.

## AR. Print and PDF (1 December 2026, docs/15 section 6.1)

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `file.print` | Print score... (Ctrl+P) | Prints the song as written music, or saves it as a PDF from the print window. | | notation, staff |
| `file.print.off` | (reason when switched off) | Nothing to print yet: add some notes first. | | |
| `print.status.preparing` | (status line) | Getting the score ready to print... | | |
| `print.header.untitled` | (first page header) | Untitled song | | |
| `print.header.by` | (first page header) | by {author} | | |

`notation.print` keeps its words; its switched-off reason is `file.print.off`.

## AS. MOD import (1 December 2026)

Report sentences (Pro / Simple). Effects are named as the MOD's own trackers name them, with their code, in Pro only.

| Id | Pro | Simple |
|---|---|---|
| `import.mod.parts` | Tune: channel {tune}. Chords: {chords}. Bass: {bass}. Drums: {drums}. | {app} put the music into four parts: Tune, Chords, Bass and Drums. |
| `import.mod.samples` | {n} samples became chip sounds and {drums} became kit drums. | The file's sounds were matched to chip sounds and drums. |
| `import.mod.mod-mapped` | {effect}: {n} followed. | (not shown) |
| `import.mod.mod-dropped` | {effect}: {n} left out. | (not shown) |
| `import.mod.effect.arpeggio` | Arpeggio (0) | |
| `import.mod.effect.vibrato` | Vibrato (4) | |
| `import.mod.effect.slideTo` | Slide to note (3) | |
| `import.mod.effect.fade` | Volume slide down (A) | |
| `import.mod.effect.volume` | Volume (C) | |
| `import.mod.effect.cut` | Note cut (EC) | |
| `import.mod.effect.slide` | Slide up or down (1, 2) | |
| `import.mod.effect.tremolo` | Tremolo (7) | |
| `import.mod.effect.panning` | Panning (8) | |
| `import.mod.effect.offset` | Sample offset (9) | |
| `import.mod.effect.volume-slide` | Volume slide up (A) | |
| `import.mod.effect.volume-change` | Volume change during a note (C) | |
| `import.mod.effect.pattern-loop` | Pattern loop (E6) | |
| `import.mod.effect.pattern-delay` | Pattern delay (EE) | |
| `import.mod.effect.note-delay` | Note delay (ED) | |
| `import.mod.effect.retrigger` | Retrigger (E9) | |
| `import.mod.effect.arpeggio-alone` | Arpeggio with no note | |
| `import.mod.effect.other` | Other E effects | |
| `import.mod.refuse.too-short` | The file is too short to be a MOD module. | This file isn't a MOD file. |
| `import.mod.refuse.no-notes` | The MOD module has no notes. | This MOD file has no notes in it. |
| `import.progress` | Reading the file... {percent}% | Reading the file... {percent}% |
| `import.stop` | Stop | Stop |
| `import.stopped` | Stopped. Nothing was changed. | Stopped. Nothing was changed. |

`import.formats` (the picker hint, W.23) becomes: PT3, STC, MIDI, MOD, MusicXML, guitar tab (.txt) or a {app} project

## AT. MIDI import refusals (2 December 2026)

| Id | Pro | Simple |
|---|---|---|
| `midi.refuse.not-midi` | The file is not a MIDI file. | This file isn't a MIDI file. |
| `midi.refuse.type2` | This MIDI file holds separate songs in its tracks (type 2), which {app} doesn't read. | This kind of MIDI file holds several songs, which {app} can't open. |
| `midi.refuse.smpte` | This MIDI file counts time in frames a second, not in beats, which {app} doesn't read yet. | This MIDI file keeps time in a way {app} can't read yet. |
| `midi.refuse.no-tracks` | The MIDI file has no tracks. | This MIDI file is empty. |
| `midi.refuse.no-notes` | The MIDI file has no notes. | This MIDI file has no notes in it. |

## AU. Copy a whole song: repeats (2 December 2026)

| Id | Pro | Simple |
|---|---|---|
| `copysong.repeats` | {patterns} patterns; {repeats} blocks repeat an earlier one. | {repeats} parts of the song repeat an earlier part, so they are stored once. |
| `copysong.repeats-near` | {n} near repeats were made the same (a note or two changed in each). | {n} parts that were almost the same were made the same. |
| `copysong.repeats-near.one` | 1 near repeat was made the same (a note or two changed). | 1 part that was almost the same was made the same. |
| `copysong.repeats-keep` | Keep every repeat as heard | Keep every repeat as heard |
| `copysong.dialog.repeats-kept` | Every repeat is back as it was heard. | Every repeat is back as it was heard. |
| `copysong.repeats-keep.help` | Puts back each near repeat exactly as it was heard. Exact repeats stay shared. One step to undo. | Puts back the parts exactly as they were heard. You can undo this. |

## AV. True tempo (2 December 2026)

Every song plays at its exact tempo (EDT-020). Where a tempo is not a whole number of frames a row, rows take two neighbouring speeds in turn ({speeds}, for example "6, 6, 6, 7").

| Id | Pro | Simple |
|---|---|---|
| `export.tempo-cost` | The exact tempo takes {n} bytes. | Keeping the tempo exact takes {n} bytes. | **Retired 1 January 2027** (the one complete player's tempo takes no bytes of its own, so this note never shows).
| `copysong.tempo` | Tempo {bpm} bpm: {speeds} frames a step, in turn. Where one speed is enough: Tempo {bpm} bpm: {speed} frames a step. | (not shown) |

Not said anywhere: `copysong.tempo-nearest`, `midi.import.tempo-nearest`, `musicxml.import.tempo-nearest`. `tempo.result` keeps its id with the shorter wording above;


## AW. Imports: notes struck together kept in the Chords (2 December 2026)

Used by MIDI, MOD and MusicXML import (MusicXML under `musicxml.import.*` with the same words).

| Id | Pro | Simple |
|---|---|---|
| `midi.import.together-kept` | {n} notes played with another in the Tune or the Bass are kept in the Chords. | {n} notes played at the same time in the tune or the bass are kept in the chords. |
| `midi.import.together-kept.one` | 1 note played with another in the Tune or the Bass is kept in the Chords. | 1 note played at the same time in the tune or the bass is kept in the chords. |
| `midi.import.together` (changed) | {n} notes played with another in the Tune or the Bass are left out, because the Chords had no room for them. | {n} notes played at the same time in the tune or the bass are left out: there was no room for them. |
| `midi.import.together.one` (changed) | 1 note played with another in the Tune or the Bass is left out, because the Chords had no room for it. | 1 note played at the same time in the tune or the bass is left out: there was no room for it. |

## AX. My sounds: keep, import, export (2 December 2026, `docs/design/my-sounds.md`)

| Id | Pro | Simple |
|---|---|---|
| `mysounds.title` | My sounds | My sounds |
| `mysounds.store.ask` | Keep your sounds in this browser, so they are here next time? | Keep your sounds in this browser, so they are here next time? |
| `mysounds.store.yes` | Keep them here | Keep them here |
| `mysounds.store.no` | Only for now | Only for now |
| `mysounds.store.warn` | A browser can clear what it keeps. Save a copy of your sounds now and then. | A browser can sometimes forget things. Save a copy of your sounds now and then. |
| `mysounds.favourites` | Favourites | Favourites |
| `mysounds.favourite` | Favourite | Favourite |
| `mysounds.use` | Use for the {part} | Use for the {part} |
| `mysounds.rename` | Rename | Rename |
| `mysounds.remove` | Remove | Remove |
| `mysounds.remove.ask` | Remove "{name}" from My sounds? | Remove "{name}" from your sounds? |
| `mysounds.removed` | Removed "{name}". | Removed "{name}". |
| `mysounds.from.made` | Made | |
| `mysounds.from.copied` | Copied | |
| `mysounds.from.imported` | Imported from {file} | |
| `mysounds.search` | Find a sound | Find a sound |
| `mysounds.empty` | No sounds kept yet. Keep any sound you like, or import sounds from songs. | No sounds kept yet. Tap the heart on a sound you like, or bring in sounds from a song. |
| `mysounds.import` | Import sounds… | Bring in sounds… |
| `mysounds.import.title` | Sounds found | Sounds found |
| `mysounds.import.from` | From {file} | From {file} |
| `mysounds.import.used` | Played {n} times | |
| `mysounds.import.all` | Tick all | |
| `mysounds.import.none` | Tick none | |
| `mysounds.import.skip-same` | Leave out sounds I already have | |
| `mysounds.import.keep` | Keep the ticked sounds | Keep the ticked sounds |
| `mysounds.import.kept` | Kept {n} sounds. | Kept {n} sounds. |
| `mysounds.import.kept.one` | Kept 1 sound. | Kept 1 sound. |
| `mysounds.import.same` | {n} sounds you already have were left out. | {n} sounds you already have were left out. |
| `mysounds.import.none-found` | No sounds were found in {file}. | No sounds were found in {file}. |
| `mysounds.save.one` | Save this sound… | Save this sound… |
| `mysounds.save.chosen` | Save the chosen sounds… | |
| `mysounds.save.all` | Save a copy of all my sounds… | Save a copy of all my sounds… |
| `mysounds.save.vortex` | Save as Vortex Tracker text… | |
| `mysounds.choose` | Choose | |
| `mysounds.chosen` | {n} chosen | |

Hover help (section 17 rules):

| Id | Card |
|---|---|
| `mysounds.favourite` | Puts this sound at the top of My sounds. Works on built-in sounds too. |
| `mysounds.import` | Opens songs (PT3, STC, MOD or a {app} project) or sound files, and lists every sound in them to keep. |
| `mysounds.save.all` | Saves every sound in My sounds as one file. Keep it somewhere safe: it is your backup. |
| `mysounds.save.vortex` | Saves the sound as a sample and an ornament in Vortex Tracker's text form. |

AX continued: categories (D0k, 2 December 2026).

| Id | Pro | Simple |
|---|---|---|
| `mysounds.category` | Category | Kind of sound |
| `mysounds.category.change` | Change category | Move to… |
| `mysounds.cat.lead` | Lead | Tunes |
| `mysounds.cat.bass` | Bass | Basses |
| `mysounds.cat.pad` | Pad | Pads |
| `mysounds.cat.chord` | Chord | Chords |
| `mysounds.cat.pluck` | Pluck | Plucks |
| `mysounds.cat.kick` | Kick | Kick drums |
| `mysounds.cat.snare` | Snare | Snares |
| `mysounds.cat.hat` | Hat | Hi-hats and cymbals |
| `mysounds.cat.tom` | Tom | Toms |
| `mysounds.cat.effect` | Effect | Effects |
| `mysounds.cat.kit` | Kit | Drum kits |
| `mysounds.cat.other` | Other | Not sorted yet |

AX continued: hear and play (D0k, 2 December 2026).

| Id | Pro | Simple |
|---|---|---|
| `mysounds.example` | Hear an example | Hear it in a tune |
| `mysounds.example.stop` | Stop | Stop |
| `mysounds.play` | Play it | Play it yourself |
| `mysounds.play.hint` | Play with the keys, a MIDI keyboard or the keys on screen. Nothing is written into the song. | Play with the keys or the keys on screen. Nothing goes into your song. |
| `mysounds.example.use` | Put this example in the {part} | |


AX continued: points from the board drafts (2 December 2026).

| Id | Pro | Simple |
|---|---|---|
| `mysounds.unnamed` | Sample {s} + ornament {o} | Sound {n} |
| `mysounds.example.playing` | Playing an example of {name} | Playing {name} in a tune |
| `mysounds.status` | Click a sound to hear an example · double-click to use it for the selected part | Tap a sound to hear it in a tune · tap Use to put it in your song |
| `mysounds.range.drum` | One key | |
| `recording.not-song` | {file} is a sound recording, not a song, so it can't be opened as one. To take a sound from it, use Copy a sound on the Sound stage. | {file} is a sound recording, not a song. You can copy a sound from it on the Sounds stage. |

AX continued: the build's stand-ins worded (2 December 2026, night). Each `placeholder.mysounds.*` id becomes the id without `placeholder.`; where AX already has an id for the same thing, use AX's and drop the stand-in.

| Id | Pro | Simple |
|---|---|---|
| `mysounds.found-name` | use `mysounds.unnamed` | use `mysounds.unnamed` |
| `mysounds.part-name` | {part} sound | {part} sound |
| `mysounds.count` / `.one` | {n} sounds / 1 sound | {n} sounds / 1 sound |
| `mysounds.saved` | Saved {file}. | Saved {file}. |
| `mysounds.not-read` | {file} could not be read as songs or sounds. | {file} could not be opened. |
| `mysounds.keep-song` | Keep in My sounds | Keep in My sounds |
| `mysounds.kept` | Kept "{sound}" in My sounds. | Kept "{sound}" in your sounds. |
| `mysounds.close`, `.name`, `.undo`, `.cancel`, `.range`, `.from` | Close, Name, Undo, Cancel, Range, From | the same |
| `mysounds.built-in` | Built-in · {family} | |
| `mysounds.one-key` | use `mysounds.range.drum` | |
| `mysounds.status` | use `mysounds.status` (AX points) | |

Hover cards:

| Id | Card |
|---|---|
| `mysounds.rename` | Gives this sound a new name. Only the name changes. |
| `mysounds.remove` | Takes this sound out of My sounds. Songs that use it keep their own copy. |
| `mysounds.save.one` | Saves this sound as a file you can keep or share. |
| `mysounds.category.change` | Moves this sound to another kind. Yours stays as you set it. |
| `mysounds.example` | Plays a short tune written for this kind of sound, so you hear it doing its job. |
| `mysounds.play` | Opens a small keyboard with this sound on it. Nothing goes into your song. |

## AY. Sound stopped by the browser (UIX-004, 3 December 2026)

Shown in the header's message place when the browser suspends sound after start (a tab left in the background, a phone locked). The button resumes sound; the line goes when sound runs again.

| Id | Pro | Simple |
|---|---|---|
| `audio.stopped` | Sound stopped by the browser. | The sound stopped. |
| `audio.resume` | Resume | Turn sound back on |
| `audio.resume.help` | The browser paused sound while this page was in the background. Click to carry on. | Your browser turned the sound off for a moment. Tap to turn it back on. |

AY continued, hover card:

| Id | Card |
|---|---|
| `audio.resume` | Turns the sound back on after the browser paused it. Nothing in your song changes. |

## AZ. Guessed chord names in notation (D0k, 3 December 2026)

For songs with no chord track, notation shows chord names guessed from each bar's notes, in the muted text colour and italic, so they are never mistaken for written chords. A chord track's names always win.

| Id | Pro | Simple |
|---|---|---|
| `notation.chord-guess` (setting) | Guess chord names | Show chord names |
| `notation.chord-guess.help` | For songs without a chord track: names worked out from the notes in each bar, shown in grey. | Shows the chords your notes make, in grey. Add chords yourself to set them. |
| `notation.chord-guessed` (hover card on a guessed name) | A guess from the notes in this bar. Set your own on the chord track. | A guess from your notes. You can set your own chords. |

## BA. Buzz period as a note; chip speed retune (3 December 2026)

Final words for the stand-ins the buzz-as-a-note and Made for jobs used. Pro only: both appear only in Pro view (the Pro grid and the Made for dialog). Replace each `placeholder.` id with the id given here.

| Stand-in | Id | Pro |
|---|---|---|
| `placeholder.settings.env-period` | `settings.env-period` | Show buzz periods as · Notes / Numbers |
| `placeholder.settings.env-period-help` | `settings.env-period.help` | In the Pro grid, a buzz period that matches a note shows as that note. Numbers shows every period as a number. |
| `placeholder.grid.env-note` | `grid.env-note` | The buzz is {cents} cents off this note. |
| `placeholder.grid.follow` | `grid.follow` | Follows the note: changing the note moves the buzz with it (=). |
| `placeholder.madefor.retune` | `madefor.retune` | Keep the notes in tune |
| `placeholder.madefor.report` | `madefor.report` | Chip speed changed from {from} to {to}. {moved} values retuned; {held} held at the end of their range. |

`madefor.report`: `{from}` and `{to}` are written as the Chip button writes them (for example 1.7734 MHz), not in Hz. Where `{held}` is 0, drop the part after the semicolon.

## BB. Sound starts: Start from in Simple and Pro (3 December 2026)

Final words for the stand-ins of the sound-starts job. Replace each `placeholder.` id with the id given here. Simple's seven starts use their own `make.start.*` ids so the Sounds stage needs only its own string file; their names match the Pro chips. The help is the hover card of each start button (no visible line).

| Stand-in | Id | Simple | Help (hover card) |
|---|---|---|---|
| `placeholder.make.start` | `make.start` | Start from | Pick a sound to begin with. You hear it straight away, and nothing reaches your song until you press Use it. |
| `placeholder.make.start.plain` | `make.start.plain` | Plain tone | A steady, clean note. A blank page to shape any way you like. |
| `placeholder.make.start.buzz-bass` | `make.start.buzz-bass` | Buzz bass | The growly Spectrum bass made with the hardware envelope. |
| `placeholder.make.start.kick` | `make.start.kick` | Kick | A low thud: a fast drop in pitch with a burst of noise. |
| `placeholder.make.start.snare` | `make.start.snare` | Snare | A sharp crack made from noise and a short tone. |
| `placeholder.make.start.hat` | `make.start.hat` | Hat | A short, bright tick of noise, like a closed hi-hat. |
| `placeholder.make.start.tom` | `make.start.tom` | Tom | A round drum hit: a tone that falls in pitch, with a little noise. |
| `placeholder.make.start.clap` | `make.start.clap` | Clap | A few fast bursts of noise, like a hand clap. |

BB continued, Pro Start from chips (section F rows; same table form as F):

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `sound.preset.hat` | Hat | A short, bright tick of noise, like a closed hi-hat. | | hat, noise |
| `sound.preset.tom` | Tom | A round drum hit: a tone that falls in pitch, with a little noise. | | tom, tone, noise |
| `sound.preset.clap` | Clap | A few fast bursts of noise, like a hand clap. | | clap, noise |

The Pro chip stand-ins `placeholder.sound.preset.hat|tom|clap` become `sound.preset.hat|tom|clap`.

## BC. The lesson's step 7: Play on a Spectrum (D0k, 3 December 2026)

The lesson had seven steps when this was written (BGN-015, `simple-mode.md` section 6). Since 8 December 2026 every Simple lesson, the first included, has eight: the lesson's own skill is step 7 and Play on a Spectrum is step 8 (`lessons.md` section 3). The Spectrum step waits until Play on a Spectrum is pressed in Share; the done card follows. Its words are `lesson.spectrum.*` (section BS), the same as `lesson.step7.*` below, and the card is `lesson.card`.

| Id | Simple |
|---|---|
| `lesson.step7.title` | Play it on a Spectrum |
| `lesson.step7.body` | Go to Share and press Play on a Spectrum. You get a file that loads and plays by itself on a 128K or in an emulator. |
| `lesson.step7.share` | Go to Share |
| `lesson.step7.status` | Lesson: press Play on a Spectrum in Share |
| `lesson.done.title` | You made your first tune |
| `lesson.done.body` | Your tune is saved as a Spectrum file. Load it on a 128K or in an emulator and it plays by itself. |
| `lesson.done.close` | Close |
| `lesson.done.status` | Lesson finished |

`lesson.done.share` is not used.

## BD. Fill for me updates at once (D0k, 3 December 2026)

While Fill for me has written a bar's Bass and Chords, any change that bears on them rewrites them at once, with no question: a chord picked for the bar, a chord set used, and the Bass line and Chord part choices (including High and low pulse). Notes the user changed by hand are kept. One undo step per change. `chord.update`, `chord.update-yes` and `chord.update-no` are not used; the status line after each rewrite is `chord.updated` (section Z), and `fill.done` / `fill.left-out` after a style change.

## BE. Pro Convert stage (UIX-022, 3 December 2026)

Pro only. Every `placeholder.convert.*` stand-in in `src/ui/strings-convert-en.js` (as built on 3 December 2026, desktop-47 to 49 and tablet-28 to 30) is kept as written and becomes the same id without the `placeholder.` prefix, with these changes:

| Id | Pro |
|---|---|
| `convert.samples.use.note` | The whole {part} part plays this sound from now on. One undo step. |
| `convert.samples.use.note.drum` (new) | Every hit of this sample plays this drum from now on. One undo step. |
| `convert.chip.switch.note` | One undo step. Exports still follow the machine you pick in Export. |
| `convert.report.kept` | The report is saved with the song until another file is imported. Open the file again to start from the original. |

Hover cards:

| Id | Card |
|---|---|
| `convert.tab.report` | What the import kept, changed and left out of the file you brought in. |
| `convert.tab.chip` | Hear the song on the AY or the YM chip, and at the 128K's or the Pentagon's clock, before you switch. |
| `convert.tab.samples` | Each Amiga sample in the file beside the chip sound it became. Swap any of them for a library sound or one of yours. |
| `convert.chip.retune` | On: the notes are moved so the song keeps its pitch on the new clock. Off: everything plays higher or lower by the same amount. |
| `convert.samples.closest` | Library sounds of the same kind as this sample: pitched sounds for a pitched sample, kit drums for a drum hit. |

## BF. Sound lanes and moves (SND-027, EDT-021, 3 December 2026)

Pro only. The stand-in ids proposed in the two board reports for the Lanes view and the Moves list (`lanes.*`, `moves.*`, `sound.view.*`) are kept as written and become the final ids without any `placeholder.` prefix, with these changes:

| Id | Pro |
|---|---|
| `lanes.steps` | {n} steps · loop {step} (steps counted from 0) |
| `lanes.keepsChanging` | Keeps changing: Keep adds {n} each loop on {lane} |
| `lanes.repeats.never` (new) | never |
| `sound.view.table.off` | Table cannot hold this sound: it writes buzz shapes or restarts, or repeats after more than 64 frames. |
| `pattern.effect.7` (new) | 7 · Vibrato: x frames per step, yz depth; 7.00 stops |
| `pattern.effect.8` (new) | 8 · Buzz vibrato: x frames per step, yz depth; 8.00 stops |
| `pattern.effect.C` (new) | C · Note move: x frames per step, yz the move; C.00 stops |
| `pattern.effect.D` (new) | D · Buzz move: x frames per step, yz the move; D.00 stops |

Hover cards:

| Id | Card |
|---|---|
| `sound.view.lanes` | Build the sound from six lanes, each with its own length and loop. Short lanes of different lengths make a long, changing sound. |
| `moves.list` | Curves to bend a note or the buzz over time. Use one with the C or D effect in the grid. |
| `lanes.text` | Type the steps with spaces between them. Put / before the step the lane loops back to; leave it out and the lane holds its last step. |

## BG. Final words for the stand-in ids (5 December 2026)

Approved by the design side on 5 December 2026 from a list of every `placeholder.*` id in the string tables (479 ids [M]). Each id below loses its `placeholder.` prefix and takes these words. Where a row gives Simple and Pro words, the table's Simple and Pro forms take them. Notes:
- `arp.name`, `arp.new` and `make.library` are used nowhere in the code: remove them.
- `grid.column.header` shows only the column's own name: no words.
- `export.stems` and `export.stems.by`: Pro keeps "Stems"; Simple's file is "One file per part" (as `share.stems`).
- `check.summary`: needs a singular form for a count of 1 ("1 idea").
- The four `start-choice.*.points` rows below show only their first line. Each is three lines joined by a bar, unchanged from the app: `daw` "Time runs left to right", "Tracks, blocks you drag, a piano roll", "Bars and beats, tempo in bpm"; `new` "Click to add notes, every click makes a sound", "Plain words, no numbers to learn", "An 8-step first tune"; `new.points.touch` as `new` with "Tap to add notes, every tap makes a sound" first; `trackers` "Time runs top to bottom", "Channels A B C, rows in hex", "Patterns, order list, speed".

### First start and start-up

| Id | Words |
|---|---|
| `song` | "Untitled song" |
| `start-choice.body` | "Pick the one that sounds like you. It only sets how the screen is laid out to begin with. Nothing is taken away, and you can change it any time in Settings." |
| `start-choice.daw` | "I use a DAW" |
| `start-choice.daw.points` | "Time runs left to right\ |
| `start-choice.daw.sub` | "Timeline layout" |
| `start-choice.new` | "I'm new to music tools" |
| `start-choice.new.points` | "Click to add notes, every click makes a sound\ |
| `start-choice.new.points.touch` | "Tap to add notes, every tap makes a sound\ |
| `start-choice.new.sub` | "Simple view" |
| `start-choice.skip` | "Skip" |
| `start-choice.skip.note` | "Skip opens Simple view." |
| `start-choice.start` | "Start" |
| `start-choice.title` | "How do you like to work?" |
| `start-choice.trackers` | "I use trackers" |
| `start-choice.trackers.points` | "Time runs top to bottom\ |
| `start-choice.trackers.sub` | "Classic layout" |

Front page (UIX-046, 1 January 2027; board desktop-221):
| `front.title` | "Welcome to {app}" |
| `front.tracker` | "Straight to the tracker" |
| `front.tracker.sub` | "Opens your last song, or an empty one" |
| `front.tracker.hover` | "Goes straight to the tracker with the song you last worked on, or an empty song if there is none." |
| `front.choices` | "Choices" |
| `front.choices.sub` | "How you like to work, styles, examples, opening a song, bringing music in" |
| `front.choices.hover` | "Shows every way to start: your way of working, a style, an example, a song of yours or music from another tool." |
| `front.remember` | "Remember my choice" |
| `front.remember.hover` | "Next time, {app} goes straight to the way you pick now. File > Start page brings this page back." |
| `settings.front.remember` | "Remember my choice on the front page" |
The first-visit question (`start-choice.*`) becomes the top of Choices, not a page of its own; its Skip button goes (the front page's two buttons replace it).
| `start.demo.playing` | "Playing the demo. Press to stop it." |
| `start.sample.stop` | "Stop the sample of {style}" |
| `update.ready` | (removed 23 December 2026, PLT-007: no update notice) |
| `update.reload` | (removed 23 December 2026, PLT-007: no update notice) |

### Simple view: Write (piano roll, drums, chords row, loop)

| Id | Words |
|---|---|
| `chips.eye` | "Show {part}" |
| `chips.pick` | "Write in this part. The notes you add go to it." |
| `chips.show` | "Show or hide this part. It still plays." |
| `loop.end-before-start` | "The loop has to end after it starts. Choose a later place for the end, or an earlier one for the start." |
| `loop.end-position` | "Loop ends after this" |
| `loop.end-row` | Simple "Loop ends after this step"; Pro "Loop ends after this row" |
| `loop.ends-after` | "Loop ends after" |
| `loop.menu` | "The loop" |
| `loop.no-such-place` | "There is no such place in the song." |
| `loop.start-position` | "Loop starts here" |
| `loop.start-row` | Simple "Loop starts on this step"; Pro "Loop starts on this row" |
| `loop.step` | "Step {step}: set the loop here" |
| `selected.moved` | "{note} moved to the {part}" |
| `stage.arrange.phone` | "Song" |
| `thicken.room` | "Room to thicken" |
| `timebox.beats` | "Beats in a bar" |
| `timebox.less` | "Fewer: {name}" |
| `timebox.more` | "More: {name}" |
| `timebox.rows-per-beat` | "Steps in a beat" |
| `timebox.unit` | "Length of a beat" |
| `touch.beats-hint` | "Beats · tap to hear, tap again to use" |
| `touch.chord-bar` | "{feel} · bar {n}" |
| `touch.chord-bar-plain` | "bar {n}" |
| `touch.chord-label` | "Chord" |
| `touch.drums-sub` | "Half a bar shown · swipe for more" |
| `touch.note-none` | "Nothing chosen" |
| `touch.note-value` | "{note} · {length}" |

### Simple view: Sounds and Make a sound

| Id | Words |
|---|---|
| `buzz.out-of-tune-lite` | "Notes this high play without the buzz, so they stay in tune." |
| `make.blend.first` | "First sound" |
| `make.blend.mix` | "{a} · {b}" |
| `make.blend.second` | "Second sound" |
| `make.blend.sub` | "mix two sounds, from one to the other" |
| `make.change` | "Change the sound" |
| `make.copy.sub` | "from a recording of one note or one drum hit" |
| `make.done` | "Done" |
| `make.draw.sub` | "Draw the shape of the sound; the chip plays the closest it can" |
| `make.heard` | "The sound" |
| `make.hint` | "Press Hear it, then change the sound with the words or the sliders." |
| `make.kept` | "{sound} is kept in My sounds." |
| `make.library` | "Sounds" |
| `make.mine-empty` | "Nothing is kept yet. Make a sound and choose Keep in My sounds." |
| `make.my-sound` | "My sound {n}" |
| `make.name` | "My new sound" |
| `make.new.sub` | "a plain tone to change with words and sliders" |
| `make.nothing-more` | "Nothing more to change that way." |
| `make.off` | "Off" |
| `make.on` | "On" |
| `make.status` | "Describe it and Shape it change the sound · Use it when you like it" |
| `make.thicken.about` | "Adds a second copy, slightly out of tune, wherever the song has room. It never takes a note away." |
| `make.word.breath` | "More breath" |
| `make.word.brighter` | "Brighter" |
| `make.word.buzz` | "More buzz" |
| `make.word.longer` | "Longer" |
| `make.word.shorter` | "Shorter" |
| `make.word.softer` | "Softer" |
| `make.word.wobblier` | "Wobblier" |
| `mysounds.more` | "More" |
| `mysounds.uses` | "Uses" |
| `settings.my-sounds-store` | "Keep My sounds in this browser" |
| `sound-name.majorArpeggio` | "Fast major chord" |
| `sound-name.minorArpeggio` | "Fast minor chord" |
| `sound-name.octaveBass` | "High and low bass" |
| `sound-name.powerArpeggio` | "Fast power chord" |
| `sound-name.seventhArpeggio` | "Fast seventh chord" |
| `sound-name.slowArpeggioPad` | "Slow chord pad" |

### Pro view: Chords stage (arpeggio builder)

| Id | Words |
|---|---|
| `arp.attached` | "Arpeggio {nn} is on {n} notes of instrument {inst}." |
| `arp.attached.none` | "Instrument {inst} has no notes in the song yet." |
| `arp.capture` | "Play to capture" |
| `arp.capture.got` | "Captured {n} steps." |
| `arp.capture.none` | "No notes were played." |
| `arp.capture.on` | "Play the notes now. The first is the root. Stop when you have them." |
| `arp.capture.stop` | "Stop capturing" |
| `arp.cycle` | "{steps} steps at {speed} frames each = {ms} ms for the whole run." |
| `arp.full` | "The song holds 15 arpeggios." |
| `arp.grid` | "The steps of the arpeggio" |
| `arp.hint` | "Click cells to add notes · pick a chord to fill the grid · Space plays" |
| `arp.insert.none` | "Select a note in Write first." |
| `arp.inserted` | "Arpeggio {nn} is on the note." |
| `arp.keys` | "Play with your computer keyboard" |
| `arp.loop.from` | "From step {n}" |
| `arp.name` | "Name" |
| `arp.name.label` | "Name of arpeggio {nn}" |
| `arp.new` | "New arpeggio" |
| `arp.none` | "No arpeggio chosen" |
| `arp.row.M2` | "M2" |
| `arp.row.M6` | "M6" |
| `arp.row.M7` | "M7" |
| `arp.row.b5` | "b5" |
| `arp.row.m2` | "m2" |
| `arp.row.m6` | "m6" |
| `arp.speed.readout` | "{n} frames = {ms} ms per note, {rate} notes a second." |
| `arp.speed.readout.one` | "1 frame = {ms} ms per note, {rate} notes a second." |
| `arp.step-off` | "Step {s} is off" |
| `arp.step.attach` | "Put arpeggio {nn} on instrument {inst}" |
| `arp.step.edit` | "Change arpeggio {nn}" |
| `arp.step.insert` | "Put arpeggio {nn} on a note" |
| `arp.step.new` | "Make an arpeggio" |
| `arp.step.rename` | "Rename arpeggio {nn}" |
| `arp.steps.label` | "Number of steps" |
| `no-arpeggios` | "No arpeggios yet" |
| `unnamed-arpeggio` | "Arpeggio {nn}" |

### Pro view: Sound check (Polish stage)

| Id | Words |
|---|---|
| `check.applied` | "Made {n} safe fixes. Undo puts them back." |
| `check.applied.one` | "Made 1 safe fix. Undo puts it back." |
| `check.apply` | "Apply {n} safe fixes" |
| `check.apply.one` | "Apply 1 safe fix" |
| `check.checking` | "Checking..." |
| `check.compare` | "Compare" |
| `check.good` | "Sounds good" |
| `check.hint` | "Click a finding to jump to it · Compare plays before and after · every fix can be undone" |
| `check.location` | "{pattern} · {row} · {ch}" |
| `check.location.block` | "{pattern} · {row}" |
| `check.look` | "Needs a look" |
| `check.none` | "Nothing to fix." |
| `check.recheck` | "Re-check" |
| `check.score` | "Score {n} out of 100" |
| `check.severity.better` | "Better" |
| `check.severity.fix` | "Fix" |
| `check.severity.idea` | "Idea" |
| `check.step.apply` | "Sound check: safe fixes" |
| `check.step.fix` | "Sound check: one fix" |
| `check.summary` | "{fix} to fix · {better} better · {idea} ideas" |
| `check.title` | "Sound check" |

### Pro view: Arrange stage

| Id | Words |
|---|---|
| `lane.add-section` | "Add section" |
| `lane.add-section.name` | "Section {n}" |
| `lane.dropped` | "{n} of {all} notes dropped" |
| `lane.duplicate` | "Duplicate" |
| `lane.keep` | "When space runs out, keep" |
| `lane.menu` | "Position {pos}" |
| `lane.menu.delete` | "Delete" |
| `lane.menu.duplicate` | "Duplicate" |
| `lane.menu.open` | "Open in editor" |
| `lane.menu.unique` | "Make unique copy" |
| `lane.row` | "{letter} · {part}" |
| `lane.row.virtual` | "{letter} · {part} · virtual" |
| `lane.sections` | "Sections" |
| `lane.show-dropped` | "Show dropped notes" |

### Pro view: Instrument studio, sound lanes and moves

| Id | Words |
|---|---|
| `lanes.handle.length` | "Length of {lane}" |
| `lanes.handle.loop` | "Loop step of {lane}" |
| `lanes.period.value` | "{n} frames" |
| `lanes.sound` | "Sound" |
| `lanes.step.edit` | "Change the {lane} lane of instrument {nn}" |
| `lanes.step.table` | "Change instrument {nn}" |
| `lanes.stored.lanes` | "lanes" |
| `lanes.stored.table` | "table" |
| `lanes.text.error.after` | "Put a step after the /" |
| `lanes.text.error.bad` | "{value} is not a step" |
| `lanes.text.error.empty` | "Type at least one step" |
| `lanes.text.error.last` | "the last good lane plays" |
| `lanes.text.error.many` | "At most {n} steps" |
| `lanes.text.error.slash` | "Only one / is allowed" |
| `moves.copy` | "{name} copy" |
| `moves.delete` | "Delete move" |
| `moves.deleted.stopped` | "Move deleted: {n} cells that used it now stop the move (.00)" |
| `moves.duplicate` | "Duplicate move" |
| `moves.held` | "held" |
| `moves.new` | "Wobble" |
| `moves.none` | "No moves yet" |
| `moves.rename` | "Rename the move" |
| `moves.step.delete` | "Delete move {nn}" |
| `moves.step.duplicate` | "Duplicate move {nn}" |
| `moves.step.edit` | "Change move {nn}" |
| `moves.step.new` | "Add a move" |
| `moves.step.rename` | "Rename move {nn}" |
| `moves.test.none` | "Make a sound first to hear a move" |
| `moves.unnamed` | "Move {nn}" |
| `moves.used.none` | "No pattern uses this move yet" |
| `no-instrument` | "none" |
| `no-instruments` | "No instruments yet" |
| `project.instruments-full` | "A song holds at most {n} instruments." |
| `sound.lane-switch` | "Lane shown" |
| `sound.view.lanes.off` | "Its lines use Keep differently, so it cannot be split into lanes." |
| `touch.keys-show` | "Keyboard" |
| `unnamed-instrument` | "Instrument {nn}" |

### Pro view: Timeline layout

| Id | Words |
|---|---|
| `layout.timeline` | "Timeline" |
| `layout.timeline.bar` | "Bar {where}" |
| `layout.timeline.bars` | "Bars" |
| `layout.timeline.card.bar-beat` | "Bar and beat" |
| `layout.timeline.card.block` | "Block · {name}" |
| `layout.timeline.card.both` | "The same place and the same tempo, shown both ways." |
| `layout.timeline.card.length` | "Length" |
| `layout.timeline.card.length.value` | "{bars} bars ({rows} rows)" |
| `layout.timeline.card.plays` | "Plays" |
| `layout.timeline.card.plays.value` | "{n} times in the song" |
| `layout.timeline.card.position` | "Position, pattern, row" |
| `layout.timeline.card.room` | "Room" |
| `layout.timeline.card.room.body` | "The chip plays 3 sounds at once. This block is full on {full} of its {rows} rows; a 4th sound there has no room." |
| `layout.timeline.card.speed` | "Speed" |
| `layout.timeline.card.speed.value` | "{speed} frames a row" |
| `layout.timeline.card.starts` | "Starts" |
| `layout.timeline.card.starts.value` | "bar {bar}" |
| `layout.timeline.card.tempo` | "Tempo" |
| `layout.timeline.card.track` | "Track" |
| `layout.timeline.card.where` | "Where you are" |
| `layout.timeline.clip` | "{name} on {ch}" |
| `layout.timeline.clip.edge` | "Pull to repeat {name}" |
| `layout.timeline.clip.plays` | "x{n}" |
| `layout.timeline.hover.body` | "A piece of the song, {bars} bars long. Drag it to move it; pull its edge to repeat it." |
| `layout.timeline.hover.body.touch` | "A piece of the song, {bars} bars long. Hold and drag it to move it; pull its edge to repeat it." |
| `layout.timeline.hover.edit` | "Edit notes" |
| `layout.timeline.hover.hear` | "Hear it" |
| `layout.timeline.hover.names` | "Also called a pattern (trackers) or a clip (DAWs)." |
| `layout.timeline.hover.title` | "Block · {name}" |
| `layout.timeline.keys` | (removed 24 December 2026: the one keyboard button lives in the Keys box) |
| `layout.timeline.label` | "The song as a timeline" |
| `layout.timeline.loop` | "Loop · bars {from} to {to}" |
| `layout.timeline.loop.end` | "Drag to move where the loop ends" |
| `layout.timeline.loop.start` | "Drag to move where the loop starts" |
| `layout.timeline.mute` | "Mute {ch}" |
| `layout.timeline.roll` | "{name} · {ch} · {sound}" |
| `layout.timeline.roll.bar` | "bar {bar} of {last}" |
| `layout.timeline.roll.blocked` | "No room on this row for the virtual channel: {sounding} all sound there." |
| `layout.timeline.roll.lands` | "Virtual note: plays on {ch}" |
| `layout.timeline.roll.no-room` | "Virtual note: no room here, not heard" |
| `layout.timeline.room` | "Room · 3 at once · red = full" |
| `layout.timeline.room.mark` | "Row {row}: {used} of 3 sounding" |
| `layout.timeline.room.note` | "Room: the chip plays 3 sounds at once · green = room left · red = full" |
| `layout.timeline.room.short` | "Room" |
| `layout.timeline.solo` | "Solo {ch}" |
| `layout.timeline.speed` | "speed {speed}" |
| `layout.timeline.status` | "Timeline layout · time runs left to right · tracks are the channels of the chip · double-click a block to edit its notes" |
| `layout.timeline.track` | "{ch} · {side}" |
| `layout.timeline.track.virtual` | "Virtual" |
| `layout.timeline.where` | "{bar}" |

### Pro view: layouts, order, side and the top bar

| Id | Words |
|---|---|
| `layout.classic` | "Classic" |
| `layout.label` | "Layout" |
| `layout.standard` | "Standard" |
| `menu.layout` | "Layout" |
| `menu.order` | "Order" |
| `more.chip` | "Chip: {value}" |
| `more.new-pattern` | "New pattern" |
| `more.speed` | "Speed {speed} · {rate}Hz" |
| `more.tempo` | "Tempo: {bpm} bpm" |
| `names.block` | "One thing, three names: a block, a pattern (trackers) or a clip (DAWs)." |
| `names.part` | "One thing, three names: a part, a channel (trackers) or a track (DAWs)." |
| `order.chip` | "Chip order" |
| `order.classic` | "Classic keeps chip order." |
| `order.heard` | "As heard" |
| `order.label` | "Order" |
| `spread` | "Where each channel is heard" |
| `spread.ABC` | "Spread ABC · A left, B centre, C right" |
| `spread.ACB` | "Spread ACB · A left, C centre, B right" |
| `spread.MONO` | "Mono · all three in the centre" |
| `status.effect.noteMove` | "Effect {cell}: note move {n}, a step every {x} frames · Enter edits the move" |
| `status.hint.classic` | "Classic layout · {order} · the virtual channel shows where an extra sound can go and which channel it lands on" |
| `status.player-time` | "Player time {n}%" |
| `status.song-size` | "Song {kb} KB" |
| `top.search.short` | "Search…" |
| `top.where.sound` | "Instrument {nn}" |
| `top.where.write` | "Pattern {pattern} · row {row}" |
| `transport.stop.idle` | "Nothing is playing, and you are already at the start." |

### Pro view: grid, extra columns, virtual channel, inspector

| Id | Words |
|---|---|
| `grid.column.add` | "Add a column to {ch}" |
| `grid.column.add.full` | "{ch} has four extra columns, the most it can have" |
| `over.fifth` | "{ch} already has four notes playing over, the most it can have. Wait for one to end, or put this note on another channel." |
| `grid.column.head` | "An extra column of the channel: the note started last plays over the others" |
| `grid.column.header` | "{col}" |
| `grid.column.menu.title` | "Column {col} of channel {ch}" |
| `grid.column.menu.title.touch` | "Long-press · column {col} of channel {ch}" |
| `grid.column.more` | "{n} more columns can be added to {ch}" |
| `grid.column.mute` | "Mute {col}" |
| `grid.column.remove` | "Remove column" |
| `grid.column.remove.own` | "A channel keeps its own column: remove one of its extra columns from the head of that column" |
| `grid.column.solo` | "Solo {col}" |
| `grid.room.extra` | "Row {row}: an extra column of {ch} plays here" |
| `grid.room.free` | "Row {row}: {ch} is free" |
| `grid.room.label` | "Room on {ch}, row by row" |
| `grid.room.own` | "Row {row}: {ch} plays its own note" |
| `grid.room.virtual` | "Row {row}: the virtual channel plays on {ch} here" |
| `grid.side` | "· {side}" |
| `grid.side.centre` | "Centre" |
| `grid.side.left` | "Left" |
| `grid.side.right` | "Right" |
| `grid.virtual.count` | "Open {open} · blocked {blocked}" |
| `grid.virtual.free` | "{ch} free" |
| `grid.virtual.lands` | "-> {ch}" |
| `grid.virtual.letter` | "D" |
| `grid.virtual.name` | "D · Virtual" |
| `grid.virtual.no-room` | "no room" |
| `grid.virtual.why.blocked` | "No room on row {row}: {sounding} all sound there." |
| `grid.virtual.why.blocked-note` | "No room on row {row}: {sounding} all sound there, so this note is not heard." |
| `grid.virtual.why.lands` | "On row {row}, {sounding} sound, so this note plays on {ch}." |
| `grid.virtual.why.lands-free` | "On row {row} nothing else sounds, so this note plays on {ch}." |
| `grid.virtual.why.open` | "Row {row}: {free} free, so a note here can play." |
| `history.step.add-column` | "Add a column to {ch}" |
| `history.step.fade-in` | "Fade in · rows {from} to {to}" |
| `history.step.fade-out` | "Fade out · rows {from} to {to}" |
| `history.step.remove-column` | "Remove column {col}" |
| `history.step.swap-channels` | "Swap channels {a} and {b}" |
| `inspector.cut.body` | "{col} sounds on {lost} of the {frames} frames of row {row}, so this note is not heard there and carries on underneath." |
| `inspector.cut.hear` | "Hear it" |
| `inspector.cut.hear-alone` | "Hear {ch} alone" |
| `inspector.cut.row` | "row {row}" |
| `inspector.cut.rule` | "Leftmost sounding column wins, frame by frame." |
| `inspector.cut.strip` | "{lost} of {frames} frames taken by {col}" |
| `inspector.cut.title` | "Cut by {col}" |
| `inspector.effect.buzzVibrato.how` | "A built-in up and down curve on the buzz period from this row, until 8.00" |
| `inspector.effect.hear` | "Hear it" |
| `inspector.effect.nomove` | "No move {n} in the Moves list" |
| `inspector.effect.noteMove.how` | "On the note from this row, until another note move or C.00" |
| `inspector.effect.vibrato.how` | "A built-in up and down curve on the note from this row, until 7.00" |
| `inspector.room.and` | " and " |
| `inspector.room.blocked` | "No room on rows {rows}: {sounding} all sound there. Changes as you add or take away notes." |
| `inspector.room.blocked.more` | " and {n} more" |
| `inspector.room.hear` | "Hear it" |
| `inspector.room.hear-alone` | "Hear {ch} alone" |
| `inspector.room.lands` | "Lands on" |
| `inspector.room.lands.value` | "{ch} · {side}" |
| `inspector.room.none` | "Every row has room. Changes as you add or take away notes." |
| `inspector.room.notes` | "Notes on {list}" |
| `inspector.room.open` | "Open rows" |
| `inspector.room.open.value` | "{open} of {rows}" |
| `inspector.room.title` | "Room for the virtual channel" |
| `touch.cell-copy` | "Copy" |
| `touch.cell-effect` | "Add effect..." |
| `touch.cell-instrument` | "Change instrument..." |
| `touch.cell-menu` | "Long-press · row {row}, {ch}" |
| `touch.cell-paste` | "Paste" |
| `touch.channels` | "Channels" |
| `touch.keys-hint` | (removed 24 December 2026: the one dock's line follows the Keys choice) |
| `touch.octave-short` | "Oct {n}" |
| `touch.row` | "Row" |
| `touch.step` | "Step {n}" |
| `touch.step.label` | "Rows the cursor moves after a note" |
| `tracker.period` | "Envelope period" |
| `tracker.period.digits` | "This column takes the hex digits 0 to F while buzz periods are shown as numbers." |
| `tracker.period.help` | "Notes display: this column takes the note keys (Z to M and Q to U). Numbers display: it takes the hex digits 0 to F. Change it with Show buzz periods as, in the View menu." |
| `tracker.period.notes` | "Buzz periods are shown as notes, so this column takes the note keys. Choose Numbers in the View menu to type digits." |
| `tracker.period.notes-other` | "This column takes the note keys while buzz periods are shown as notes." |
| `tracker.refuse.digit` | "This column takes the digits 0 to F." |
| `tracker.refuse.instrument` | "This song has instruments 01 to {n} only." |
| `tracker.refuse.ornament` | "This song has ornaments 0 to {n} only." |
| `tracker.refuse.shape` | "Envelope shape runs from 1 to E, or F for off." |
| `tracker.refuse.volume` | "Volume runs from 1 to F." |

### Menus and command search

| Id | Words |
|---|---|
| `find.none` | "Nothing matches" |
| `menu.key.pattern.swap-left` | "Ctrl+Shift+Left" |
| `menu.key.pattern.swap-right` | "Ctrl+Shift+Right" |
| `menu.pattern.fade-in` | "Fade in the chosen rows" |
| `menu.pattern.fade-out` | "Fade out the chosen rows" |
| `menu.pattern.swap-left` | "Swap with the channel on the left" |
| `menu.pattern.swap-right` | "Swap with the channel on the right" |
| `menu.simple-only` | "The room map is shown in Simple view. Switch to Simple view to see it?" |
| `menu.switch-simple` | "Switch to Simple view" |
| `palette.off` | "{name} is not available just now." |
| `palette.stages` | "Stages" |

### Settings and Pro keys

| Id | Words |
|---|---|
| `keys.action.clear` | "Clear the chosen rows" |
| `keys.action.clear-row` | "Clear this row in every channel" |
| `keys.action.delete-row` | "Delete a row and pull up" |
| `keys.action.delete-row-all` | "Delete a row in every channel and pull up" |
| `keys.action.fade-in` | "Fade in the chosen rows" |
| `keys.action.fade-out` | "Fade out the chosen rows" |
| `keys.action.insert-row` | "Insert a row" |
| `keys.action.insert-row-all` | "Insert a row in every channel" |
| `keys.action.mixer-panel` | "Show or hide the mixer" |
| `keys.action.next-channel` | "Next channel" |
| `keys.action.octave-down` | "Octave down" |
| `keys.action.octave-transpose-down` | "Move down an octave" |
| `keys.action.octave-transpose-up` | "Move up an octave" |
| `keys.action.octave-up` | "Octave up" |
| `keys.action.paste-merge` | "Paste and merge" |
| `keys.action.play` | "Play and pause" |
| `keys.action.play-from-cursor` | "Play from the cursor" |
| `keys.action.play-pattern` | "Play the pattern from the cursor" |
| `keys.action.prev-channel` | "Previous channel" |
| `keys.action.project-panel` | "Show or hide the project panel" |
| `keys.action.redo` | "Redo" |
| `keys.action.select-all` | "Choose all" |
| `keys.action.step-down` | "Step down" |
| `keys.action.step-up` | "Step up" |
| `keys.action.stop` | "Stop" |
| `keys.action.swap-left` | "Swap with the channel on the left" |
| `keys.action.swap-right` | "Swap with the channel on the right" |
| `keys.action.transpose-down` | "Move down a note" |
| `keys.action.transpose-up` | "Move up a note" |
| `keys.action.undo` | "Undo" |
| `keys.change` | "Change" |
| `keys.change-for` | "Change the key for {action}" |
| `keys.changed` | "{action} is now {key}." |
| `keys.intro` | "Change the keys Pro view uses. A key you choose is kept in this browser. Simple view keeps its own keys." |
| `keys.none` | "None" |
| `keys.press` | "Press the new key for {action}. Press the same button again to cancel." |
| `keys.refused.fixed` | "{key} is kept for something else by the app or the browser. Try another key." |
| `keys.refused.plain` | "{key} types notes and numbers. Add Ctrl or Alt to it." |
| `keys.refused.taken` | "{key} is already the key for {action}. Change that one first." |
| `keys.reset` | "Reset" |
| `keys.reset-all` | "Reset to default" |
| `keys.reset-done` | "Every key is back to its default." |
| `keys.reset-for` | "Put the key for {action} back" |
| `keys.waiting` | "Press a key" |
| `settings.empty` | "Nothing to set here yet." |
| `settings.pc` | "PC" |
| `settings.work-way` | "How you like to work" |
| `settings.work-way.help` | "Sets how the screen is laid out: Simple view, or Pro in the Timeline or Classic layout. The song stays as it is." |

### Export dialog and game exports

| Id | Words |
|---|---|
| `bank.load` | "Load this into memory bank {bank} at {address}. The game calls it only through the part in main memory." |
| `bank.part` | "The player, the song and the working memory are in memory bank {bank}, from {from} to {to}." |
| `bank.player` | "Where the part in the bank starts." |
| `bank.size` | "Size: {n} bytes in main memory." |
| `effects.asm-channel` | "{label} (start + 22, one byte): the channel it plays on, 0 for A, 1 for B, 2 for C." |
| `effects.asm-effect` | "{label} (start + 18): call it with an effect number in A to play that effect, or with 0 to stop the one playing." |
| `effects.asm-now` | "{label} (start + 21, one byte): the effect playing, 0 when none." |
| `effects.ready` | "Sound effects: in, {n} of them. The game calls {effect} with the effect number in A. Effect bank {bank} bytes, channel lists {lists} bytes, effect code {code} bytes." |
| `export.effects.bank-build` | "Sound effects are not yet played by the build kept in a memory bank. Leave the bank empty to keep them." |
| `export.effects.too-long` | "Sound effect {n} is {frames} frames long; a game build holds at most {max}." |
| `export.effects.too-many` | "A game build holds at most {max} sound effects; this song has {n}." |
| `export.fits-player` | "Fits · {player} KB player" |
| `export.fmt.stems` | "A file per part" |
| `export.form.memory` | "Saved in the {form} form: it takes {n} bytes less memory while it plays. The file is {file} bytes larger." |
| `export.item.bars` | "repeated bars stored once" |
| `export.outro-left-out` | "The part after the loop end is not in this file: it plays only in a sound file." |
| `export.range-player` | "Player at {from} to {to}; working memory at {wfrom} to {wto}." |
| `export.reason.differs-at` | "the {what} at {time} would not play exactly the same" |
| `export.reason.too-big` | "it does not fit in memory" |
| `export.reason.what.buzz` | "buzz" |
| `export.reason.what.noise` | "hiss" |
| `export.reason.what.pitch` | "pitch" |
| `export.reason.what.switches` | "tone and hiss switches" |
| `export.reason.what.volume` | "volume" |
| `export.saved` | Simple "Your files are saved."; Pro "Exported {n} files." |
| `export.stems` | "One file per part" |
| `export.stems.by` | "One file per part" |
| `export.stems.channel` | "Per channel (A, B, C)" |
| `export.stems.no-parts` | "Stems per part need a song written in parts. Choose Per channel instead." |
| `export.stems.nothing` | "No part is heard, so there is no stem to make." |
| `export.stems.part` | "Per part" |
| `export.tap.address-dropped` | "This song is long enough to need the memory banks, so the player goes at {addr}, under them, not at the address you chose." |
| `export.wav.fade` | "Fade out at the end" |
| `export.wav.length` | "Length: {length}" |
| `export.wav.times` | "Times through the loop" |
| `export.wav.too-big` | "As a sound file this would be {gb} GB, and a WAV cannot hold more than 4 GB. Choose fewer times through the loop." |
| `export.xay.line-starts` | "{n} notes start part-way through a longer sound, so their own sounds are not stored." |
| `tabtext.moved` | "{n} notes were too high or too low for a song and were moved up or down by whole octaves." |
| `tabtext.moved.one` | "{n} notes were too high or too low for a song and were moved up or down by whole octaves." |
| `work-same-low-byte` | "To move the working memory, change this address by a multiple of 256. Keep it clear of the player and the song." | **Retired 1 January 2027** (the old players are gone; the one player's working memory moves freely).

### Share

| Id | Words |
|---|---|
| `share.got-it` | "Got it" |
| `share.hear.stop` | "Stop the file" |
| `share.how-open` | "How to get it onto your Spectrum" |
| `share.save-stems` | "Save a file for each part" |
| `share.sd-note` | "Works with DivMMC and similar SD add-ons." |
| `share.stems` | "One file per part" |
| `share.tab-emulator` | "Emulator" |
| `share.tab-sd` | "SD card" |

### Opening files (import messages)

| Id | Words |
|---|---|
| `importer.unforeseen` | Simple "Something in this file could not be read."; Pro "Something in this file was not what the reader expected." |
| `midi.import.tempo-left-out` | Simple "{n} tempo marks that could not be used are left out."; Pro "{n} tempo marks the song cannot hold are left out." |
| `midi.import.tempo-left-out.one` | Simple "1 tempo mark that could not be used is left out."; Pro "1 tempo mark the song cannot hold is left out." |
| `mod.refuse.not-mod` | Simple "This file isn't a MOD file."; Pro "This does not look like a MOD module: its sample or song lengths are outside what the layout allows." |
| `musicxml.export.cells-as-rests` | Simple "{n} blocks made in Pro view are left empty in the score."; Pro "{n} blocks written in the grid are left as rests in the score." |
| `musicxml.export.cells-as-rests.one` | Simple "1 block made in Pro view is left empty in the score."; Pro "1 block written in the grid is left as rests in the score." |
| `musicxml.import.tempo-left-out` | Simple "{n} tempo marks that could not be used are left out."; Pro "{n} tempo marks the song cannot hold are left out." |
| `musicxml.import.tempo-left-out.one` | Simple "1 tempo mark that could not be used is left out."; Pro "1 tempo mark the song cannot hold is left out." |
| `musicxml.refuse.broken` | Simple "This score is damaged and can't be opened."; Pro "The score is damaged: its XML cannot be read." |
| `musicxml.refuse.damaged` | Simple "This score is damaged and can't be opened."; Pro "The score is damaged: it holds a pitch or a length no score can have." |
| `musicxml.refuse.mxl-broken` | Simple "This compressed score is damaged and can't be opened."; Pro "The compressed score is damaged or holds no score." |
| `musicxml.refuse.no-notes` | Simple "This score has no notes in it."; Pro "The score has no notes." |
| `musicxml.refuse.not-musicxml` | Simple "This is not a MusicXML score."; Pro "The file is not a MusicXML score." |
| `musicxml.refuse.timewise` | Simple "This kind of MusicXML score can't be opened."; Pro "This score is written measure by measure (timewise), which {app} does not read." |
| `song.refuse.too-long` | Simple "This song is too long to bring in: it would last {minutes} minutes."; Pro "This file says the song lasts {minutes} minutes, {blocks} blocks; a song holds {most}." |

### Help and lesson

| Id | Words |
|---|---|
| `help.load-failed` | "Help could not be loaded: {reason}" |
| `help.what` | "Help for this item is not written yet." |
| `touch.tip-more` | "More for this tip" |
| `touch.write-failed` | "The Write stage could not load: {reason}" |

## BH. Setting the loop on a tablet (EXP-014, 5 December 2026)

| Id | Words |
|---|---|
| `loop.button` | "Loop" |
| `loop.button.title` | "Set where the loop starts and ends" |
| `loop.done` | "Done" |
| `loop.line` | "Loop: {start} to {end}" |
| `loop.place.step` | "bar {bar} step {step}" |
| `loop.place.blockEnd` | "the end of {block}" |
| `loop.place.blockEndNth` | "the end of the {nth} {block}" |
| `loop.place.blockStart` | "the start of {block}" |
| `loop.place.blockStartNth` | "the start of the {nth} {block}" |
| `loop.nth` | "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"; past ten: "{n}th" with the usual English endings (11th, 12th, 13th, 21st, 22nd, 23rd) |
| `loop.hint` | "Drag Start and End along the steps" |
| `loop.ruler.bar` | "Bar {bar}" |
| `loop.handle.start` | "Start"; name for screen readers "Loop starts"; title "Loop starts: drag along the steps" |
| `loop.handle.end` | "End"; name for screen readers "Loop ends"; title "Loop ends: drag along the steps" |
| `loop.handle.endElsewhere` | "Loop ends in {block}: drag it left to end the loop in this bar" |
| `loop.handle.startElsewhere` | "Loop starts in {block}: drag it right to start the loop in this bar" (the handle waits at the left edge) |
| `loop.handle.startElsewhere.right` | "Loop starts in {block}: drag it left to start the loop in this bar" (the handle waits at the right edge) |
| `loop.handle.endElsewhere.left` | "Loop ends in {block}: drag it right to end the loop in this bar" (the handle waits at the left edge; `loop.handle.endElsewhere` is the right-edge form) |
| `loop.place.stepIn` | "bar {bar} step {step} of {block}" (a place inside another block) |
| `loop.place.stepInNth` | "bar {bar} step {step} of the {nth} {block}" |
| `loop.here.start` | "Loop starts here"; title "Set the loop to start at the cursor row" |
| `loop.here.end` | "Loop ends here"; title "Set the loop to end after the cursor row" |

The Nth forms are used only when the song has two or more blocks of that name; the count is by order in the song.

## BI. Timeline roll (5 December 2026)

| Id | Words |
|---|---|
| `timeline.roll.empty` | "No notes in this block on {track}." |
| `timeline.roll.above` | "{n} higher"; title "{n} notes above the rows shown: scroll up" |
| `timeline.roll.below` | "{n} lower"; title "{n} notes below the rows shown: scroll down" |

## BJ. One Open, one Save (5 December 2026)

| Id | Words |
|---|---|
| `file.open` | "Open…"; hover help "Open a song: a project, a tracker or MIDI file, a score or a recording." |
| `file.save` | "Save"; hover help "Save again, to the same files as last time." |
| `file.save-as` | "Save as…"; hover help "Choose what to save: a project file that keeps everything, files for a Spectrum, or a sound file." |
| `save.tile.project` | "Project file"; second line "Keeps everything. Open it again to carry on." |
| `save.button.one` | "Save" |
| `save.button.many` | "Save {n} files" |
| `saved.partial` | Simple "Saved as {types}. Not everything is kept."; Pro "Saved as {types}: no project file since the last change."; title "Only a project file keeps everything. Click to save one." |
| `save.cannot` | "{type} can't hold this song any more: {reason}" |
| `save.cannot.offer` | "Save a project file as well" ; "Save as {type} instead" |
| `share.keep` | "Keep working on it later"; second line "Saves a project file with everything in it." |
| `export.done` | "Saved {n} files to {folder}." |
| `export.downloaded` | "{n} files sent to your downloads." |
| `stage.export` | Pro stage name stays "Export"; its hover help "Save the song as files: the same choices as File, Save as." |

Removed ids: `file.import`, `file.export`. Anywhere else the user reads "export" as a thing to do, it reads "save"; "Export" stays only as the Pro stage's name.

## BK. Dropping files (5 December 2026)

| Id | Words |
|---|---|
| `drop.hint` | "Drop to open" (shown over the window while a file is dragged over it) |
| `drop.hint.sounds` | "Drop to add to My sounds" (while over My sounds) |
| `drop.rest` | "Opened {name}. {n} other files were left: open them one at a time." |
| `drop.busy` | "Close this box first, then drop the file again." |

## BL. The chip library's families (5 December 2026)

| Id | Words |
|---|---|
| `library.family.lead` | "Lead" |
| `library.family.bass` | "Bass" |
| `library.family.pad` | "Pad" |
| `library.family.kick` | "Kick" |
| `library.family.snare` | "Snare" |
| `library.family.hat` | "Hat" |
| `library.family.effect` | Simple "Zaps and sweeps"; Pro "Effects" |
| `library.group.plain` | "Plain" |
| `library.group.arpeggio` | Simple "Fast chords"; Pro "Arpeggio" |
| `library.group.buzz` | "Buzz" |
| `library.group.tone-hiss` | "Tone and hiss" |
| `library.group.hiss` | "Hiss" |
| `library.earlier` | "Earlier sounds" (until they are removed) |

In a sound's own name, Simple says "zap" or "sweep" where Pro would say "effect", and "fast chord" where Pro would say "arpeggio".

## BM. The interaction standard's words (interaction.md; 6 December 2026)

| Id | Words |
|---|---|
| `edit.duplicate` | "Duplicate"; hover help "Makes a copy straight after what is chosen. Ctrl+Shift+D." |
| `edit.select-all` | "Choose all" |
| `edit.interpolate` | Pro "Interpolate"; hover help "Fills the cells between the first and last chosen with evenly spaced values." |
| `edit.insert-row` | "Insert row" |
| `edit.delete-row` | "Delete row" |
| `view.fit` | "Fit"; hover help "Shows the whole block. Press again for the whole song. Ctrl+0." |
| `view.zoom-choice` | "Zoom to the choice"; hover help "Fits the chosen items in the view." |
| `view.zoom-in` | "Zoom in" |
| `view.zoom-out` | "Zoom out" |
| `play.from-here` | "Play from here" |
| `play.this` | "Play this" ; hover help "Plays only this, round and round, until Stop." |
| `play.choice` | "Play the choice" |
| `pick.sound` | "Use this sound for new notes" |
| `value.reset` | "Back to normal" |
| `tool.rubber` | "Rubber"; hover help "Click or drag across things to remove them." |
| `tool.choose` | "Choose"; hover help "On: every tap adds to what is chosen." |
| `snap.label` | "Snap" |
| `snap.step` | "Step" |
| `snap.beat` | "Beat" |
| `snap.bar` | "Bar" |
| `snap.off` | "Off" |
| `help.keys` | "Keys"; the sheet's heading "Keys for {view}"; its link "Show every view's keys" |
| `hear.setting` | "Hear things as I place and change them" (Settings) |
| `menu.what` | "What is this?" |
| `hint.move` | "Drag to move" |
| `hint.copy` | "Ctrl+drag to copy" |
| `hint.resize` | "Drag the end to change its length" |
| `hint.free` | "Hold Alt to move freely" |
| `hint.menu` | "Right click for more" |
| `hint.menu.touch` | "Press and hold for more" |
| `hint.add` | "Click to add" |
| `hint.box` | "Drag to choose" |
| `hint.place` | "Click to play from here" |
| `hint.zoom` | "Ctrl+wheel to zoom" |
| `hint.cancel` | "Esc to cancel" |
| `drum.loudness.soft` | "Soft" |
| `drum.loudness.normal` | "Normal" |
| `drum.loudness.accent` | "Accent" |
| `drum.roll` | "Roll"; choices "Two quick hits", "Three quick hits", "Four quick hits" |
| `drum.clear-row` | "Clear this row" |
| `drum.copy-beat` | "Copy this bar's beat" |
| `drum.paste-beat` | "Paste beat" |
| `chord.change` | "Change chord…" |
| `chord.longer` | "Longer" |
| `chord.shorter` | "Shorter" |
| `chord.fill-from` | "Fill for me from here" |
| `block.plays` | "Plays"; choices "Once", "Twice", "More…" |
| `block.copy-new` | "Copy as a new block" |
| `block.colour` | "Colour" |
| `part.clear-here` | "Clear this part in this block" |
| `note.length.shorter` | "Shorter" |
| `note.length.longer` | "Longer" |
| `cell.transpose` | "Transpose"; choices "Up a semitone", "Down a semitone", "Up an octave", "Down an octave" |
| `cell.clear` | "Clear" |
| `channel.clear-here` | "Clear channel in this pattern" |
| `order.separate-copy` | "Make a separate copy" |
| `order.remove` | "Remove from the order" |
| `list.where-used` | "Where is it used?" |
| `list.remove.used` | "{name} is used in {n} places, so it can't be removed. Where is it used?" |
| `mixer.show-channel` | "Show this channel" |
| `lane.copy` | "Copy lane" |
| `lane.paste` | "Paste lane" |
| `lane.line-to` | "Draw a straight line to here" |
| `ruler.loop-bar` | "Loop this bar" |

Simple says "choose" where Pro may say "select". Menu rows not listed here use the words their command already has (Cut, Copy, Paste, Delete, Rename…, Mute, Solo, Sound…, Loudness, Loop starts here, Loop ends here, Hear an example, Play it yourself, Keep in My sounds, Favourite, Change category…, Export… now "Save as…", Remove, Insert pattern…, Swap with…, Add a column, Magic paste, Effect…).
## BN. Turn your device (7 December 2026)

One line under the picture, on the turn screen (boards phone-41, tablet-47, desktop-65). No hover help: the screen has no controls.

| Id | Words |
|---|---|
| `turn.phone` | "Turn your phone sideways to carry on." |
| `turn.tablet` | "Turn your tablet sideways to carry on." |
| `turn.window` | "Make the window wider to carry on." |
| `turn.device` | "{app} needs a tablet or a computer." |
| `turn.small` | "Make the window bigger to carry on." |

Added 30 December 2026: `turn.device` is the only line a touch screen too small for a tablet sees (phones are not supported, UIX-001; no picture). `turn.small` is the line for a mouse window under the floor in both directions; `turn.window` stays for a window that is only too narrow. `turn.phone` is no longer shown.

## BO. Tempos that play only approximately (7 December 2026)

| Id | Words |
|---|---|
| `transport.tempo-about` | "About {n} bpm"; hover help "This machine cannot play {n} bpm exactly. It plays at {exact} bpm, the closest it can." |

## BP. The first page from the menu (7 December 2026)

| Id | Words |
|---|---|
| `file.start` | "Start page"; hover help "Back to the first page: starters, example songs and lessons. Your song stays as it is." |
| `help.ways` | "How do you like to work?"; hover help "Picks how {app} looks when you write: Simple, a timeline like a DAW, or a tracker. Change it here at any time." |
| `help.lessons` | "Lessons"; hover help "Every lesson, with the ones you have finished ticked." |

## BQ. Resuming a lesson (7 December 2026)

| Id | Words |
|---|---|
| `lesson.resume` | "Carry on from step {n}" |
| `lesson.restart` | "Start again"; hover help "Starts this lesson from step 1 with a fresh copy of its song. Your other songs are not changed." |

## BR. Seventh chords, drum rolls, list moves, the phone chords sheet, channels, Start empty (8 December 2026)

Words for the stand-ins of the sevenths, drum-roll, list, phone chords and channels jobs. Each `placeholder.` id named below becomes the id given here. Simple and Pro say the same unless a Pro column is given.

**Seventh chords** (chord card Kind rows and the chord picker's rows):

| Id | Words |
|---|---|
| `chord.kind.seventh` | "Seventh (7)"; hover help "Adds a fourth note, the seventh, to a major chord: a bluesy pull towards the next chord. Written G7." |
| `chord.kind.majorSeventh` | "Major seventh (maj7)"; hover help "Adds a soft, dreamy seventh to a major chord. Written Cmaj7." |
| `chord.kind.minorSeventh` | "Minor seventh (m7)"; hover help "Adds a seventh to a minor chord: mellow, used a lot in lo-fi and soul. Written Am7." |

**Drum rolls** (the drum box's menu, interaction.md 2):

| Id | Words |
|---|---|
| `drum.roll` | "Roll"; hover help "Plays quick repeated hits inside this one box, for snare rolls and fills." |
| `drum.roll.2` | "Two quick hits" |
| `drum.roll.3` | "Three quick hits" |
| `drum.roll.4` | "Four quick hits" |
| `drum.roll.off` | "No roll" |
| `drum.roll.short` (was `placeholder.roll.short`) | hover help on a row shown as unavailable: "At this tempo a step is too short for {n} hits. Try fewer, or a slower tempo." |

**Moving and removing in the lists** (Project panel: instruments, arpeggios, moves; Pro words, as these lists are Pro):

| Id | Words |
|---|---|
| `list.move.up` | "Move up"; hover help "Moves it one place up the list. Every note that uses it keeps sounding the same." |
| `list.move.down` | "Move down"; hover help as `list.move.up`, "down" for "up" |
| `list.remove.ask.title` | "Remove {name}?" |
| `list.remove.ask.body` | "{n} notes use it. They will go silent where it played." One note: "1 note uses it. It will go silent where it played." Arpeggio: "{n} notes use it. They will play without an arpeggio." Move: "{n} notes use it. The move will stop there." |
| `list.remove.ask.yes` | "Remove" |
| `list.remove.ask.no` | "Keep it" |
| `list.last` (was `placeholder.list.last`) | hover help on Remove, shown as unavailable: "A song needs at least one instrument." |
| `list.unsure` (was `placeholder.list.unsure`) | notice with Undo: "Moved. A few notes may sound a little different. Undo puts them back." |

Each removal and each move is one undo step; the question names the item as the list shows it.

**The phone chords sheet** (boards phone-42 to 44):

| Id | Words |
|---|---|
| `chords.sheet` (was `placeholder.chords.sheet`) | "Chords of this block"; hover help (long press) "Opens every chord of this block, to choose, copy, paste and change them." |
| `chords.sheet.title` (was `placeholder.chords.sheet.title`) | "{block} · chords" |
| `chords.sheet.count` (was `placeholder.chords.sheet.count`) | "1 bar chosen"; "{n} bars chosen"; none chosen: nothing shown |
| `choose` (was `placeholder.choose`) | "Choose"; hover help "Turn on, then tap more bars to choose several at once." |
| `chords.sheet.close` | "Close" |
| `chords.sheet.count.one` | "1 bar chosen" (the one-bar form of `chords.sheet.count`) |
| `chords.sheet.bar` | "Bar {n}" (the label above each chord slot) |

**Channels in every roll** (boards desktop-66 to 68, phone-45):

| Id | Words |
|---|---|
| `channel.side.left` / `.centre` / `.right` | "Left", "Centre", "Right" |
| `channel.part` (was `placeholder.channel.part`) | "{letter} · {side}" (as "A · Left"); hover help "This part plays on the chip's channel {letter}, heard on the {side}." |
| `channel.note` (was `placeholder.channel.note`) | "{letter} · {side}", or "{letter}" alone where the note is too small; hover help "Played on channel {letter} ({side}): {app} moved it here so every note is heard." |
| `channel.spread` (was `placeholder.channel.spread`) | "Spread {spread} · {a} left, {c} centre, {b} right" (letters in the spread's order, as "Spread ACB · A left, C centre, B right") |
| `channel.part` card | title "Channel"; what "The chip channel this part plays on, and the side it is heard on by the song's spread. {app} picks it so every part is heard." |
| `channel.spread.mono` | "Spread mono · A, B and C all in the centre" |
| `channel.virtual` | Pro only: "{letter} · Virtual"; hover help "A virtual channel: its notes are played on free moments of the real channels, marked on each note." |

**Starters open with their tune** (D0k, 6 December 2026):

| Id | Words |
|---|---|
| `starter.empty` | "Start empty"; hover help "The same sounds, drums, chords and tempo, with no tune: write your own." |
| `starter.with-tune` | hover help on a starter: "Opens with its own tune to play with, change or clear." |

## BS. Lessons (8 December 2026)

For `lessons.md`. Steps 1 to 6 keep their words (`lesson.step1.*` to `lesson.step6.*`, `lesson.changed`, `lesson.added`, `lesson.safe`, `simple.lesson.skip`, `simple.lesson.leave`, `lesson.done.close`). `lesson.spectrum.*` is step 8. `{lesson}` is the lesson's name, `{style}` the style's name as the starter shows it.

**Shared**

| Id | Words |
|---|---|
| `lesson.card` | "{lesson} · step {n} of {total}" |
| `lesson.card.done` | "{lesson} · finished" |
| `lesson.done.title` | "You made a {style} tune" |
| `lesson.done.body` | "Your tune is saved as a Spectrum file. Load it on a 128K or in an emulator and it plays by itself." (as now) |
| `lesson.done.skill` | "New skill: {skill}" |
| `lesson.done.guide` | "Read more: {page}" |
| `lesson.done.next` | "Next lesson: {lesson}" |
| `lesson.step4.body.soft` | "Click four boxes in the drum grid under the roll. These drums are soft and gentle: listen to them join in." (Used by no lesson since 11 December 2026: Lullaby and Baroque were its lessons. Kept for a later lesson with a soft kit.) |
| `lesson.cannot` | "This step needs {what}, and the song no longer has it. Skip this step, or start the lesson again." |
| `lessons.title` | "Lessons" |
| `lessons.first` | "Start here" |
| `lessons.done` | "Finished" |
| `lessons.part-way` | "Step {n} of {total}" |
| `lessons.pro` | "For the tracker and the timeline" (v2, with the Pro lessons) |
| `lesson.count` | "{n} of {need}" (counts other than notes changed and hits added) |
| `lesson.cannot.notes` / `.bar` / `.block` / `.room` | "notes in this part" / "more bars" / "this block" / "a free place" (fill `{what}` in `lesson.cannot`) |
| `lesson.guide.notes` / `.rhythm` / `.chords` / `.bass` / `.melody` / `.structure` / `.channels` | "Notes", "Rhythm", "Chords", "Bass", "Melody", "Song structure", "Channels" |
| `lesson.song.name` | "{lesson} lesson" (the lesson song's name, in Recent and the top bar) |
| `lesson.fourChordPop.name` | "Four-chord pop" (the other nine use their starter's name) |

**Each lesson's skill** (step 7: title, body, status line; then the few words for `{skill}` on the done card)

| Lesson | `.skill.title` | `.skill.body` | `.skill.status` | `.done` |
|---|---|---|---|---|
| `fourChordPop` | "Turn the chords round" | "The same four chords sound sad when they start on the minor one. Make bars 1 to 4 play Am, F, C, G." | "Lesson: make bars 1 to 4 Am, F, C, G" | "turning four chords round" |
| `gameLoop` | "Set where it loops back to" | "A game tune loops for ever. Drag the ends of the loop bar on the Song stage so the song loops from the bar you like." | "Lesson: move the loop's start or end" | "setting a loop" |
| `demoTune` | "Give the tune an echo" | "Choose a Tune note, open Add movement and pick Echo. Do it on four notes and hear them answer themselves." | "Lesson: add Echo to four Tune notes" | "echo" |
| `sciFi` | "A drone that moves" | "Choose a Bass note, open Add movement and pick any movement. A held note that changes sounds like a machine." | "Lesson: add a movement to a Bass note" | "a moving drone" |
| `drumAndBass` | "A broken beat" | "Under the drum grid, pick another of this style's beats. The kicks and snares fall in new places." | "Lesson: pick another beat" | "a broken beat" |
| `italoDisco` | "Bright arpeggio chords" | "On the Sounds stage, give Chords one of the arpeggio pads. The chords now sparkle note by note." | "Lesson: pick an arpeggio pad for Chords" | "arpeggio chords" |
| `blues` | "The turnaround" | "Make bar 4 the fifth chord of the key (G in C). It pulls the song back round to the start." | "Lesson: make bar 4 the fifth chord" | "the turnaround" |
| `reggaeSka` | "Chords on the offbeats" | "In Fill for me, set the chords to Stabs. They land between the beats: the skank." | "Lesson: set the chords to Stabs" | "offbeat chords" |
| `metal` | "Double kick" | "Add four more kick drum hits. Fast kicks under the riff are the sound of metal." | "Lesson: add four kick hits" | "double kick" |
| `lofiBeats` | "Make a chord a seventh" | "Open a chord's menu and pick a seventh under Kind. One extra note makes it soft and jazzy." | "Lesson: make one chord a seventh" | "seventh chords" |

Where a body names a chord or note (Blues's G in C, Four-chord pop's Am F C G), the app fills it from the lesson song's key. The Pro lessons are v2 (D0k, 11 December 2026): their words in section BT wait for that build.

## BT. The Pro lessons (8 December 2026)

**v2** (D0k, 11 December 2026): the Pro lessons and their screens are not built for release 1. These words are kept for that build. For `lessons.md` section 8. Pro words: tracker terms and hex allowed. Each step has a title, a body and a status line; the ids replace the stand-ins `placeholder.lesson.classic.*` and `placeholder.lesson.timeline.*`.

| Id | Words |
|---|---|
| `lesson.classic.name` | "The tracker" |
| `lesson.timeline.name` | "The timeline" |

**The tracker (Classic layout)**

| Step | `.title` | `.body` | `.status` |
|---|---|---|---|
| `lesson.classic.step1` | "Play and follow" | "Press Space to play the pattern and Escape to stop. The cursor row follows the music down the grid." | "Lesson: press Space, then Escape" |
| `lesson.classic.step2` | "Type three notes" | "Click a note cell in channel A and play the computer keys like a piano: Z S X D C on the bottom row, Q 2 W 3 E an octave up. Change three cells." | "Lesson: type three notes in channel A" |
| `lesson.classic.step3` | "Pick an instrument" | "Move to the instrument column of a note and type another instrument number, such as 02. Each number is one sound in the Instruments list." | "Lesson: change one note's instrument" |
| `lesson.classic.step4` | "Set a volume" | "In the volume column type 1 to F: F is loudest. Give one note a volume of its own." | "Lesson: set a volume on one note" |
| `lesson.classic.step5` | "Add vibrato" | "On a held note's effect column type 7104: effect 7 is vibrato, 1 the frames for each step of its curve, 04 its depth. A depth of 00 stops it." | "Lesson: add vibrato (7) to a held note" |
| `lesson.classic.step6` | "Use the fourth channel" | "The column after C is the virtual channel. Type a note there: it plays in the moments the real channels leave free, and shows where it lands (-> B)." | "Lesson: put a note in the virtual channel" |
| `lesson.classic.step7` | "Add a pattern to the order" | "Open Pattern and choose New pattern or Copy pattern. It joins the order list after this position. Press Play to hear the song go on." | "Lesson: add a pattern, then play" |
| `lesson.classic.step8` | "Play it on a Spectrum" | "Open Export and save a .tap. Load it on a 128K or in an emulator: it plays by itself." | "Lesson: save a .tap from Export" |

**The timeline**

| Step | `.title` | `.body` | `.status` |
|---|---|---|---|
| `lesson.timeline.step1` | "Play and read the time" | "Press Space to play and Escape to stop. The line above shows bar and beat beside the tempo, as a DAW does." | "Lesson: press Space, then Escape" |
| `lesson.timeline.step2` | "Move a clip" | "Drag a clip along its track to a new place. On a touch screen, hold it, then drag." | "Lesson: drag a clip to a new place" |
| `lesson.timeline.step3` | "Copy a clip" | "Open a clip's menu (right-click, or hold on a touch screen) and choose Copy as a new block." | "Lesson: copy a clip from its menu" |
| `lesson.timeline.step4` | "Set the loop" | "Drag the ends of the loop bar above the tracks. The song loops between them." | "Lesson: move the loop's start or end" |
| `lesson.timeline.step5` | "Play a clip twice" | "Pull a clip's right edge: it repeats. Pull it once to play that block twice." | "Lesson: pull a clip's edge to repeat it" |
| `lesson.timeline.step6` | "Mute a track" | "Press a track's mute button and play: you hear the rest of the song without it." | "Lesson: mute a track" |
| `lesson.timeline.step7` | "Same song, other view" | "Switch to Classic in View, Layout, then back to Timeline. The song, the place and the loop stay as they were." | "Lesson: switch to Classic and back" |
| `lesson.timeline.step8` | "Save a WAV" | "In Export choose WAV, set it to play the loop twice, and save." | "Lesson: save a WAV with the loop twice" |

## BU. The scene's features: how a sound moves (9 December 2026, approved by D0k)

SND-028, scene-features-spec.md. The choice sits wherever a sound's vibrato, slide or glide is set. Default: the first option.

| Id | Pro | Simple |
|---|---|---|
| `sound.pitch-mode` | Pitch moves in | How it moves |
| `sound.pitch-mode.cents` | Cents | Same on every note |
| `sound.pitch-mode.steps` | Steps (PT3) | Like other trackers |
| `sound.pitch-mode.help` | Cents: the same on every note. Steps (PT3): the chip's own period steps, so a move changes a little from low notes to high ones, as classic Spectrum songs do; exports to PT3 as the same effects. | Tracker style moves in the chip's own steps, so it changes a little from low notes to high ones, as classic Spectrum songs do. |

## BV. Songs in this project and sound effects (11 December 2026, drafted while D0k was away; approved under his standing rule, confirmed by D0k 11 December 2026)

Boards: Songs in this project (Song stage in Simple, Arrange in Pro) and Sound effects (Sounds stage in Simple, Sound in Pro), desktop, tablet and phone on its side. Simple and Pro say the same unless a Pro form is given.

### BV.1 Songs in this project: the list

| Id | Shown in | Words |
|---|---|---|
| `songs.title` | both | "Songs in this project" |
| `songs.sub` | Simple | "{n} songs · they all use the same sounds" |
| `songs.sub-pro` | Pro | "{n} songs · one player · shared instruments" |
| `songs.back` | both | (icon only) hover help, below |
| `songs.add` | both | "Add a song" |
| `songs.copy-open` | both, desktop and tablet | "Copy this song" |
| `songs.copy` | both, phone | "Copy" (the short form of `songs.copy-open`) |
| `songs.open-now` | both | "Open now" (badge on the song being edited) |
| `songs.first` | both | "Plays first" (badge on the first song) |
| `songs.meta` | Simple | "{bars} bars · {len} · {bpm} bpm · {time}"; one bar: "1 bar · ..." |
| `songs.meta` | Pro | "{positions} positions · speed {speed} · {bpm} bpm · {time} · {len} · loops to {pos}"; one position: "1 position · ..." |
| `songs.play` | both | (icon only) hover help, below |
| `songs.open` | both | "Open" |
| `songs.more` | both | (icon only) hover help, below |
| `songs.hint` | both, under the list | "Drag a song to change the order · double click to open it · right click for more" |
| `songs.status` | Simple | "Click a song to choose it · double click to open it · drag to change the order" |
| `songs.status-pro` | Pro | "Click a song to choose it · double click to open · drag to reorder · right click for more" |
| `songs.phone-sub` | Simple, phone | "Song {n} open" |
| `songs.phone-sub` | Pro, phone | "Song {nn} open" (the song's number, 00 first) |

In the song number box Simple counts from 1, Pro from 00, as the boards show.

**A song's menu** (right click, or the More button; the other entries are the app's own Cut, Copy, Paste, Duplicate and Delete):

| Id | Shown in | Words |
|---|---|---|
| `songs.menu.open` | both | "Open" |
| `songs.menu.rename` | both | "Rename..." |
| `songs.menu.up` | both | "Move up" |
| `songs.menu.down` | both | "Move down" |
| `songs.menu.play` | both | "Play from here" |
| `songs.menu.help` | both | "What is this?" |

**What every song shares** (the side panel; on the phone a line under the title):

| Id | Shown in | Words |
|---|---|---|
| `songs.shared-title` | both | "Shared by every song" |
| `songs.shared-effects` | both | "Sound effects" (the row's label; its value is the number of effects) |
| `songs.shared` | Simple | "Change a sound once and every song hears it. Each song keeps its own tempo, key and blocks." |
| `songs.shared-pro` | Pro | "Also shared: the chip and its clock, the tuning, instruments, ornaments, kits and the planner's switches. Each song keeps its own tempo, speed, key, patterns, order and loop." |
| `songs.shared-short` | both, phone | "Same sounds in every song" |
| `songs.shared-open` | both, phone | (icon only) hover help, below |

**For a game** (the side panel's second card):

| Id | Shown in | Words |
|---|---|---|
| `songs.set-title` | Simple | "For a game" |
| `songs.set-title-pro` | Pro | "Song set" |
| `songs.set` | Simple | "One file for a game: all {n} songs and one player. The game picks which song plays." |
| `songs.set-pro` | Pro | "One player and all {n} songs in one file. The game starts a song by its number, 00 to {last}." |
| `songs.set-button` | Simple | "Share all the songs..." |
| `songs.set-button-pro` | Pro | "Export song set..." |

**Reading.** `songs.copy-open`: the id names the open song, so the button copies the song that is open, not the one chosen in the list (on the desktop board they differ: Neon Harbour open, Ode to Joy chosen). `songs.first`: the board shows the badge on the first song only; the words say no more than "it is first".

### BV.2 Songs in this project: hover help

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `songs.title` | Songs in this project | Every song in this project, in order. They all play with the same sounds, so a change to one sound is heard in each of them. | | |
| `songs.back` | Back to the song | Goes back to the song you were working on, where you left it. | | |
| `songs.add` | Add a song | Adds a new empty song at the end of the list. It uses the same sounds as the others. | | |
| `songs.copy-open` | Copy this song | Adds a copy of the open song under it, with the same notes, tempo and key, to change into something new. | | |
| `songs.open-now` | Open now | This is the song you are working on. | | |
| `songs.first` | Plays first | This song is first in the list. Drag another song to the top to put it first. | | |
| `songs.meta` | {name} | How long the song is and how it is set: {len} at {bpm} beats a minute. Pro: speed {speed}, and the position it loops back to. | `duration`; `tempo`; Pro also `speed` | tempo, speed, position, loop |
| `songs.play` | Play from here | Plays this song from its start without opening it. Press Stop to end it. | | |
| `songs.open` | Open | Opens this song to work on it. The song you had open is kept as it is. | | |
| `songs.more` | More for this song | Opens this song's menu: rename it, move it, copy it or delete it. | | |
| `songs.menu.up` | Move up | Moves the song one place up the list. Its notes and sounds stay the same. | | |
| `songs.menu.down` | Move down | Moves the song one place down the list. Its notes and sounds stay the same. | | |
| `songs.shared-title` | Shared by every song | The sounds every song in this project plays with. Change one here or in any song and every song hears it. Pro: also the chip, clock, tuning, ornaments, kits and the planner's switches. | | instrument, ornament, clock |
| `songs.shared-open` | What every song shares | Shows the sounds and settings every song in this project shares, and what each song keeps for itself. | | |
| `songs.set-title` | For a game | Makes one file a game can load: every song in this project and one player to play them. The game picks which song plays. | | player |
| `songs.set-title-pro` | Song set | One player and every song in one file. The game starts a song by its number, 00 to {last}, and each song plays with its own tempo and loop. | | player, song set |
| `songs.set-button` | Share all the songs... | Opens Share with every song of this project in one file for a game. | `size` | |
| `songs.set-button-pro` | Export song set... | Opens Export with every song in one file and one player. | `size`; `playerTime` | player time |

`songs.menu.open`, `.rename`, `.play` and `.help` use the hover help the app already has for Open, Rename, Play from here and What is this?.

### BV.3 Sound effects: the list and the drawing

| Id | Shown in | Words |
|---|---|---|
| `sfx.list` | both | "Sound effects" (list heading; the count follows it) |
| `sfx.list-note` | Simple | "Every song in this project can use these." |
| `sfx.list-note-pro` | Pro | "Shared by every song. The game starts an effect by its number." |
| `sfx.add` | both | "Add an effect" |
| `sfx.phone-sub` | Simple, phone | "Sound effects" |
| `sfx.phone-sub` | Pro, phone | "Effect {nn}" (the chosen effect's number) |
| `sfx.kinds` | both | "Start from a kind" |
| `sfx.kind.jump` / `.coin` / `.shot` / `.explosion` / `.powerup` / `.hit` | both | "Jump", "Coin", "Shot", "Explosion", "Power-up", "Hit" |
| `sfx.meta` | Simple | "{len} · {what}"; `{what}`: "a note", "hiss only", "a note with hiss" |
| `sfx.meta` | Pro | "{frames} frames · {len} · {what}"; `{what}`: "tone", "noise", "tone and noise" |
| `sfx.draw` | both | "Draw" |
| `sfx.type` | both | "Type" |
| `sfx.draw-type` | both, phone | "Draw or type" (the switch's name for screen readers; not shown) |
| `sfx.hear` | both | "Hear it" |
| `sfx.hear-on` | Pro | "on" (before the channel buttons A, B, C) |
| `sfx.lane.loudness` | Simple | "Loudness"; Pro shows the app's "Volume" with "0 to F" under it |
| `sfx.lane.pitch` | Simple | "Pitch", with the range under it, as "G#5 to C3"; Pro shows the app's "Tone" with "period" under it |
| `sfx.lane.hiss` | Simple | "Hiss"; Pro shows the app's "Noise" with "period 00 to 1F" under it |
| `sfx.lane.hiss-sub` | Simple | "taller is rougher" |
| `sfx.status` | Simple | "Drag across a lane to draw it · Shift+drag for a straight line · every change plays" |
| `sfx.status-pro` | Pro | "Type a value in a cell · drag across a lane to draw · Shift+drag for a straight line" |

**Reading.** `sfx.lane.hiss-sub`: a taller bar is a higher noise period, which sounds lower and rougher; the words say only what is heard. `sfx.meta`: the three `{what}` forms follow the effect's two switches (`sfx.shape.note`, `sfx.shape.hiss-on`).

### BV.4 Sound effects: Shape it (Simple) and Effect settings (Pro)

| Id | Shown in | Words |
|---|---|---|
| `sfx.shape-title` | Simple | "Shape it" |
| `sfx.shape-title-pro` | Pro | "Effect settings" (stand-in "Designer settings") |
| `sfx.shape-open` | Simple, phone | "Shape it..." |
| `sfx.settings-pro` | Pro, phone | "Settings..." |
| `sfx.randomise` | both | "Randomise" |
| `sfx.mutate-simple` | Simple | "Change a little" |
| `sfx.mutate` | Pro | "Mutate" |
| `sfx.shape-note` | Simple | "Each press makes a new one and plays it. Undo takes you back." |
| `sfx.shape-note-pro` | Pro | "Each press makes a new one and plays it. Undo brings the last one back exactly, seed and all." |
| `sfx.shape.note` | both | Simple "Note"; Pro "Tone" |
| `sfx.shape.hiss-on` | both | Simple "Hiss"; Pro "Noise" |
| `sfx.shape.length` | both | Simple "Length", value "{s} s"; Pro "Frames", value "{n}" |
| `sfx.shape.start` | both | Simple "Starts on", value a note as "G5"; Pro "Start note", value as "G5" |
| `sfx.shape.slide` | both | Simple "Slide"; Pro "Slide (semitones)", value "-30" |
| `sfx.shape.slide-down` | Simple | "down {n} notes"; up: "up {n} notes"; one: "down 1 note", "up 1 note" |
| `sfx.shape.wobble` | both | Simple "Wobble"; Pro "Wobble (semitones)" |
| `sfx.shape.rise` | both | Simple "Fade in" (stand-in "Rise"), value "{s} s"; Pro "Attack (frames)" |
| `sfx.shape.hiss` | both | Simple "Hiss, start to end"; Pro "Noise from, to", value "{a} to {b}" in hex |
| `sfx.shape.hiss-val` | Simple | "smooth to rough"; the other forms: "rough to smooth", "smooth", "rough", "medium" |
| `sfx.shape.loud` | both | Simple "Loudness"; Pro "Volume from, to" (board "Volume, end"), value "{a} to {b}" in hex |
| `sfx.shape.loud-val` | Simple | "{a}, fades to {b}"; when they are the same: "{a}, steady" |
| `sfx.shape.off` | Simple | "none" (the value of Slide, Wobble or Hiss when it is off) |
| `sfx.show-more` | Simple | "Show more" (the same words as every Simple panel's last link) |

**Reading.** `sfx.shape.rise` becomes "Fade in": "Rise" reads as the pitch rising, beside Slide. `sfx.shape.loud` in Pro becomes "Volume from, to" to match "Noise from, to" on the line above; the control is the same. `sfx.shape.hiss-val`: the hiss is a period of 1 to 31 at each end; the words are the noise period words of A.1 put plainly (1 to 12 smooth, 13 to 22 medium, 23 to 31 rough).

### BV.5 Sound effects: where it can play (Simple) and room for effects (Pro)

| Id | Shown in | Words |
|---|---|---|
| `sfx.room-title` | Simple | "Where it can play" |
| `sfx.room-sub` | Simple | "in a game, the part that goes quiet while it plays" |
| `sfx.room-title-pro` | Pro | "Room for effects, channel by bar" |
| `sfx.room-title-pro-short` | Pro, phone | "Room for effects" |
| `sfx.room-sub-pro` | Pro | "the channel the effect takes, least harm to the music" |
| `sfx.room-bytes` | Pro | "Room data {runs} bytes as runs, {packed} at two bits a frame" |
| `sfx.room.part-all` | Simple | "The {part} make room, every bar" (Chords, Drums); `sfx.room.part-all.one`: "The {part} makes room, every bar" (Tune, Bass) |
| `sfx.room.part-bars` | Simple | "The {part} make room, {n} bars"; `sfx.room.part-bars.one`: "The {part} makes room, {n} bars"; one bar: "..., 1 bar" |
| `sfx.room.free` | Simple | "free, {n} bars"; one bar: "free, 1 bar" (after `·` on the same line) |
| `sfx.room.free-key` | both | "free" (the key's grey swatch) |
| `sfx.room.short-all` | Simple, phone | "{part}, every bar" |
| `sfx.room.short` | Simple, phone | "{part}, {n} of {all} bars" |
| `sfx.room.changes` | Pro | "{n} changes"; one: "1 change" (after the channel shares, as "B 68% · C 27% · A 6% · 19 changes") |

**Reading.** Two new ids, `sfx.room.part-all.one` and `sfx.room.part-bars.one`, give the verb for one-word singular parts ("The Tune makes room"); the boards only show Chords and Drums. `sfx.room-sub`: "goes quiet" in place of "makes room", so the line says what is heard. `sfx.room.free`: a bar where the effect's channel is already silent, so no part has to give way.

### BV.6 Sound effects: hover help

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `sfx.list` | Sound effects | Short sounds a game plays over the music: jumps, coins, shots. Every song in this project can use them. Pro: the game starts one by its number. | | sound effect |
| `sfx.add` | Add an effect | Adds a new sound effect to the list and plays it. | | |
| `sfx.kinds` | Start from a kind | Each button makes a new effect of that kind in the chosen effect and plays it. Undo takes you back. | | |
| `sfx.kind.jump` | Jump | A short note that slides up. | | |
| `sfx.kind.coin` | Coin | Two quick bright notes, the second higher. | | |
| `sfx.kind.shot` | Shot | A note with hiss that drops fast and fades. | | noise |
| `sfx.kind.explosion` | Explosion | A long, rough hiss that rumbles away. | | noise |
| `sfx.kind.powerup` | Power-up | Notes that climb quickly, for picking up something good. | | |
| `sfx.kind.hit` | Hit | A short thump with a little hiss. | | noise |
| `sfx.draw` | Draw | Drag across a lane to draw it. Shift+drag draws a straight line. Every change plays. | | |
| `sfx.type` | Type | Shows each step's value to type. Simple: the loudness, the note and the hiss. Pro: volume 0 to F, tone period and noise period in hex. | | period |
| `sfx.hear` | Hear it | Plays the effect once. Pro: on the channel chosen beside it. | `frames` | |
| `sfx.hear-on` | Hear it on | The chip channel the effect is played on when you press Hear it. | | channel |
| `sfx.lane.loudness` | Loudness | How loud each step is. Taller is louder. Pro: Volume, 0 to F. | `volume` | volume |
| `sfx.lane.pitch` | Pitch | The note each step plays, from {from} to {to}. Pro: Tone, the period of each step. | `tonePeriod` | tone period |
| `sfx.lane.hiss` | Hiss | How rough the hiss is at each step. Taller is rougher and lower. Pro: Noise, period 00 to 1F. | `noisePeriod` | noise |
| `sfx.randomise` | Randomise | Makes a new effect of the same kind and plays it. Undo takes you back. | | |
| `sfx.mutate` | Change a little | Changes the effect a little and plays it, to try a near version. Undo takes you back. Pro: Mutate. | | |
| `sfx.shape.note` | Note | Turns the effect's note on or off. Off leaves only the hiss. Pro: Tone. | | tone |
| `sfx.shape.hiss-on` | Hiss | Turns the effect's hiss on or off. Off leaves only the note. Pro: Noise. | | noise |
| `sfx.shape.length` | Length | How long the effect lasts. | `frames` | frame |
| `sfx.shape.start` | Starts on | The note the effect starts on. | `tonePeriod` | |
| `sfx.shape.slide` | Slide | How far the note slides by the end, up or down. | `semitones` | slide |
| `sfx.shape.wobble` | Wobble | How far the note wobbles up and down while it plays. | `semitones` | vibrato |
| `sfx.shape.rise` | Fade in | How long the effect takes to reach full loudness. 0 starts at full. Pro: Attack. | `frames` | attack |
| `sfx.shape.hiss` | Hiss, start to end | How rough the hiss is at the start and at the end. Pro: Noise from, to. | `noisePeriod` | noise |
| `sfx.shape.loud` | Loudness | How loud the effect starts, and how loud it fades to by the end. Pro: Volume from, to. | `volume` | volume |
| `sfx.room-title` | Where it can play | In a game, the effect needs one of the chip's three voices while it plays. This shows, song by song, which part goes quiet for it. | | |
| `sfx.room-title-pro` | Room for effects | For each song, the channel the effect takes in each bar, picked to harm the music least, and how often it changes. The game reads this to know which channel to use. | | channel |
| `sfx.room-bytes` | Room data | The size of the room map the game needs, stored as runs or at two bits a frame. | `size` | |
| `sfx.room.changes` | {n} changes | How many times in the song the effect's channel changes from one to another. | | |
| `sfx.room.free-key` | free | A bar where the effect's voice is already silent, so no part has to go quiet. | | |

### BV.7 Notes for the build

- `{part}` is the part's name as the song shows it (Tune, Chords, Bass, Drums). On the phone the song name may be cut; the boards show "Mountain King".
- `songs.meta`'s `{time}` is the time signature, `{len}` the length as m:ss (A.1 Length).
- Pro effect values (Frames, Volume, Noise) are in hex where the app's own fields are.

---

## BW. Make a sound from these, save a sound as a WAV, what is playing here (11 December 2026, drafted while D0k was away; approved under his standing rule, confirmed by D0k 11 December 2026)

Boards: SND-029 Make a sound from these (Simple and Pro), SND-030 Save this sound as a WAV (Simple and Pro), EDT-025 What is playing here (Pro), desktop, tablet and phone on its side. The Pro boards also use the app's fixed tracker words (Volume, Pitch, Speed, Note, Sound, Ornament, Glide, Buzz, Noise), not listed.

### BW.1 Make a sound from these (SND-029)

| Id | Shown in | Words |
|---|---|---|
| `fromnotes.title` | both | "Make a sound from these" |
| `fromnotes.sub` | Simple | "{n} notes from the {part}, bar {bar}"; across bars: "{n} notes from the {part}, bars {from} to {to}" |
| `fromnotes.sub-pro` | Pro | "{n} notes · {ch} · rows {from} to {to} · {frames} frames" |
| `fromnotes.lane.loud` | Simple | "Loudness"; Pro shows the app's "Volume" |
| `fromnotes.lane.pitch` | both | "Pitch" |
| `fromnotes.hear` | both | "Hear" |
| `fromnotes.round` | both | "Playing round and round" (shown while Hear plays) |
| `fromnotes.how` | both | "How the new sound plays" |
| `fromnotes.same` | both | "Same on every note" |
| `fromnotes.follows` | both | "Follows the note" |
| `fromnotes.follows-note` | Simple | "Follows the note plays this little tune from whatever note you write. Same on every note suits drums and effects." |
| `fromnotes.follows-note-pro` | Pro | "Follows the note keeps the pitch as steps from the first note, {note} = 0. Same on every note keeps the periods as they are." |
| `fromnotes.name` | both | "Name" |
| `fromnotes.name-value` | both | "{part} run" (the name it starts with, as "Tune run") |
| `fromnotes.keep` | both | "Keep in My sounds" |
| `fromnotes.cancel` | both | "Cancel" |
| `fromnotes.make` | both | "Make" |
| `fromnotes.close` | both | (icon only) hover help "Close" |
| `fromnotes.where` | Simple | "Joins the sounds of this project. Your notes stay as they are." |
| `fromnotes.where-pro` | Pro | "Becomes instrument {nn}. The notes stay as they are." |

**Reading.** `fromnotes.where` and `.where-pro`: the stand-ins said "this song's sounds" and "instrument 08 of this song", but the Songs board says every song in a project shares its sounds, so the words name the project (Simple) and leave the song out (Pro). `fromnotes.follows-note-pro`: "C-5 = 0" on the board is read as the first chosen note, so it becomes `{note}`. `fromnotes.name-value`: "Tune run" is read as the part's name plus "run".

### BW.2 Make a sound from these: hover help

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `fromnotes.title` | Make a sound from these | Turns the chosen notes into one new sound that plays them as a little tune, round and round. Your notes stay as they are. | | |
| `fromnotes.lane.loud` | Loudness | How loud the new sound is at each moment, taken from the chosen notes. Pro: Volume. | `volume` | volume |
| `fromnotes.lane.pitch` | Pitch | The pitch of the new sound at each moment, taken from the chosen notes. The line above marks where it loops. | `semitones` | loop |
| `fromnotes.hear` | Hear | Plays the new sound round and round, as it will play in a song. Press again to stop. | `frames` | |
| `fromnotes.same` | Same on every note | The sound plays these exact pitches whatever note you write. Suits drums and effects. Pro: the periods are kept as they are. | | period |
| `fromnotes.follows` | Follows the note | The sound plays this little tune starting from whatever note you write, higher or lower. Pro: pitch kept as steps from the first note. | `semitones` | |
| `fromnotes.name` | Name | The new sound's name, as the sounds list shows it. | | |
| `fromnotes.keep` | Keep in My sounds | Also keeps the new sound in My sounds, to use in other projects. | | my sounds |
| `fromnotes.make` | Make | Makes the sound and adds it to this project's sounds. Pro: as instrument {nn}. Undo takes it away. | | instrument |

### BW.3 Save this sound as a WAV (SND-030)

| Id | Shown in | Words |
|---|---|---|
| `soundwav.title` | both | "Save this sound as a WAV" |
| `soundwav.sound` | Simple | "{sound} · the {part}'s sound" (as "Flute · the Tune's sound") |
| `soundwav.sound` | Pro | "{nn} {sound}" (as "01 Lead square") |
| `soundwav.notes` | Pro | "Notes" |
| `soundwav.one` | Pro | "One note" |
| `soundwav.range` | Pro | "A range of notes" |
| `soundwav.note` | both | "Note" (with minus and plus beside it) |
| `soundwav.note-hint` | both | "every change plays" |
| `soundwav.from` | Pro | "From" |
| `soundwav.to` | Pro | "to" |
| `soundwav.length` | both | "Length" |
| `soundwav.seconds` | Simple | "{n} seconds"; one: "1 second"; Pro: "{s} s · {frames} fr" (as "2.00 s · 100 fr") |
| `soundwav.loop-min` | Pro | "Looping sounds, at least" |
| `soundwav.loop-note` | Pro | "A sound that loops never ends by itself: its file is at least this long. A sound that ends sooner is cut at Length." |
| `soundwav.machine` | both | "Machine" |
| `soundwav.zx128` | Simple | "Spectrum 128K"; Pro "128K · {clock} MHz" (as "128K · 1.7734 MHz") |
| `soundwav.pentagon` | Simple | "Pentagon"; Pro "Pentagon · {clock} MHz" (as "Pentagon · 1.75 MHz") |
| `soundwav.file` | both | "One file, {name}, about {size} KB" |
| `soundwav.files-pro` | Pro | "{n} files, one a note: {first} to {last} · {rate} Hz · 16-bit · stereo · about {size} MB" |
| `soundwav.files-short` | Pro, phone | "{n} files, one a note · about {size} MB" |
| `soundwav.hear` | both | "Hear" |
| `soundwav.cancel` | both | "Cancel" |
| `soundwav.save` | both | "Save" |

**Reading.** `soundwav.loop-min` and `.loop-note` are on the Pro boards only, so they are Pro only. `soundwav.files-pro` says "stereo" as drawn; the files are stereo, as song export, the sound in the centre (ruled 11 December 2026). `{name}`, `{first}` and `{last}` are file names as "Flute C5.wav", "Lead square C-3.wav".

### BW.4 Save this sound as a WAV: hover help

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `soundwav.title` | Save this sound as a WAV | Saves this sound playing one note, or a range of notes in Pro, as a sound file any music program can open. | | WAV |
| `soundwav.note` | Note | The note the sound plays in the file. Every change plays it. | `tonePeriod` | |
| `soundwav.one` | One note | Saves one file, the sound playing one note. | | |
| `soundwav.range` | A range of notes | Saves one file for each note from the first to the last, for a sampler. | | |
| `soundwav.length` | Length | How long each file is. A sound that ends sooner is cut here. | `frames` | |
| `soundwav.loop-min` | Looping sounds, at least | A sound that loops never ends by itself, so its file is at least this long. | `frames` | loop |
| `soundwav.machine` | Machine | The machine the sound is played on. A Pentagon's chip runs at a slightly different speed, so the same note is a little lower. | `clock` | clock |
| `soundwav.hear` | Hear | Plays the sound as it will be saved: the note, the length and the machine. | | |
| `soundwav.save` | Save | Saves the file, or one file for each note. | `size` | |

### BW.5 What is playing here (EDT-025, Pro)

| Id | Shown in | Words |
|---|---|---|
| `playinghere.tab` | Pro | "Playing here" (the tab beside Inspector) |
| `playinghere.title` | Pro | "What is playing here" (the sheet's title on tablet and phone; the hover title) |
| `playinghere.where` | Pro | "Row {row} · pattern {pattern} · position {position}" |
| `playinghere.which` | Pro | "Show" (the switch's name; on screen only its two choices) |
| `playinghere.this` | Pro | "This channel" |
| `playinghere.all` | Pro | "Every channel" |
| `playinghere.shared` | Pro | "Whole chip" |
| `playinghere.cursor` | Pro | "cursor" (beside the cursor's channel name) |
| `playinghere.go` | Pro | (the row badge) hover help "Set on row {row}. Click to go there." |
| `playinghere.none` | Pro | "No lanes, moves or on/off switches in force here" |
| `playinghere.carry` | Pro | "Play from here starts with all of this." |

**Reading.** `playinghere.none`: read as "the sound lanes, moves and on/off switches of the channel have nothing running at this row"; worded as one sentence in place of the stand-in's list. `playinghere.go`: the badge is the row each value was last set on.

### BW.6 What is playing here: hover help

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `playinghere.tab` | What is playing here | Everything in force at the cursor: the sound, ornament, volume, glide and buzz on each channel, and the speed, buzz and noise the whole chip shares. Play from here starts with all of it. | | |
| `playinghere.which` | Show | This channel shows only the cursor's channel; Every channel shows all of them. | | |
| `playinghere.shared` | Whole chip | Settings all channels share at this row: the speed, the buzz period and the noise period. | `speed`; `envPeriod`; `noisePeriod` | buzz, noise |
| `playinghere.go` | Go to row {row} | Moves the cursor to the row where this value was set. | | |

### BW.7 Notes for the build

- Each value line in What is playing here uses the existing hover cards for its field (Speed, Volume, Noise and so on), so no new card text is needed for them.
- `fromnotes.close` and the SND-030 box's close button use the app's existing "Close".

### BW.8 Counts

| Board set | Stand-in ids | Words given | With hover help | New ids added |
|---|---|---|---|---|
| Songs in this project and sound effects | 95 | 95 | 50 | 2 (`sfx.room.part-all.one`, `sfx.room.part-bars.one`) |
| Three additions | 53 | 53 | 22 | 0 |
| Total | 148 | 148 | 72 | 2 |

Counts of hover help are the rows of BV.2, BV.6, BW.2, BW.4 and BW.6 [C: 18 + 32 = 50; 9 + 9 + 4 = 22].

### BW.9 Mapping table: stand-in to final id

Every final id is the stand-in with `placeholder.` taken off. No other change to any id.

| Stand-in | Final id |
|---|---|
| `placeholder.sfx.add` | `sfx.add` |
| `placeholder.sfx.draw` | `sfx.draw` |
| `placeholder.sfx.draw-type` | `sfx.draw-type` |
| `placeholder.sfx.hear` | `sfx.hear` |
| `placeholder.sfx.hear-on` | `sfx.hear-on` |
| `placeholder.sfx.kind.coin` | `sfx.kind.coin` |
| `placeholder.sfx.kind.explosion` | `sfx.kind.explosion` |
| `placeholder.sfx.kind.hit` | `sfx.kind.hit` |
| `placeholder.sfx.kind.jump` | `sfx.kind.jump` |
| `placeholder.sfx.kind.powerup` | `sfx.kind.powerup` |
| `placeholder.sfx.kind.shot` | `sfx.kind.shot` |
| `placeholder.sfx.kinds` | `sfx.kinds` |
| `placeholder.sfx.lane.hiss` | `sfx.lane.hiss` |
| `placeholder.sfx.lane.hiss-sub` | `sfx.lane.hiss-sub` |
| `placeholder.sfx.lane.loudness` | `sfx.lane.loudness` |
| `placeholder.sfx.lane.pitch` | `sfx.lane.pitch` |
| `placeholder.sfx.list` | `sfx.list` |
| `placeholder.sfx.list-note` | `sfx.list-note` |
| `placeholder.sfx.list-note-pro` | `sfx.list-note-pro` |
| `placeholder.sfx.meta` | `sfx.meta` |
| `placeholder.sfx.mutate` | `sfx.mutate` |
| `placeholder.sfx.mutate-simple` | `sfx.mutate-simple` |
| `placeholder.sfx.phone-sub` | `sfx.phone-sub` |
| `placeholder.sfx.randomise` | `sfx.randomise` |
| `placeholder.sfx.room-bytes` | `sfx.room-bytes` |
| `placeholder.sfx.room-sub` | `sfx.room-sub` |
| `placeholder.sfx.room-sub-pro` | `sfx.room-sub-pro` |
| `placeholder.sfx.room-title` | `sfx.room-title` |
| `placeholder.sfx.room-title-pro` | `sfx.room-title-pro` |
| `placeholder.sfx.room-title-pro-short` | `sfx.room-title-pro-short` |
| `placeholder.sfx.room.changes` | `sfx.room.changes` |
| `placeholder.sfx.room.free` | `sfx.room.free` |
| `placeholder.sfx.room.free-key` | `sfx.room.free-key` |
| `placeholder.sfx.room.part-all` | `sfx.room.part-all` |
| `placeholder.sfx.room.part-bars` | `sfx.room.part-bars` |
| `placeholder.sfx.room.short` | `sfx.room.short` |
| `placeholder.sfx.room.short-all` | `sfx.room.short-all` |
| `placeholder.sfx.settings-pro` | `sfx.settings-pro` |
| `placeholder.sfx.shape-note` | `sfx.shape-note` |
| `placeholder.sfx.shape-note-pro` | `sfx.shape-note-pro` |
| `placeholder.sfx.shape-open` | `sfx.shape-open` |
| `placeholder.sfx.shape-title` | `sfx.shape-title` |
| `placeholder.sfx.shape-title-pro` | `sfx.shape-title-pro` |
| `placeholder.sfx.shape.hiss` | `sfx.shape.hiss` |
| `placeholder.sfx.shape.hiss-on` | `sfx.shape.hiss-on` |
| `placeholder.sfx.shape.hiss-val` | `sfx.shape.hiss-val` |
| `placeholder.sfx.shape.length` | `sfx.shape.length` |
| `placeholder.sfx.shape.loud` | `sfx.shape.loud` |
| `placeholder.sfx.shape.loud-val` | `sfx.shape.loud-val` |
| `placeholder.sfx.shape.note` | `sfx.shape.note` |
| `placeholder.sfx.shape.off` | `sfx.shape.off` |
| `placeholder.sfx.shape.rise` | `sfx.shape.rise` |
| `placeholder.sfx.shape.slide` | `sfx.shape.slide` |
| `placeholder.sfx.shape.slide-down` | `sfx.shape.slide-down` |
| `placeholder.sfx.shape.start` | `sfx.shape.start` |
| `placeholder.sfx.shape.wobble` | `sfx.shape.wobble` |
| `placeholder.sfx.show-more` | `sfx.show-more` |
| `placeholder.sfx.status` | `sfx.status` |
| `placeholder.sfx.status-pro` | `sfx.status-pro` |
| `placeholder.sfx.type` | `sfx.type` |
| `placeholder.songs.add` | `songs.add` |
| `placeholder.songs.back` | `songs.back` |
| `placeholder.songs.copy` | `songs.copy` |
| `placeholder.songs.copy-open` | `songs.copy-open` |
| `placeholder.songs.first` | `songs.first` |
| `placeholder.songs.hint` | `songs.hint` |
| `placeholder.songs.menu.down` | `songs.menu.down` |
| `placeholder.songs.menu.help` | `songs.menu.help` |
| `placeholder.songs.menu.open` | `songs.menu.open` |
| `placeholder.songs.menu.play` | `songs.menu.play` |
| `placeholder.songs.menu.rename` | `songs.menu.rename` |
| `placeholder.songs.menu.up` | `songs.menu.up` |
| `placeholder.songs.meta` | `songs.meta` |
| `placeholder.songs.more` | `songs.more` |
| `placeholder.songs.open` | `songs.open` |
| `placeholder.songs.open-now` | `songs.open-now` |
| `placeholder.songs.phone-sub` | `songs.phone-sub` |
| `placeholder.songs.play` | `songs.play` |
| `placeholder.songs.set` | `songs.set` |
| `placeholder.songs.set-button` | `songs.set-button` |
| `placeholder.songs.set-button-pro` | `songs.set-button-pro` |
| `placeholder.songs.set-pro` | `songs.set-pro` |
| `placeholder.songs.set-title` | `songs.set-title` |
| `placeholder.songs.set-title-pro` | `songs.set-title-pro` |
| `placeholder.songs.shared` | `songs.shared` |
| `placeholder.songs.shared-effects` | `songs.shared-effects` |
| `placeholder.songs.shared-open` | `songs.shared-open` |
| `placeholder.songs.shared-pro` | `songs.shared-pro` |
| `placeholder.songs.shared-short` | `songs.shared-short` |
| `placeholder.songs.shared-title` | `songs.shared-title` |
| `placeholder.songs.status` | `songs.status` |
| `placeholder.songs.status-pro` | `songs.status-pro` |
| `placeholder.songs.sub` | `songs.sub` |
| `placeholder.songs.sub-pro` | `songs.sub-pro` |
| `placeholder.songs.title` | `songs.title` |
| `placeholder.fromnotes.cancel` | `fromnotes.cancel` |
| `placeholder.fromnotes.close` | `fromnotes.close` |
| `placeholder.fromnotes.follows` | `fromnotes.follows` |
| `placeholder.fromnotes.follows-note` | `fromnotes.follows-note` |
| `placeholder.fromnotes.follows-note-pro` | `fromnotes.follows-note-pro` |
| `placeholder.fromnotes.hear` | `fromnotes.hear` |
| `placeholder.fromnotes.how` | `fromnotes.how` |
| `placeholder.fromnotes.keep` | `fromnotes.keep` |
| `placeholder.fromnotes.lane.loud` | `fromnotes.lane.loud` |
| `placeholder.fromnotes.lane.pitch` | `fromnotes.lane.pitch` |
| `placeholder.fromnotes.make` | `fromnotes.make` |
| `placeholder.fromnotes.name` | `fromnotes.name` |
| `placeholder.fromnotes.name-value` | `fromnotes.name-value` |
| `placeholder.fromnotes.round` | `fromnotes.round` |
| `placeholder.fromnotes.same` | `fromnotes.same` |
| `placeholder.fromnotes.sub` | `fromnotes.sub` |
| `placeholder.fromnotes.sub-pro` | `fromnotes.sub-pro` |
| `placeholder.fromnotes.title` | `fromnotes.title` |
| `placeholder.fromnotes.where` | `fromnotes.where` |
| `placeholder.fromnotes.where-pro` | `fromnotes.where-pro` |
| `placeholder.playinghere.all` | `playinghere.all` |
| `placeholder.playinghere.carry` | `playinghere.carry` |
| `placeholder.playinghere.cursor` | `playinghere.cursor` |
| `placeholder.playinghere.go` | `playinghere.go` |
| `placeholder.playinghere.none` | `playinghere.none` |
| `placeholder.playinghere.shared` | `playinghere.shared` |
| `placeholder.playinghere.tab` | `playinghere.tab` |
| `placeholder.playinghere.this` | `playinghere.this` |
| `placeholder.playinghere.title` | `playinghere.title` |
| `placeholder.playinghere.where` | `playinghere.where` |
| `placeholder.playinghere.which` | `playinghere.which` |
| `placeholder.soundwav.cancel` | `soundwav.cancel` |
| `placeholder.soundwav.file` | `soundwav.file` |
| `placeholder.soundwav.files-pro` | `soundwav.files-pro` |
| `placeholder.soundwav.files-short` | `soundwav.files-short` |
| `placeholder.soundwav.from` | `soundwav.from` |
| `placeholder.soundwav.hear` | `soundwav.hear` |
| `placeholder.soundwav.length` | `soundwav.length` |
| `placeholder.soundwav.loop-min` | `soundwav.loop-min` |
| `placeholder.soundwav.loop-note` | `soundwav.loop-note` |
| `placeholder.soundwav.machine` | `soundwav.machine` |
| `placeholder.soundwav.note` | `soundwav.note` |
| `placeholder.soundwav.note-hint` | `soundwav.note-hint` |
| `placeholder.soundwav.notes` | `soundwav.notes` |
| `placeholder.soundwav.one` | `soundwav.one` |
| `placeholder.soundwav.pentagon` | `soundwav.pentagon` |
| `placeholder.soundwav.range` | `soundwav.range` |
| `placeholder.soundwav.save` | `soundwav.save` |
| `placeholder.soundwav.seconds` | `soundwav.seconds` |
| `placeholder.soundwav.sound` | `soundwav.sound` |
| `placeholder.soundwav.title` | `soundwav.title` |
| `placeholder.soundwav.to` | `soundwav.to` |
| `placeholder.soundwav.zx128` | `soundwav.zx128` |

### BW.10 Readings and ids whose meaning was unclear

1. `songs.copy-open`: copies the open song (as the id says), though the desktop board has another song chosen. If it should copy the chosen song, the words become "Copy the chosen song" and the hover help changes to match.
2. `songs.first`: the boards do not show what "plays first" means beyond being first in the list (first when the file is loaded by itself? number 00 in the set?). The hover help says only "first in the list".
3. `songs.play`: read as playing that song from its start without opening it; the board does not show whether it carries on into the next song.
4. `sfx.kinds`: read as replacing the chosen effect with a new one of that kind (Undo takes you back), not adding a new effect. The kind hover lines (jump slides up, coin two notes, and so on) describe the usual sound of each kind; check them against what the generator makes.
5. `sfx.hear-on`: read as choosing the channel Hear it plays the effect on; the board does not say whether the music plays with it.
6. `sfx.room-bytes`: read as the two sizes of the room map the game needs; the board does not say which form the export uses.
7. `playinghere.none`: read as nothing from the sound lanes, moves (SND-027, EDT-021) or on/off switches running at this row.
8. `fromnotes.where`, `.where-pro`: "this song" changed to the project (sounds are shared by every song), and the fixed "instrument 08" to `{nn}`.
9. Words changed from the stand-ins beyond filling braces: `sfx.shape-title-pro` ("Effect settings"), `sfx.shape.rise` ("Fade in"), `sfx.shape.loud` Pro ("Volume from, to"), `sfx.shape-note-pro`, `sfx.room-sub`, `fromnotes.where`, `fromnotes.where-pro`, `playinghere.none`, `playinghere.go` (now hover help only).

## BX. PT3 words, the counter line's way and the ten-starter Start screen (11 December 2026)

Final words for the stand-ins the build left after D0k's PT3 rule of 10 December 2026 (EXP-012: PT3 is offered only for songs written for PT3) and the live check of "Keep this song PT3-compatible"; the counter line's way in the Pro lanes panel; and the Start screen's wording fixes that came with the boards approved by D0k on 11 December 2026 (desktop-78, desktop-79, tablet-57, tablet-58, phone-55 to phone-58). Pro wording first, Simple second, as section AC. Ids are the string table's; none is new except where BX.7 says so.

Simple words follow section P: an ornament is a "chord pattern", a pattern is a "block", a sample is a "sound".

### BX.1 The export's PT3 lines (`pt3.export.*`)

New or changed:

| Id | Pro | Simple |
|---|---|---|
| `pt3.export.not-written` | This song isn't written for PT3, so .pt3 is off: | This song uses {app}'s own ways of making music, which a PT3 file can't hold, so it can't be saved as PT3. |
| `pt3.export.tile-off` | Can't be saved as PT3. The reasons are listed below. | Can't be saved as PT3. Why? |
| `pt3.export.tuning.one` | Notes are written 1 semitone {way} and the file names note table {t}, so that it sounds the same in other players. Largest difference in pitch: {c} cents. | The notes are stored a little differently in the PT3 file so that it sounds the same in other programs. You don't need to do anything. |
| `pt3.export.tuning-far` | Some notes will be out of tune in other PT3 players: {notes} (up to {c} cents). The PT3 file is still saved. For exact tuning, save as .xay or .tap. | A few notes may sound out of tune in other programs. The PT3 file is still saved. For exact tuning, save it for the Spectrum instead. |

`pt3.export.tile-off`, Pro: the tile is also off for a song not written for PT3, which PT3 could perhaps play, so the line gives the reason that applies.

Settled earlier and unchanged: `pt3.export.fits`, `.fits-tuned`, `.not-fit`, `.not-fit-next` (section AC); `pt3.export.hear`, `.working`, `.nearest` (section P.1); `pt3.export.tuning` (Q.2, its `{higher/lower}` being the string table's `{way}`); `pt3.export.tuning-unmoved`, `.volume-other` (Q.4); `pt3.export.volume-older`, `.volume-own` (Q.2); `pt3.export.title-long`, `.author-long`, `.plain-letters` (as the string table holds them). `pt3.export.nearest` is not shown by the export: no approximated PT3 is written (EXP-012). It stays only for the fitter's own tests.

### BX.2 Why a song is not offered PT3, or does not fit it (`pt3.reason.*`)

The four `written-*` reasons follow `pt3.export.not-written`; the others follow `pt3.export.not-fit` (section AC).

| Id | Pro | Simple |
|---|---|---|
| `pt3.reason.written-parts` | It is written in Simple's parts (the Tune, Chords, Bass, drums and the rest), which PT3 does not have. | It is built from parts, which PT3 files don't have. |
| `pt3.reason.written-columns` | It uses extra columns or the virtual channel, which PT3 does not have. | It has extra notes that {app} fits in between the chip's three voices, which PT3 files can't do. |
| `pt3.reason.written-moves` | It uses vibrato or moves, which PT3 cannot hold. | Some notes have movement added, which PT3 files can't hold. |
| `pt3.reason.written-lanes` | It uses lane sounds; PT3 holds table sounds only. | It uses sounds built in a way PT3 files can't hold. |
| `pt3.reason.between-lines.one` | 1 change falls between lines ({part}), which PT3 can't place. | Some {part} sounds change between steps, which PT3 can't do. |
| `pt3.reason.sample-length.one` | 1 sound is longer than PT3's {max} lines. | Some sounds are too long for PT3. |
| `pt3.reason.notes.one` | 1 note is outside C-1 to B-8. | Some notes are too high or too low for PT3. |

Settled earlier and unchanged (section AC): `pt3.reason.between-lines`, `.samples`, `.ornaments`, `.sample-length`, `.notes`, `.length`, `.showcase`.

### BX.3 The live marks of "Keep this song PT3-compatible" (`pt3.mark.*`)

Shown beside the cell, block or sound that stops the song saving as PT3, while the Pro song setting "Keep this song PT3-compatible" is on (EXP-012). The setting is Pro's, so the Simple forms show only where Simple shows a song made in Pro.

| Id | Pro | Simple |
|---|---|---|
| `pt3.mark.parts` | Written in Simple's parts, which PT3 does not have. | PT3 files have no parts. |
| `pt3.mark.columns` | Extra columns and the virtual channel are not in PT3. | PT3 files can't fit extra notes in between. |
| `pt3.mark.move` | PT3 cannot hold this vibrato or move. | PT3 files can't hold this movement. |
| `pt3.mark.lane` | A lane sound: PT3 holds table sounds only. | PT3 files can't hold this sound. |
| `pt3.mark.lane-unfit` | No PT3 sample plays this lane sound exactly. | PT3 files can't play this sound exactly. |
| `pt3.mark.sample-length` | This sample is {n} lines; PT3 holds {max}. | This sound is too long for PT3. |
| `pt3.mark.ornament-length` | This ornament is {n} steps; PT3 holds {max}. | This chord pattern is too long for PT3. |
| `pt3.mark.note-low` | This note is below C-1, the lowest PT3 holds. | This note is too low for PT3. |
| `pt3.mark.note-high` | This note is above B-8, the highest PT3 holds. | This note is too high for PT3. |
| `pt3.mark.effect-value` | PT3 cannot hold this effect's value. | PT3 can't hold this setting. |
| `pt3.mark.pattern-rows` | This pattern is {n} rows; PT3 holds {max}. | This block is too long for PT3. |
| `pt3.mark.patterns` | The song has {n} patterns; PT3 holds {max}. | The song has more blocks than one PT3 file holds. |
| `pt3.mark.positions` | The song has {n} positions; PT3 holds {max}. | The song is too long for one PT3 file. |
| `pt3.mark.samples` | The song has {n} samples; PT3 holds {max}. | The song uses more sounds than PT3 holds. |
| `pt3.mark.ornaments` | The song has {n} ornaments; PT3 holds {max}. | The song uses more chord patterns than PT3 holds. |
| `pt3.mark.chips` | PT3 holds one chip; this song uses {n}. | PT3 files are for one sound chip. |
| `pt3.mark.rate` | PT3 always plays 50 times a second; this song is set to {n}. | PT3 files always play at the normal speed. This song uses a faster setting. |
| `pt3.mark.virtual-parts` | PT3 has three channels and no virtual parts. | PT3 files have room for three parts only. |
| `pt3.mark.speed` | Speed must be 1 to 255; this song's is {n}. | This song's tempo setting is outside what PT3 can store. |
| `pt3.mark.invalid` | This song has a fault, so it cannot be checked for PT3. | Something in this song is broken, so it can't be checked for PT3. |

`pt3.mark.rate` and `pt3.mark.speed` use the words of section P.1 (`pt3.limit.rate`, `pt3.limit.speed`). `pt3.mark.ornaments` counts the ornaments besides the empty one, as the check does.

### BX.4 Hover help

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `pt3.export.tile-off` | PT3 | This song can't be saved as a PT3 file; the list below says why. Every Spectrum file plays it exactly. Pro: PT3 is offered for songs written in the tracker with only what PT3 holds, and for imported songs that fit it exactly. | | PT3 |
| `pt3.export.not-fit` | No PT3 for this song | Why this song can't be saved as a PT3 file. Save it for the Spectrum instead: it plays exactly the same there. | | PT3 |
| `lane.way.counterInGaps` | Counter line in gaps | Plays the counter line only where a voice is free for a note's whole length, in its own sound without hiss or buzz, so no other part is made quieter. A note with no free voice is left out. Off: the counter line is not heard. | | |

### BX.5 The counter line's way (Pro lanes panel)

The way that plays the counter line (a fifth line of notes a block may keep beside the four parts). It is on the Tune's list of ways and is off to start with. When it is on, each counter note plays whole and on time in a voice free for the note's whole length: the voice the note before used if it is free, else A, B, then C. The note sounds on past its written end while that voice stays free, until the next counter note starts. It plays in the counter line's own sound (the Tune's unless it has one), without hiss and with a buzz sound's Lite version, so the one hiss and the one buzz stay the other parts'. A note with no free voice is left out. When the way is off, every counter note is left out.

| Id | Wording |
|---|---|
| `lane.way.counterInGaps` | Counter line in gaps |
| `lane.way.counterInGaps-help` | The counter line plays where a voice is free for a note's whole length, without hiss or buzz. Off: it is not heard. |

### BX.6 The Start screen with ten starters

All ten starters are shown at once; `start.more-styles` and `start.fewer-styles` are not shown (section AL). The Demo tune and Drum and bass lines lose "arpeggio" and "noise", keeping what they say (D0k's ruling with the boards, 11 December 2026). The Sci-fi and Italo disco lines keep the sound family's name, as ruled.

| Id | Words |
|---|---|
| `start.style.demoTune.sounds` | Buzz bass and rippling chords |
| `start.style.drumAndBass.feel` | Fast broken beats on the hiss, deep buzz bass |

**The Empty card** (D0k, 11 December 2026): when Empty is chosen, the card shows one button only, `starter.empty` "Start empty". "Start with {style}" is not shown for it. Empty has no tune, drums or chords to keep, so the hover help of section BR ("The same sounds, drums, chords and tempo, with no tune") does not fit it. On the Empty card the hover help is:

| Help id | Title | What it does | Real units | Terms |
|---|---|---|---|---|
| `starter.empty.blank` | Start empty | Starts a new song with nothing written, ready for your own notes. | | |

### BX.7 Notes for the build

- New id: `starter.empty.blank` (BX.6), the Empty card's hover help. Every other id in BX is already in the string table or the help stand-ins.
- The first-start choice's line "An 8-step first tune" (section BG, `start-choice.new.points` and `.points.touch`) changes in the string table too.
- Counts: string rows given words in BX.1 to BX.3 and BX.5: 4 + 7 + 20 + 2 = 33 [C]; hover help rows in BX.4 and BX.6: 3 + 1 = 4 [C]; Start words in BX.6: 2 [C].


## BY. The one keyboard (24 December 2026, board desktop-215b, approved)

| Id | Words | Hover help |
|---|---|---|
| `keyboard.button` | Keyboard | Shows the keys on screen, under the work area. Click them or use the computer keys: they do what Keys says. |
| `keyboard.range` | {from} to {to} | |
| `keyboard.size` | Size | How tall the keys are. |
| `keyboard.size.small` | Small | |
| `keyboard.size.medium` | Medium | |
| `keyboard.size.large` | Large | |
| `keyboard.size.smaller` | Smaller | |
| `keyboard.size.larger` | Larger | |
| `keyboard.line.write` | keys write notes at the cursor, then move it on by Step | |
| `keyboard.line.computer` | your computer keys play these keys too | |
| `keyboard.line.record` | play along after the one-bar count-in; notes go into Tune | |
| `keyboard.line.record-part` | Notes go into the chosen part | |
| `keyboard.line.sound` | Plays the sound · writes nothing | |
| `keys.key.keyboard-show` | Alt+K | |
| `keys.action.keyboard-show` | Show or hide the keyboard | |
| `keys.card.title` | Keys: what your keys do | |
| `keys.card.try` | keys only sound, nothing is written. | |
| `keys.card.write` | keys write notes at the cursor, then move it on by Step. | |
| `keys.card.record` | play along after a one-bar count-in; notes are written in time. | |
| `keys.card.devices` | Works for the computer keys, the touch keyboard and a MIDI keyboard. | |
| `record.some-left-out` | Recorded {n} notes into {channel}. {m} had no room and were left out: {why} | |
| `record.some-left-out.one-in` | Recorded 1 note into {channel}. {m} had no room and were left out: {why} | |
| `record.some-left-out.one-out` | Recorded {n} notes into {channel}. 1 had no room and was left out: {why} | |
| `record.some-left-out.one-both` | Recorded 1 note into {channel}. 1 had no room and was left out: {why} | |

Removed with the old keyboards: `studio.keyboard.hint`, `studio.keys.touch-hint`, `studio.octave` (the dock's own Octave is used), `layout.timeline.keys`.

## BZ. Game effects from song instruments: refusals (24 December 2026)

| Id | Words |
|---|---|
| `export.effects.instrument-buzz` | {effect} uses the buzz, so it can't be a game effect. |
| `export.effects.pitch-table` | {effect} moved {shift} notes goes past the song's notes. Make its range smaller, or export it at a fixed pitch. |
| `export.effects.pitch-range` | The range of {effect} must include 0, the pitch it was made at. |
| `export.effects.instrument-none` | {effect} names no instrument. Pick one, or remove the effect. |
| `export.effects.length` | {effect} has no length. Give it at least one frame. |
| `export.effects.silent` | {effect} makes no sound, so there is nothing to play. |
| `export.effects.period` | {effect} moved {shift} notes needs a pitch the chip can't play. Make its range smaller. |
| `export.effects.offset` | {effect} moved {shift} notes can't keep its slide or vibrato in range. Make its range smaller. |

## CA. Keeping a game or demo in time with the music: events and steady chip timing (30 December 2026)

D0k (30 December 2026): "ensure both methods are full documented in the help material and manuals, these features are instantly useless if no one knows how to use or access them". Events say WHICH FRAME something happens on; steady chip timing fixes WHEN INSIDE THE FRAME the chip is written. The full how-to is the machine guide, sections 5 and 7a; these rows are the in-app side. The setting's place on screen waits for its board.

Export setting (Game extras group, beside Music volume and fade):

| Id | Words |
|---|---|
| `export.game.steady` | Steady chip timing |
| `export.game.steady-help` | Writes the sound chip at the same moment in every frame, for screen effects that need exact timing, such as border stripes. The music and its events come one frame (20 ms) later. Adds no bytes. Off unless you need it. |
| `export.game.steady-in` | Steady chip timing: on. Play writes the chip first, at the same point in every call. |
| `asm.steady` | Steady chip timing: on. Play writes the chip at its start, from the values worked out in the call before; sound and events come one frame later, together. |
| `asm.steady-off` | Steady chip timing: off. Play writes the chip at the end of its own work, so the moment moves a little from frame to frame. |
| `export.game.timing-more` | Keep pictures in time with the music: see "Events and steady timing" in the machine guide. |

Hover help:

| Help id | Title | What it does |
|---|---|---|
| `export.game.steady` | Steady chip timing | The chip is written at the same point in every frame, whatever the music is doing. Use it only when your own code changes the screen at an exact moment inside a frame. To know WHICH frame a beat or a change happens on, use event markers instead: they work with this off. Costs 13 T-states a frame and no bytes. |

Glossary (with the † entries at the top of this file):

| Term † | Also | What it means | More |
|---|---|---|---|
| Event marker † | event, Ev | A value 01 to FF put on a row (Pro, the Ev column) that your program reads while the music plays, to know which frame something happens on: a beat, a drop, the end of a part. | Saved only in the .asm and binary. The machine guide, section 5, shows the bytes and a short example. |
| Steady chip timing † | steady writes | An export setting, off by default, that makes the player write the sound chip at the same moment in every frame. For effects timed inside a frame; the music comes one frame later. | The machine guide, section 7a. Events say which frame; steady timing says when in the frame. |

## CB. The one player in Save as and Settings (30 December 2026)

Every Spectrum export uses the one complete player (EXP-044). These replace every ready-check line that named a form, a player or a trimmed player.

| Id | Words |
|---|---|
| `export.form.one` | Uses {app}'s one player: {n} bytes, the same in every export for this machine. |
| `export.form.one-set` | One copy of {app}'s player for all {count} songs: {n} bytes. |
| `export.form.one-tape` | The tape adds {m} bytes that start the music and stop it on ENTER, SPACE or BREAK. |
| `export.busy` | Checking the files... |

The ready check shows `export.form.one` once, with the player's own size (the game build's), for every file ticked; a tape adds `export.form.one-tape` below it. Every "Fits" line and every line that belongs to one file starts with that file's ending (for example ".tap: Fits...") so two lines never look alike (31 December 2026, review of the Save as screenshot). The same goes for the address boxes in section 2: each file's group of boxes starts with its file ending (".tap", ".asm"), so the two "Song address" boxes never look alike. While the ready check is worked out, `export.busy` shows in its place (1 January 2027).

Retired with the compact and stream players (remove the strings, their help and any setting that chose between them): `export.form.stream`, `export.form.stream-cannot`, `export.form.stream-big`, `export.form.trimmed`, the Smallest / Quickest player choice, the Smallest / Compact (XAY) / Stream form choice in Save as and its "song form for all work" in Settings > Files, and every ready-check line in sections K, Q, S.4, T and AG that says which form or player was picked or why. Share's "nearest form" offer stays only if it is about something other than the Spectrum player form; if it is about that form, it goes too.

## CC. The screens block: imported songs, every view, note ends, Play over, repeats, Reverse, undo steps (1 January 2027)

Words for the screens block. Simple and Pro say the same unless a Simple or Pro form is given. Every fill-in is the name the user sees ("Tune", "Snare", "Chords"), never a stored key. {app} is the name.

### CC.1 Imported songs in Simple view (`imported.*`)

| Id | Words |
|---|---|
| `imported.part.lead` | "Lead" |
| `imported.part.bass` | "Bass" |
| `imported.part.chords` | "Chords" |
| `imported.part.drums` | "Drums" |
| `imported.part.joined` | "{a} and {b}" (as "Bass and drums": the second name in lower case) |
| `imported.part.numbered` | "{name} {n}" (as "Lead 2") |
| `imported.part.channel` | "Channel {letter}" (only for a channel with no notes, which has no part of its own) |
| `imported.drums-inside` | "This song's drums are inside its parts."; hover help "This song came from a tracker, so its drum hits sit inside the parts that play them. The drum boxes show and change them where they are." |
| `imported.show-part` | "Show {part}"; hover help "Opens the part that holds most of this song's drum hits." |
| `imported.one-note` | "A part plays one note at a time: this step already has one. Try {parts}." |
| `imported.one-note.none` | "A part plays one note at a time: this step already has one." |
| `imported.or` | " or " (joins the last two part names in `imported.one-note`: "Try Bass or Chords.") |
| `imported.no-chords` | "This song came from a tracker, so it has no chords yet."; hover help on Fill for me while it is greyed "Add chords in the chord row first. Fill for me then fills the parts from them where there is room." |
| `imported.everywhere` | "everywhere in this part"; hover help "Changes the sound on every note of this sound in the part." |
| `imported.chosen-notes` | "the notes chosen"; hover help "Changes the sound only on the notes you chose." |
| `imported.effect.slides-up` | "Slides up" |
| `imported.effect.slides-down` | "Slides down" |
| `imported.effect.glides` | "Glides to the next note" |
| `imported.effect.wobbles` | "Wobbles" |
| `imported.effect.cuts` | "Cuts on and off" |
| `imported.effect.buzz` | "Buzz slides" |
| `imported.effect.starts` | "Starts part-way through its sound" (only for an effect that starts the sound or its ornament part-way through) |
| `imported.effect-unknown` | "An effect {app} can't show yet; it still plays." |
| `imported.take-off` | "Take it off"; hover help "Takes this movement off the note. The note keeps its pitch, length and sound. Pro view can change the movement instead." |
| `imported.drum.kick` | "Kick" |
| `imported.drum.snare` | "Snare" |
| `imported.drum.hat` | "Hi-hat" |
| `imported.drum.other` | "Drum" (a drum hit that maps to no kit sound; a hit that maps to one shows that kit sound's own name, as "Clap" or "Low tom") |
| `imported.drum-row` | "Drums"; hover help "The drum hits of this song, on their own row at the foot of the roll. Each hit shows its drum's name." |
| `imported.sound-name` | "{kind} {n}" (as "Lead 1", "Kick 2"): a sound's name where the file gives it none |
| `imported.this-song` | "This song"; hover help "The sounds this song came with, each under its kind. Change any of them for a library sound, or keep one in My sounds." |
| `imported.sound-use` | "{part} · {n} notes" (as "Bass · 12 notes") |

Where it shows: Simple view on a song opened from a tracker file: the part buttons and names, the roll and its drum row, the status line, the Selected note panel, the Fill for me card, and the Sounds stage's "This song" group and sound cards.

### CC.2 Every view edits every song (`every-view.*`)

**Pro piano roll and Timeline roll on a block of parts:**

| Id | Words |
|---|---|
| `every-view.piece` | "{part}, {note}, {steps}" (as "Tune, E4, 2 steps" or "Tune, E4, 1 step"; {steps} is `note.steps` or `note.steps.one`) |
| `every-view.drum` | "{drum} on channel {channel}" (as "Snare on channel B"; {drum} is the drum's full name) |

**Status line, when an edit lands somewhere else or cannot be made there:**

| Id | Words |
|---|---|
| `every-view.landed` | "Heard on {channel} ({side}): {typed} belongs to the {other} here." (as "Heard on C (Right): B belongs to the Chords here."; {side} is the channel's Left, Centre or Right word, from the one shared set of side words; {typed} and {other} are the names the user sees) |
| `every-view.not-heard` | "Kept, but not heard: this block has no room for it. The room map shows where it would fit." |
| `every-view.no-home` | "No part plays on this channel in this block, so the note went to the {part}, the part you chose last." |
| `every-view.nothing-sounding` | "Nothing is sounding here, so there is nothing to end or change." |
| `every-view.chords-stay` | "The chords stayed where they were: chords move only by whole bars." |
| `every-view.hit-length` | "A drum hit has no length to change: it plays its drum's own sound." |
| `every-view.hit-sound` | "A drum hit takes a drum or one of the song's instruments. Pick one of those to change it." |
| `every-view.move-not-head` | "This is the end of a note that started earlier. Move it from where it starts." |
| `every-view.sound-not-head` | "This is the end of a note that started earlier. Change its sound where it starts." |
| `every-view.delete-rest` | "This is the {part}'s {note} again after a turn: Delete on row {row} takes the note out." |
| `every-view.delete-echo` | "This is an echo. Turn Echo off for the note it echoes to take it away." |
| `every-view.delete-thicken` | "This is Thicken's second layer. Change the part's Thicken setting to take it away." |
| `every-view.not-here` | "This is part of a note that started earlier, or a sound made from another note. Change it where it starts." (every notice with no row of its own: a change of volume, effect, noise, buzz or ornament, or a delete, on a piece that cannot be changed on that row) |
| `every-view.copied` | "Made block {n}, a copy of block {m}, for the places it plays differently." |

**Pro grid on a block of parts: drum short names** (Pro only; three letters, the note column's width; hover help on each is the drum's full name, the kit sound's own name):

| Id | Words | | Id | Words |
|---|---|---|---|---|
| `every-view.drum-short.kick` | "KCK" (Kick) | | `every-view.drum-short.rim` | "RIM" (Rim) |
| `every-view.drum-short.snare` | "SNR" (Snare) | | `every-view.drum-short.noiseSnare` | "NSN" (Noise snare) |
| `every-view.drum-short.hat` | "HAT" (Hi-hat) | | `every-view.drum-short.zapTom` | "ZTM" (Zap tom) |
| `every-view.drum-short.clap` | "CLP" (Clap) | | `every-view.drum-short.riser` | "RSR" (Riser) |
| `every-view.drum-short.crash` | "CRS" (Crash) | | `every-view.drum-short.metal` | "MTL" (Metal) |
| `every-view.drum-short.openHat` | "OHT" (Open hi-hat) | | `every-view.drum-short.crackle` | "CRK" (Crackle) |
| `every-view.drum-short.ride` | "RDE" (Ride) | | | |
| `every-view.drum-short.highTom` | "HTM" (High tom) | | | |
| `every-view.drum-short.lowTom` | "LTM" (Low tom) | | | |

**Pro grid on a block of parts: what starts on a drawn cell** (the cell's hover help):

| Id | Words |
|---|---|
| `every-view.cell.head` | "{part}: {note} starts here" |
| `every-view.cell.rest` | "{part}: {note} again, after a turn or a move to this channel" |
| `every-view.cell.echo` | "Echo of the {part}'s {note}" (as "Echo of the Tune's E4": {part} is the part echoed) |
| `every-view.cell.counter` | "Counter line: {note}" |
| `every-view.cell.thicken` | "Thicken's second layer: {note}" |
| `every-view.cell.drum` | "{note} for {frames} frames" (as "Snare for 2 frames": the drum's full name, never its short name) |
| `every-view.cell.drum.one` | "{note} for 1 frame" |
| `every-view.cell.off` | "{part}: the note ends here" |
| `every-view.cell.tempo` | "The tempo changes here" |
| `every-view.cell.then` | "{first}, then {then}" (as "Snare for 2 frames, then the Chords start again") |
| `every-view.cell.and` | ", " (joins the rest after "then") |
| `every-view.part.tune` | "Tune" |
| `every-view.part.chords` | "Chords" |
| `every-view.part.bass` | "Bass" |
| `every-view.part.counter` | "Counter line" |
| `every-view.part.drums` | "Drums" |
| `every-view.part.echo` | "Echo" |
| `every-view.part.thicken` | "Thicken" |

Where it shows: on a block of parts, the Pro piano roll and Timeline roll hovers, the status line after an edit, the Pro grid's drum column and each drawn cell's hover; `every-view.part.*` fills {part} in every row above.

### CC.3 Note ends and the release mark (FMT-036)

A note's own fade is one of two kinds. A rate fade, typed in Pro as R~ and a digit 1 to F, steps the level down one step every n frames (1 to 15), as a sound's fade does. A fade drawn on the note is its exact whole length in frames: the note falls silent exactly that many frames after its release starts; Pro marks it R~L (L for length).

**Simple** (board desktop-203):

| Id | Words |
|---|---|
| `note.ends` | "Ends"; hover help "How the note ends: at once, or fading out." |
| `note.ends.stop` | "Stops at once"; hover help "The note goes silent the moment it ends. New notes start this way." |
| `note.ends.fade-sound` | "Fades out with the sound's fade"; hover help "When the note ends, it fades to silence over its sound's own fade." |
| `note.ends.fade-own` | "Fades out with the note's own fade" (a rate fade set in Pro); hover help "The note fades at its own pace, set in Pro view, instead of its sound's fade. Drag the handle on its tail to fade it over an exact length instead." |
| `note.ends.fade-exact` · `note.ends.fade-exact.one` | "Fades out over {n} frames" · "Fades out over 1 frame" (a fade drawn on the note); hover help "The note fades to silence over exactly this many frames after it ends. Drag the handle on its tail to change it." |
| `note.fade` | "fade {time}" (as "fade 0.10 s"); hover help "The fade: the note falls silent at the tip. Drag the handle to set where the fade starts." |
| `note.fade.menu` | "Fade out..."; hover help "Fades out the notes still sounding at a point you choose." |
| `note.fade.from` | "Fade from"; the value "{time} · bar {bar}, beat {beat}" |
| `note.fade.drag` | "Drag the handle on a note: the fade runs from there down to the note's end." |
| `note.fade.apply` | "Apply to" |
| `note.fade.apply.note` | "This note" |
| `note.fade.apply.chosen` | "The chosen notes" |
| `note.fade.apply.part` | "The {part} part" |
| `note.fade.apply.sound` | "Every {sound} note" |
| `note.fade.apply.song` | "The whole song" |
| `note.fade.apply.help` | "Every {sound} note changes the sound's own fade. The others draw a fade of that length on each note." |

**Pro** (board desktop-186; the drawn fade from board desktop-203):

| Id | Words |
|---|---|
| `tracker.note.off` | "R--"; hover help "Off: the note goes silent at once. Key A." |
| `tracker.note.release` | "R~~"; hover help "Release: the note fades out with its sound's fade. Key Shift+A." |
| `tracker.note.release-own` | "R~{n}" (as "R~4"); hover help "Release with this note's own fade: one step down every {n} frames, as a sound's fade does. Keys 1 to F set it; 0 goes back to the sound's fade." |
| `tracker.note.release-exact` | "R~L"; hover help "Release with a fade drawn on the note: silent exactly {n} frames after the release. The inspector shows and changes the frames. Keys 1 to F turn it into a rate fade; 0 goes back to the sound's fade." |
| `inspector.note-end` | "Note end"; values "Off", "Release" |
| `inspector.fade.own` | "This note's fade"; value "a step every {n} frames" · "a step every frame" (a rate fade, R~1 to R~F) |
| `inspector.fade.exact` | "This note's drawn fade"; value "{n} frames" · "1 frame"; hover help "The note falls silent exactly this many frames after its release. Change the number to change it." |
| `inspector.fade.sound` | "The sound's fade"; value "a step every {n} frames" · "a step every frame" |
| `inspector.fade.what` | "The {note} from row {row} fades from the level it has here to silence over {n} frames." (a drawn fade) |
| `inspector.fade.what.rate` | "The {note} from row {row} fades from the level it has here, one step down every {n} frames." (a rate fade, the note's own or its sound's) |
| `inspector.fade.use-sound` | "Use the sound's fade"; hover help "Drops this note's own fade, so it fades with its sound again. Key 0." |
| `inspector.note-ends` | "Note ends" (the key card: "A R-- Off: silent at once"; "Shift+A R~~ Release: the sound's fade"; "1 to F R~4 On a release: this note's own fade, a step every 1 to 15 frames"; "R~L A fade drawn on the note: its frames in the inspector; 1 to F turns it into a rate fade"; "0 R~~ Back to the sound's fade") |
(`status.hint.write-tracker` gains "Shift+A a release"; changed in place in its own section.)

Where it shows: Simple's Selected note panel (Ends, in the wording for the note's kind of fade), the V tail on every fading note and the right-click Fade out box on a dragged choice; Pro's grid note column (R~{n} or R~L), the inspector and its key card, and the status line while keys write in the grid.

### CC.4 Play over and Replace (FMT-037)

| Id | Words |
|---|---|
| `over.typed` | "When a note lands on a longer one"; hover help "What a note you type does to a note already sounding on that channel. Kept on this device, not in your songs." |
| `over.typed.replace` | "Replace"; hover help "The new note cuts the old one short." |
| `over.typed.default` | "default" (the small mark beside Replace) |
| `over.typed.over` | "Play over"; hover help "The new note is heard on top for its full length. The old note runs on silently underneath and comes back in time where the new one ends." |
| `over.menu.over` | "Play over"; hover help "Moves this note into a spare column of its channel, so it plays over the note under it for its full length." |
| `over.menu.replace` | "Replace"; hover help "Puts this note back in the channel's own line. It cuts the note under it short." |
| `over.legend.title` | "How to read it" |
| `over.legend.line` | "The line, heard" |
| `over.legend.hidden` | "The line, running on underneath, not heard" (also the hidden line's label: "runs on, not heard") |
| `over.legend.over` | "An over note: heard over the line" |
| `over.legend.note` | "An over note is a note in a spare column of its channel ({ch}2 to {ch}5, up to four at once). The line under it keeps its own time and is never changed." |
| `over.hear.over` | "Rows {from} to {to}: {note}, over the line." |
| `over.hear.back` | "From row {row}: {note} again, {n} rows in, as if it had never stopped." |

Where it shows: the Pro pattern toolbar's second line (the typed-note switch, board desktop-206), a note's right-click in every view (Play over, Replace), the grid's key, and the inspector's What you hear.

### CC.5 The repeat count

| Id | Words |
|---|---|
| `simple.block.times` · `simple.block.times.one` | "plays {n} times" · "plays once"; hover help "This block plays {n} times in a row. Change the number to play it more or fewer times. Changing its notes changes every repeat." (one time: "This block plays once. Change the number to repeat it.") |
| `repeat.short` | "x{n}"; hover help the same as `simple.block.times` |
| `repeat.ownCopy` | "Make this repeat its own copy"; hover help "Copies the block for this one place, so you can change it without changing the other repeats." |
| `repeat.limit` | Pro "The song has no room for more positions ({max} at most)"; Simple "The song is as long as it can be: {max} blocks in the order at most." (hover help on the count at its limit) |

Where it shows: the block headers in the rolls, notation, tab and drum boxes, the Simple Song stage's blocks and block menu, the Pro order list and the Timeline header.

### CC.6 Reverse and Paste reversed (EDT-029)

| Id | Words |
|---|---|
| `menu.pattern.reverse` | "Reverse"; hover help "Plays the chosen notes backwards, in one of two ways. One undo step." |
| `menu.pattern.reverse.notes` | "Notes backwards"; hover help "Each note keeps its length. Plays the tune backwards." |
| `menu.pattern.reverse.rows` | "Rows mirrored"; hover help Pro "Exact, cell for cell: the last row comes first."; Simple "Exact, step for step: the last step comes first." |
| `menu.pattern.reverse.note` | "One undo step. Paste reversed offers the same two." |
| `menu.pattern.paste-reversed` | "Paste reversed"; hover help "Pastes what you copied backwards, in one of the same two ways." |
| `menu.pattern.reverse.rows.more` | "Rows mirrored turns each note's end over too, so a held note now starts where it used to stop, and rings on until the next thing on its channel." |
| `menu.key.pattern.reverse.notes`, `menu.key.pattern.reverse.rows`, `menu.key.pattern.paste-reversed` | no words: no key by default (a key can be set in Keys) |

Where it shows: the Edit menu and the right-click of a choice, beside Fade in and Fade out (Reverse) and beside Paste (Paste reversed), in every view; the pop-out's foot and the hover card; the key list.

### CC.7 The undo-steps setting (UIX-040)

| Id | Words |
|---|---|
| `settings.section.editing` | "Editing" |
| `settings.undo-steps` | "Undo steps"; the value "at most {n}"; hover help "The most changes you can take back, from 10 to 600. A very large song may keep fewer, to save memory. Kept on this device, not in your songs." |
| `settings.undo-steps.help` | "When you go past it, the oldest change can no longer be taken back. Lowering it lets go of the oldest changes at once." |

Where it shows: Settings, the Editing section, in Simple and Pro.
