# Approved mockups

Reference screens for implementation (docs/13, docs/14, docs/15). Editable versions of many boards: `docs/design/canvas/`. This folder holds the boards in force: every board listed here is approved by D0k. Phones are held sideways (844 x 390) and tablets landscape (1024 x 768); upright forms are not built (UIX-021). Every tappable item on a touch board is at least 44 px.

Song names, scores and numbers in the mockups are placeholders. The notation in the mockups is hand-drawn for illustration; the app draws it with VexFlow.

## How every board is judged (D0k, 18 December 2026)

Every board is made usable with very little knowledge: as easy to use as it can be, with every tool relevant to that view within reach in that view. A board is checked against this before it is shown or approved. A board that follows the approved boards and these rules, and passes the alignment check, is approved under D0k's standing approval of 18 December 2026 and listed here as such; a board with a new pattern or a real choice goes to D0k.

## The first screens (approved by D0k, 8 to 12 November 2026)

| File | Size | Screen |
|---|---|---|
| `desktop-01-start.png` | 1440×900 | start |
| `desktop-02-write-pro.png` | 1440×900 | Write (Pro): the reference for the Pro grid's columns (see below) |
| `desktop-04-sound.png` | 1440×900 | sound |
| `desktop-05-chords.png` | 1440×900 | chords, showing the hover-help card on "4 frames" (docs/17) |
| `desktop-06-arrange.png` | 1440×900 | arrange |
| `desktop-07-convert.png` | 1440×900 | convert |
| `desktop-08-polish.png` | 1440×900 | polish |
| `desktop-09-export.png` | 1440×900 | export |
| `desktop-10-command-search-history.png` | 1440×900 | command search history |
| `desktop-11-first-run-hints.png` | 1440×900 | first run hints |
| `desktop-12-laptop-1366.png` | 1366×768 | the Pro grid with panels collapsed |
| `desktop-13-theme-high-contrast.png` | 1440×900 | theme high contrast |
| `desktop-14-theme-retro.png` | 1440×900 | theme retro |
| `desktop-15-notation.png` | 1440×900 | notation |
| `desktop-16-tab.png` | 1440×900 | tab |
| `desktop-17-split.png` | 1440×900 | split |
| `tablet-01-write-simple.png` | 1024×768 | write simple |
| `tablet-02-write-pro-drawer.png` | 1024×768 | write pro drawer |
| `tablet-03-sound.png` | 1024×768 | sound |
| `tablet-04-arrange-mixer.png` | 1024×768 | arrange mixer |
| `tablet-05-tab-fretboard.png` | 1024×768 | tab fretboard |

`.ay` import and export are not built: the `.ay` tile on the Export board (`desktop-09`) and in the Start board's drop list (`desktop-01`) is not to be built.

The Pro grid's columns (`docs/design/pro-grid.md`): `desktop-02-write-pro.png` and `desktop-12-laptop-1366.png` show row-wide envelope period and noise columns; each channel shows note, instrument, envelope, ornament, volume and a four-character effect; all three column groups on; a nine-effect list in the inspector; 50.02 Hz. They are the reference for the Pro grid's columns. Other boards that show a tracker grid (command search, first-run hints, sound check, the two themes, tablet Pro) show other columns: take the layout of everything else from them, and the grid columns from these two.

## Simple view on every stage (`docs/design/simple-mode.md`)

| File | Size | Screen |
|---|---|---|
| `desktop-19-simple-write.png` | 1440×900 | Write: scale-locked piano roll, chord track, drum grid |
| `desktop-20-simple-sounds.png` | 1440×900 | Sounds: library by family, Shape it sliders |
| `desktop-21-simple-song.png` | 1440×900 | Song: named blocks, parts, extra part, Check my song |
| `desktop-23-simple-first-lesson.png` | 1440×900 | First lesson, step 2 of 6 |
| `tablet-06-simple-write.png` | 1024×768 | Write: one bar at a time, finger-sized steps, chord row, drum grid |
| `tablet-07-simple-sounds.png` | 1024×768 | Sounds: family chips, cards, Shape it panel |
| `tablet-08-simple-song.png` | 1024×768 | Song: blocks, parts, extra part note, Check my song |

## Everyday tools

| File | Shows | Requirements |
|---|---|---|
| `desktop-24-simple-restore.png`, `tablet-09-simple-restore.png`, `phone-17-landscape-restore.png` | "Restore your work" on start, with older copies | PLT-018 |
| `desktop-25-simple-write-tools.png` | Tap tempo, play selection and play from here, move up and down, tidy timing, "Keep my timing" | EDT-008 to EDT-011, BGN-019 |
| `tablet-10-simple-tools.png`, `phone-18-landscape-tools.png` | Sheet for selected notes: play selection, play from here, move up and down, tidy timing, "Keep my timing" | EDT-008, EDT-009, EDT-011, BGN-019 |
| `tablet-11-simple-tempo.png`, `phone-19-landscape-tempo.png` | Tap tempo | EDT-010 |
| `desktop-26-simple-share-steps.png` | Share: file size made as small as possible, and "Get it onto your Spectrum" steps | EXP-008, BGN-020 |
| `tablet-12-simple-share.png`, `phone-20-landscape-share.png` | Share with file size (tablet: and the hardware steps) | EXP-008, BGN-020 |
| `phone-21-landscape-share-steps.png` | "Get it onto your Spectrum" | BGN-020 |

The size figure on these boards is an example, not a measurement. The Next (`.nex`) is left off the format list until v2.

## Phone held sideways: Simple Write, Drums, Sounds, Song

The stage tabs are a rail on the left so the short screen keeps its height for the work area.

| File | Shows |
|---|---|
| `phone-22-landscape-write.png` | Simple Write: a whole bar of 16 steps. How it fits and the display modes are rows of the More button. Phones use chords in full: the chords sheet below |
| `phone-23-landscape-drums.png` | Drum grid, a whole bar of 16 steps, beats in one row |
| `phone-24-landscape-sounds.png` | Sounds in two columns with the chosen sound on the right |
| `phone-25-landscape-song.png` | Song as a timeline of blocks and parts |

## Four parts: the room map (`docs/design/four-parts.md`)

Release 1 layout: no chord track, no chord panel, no Echo.

| File | Size | Screen |
|---|---|---|
| `desktop-27-simple-room-map.png` | 1440×900 | Write (Simple), editing the Chords part, drawn for the whole-song planner (VCH-010): plain where there is room, dotted where it fits by a trick (including the Tune's fading tails), hatched where it cannot fit; hover on a hatched place says why and offers the smallest changes as buttons; "How it fits" names the tricks and the shared chord notes |
| `tablet-22-room-map.png` | 1024×768 | One bar of 16 steps; Chords being edited; the legend row with "How it fits"; a tapped hatched place (F4) with its reasons and two fixes beside it; the drum grid folded to one bar, "Show drums" (VCH-010, UIX-021) |
| `phone-30-landscape-room-map.png` | 844×390 | The whole bar of 16 steps; the reasons beside the tapped place (on a phone, "How it fits" and the display modes are rows of the More button) |

On touch a tap on a hatched place shows why and the smallest changes (hover on desktop). The Pro side is board 6 (`desktop-06-arrange.png`): channel D, "Free space for D" and "Ways to make room".

## Making sounds (`docs/research/making-sounds.md`)

| File | Size | Screen |
|---|---|---|
| `desktop-28-simple-make-a-sound.png` | 1440×900 | Sounds (Simple), Copy a sound: a recording with every note and hit found marked, one picked and trimmed; "Take from the recording" (Everything, The drums, The tune, Follow this note); the recording and ours side by side with "How close"; Describe it buttons, Shape it, Blend two, Thicken when there is room. "Make a sound" list under the families |
| `tablet-20-make-a-sound.png` | 1024×768 | The Make a sound choices as chips; Copy a sound with the recording strip (E4 picked and trimmed), Take from the recording and Listen to both on the left; Describe it, Shape it, Thicken and Blend two in the right drawer, open |
| `phone-28-landscape-make-a-sound.png` | 844×390 | Rail on the left; the recording and Take from on the left, Listen to both and the buttons on the right; "Change the sound" opens the sheet in two columns |
| `desktop-29-pro-grid-events.png` | 1440×900 | Write (Pro) with the event marker column: the row-wide column reads Env, Ns, Ev; events on rows 00 (01), 10 (02) and 18 (0A); hover on row 10's marker shows `grid.event` (EXP-009). Four channels and the row-wide columns fit without sideways scrolling [M: grid scroll width 916 = view width] |
| `desktop-30-pro-grid-events-1366.png` | 1366×768 | The same at 1366 with panels collapsed; fits without sideways scrolling [M: 1056 = 1056] |

Requirements SND-019, SND-020, SND-021, UIX-021.

## Split this bar (`simple-build-plan.md` section 9)

| File | Size | What it shows | Requirements |
|---|---|---|---|
| `desktop-31-simple-split-bar.png` | 1440×900 | The chord track with one chord a bar: bar 1 holds Am for the whole bar, with "Split" showing at its right end on hover; bar 2 is split into C and G, half a bar each, G selected, with "Join" on the line between them; the right panel reads "Chord for this half bar" | M4.26 |

## Settings (`13-design-brief.md` 5.10, `import-export.md` 3.1)

| File | Size | What it shows | Requirements |
|---|---|---|---|
| `desktop-32-settings-files.png` | 1440×900 | Settings as a dialog with six sections on the left (Look, Sound, Keyboard and MIDI, Files, Saving, About) and Files open: Spectrum song form (Smallest, Compact (XAY), Stream), Files to export for each machine, Made for (new songs), Ask where to save, and "Settings are kept on this device. They change nothing in your songs." | EXP-008, EXP-011, UIX-009 |

The other sections follow the same rows (a label with its help on the left, the control on the right): **Look** (theme: Dark, Light, High contrast, Retro, UIX-009; view: Simple or Pro at start), **Sound** (output device where the browser allows; smoothness against delay), **Keyboard and MIDI** (the computer keyboard's note layout; MIDI input device), **Saving** (how many recovery copies are kept), **About** (version, licence, "Your music is yours", credits and third-party notices, source code link). In Simple view, Files to export lists only the files Simple's Share stage makes (.tap and WAV); Pro lists them all. The same dialog serves both views; on tablet and phone it is a full-screen sheet.

## Guitar tab, release 1 part

These are the boards of `tab-song-building.md` section 10.

| File | Size | Screen |
|---|---|---|
| `desktop-33-tab-chords.png`, `desktop-33-tab-chords-1366.png` | 1440×900, 1366×768 | Tab with chords: Am typed, chord names over the tab, Chords play as, Strum speed, the shape count |
| `desktop-35-text-tab-question.png`, `desktop-35-text-tab-report.png` | 1440×900 | Text tab: "How many columns make one beat?" with the guess; the report |
| `tablet-26-tab-chords.png` | 1024×768 | Tablet Tab with the fretboard; the tab stays in view |

The Start screen's "Write in guitar tab" card is on the ten-starter Start boards below.

## Draw a wave

No picture board of its own: the Freehand, Line and Blocks tools; Square, Sawtooth, Triangle starts; the three closest chip ways with scores; Your drawing and Chip's copy. It is built in the app's own look, inside Make a sound (Simple) and the Sound stage (Pro), as `docs/design/draw-a-wave.md` describes. The boards of the Draw a wave screens are listed at the end of this file.

## About

A dialog 640 px wide on desktop (a full sheet on tablets and phones) with, top to bottom, the mark, name and version; the tagline; the Made by line; the "Your music is yours" panel; Licence with Read the licence and Source code; Built with (one row a component: name, licence, Licence text); Thanks; Close. Contents and wording: `docs/design/about.md` and help text AQ.

## Menus always reachable

In Simple view, and wherever the bar does not fit, a Menu button at the far left of the top bar opens a panel of the menu names with the chosen menu's items beside it, in the bar's styling; phones get a full-height sheet. Rules and wording: `docs/design/menus.md`, "Always reachable".

## Display modes

On a phone the display modes are rows of the More button (see Phone held sideways above); no Split chip on phones; no Tracker chip in Simple. Words: `write.mode.*`; the hint line is `touch.hint-locked`. Rules: `docs/15-notation-and-tab.md` section 1.

## Screens without boards of their own

The audit in `docs/design/unbuilt-screens.md` is accepted as listed: the other twelve screens are built inside the screens and boards that audit names, with no boards of their own.

## My sounds and Sounds found

Boards: `desktop-43-my-sounds-simple`, `desktop-44-my-sounds-pro`, `desktop-45-sounds-found-simple`, `desktop-46-sounds-found-pro`, `phone-37-landscape-my-sounds`, `phone-38-landscape-sounds-found`. The play button on each sound is "Hear an example" (hover help names it). The families listed beside My sounds are whatever the built-in library holds at the time. Rules: `docs/design/my-sounds.md`; words: help text AX.

## Pro Convert stage

Boards: `desktop-47-convert-report`, `desktop-48-convert-chip`, `desktop-49-convert-samples`, `tablet-28-convert-report`, `tablet-29-convert-chip`, `tablet-30-convert-samples`. The Clock list offers only the release 1 machines (1.7734 MHz · ZX Spectrum 128K, 1.75 MHz · Pentagon); the "2 MHz · Atari ST" option is not built (the Atari ST is a possible later machine, a row of data only, not offered: ENG-012). Rules: every import report line carries its group (What came in / What was changed / What was left out); the report is kept in the project file until the next import; exports always follow the machine picked in Export, and the Chip tab changes playback and YM files only; the Closest list shows a match % only where the sample analysis gives a meaningful score, otherwise it keeps its order without one.

## Sound lanes and moves

Boards: `desktop-50-sound-lanes`, `desktop-51-moves`, `desktop-52-pattern-move`, `desktop-53-sound-table-of-lanes`, `tablet-31-sound-lanes`, `tablet-33-moves`. Rules: `docs/design/sound-lanes.md` (sections 7 and 8 settle the board readings: Pro counts from 0, so the boards' "loop 3" reads "loop 2" when built; the status bar shows 50.02 Hz) and `docs/design/pro-grid.md` sections 6 and 7. Requirements SND-027, EDT-021. Words: help text BF.

## Extra columns (EDT-022)

- `desktop-54-extra-columns.png` (desktop Pro, 1440 x 900) and `tablet-34-extra-columns.png` (tablet Pro landscape, 1024 x 768): A2 beside A, header menu (Add a column to A, Remove column, Mute, Solo, how many more fit), cut cells hatched in the cutting column's colour with dim text, the "Cut by" inspector card with Hear it and Hear A alone. Remove column on a channel's own header shown disabled with the reason. The kick in A cuts the bass in A2 (leftmost wins). The inspector's Effect help lists 7, 8, C and D (moves).

## Three ways in (UIX-025, UIX-026)

- Desktop: `desktop-55` to `desktop-58` (How do you work, Classic chip order, Classic as heard, Timeline layout; the Layout switch has the three layouts Standard, Classic and Timeline).
- Tablet, landscape: `tablet-35`, `tablet-37`, `tablet-39` (Classic, Timeline, How do you work). Readings: a tap on a virtual-channel place shows its reason (no hover on touch); room-bar marks are not tap targets; tablet headers take three lines; Timeline hides the on-screen keyboard behind a Keyboard button; the tablet piano roll shows one bar, the other a swipe away.

## Loop inside a block on a tablet (EXP-014)

- `tablet-41` (Loop off) and `tablet-42` (Loop on), 1024 x 768: Simple Write with a Loop button; while it is on, a ruler of the bar's 16 steps with Start and End handles, a line naming the loop's places, and Done.
- Rulings: the chord row gives way to the ruler while the loop is set and returns with Done; Done sits beside Loop; a handle whose place is outside the bar on screen waits at that edge with an arrow; handles snap to whole steps; a tap on a step moves the nearer handle there; the handles work as sliders (arrow keys one step); with two blocks of one name the line says which one.

## One Open, one Save (import-export.md 12)

- Desktop 1440 x 900: `desktop-59-save-as`, `desktop-60-save-as-no-project`, `desktop-61-save-as-no-project-after`, `desktop-62-save-cannot`, `desktop-63-file-menu`, `desktop-64-simple-share`; tablet 1024 x 768: `tablet-45-save-as`; sideways phone 844 x 390: `phone-40-landscape-save-as`.
- Rulings: on first use only the Project file is ticked (build it with WAV unticked, the button reading "Save"); the dialog's title is "Save as" and the song's name; while a ticked type cannot hold the song, Save is off until an offer is taken; Open also takes sound files, so "Import sounds…" leaves the File menu; on Simple's Share page the "Keep working on it later" card is the primary one.
- Not to be built from these boards: the review strip, the .nex and MP3 items, "Ctrl+E exports again", "50 Hz".

## Imported songs in Simple view

Boards: `ImportedWrite`, `ImportedNotePanel`, `ImportedSong`, `ImportedSounds`, `ImportedOneNote`, `TabletImportedWrite`, `PhoneLandImportedWrite` (with their `.dc.html` sources). Rulings: a joined part is named with its bigger share first; pressing a part button chooses the part being written and the other parts stay visible, dimmed; drum hits sit in a row at the foot of their part; the one-note message lists every part that is free on that step; the tempo is shown as read and is selectable over the whole supported range. The effect mark on one note of the boards is an illustration, not in the source song.

## Turn your device: picture A

- `phone-41-turn.png` (390 x 844), `tablet-47-turn.png` (768 x 1024), `desktop-65-window-turn.png` (700 x 1000): the one screen shown when a phone or tablet is held upright or a desktop window is taller than it is wide (UIX-021). The device is shown upright, then turned. The name at the top comes from the identity file; the line is the turn words in help text (section BN). No controls.

## Phone chords: the chords sheet

- `phone-42-chords-sheet-closed.png`, `phone-43-chords-sheet-open.png`, `phone-44-chords-menu.png` (844 x 390, sideways phone; sources `canvas/PhoneLandChordsSheetClosed.dc.html`, `PhoneLandChordsSheetOpen.dc.html`, `PhoneLandChordsMenu.dc.html`). Phones use chords in full (UIX-021): the chips row keeps the showing bar's chord control and adds a "Chords of this block" button; it opens a sheet from the foot with the block's bars as chord slots, the count chosen, Choose, Copy, Paste, the chord menu and Close. The roll keeps its 6 note rows with the sheet closed (3 uncovered while open).
- Rulings: the chord menu shows in two columns on the phone so every row is 44 px and fits; Copy and Paste sit on the sheet as well as in the menu; blocks longer than four bars scroll the sheet's slots sideways; on the Drums part the sheet button sits in its chips row beside the kit name; the rules of interaction.md 1.1 to 1.14 by touch as on the tablet chord row.
- Stand-in words until help text: the sheet button, its title, the count and Choose.

## Channels shown in every roll (UIX-027)

- `desktop-66-simple-write-channels.png` (1440 x 900), `phone-45-simple-write-channels.png` (844 x 390), `desktop-67-pro-roll-channels.png` and `desktop-68-timeline-channels.png` (1440 x 900); sources in `canvas/` (SimpleWriteChannels, PhoneLandSimpleWriteChannels, ProRollChannels, TimelineChannels). Each part chip and track shows its channel letter and side from the spread ("A · Left"); on the phone as a second line under the part's name. A note the planner places on another channel than its part's carries a small mark with that channel; notes too small for the side show the letter only, the side in the hover text. The Pro roll gets a Channels strip with the spread; the virtual channel's notes are dashed and marked with where they land.
- Conditions: the Pro roll is built with the real Pro header (the board's header is simplified); Drums on "C · Centre" is a stand-in: the real channel comes from the planner and may change bar by bar, live (UIX-024).
- Stand-in words until help text: the channel mark, its hover sentence and the spread line.

## Songs in this project and the sound effects designer

- Desktop 1440 x 900: `desktop-69-songs-simple.png`, `desktop-70-songs-pro.png`, `desktop-71-effects-simple.png`, `desktop-72-effects-pro.png`; tablet 1024 x 768: `tablet-48-songs-simple.png`, `tablet-49-songs-pro.png`, `tablet-50-effects-simple.png`, `tablet-51-effects-pro.png`; sideways phone 844 x 390: `phone-46-songs-simple.png`, `phone-47-songs-pro.png`, `phone-48-effects-simple.png`, `phone-49-effects-pro.png`; sources in `canvas/` (SongsSimple, SongsPro, EffectsSimple, EffectsPro and their Tablet and PhoneLand versions). Release 1, roadmap M4.25 (EDT-013, SND-006, VCH-011, EXP-006). Approved by D0k, 11 December 2026.
- Rulings: in Simple, Songs in this project opens inside the Song stage and Sound effects inside the Sounds stage, each with Back; Hear it in Simple plays on the channel the room data picks first (no letters in Simple); the six starting kinds (jump, coin, shot, explosion, power-up, hit) get a listening page before their settings are final; a song brought in from elsewhere keeps the project's sounds and adds its own beside them; Pro numbers follow the Numbers setting.
- Stand-in words until help text: the 95 placeholder ids drawn on the boards.

## Make a sound from these, save a sound as a WAV, what is playing here

- Desktop 1440 x 900: `desktop-73-from-notes-simple.png`, `desktop-74-from-notes-pro.png`, `desktop-75-sound-wav-simple.png`, `desktop-76-sound-wav-pro.png`, `desktop-77-playing-here-pro.png`; tablet 1024 x 768: `tablet-52` to `tablet-56` (same order); sideways phone 844 x 390: `phone-50` to `phone-54` (same order); sources in `canvas/` (FromNotesSimple, FromNotesPro, SoundWavSimple, SoundWavPro, PlayingHerePro and their Tablet and PhoneLand versions). Release 1: SND-029, SND-030, EDT-025. Approved by D0k, 11 December 2026.
- Rulings: typing a note (and the Simple roll's click) mid-song sounds with the state in force, as Play from here does (EDT-025); a sound that ends is cut at Length and a looping one plays at least the minimum; WAV files are stereo as song export, the sound in the centre; Simple's loop is the chosen notes, with no range, step or slow controls (not in Pro either for now); What is playing here is a tab beside the Inspector on desktop; the menu rows: "Make a sound from these..." after Add movement in the notes' menu, "Save as a WAV..." beside Export... in a sound's menu.
- Stand-in words until help text: the 53 placeholder ids drawn on the boards.

## Start screen with ten starters

- Desktop 1440 x 900: `desktop-78-start-ten.png` (Start as it first appears), `desktop-79-start-ten-chosen.png` (a starter clicked: it plays, with Start empty and Start with the style); tablet 1024 x 768: `tablet-57-start-ten.png`, `tablet-58-start-ten-chosen.png` (same order); sideways phone 844 x 390: `phone-55-start.png` (the demo strip, the ten starters, the four other ways in), `phone-56-start-chosen.png`, `phone-57-start-choice.png` (the first-open choice), `phone-58-start-pro.png` (Pro: Start a new song); sources in `canvas/` (DesktopStartTen, DesktopStartTenChosen, TabletStartTen, TabletStartTenChosen, PhoneLandStart, PhoneLandStartChosen, PhoneLandStartChoice, PhoneLandStartPro). Release 1. Approved by D0k, 11 December 2026.
- The ten starters: Game loop, Demo tune, Sci-fi, Drum and bass, Italo disco, Blues, Reggae and ska, Metal, Lo-fi beats, Empty. All are shown at once; there is no More styles button.
- Rulings: touching a card chooses it and plays its tune; there is no stage rail on Start; the demo's Play is the first tap that turns sound on; the Empty card shows one button only (Start empty); the Demo tune and Drum and bass description lines carry no tracker words; the Sci-fi and Italo disco lines keep the sound family's name. The first-open choice's lesson step count is corrected in the words before the build. The guitar tab start is the card "Write in guitar tab" with the button "Start a tab song".

## The sound picture, every native way the chip makes sound, and the lists and chosen items (approved by D0k, 12 December 2026)

Three sets, approved together: the sound boards (Draw a wave with the tone by Pick, Blocks or Line and how it changes drawn in blocks; Shape it with every slider on the picture; the Instrument studio; every native way the chip makes sound, with the YM pictures tied to the song's chip); the picture of the whole sound on every screen where a sound is shaped (the sound effect designer in Draw and Type, Make a sound's three routes, the Instrument studio Table form), drawn as the main picture: the loudness outline with the wave filled inside it; and the lists and chosen items (the Choose switch on the songs list, the sound effects list and My sounds; chosen frames, steps and part bars with their menus). Not yet drawn, so not approved: the Instrument studio's Simple view, the moves editor and the arpeggio builder with the whole-sound picture, and the Arpeggio Builder on a tablet or a phone.

### The sound boards: Draw a wave, Shape it, the Instrument studio, every native way the chip makes sound

- Desktop 1440 x 900 (43): `desktop-80-copy-paste-pro.png`, `desktop-81-copy-paste-simple.png`, `desktop-82-draw-tone-blocks-pro.png`, `desktop-83-draw-tone-blocks-simple.png`, `desktop-84-draw-tone-far-simple.png`, `desktop-85-draw-tone-line-pro.png`, `desktop-86-draw-tone-line-simple.png`, `desktop-87-draw-tone-more-pro.png`, `desktop-88-draw-tone-more-simple.png`, `desktop-89-draw-tone-more-ympro.png`, `desktop-90-draw-tone-more-ymsimple.png`, `desktop-91-draw-tone-once-pro.png`, `desktop-92-draw-tone-once-simple.png`, `desktop-93-draw-tone-pick-pro.png`, `desktop-94-draw-tone-pick-simple.png`, `desktop-95-draw-wave-buzz-free-pro.png`, `desktop-96-draw-wave-buzz-free-simple.png`, `desktop-97-draw-wave-buzz-simple.png`, `desktop-98-draw-wave-buzz-tune-pro.png`, `desktop-99-draw-wave-buzz-tune-simple.png`, `desktop-100-draw-wave-click-pro.png`, `desktop-101-draw-wave-click-simple.png`, `desktop-102-draw-wave-drawing-simple.png`, `desktop-103-draw-wave-drum-pro.png`, `desktop-104-draw-wave-drum-simple.png`, `desktop-105-draw-wave-pro.png`, `desktop-106-draw-wave-restart-pro.png`, `desktop-107-draw-wave-restart-shape-pro.png`, `desktop-108-draw-wave-restart-shape-simple.png`, `desktop-109-draw-wave-restart-simple.png`, `desktop-110-draw-wave-simple.png`, `desktop-111-draw-wave-slow-pro.png`, `desktop-112-draw-wave-slow-simple.png`, `desktop-113-draw-wave-slow-ympro.png`, `desktop-114-draw-wave-slow-ymsimple.png`, `desktop-115-draw-wave-ympro.png`, `desktop-116-draw-wave-ymsimple.png`, `desktop-117-shape-by-hand-simple.png`, `desktop-118-shape-by-hand-stops-simple.png`, `desktop-119-shape-it-simple.png`, `desktop-120-shape-it-slider-simple.png`, `desktop-121-studio-by-hand-pro.png`, `desktop-122-studio-pro.png`
- Tablet 1024 x 768 (43): `tablet-59-copy-paste-pro.png`, `tablet-60-copy-paste-simple.png`, `tablet-61-draw-tone-blocks-pro.png`, `tablet-62-draw-tone-blocks-simple.png`, `tablet-63-draw-tone-far-simple.png`, `tablet-64-draw-tone-line-pro.png`, `tablet-65-draw-tone-line-simple.png`, `tablet-66-draw-tone-more-pro.png`, `tablet-67-draw-tone-more-simple.png`, `tablet-68-draw-tone-more-ympro.png`, `tablet-69-draw-tone-more-ymsimple.png`, `tablet-70-draw-tone-once-pro.png`, `tablet-71-draw-tone-once-simple.png`, `tablet-72-draw-tone-pick-pro.png`, `tablet-73-draw-tone-pick-simple.png`, `tablet-74-draw-wave-buzz-free-pro.png`, `tablet-75-draw-wave-buzz-free-simple.png`, `tablet-76-draw-wave-buzz-simple.png`, `tablet-77-draw-wave-buzz-tune-pro.png`, `tablet-78-draw-wave-buzz-tune-simple.png`, `tablet-79-draw-wave-click-pro.png`, `tablet-80-draw-wave-click-simple.png`, `tablet-81-draw-wave-drawing-simple.png`, `tablet-82-draw-wave-drum-pro.png`, `tablet-83-draw-wave-drum-simple.png`, `tablet-84-draw-wave-pro.png`, `tablet-85-draw-wave-restart-pro.png`, `tablet-86-draw-wave-restart-shape-pro.png`, `tablet-87-draw-wave-restart-shape-simple.png`, `tablet-88-draw-wave-restart-simple.png`, `tablet-89-draw-wave-simple.png`, `tablet-90-draw-wave-slow-pro.png`, `tablet-91-draw-wave-slow-simple.png`, `tablet-92-draw-wave-slow-ympro.png`, `tablet-93-draw-wave-slow-ymsimple.png`, `tablet-94-draw-wave-ympro.png`, `tablet-95-draw-wave-ymsimple.png`, `tablet-96-shape-by-hand-simple.png`, `tablet-97-shape-by-hand-stops-simple.png`, `tablet-98-shape-it-simple.png`, `tablet-99-shape-it-slider-simple.png`, `tablet-100-studio-by-hand-pro.png`, `tablet-101-studio-pro.png`
- Phone held sideways 844 x 390 (43): `phone-59-copy-paste-pro.png`, `phone-60-copy-paste-simple.png`, `phone-61-draw-tone-blocks-pro.png`, `phone-62-draw-tone-blocks-simple.png`, `phone-63-draw-tone-far-simple.png`, `phone-64-draw-tone-line-pro.png`, `phone-65-draw-tone-line-simple.png`, `phone-66-draw-tone-more-pro.png`, `phone-67-draw-tone-more-simple.png`, `phone-68-draw-tone-more-ympro.png`, `phone-69-draw-tone-more-ymsimple.png`, `phone-70-draw-tone-once-pro.png`, `phone-71-draw-tone-once-simple.png`, `phone-72-draw-tone-pick-pro.png`, `phone-73-draw-tone-pick-simple.png`, `phone-74-draw-wave-buzz-free-pro.png`, `phone-75-draw-wave-buzz-free-simple.png`, `phone-76-draw-wave-buzz-simple.png`, `phone-77-draw-wave-buzz-tune-pro.png`, `phone-78-draw-wave-buzz-tune-simple.png`, `phone-79-draw-wave-click-pro.png`, `phone-80-draw-wave-click-simple.png`, `phone-81-draw-wave-drawing-simple.png`, `phone-82-draw-wave-drum-pro.png`, `phone-83-draw-wave-drum-simple.png`, `phone-84-draw-wave-pro.png`, `phone-85-draw-wave-restart-pro.png`, `phone-86-draw-wave-restart-shape-pro.png`, `phone-87-draw-wave-restart-shape-simple.png`, `phone-88-draw-wave-restart-simple.png`, `phone-89-draw-wave-simple.png`, `phone-90-draw-wave-slow-pro.png`, `phone-91-draw-wave-slow-simple.png`, `phone-92-draw-wave-slow-ympro.png`, `phone-93-draw-wave-slow-ymsimple.png`, `phone-94-draw-wave-ympro.png`, `phone-95-draw-wave-ymsimple.png`, `phone-96-shape-by-hand-simple.png`, `phone-97-shape-by-hand-stops-simple.png`, `phone-98-shape-it-simple.png`, `phone-99-shape-it-slider-simple.png`, `phone-100-studio-by-hand-pro.png`, `phone-101-studio-pro.png`

### The picture of the whole sound: the sound effect designer, Make a sound, the Instrument studio Table form

- Desktop 1440 x 900 (8): `desktop-123-effects-draw-pro.png`, `desktop-124-effects-draw-simple.png`, `desktop-125-effects-type-pro.png`, `desktop-126-effects-type-simple.png`, `desktop-127-make-blend-simple.png`, `desktop-128-make-copy-simple.png`, `desktop-129-make-new-simple.png`, `desktop-130-studio-table-pro.png`
- Tablet 1024 x 768 (8): `tablet-102-effects-draw-pro.png`, `tablet-103-effects-draw-simple.png`, `tablet-104-effects-type-pro.png`, `tablet-105-effects-type-simple.png`, `tablet-106-make-blend-simple.png`, `tablet-107-make-copy-simple.png`, `tablet-108-make-new-simple.png`, `tablet-109-studio-table-pro.png`
- Phone held sideways 844 x 390 (8): `phone-102-effects-draw-pro.png`, `phone-103-effects-draw-simple.png`, `phone-104-effects-type-pro.png`, `phone-105-effects-type-simple.png`, `phone-106-make-blend-simple.png`, `phone-107-make-copy-simple.png`, `phone-108-make-new-simple.png`, `phone-109-studio-table-pro.png`

### The lists and chosen items: Choose switches, chosen frames, steps and part bars

- Desktop 1440 x 900 (7): `desktop-131-arpeggio-steps-pro.png`, `desktop-132-effect-lanes-simple.png`, `desktop-133-effects-pro-choose.png`, `desktop-134-effects-pro-chosen.png`, `desktop-135-effects-simple-choose.png`, `desktop-136-effects-simple-chosen.png`, `desktop-137-song-stage-parts-simple.png`
- Tablet 1024 x 768 (8): `tablet-110-effect-lanes-simple.png`, `tablet-111-effects-pro-choose.png`, `tablet-112-effects-pro-chosen.png`, `tablet-113-effects-simple-choose.png`, `tablet-114-effects-simple-chosen.png`, `tablet-115-my-sounds-simple-choose.png`, `tablet-116-my-sounds-simple-chosen.png`, `tablet-117-song-stage-parts-simple.png`
- Phone held sideways 844 x 390 (12): `phone-110-effect-lanes-simple.png`, `phone-111-effects-pro-choose.png`, `phone-112-effects-pro-chosen.png`, `phone-113-effects-simple-choose.png`, `phone-114-effects-simple-chosen.png`, `phone-115-my-sounds-simple-choose.png`, `phone-116-my-sounds-simple-chosen.png`, `phone-117-songs-pro-choose.png`, `phone-118-songs-pro-chosen.png`, `phone-119-songs-simple-choose.png`, `phone-120-songs-simple-chosen.png`, `phone-121-song-stage-parts-simple.png`


Board sources for these are in docs/design/canvas under the same names as drawn (for example DrawToneBlocksSimple, TabletEffectsDrawSimple, PhoneLandSongsSimpleChosen). Every sound board shows the whole-sound picture and one Play control.

## Approved 14 December 2026 (D0k)

- Part pages, palette and chords, round 3 (board set palette-2): desktop-155 to 165, tablet-128 to 137, phone-131 to 140. Includes Keep beats in set-ups (on) in the palette's Options.
- Share as a link, starters by purpose, snapshots (shown as Versions), the fits-in-my-game meter (board set elevate): desktop-166 to 173, tablet-138 to 145, phone-141 to 148. The example link shows the app's real address (https://d0k-soundwave.github.io/FrenzAY/) when built.
- Tablet height (board set tablet-height): the time strip always shown, Backing as one 44 px button in the part-chips row.

## Approved 18 December 2026 (D0k)

- Scroll and Back to the music, Pro (board set scroll-back): desktop-174. One Scroll selector in the play bar with three choices, Centred (default), Pages and Off; no separate Follow switch; Back to the music on the edge where the song is playing after a hand scroll. Simple shows the same selector in its play bar (UIX-036).
- Song progress bar, Pro (board set scroll-back): desktop-175. A full-width strip under the play bar, split into the song's blocks in order; time played on the left, the song's whole time on the right; the played part shaded, the playing point as a handle, the loop start marked; tap or drag to move the playing point (UIX-038).
- Replace everywhere and Swap, Pro (board set replace-swap): desktop-176. From a sound's menu in the list: pick the new sound, choose where (whole song, the selection, one channel), the note count shown first, Hear the change, one Undo; Swap with uses the same box (SND-034, EDT-026).
- Fits every screen, Pro on a laptop (board set layout): desktop-190. At 1366 x 768 the editor toolbar keeps pattern name, display choice, zoom, Notes, Volumes, Effects and New; Layout, Order, Zoom to the choice, Snap and Spread move into the More menu at the row's end; every panel edge (inspector, project rail, bottom dock) has a drag grip with hover help "Drag to resize. Double-click for the automatic size." (UIX-039, docs/design/layout.md).
- Palette tabs and loading sounds from a song, Pro (board set palette-tabs): desktop-177. Tabs: this song first, then set-ups and loaded songs; + loads the sounds of any song file as a new tab without changing the song; drag sounds onto notes or other tabs; Use these sounds in the song switches slot by slot with the count first and one Undo (SND-034).
- Fits every screen, Simple on a laptop (board set layout): desktop-191. At 1366 x 768 the part chips compact (the word "editing" drops, the channel tag shows the letter alone) so every part chip and New block fit; Snap and zoom move into the More menu; a drag grip on the edge between the roll and the drum boxes shares the height, roll about 62% by default (UIX-039, docs/design/layout.md).
- Roll view modes, channel toggles and note range, Pro (board set view-modes): desktop-178, PROVISIONAL (D0k: "provisional yes with possible review later"; he tries it hands-on once built and may revise it). Show As written and What the chip plays, either or both, stacked; ripple mark on chord notes played in turns; channels on or off in any combination; at least one view and one channel always shown; Range Common C1 to C6 or Full, widening to every note the song uses (UIX-026, UIX-041).
- Fits every screen, Pro on a large monitor (board set layout): desktop-192. At 2560 x 1440 the interface scales itself up gently to 115%; the spare width opens the project panel (300 px), a wider inspector (400 px) and the mixer, each with a drag grip; Snap and Zoom to the choice fold into More (UIX-039, docs/design/layout.md section 1.6).
- Keep as written, Pro (board set keep-written): desktop-179. Right-click or long-press offers Keep as written with only the scopes that apply (this note or hit, the selection, the channel for the whole song, the pattern on every channel); a kept item carries a pin and outline in every view and the app never changes it; on a kept item the menu offers Let the app fix it, and the clash warning returns; Check my song lists every kept item with Go to (BGN-011).
- Fits every screen, Pro on a tablet (board set layout): desktop-193. At 1024 x 768 with the touch keyboard open the tracker shows 8 rows (4 before); channel headers on one line; keyboard 136 px with its four side buttons two by two and a drag grip on its top edge; opening the mixer folds the keyboard; toolbar keeps Inspector, Notes, Volumes, Effects, New, the rest in More (UIX-039).
- One clear Keys selector, Pro (board set layout): desktop-194. A labelled "Keys" selector beside Play with Try out, Write (amber) and Record (red dot); hover help explains each; the status bar says "Keys write notes"; on a 1366 wide laptop Octave and Step share one box and the chip box shows its short name (UIX-042).
- Channel map over time, Pro (board set channel-map): desktop-180. A Channel map tab in the bottom dock: Auto (default) or One channel per part; Set-ups fill the map; rows A, B, C and the beeper (b1), each stretch coloured by the part using it; drag a stretch to another channel (kept as written); right-click a stretch for Play on channel (only channels with room), Lock the channel to the part here, Keep as written, Let the app decide (VCH-001).
- Replace everywhere, Simple: no separate board. Simple uses the Pro box of desktop-176 unchanged (D0k, 18 December 2026; EDT-026). A Simple board is drawn only where Simple hides something.
- Palette tabs, Simple: no separate board. Simple uses the Pro palette box of desktop-177 (same rule as Replace everywhere: a Simple board only where Simple hides something).
- Drum boxes with channels (desktop-181), volume on chosen notes (desktop-182) and several songs on a tape (desktop-183), Simple: no separate boards. Simple shows the same drum boxes with the channel on each hit, the same Volume panel and the same export box.
- Release note-end mark, Pro (board set release-mark): desktop-186. `R~~` release with the sound's fade, `R~4` a note's own fade, `R--` off; A off, Shift+A release, 1 to F the note's own fade, 0 back to the sound's (FMT-036). Approved by D0k, 18 December 2026.
- Channel map, Pro, redrawn (desktop-180): the beeper b1 is also a tracker column of its own, shown only when the song uses the beeper, typed like any channel; each non-chip source has its own column. Approved by D0k, 18 December 2026.
- Keep as written, Simple (board set simple-base): desktop-200. The same pin mark and menu as Pro, worded with parts and blocks; Check my song lists kept items; the time bar stays. Approved by D0k, 18 December 2026.
- Scroll and Back to the music, Simple (board set simple-base): desktop-187. The same Scroll selector as Pro in the play bar; Back to the music on the side where the song is playing; the time bar stays. Approved by D0k, 18 December 2026.
- Song progress bar, Simple (board set simple-base): desktop-188. The same strip as Pro under the play bar, the song in blocks; the block's time bar stays below it (UIX-038). Approved by D0k, 18 December 2026.
- Imported song in Simple (board set imported-simple): desktop-185. One part per channel named by what it mostly plays; empty chord row; drum names on the hits; tempo changes shown as tempo; Add a part shows the room; movement from the file can be taken off; nothing is re-fitted; the time bar stays. Approved by D0k, 18 December 2026.
- Roll view modes and range, Simple (board set simple-base): desktop-201. Show As written / What the chip plays and Range Common / Full on the tab row, as in Pro; part chips switch parts on or off, one always shown; the time bar stays. Approved by D0k, 18 December 2026.
- Channels and the channel map, Simple (board set simple-base): desktop-202. A Channel map tab beside Drums under the roll, the same map as Pro with parts named as in Simple (Auto / One channel per part, the beeper row b1); each part's channel tag opens the same channel menu; the time bar stays. Approved by D0k, 18 December 2026.
- Note ends, Simple (board set simple-base): desktop-203. Ends on the chosen note's panel (Stops at once by default, Fades out with the sound's fade or the note's own); right-click on a dragged box: Fade out from a position, fade length on a drag line (1 to F), applied to this note, the chosen notes, a part, every note of a sound or the whole song (FMT-036). Approved by D0k, 18 December 2026.
- Hover help, Pro (board set hover-help): desktop-204. Short one-line card in 12 px, after 1 s, below the item; F1 for the full card; Settings > Help: Hover help (Show after a pause / Only when I press F1), Pause, Card, Text size 11 to 16 px; Simple has the same settings (UIX-016). Approved by D0k, 18 December 2026.
- Text size, Pro (board set layout): desktop-195. Settings > Look > Text size: Automatic, Smaller, Normal, Larger, Largest, shown at once across the whole app while choosing; Hover help text 11 / 12 / 14 / 16 below it, sizes at Normal that grow with Text size (UIX-043).
- Note ends, Simple, final (desktop-203, redrawn): every fading note shows a V-shaped tail at its true length with its time; a handle on the note sets where the fade starts and the note's end is where it falls silent; stored exactly in frames; Ends on the chosen note (Stops at once by default); right-click Fade out on a dragged box applied to a note, the chosen notes, a part, a sound or the song. Approved by D0k, 18 December 2026.
- Play options on the Pro boards (D0k, 18 December 2026): desktop-178, 179, 180, 182, 186 and 204 redrawn with the play bar (Keys selector, loop, jump, Scroll, Position, Speed, Tempo, chip, Play at 1/2 x1 x2 x4) and the song progress bar; approved on that basis. desktop-182 (volume on chosen notes, Pro; Simple the same panel) approved. desktop-181 on hold for the drums test; desktop-183 redrawn the same way, content still open.
- Play at on every board (D0k, 18 December 2026, pre-approved; UIX-044): added to the play bar of the Simple boards desktop-184, 185, 187, 188, 200, 201, 202 and 203 (and to the Pro boards above). Every new board draws it in the play bar.
- Layout set redrawn 18 December 2026 17:10 with the pre-approved Play at control in the play bar (D0k, UIX-044): desktop-190 to 195 now show "Play at" as one "1x" button on laptops and tablets and as four choices on the large screen, right of Metronome in Simple and after the play buttons in Pro; the play bar compacts as docs/design/layout.md section 3 says.
- Approved by D0k, 18 December 2026 17:17 ("those boards are all approved"): desktop-178 view modes and range, 179 keep as written, 180 channel map, 181 drum boxes with channels, 182 volume on chosen notes, 183 several songs on a tape, 186 release mark, 204 hover help (all Pro, with the play bar, Play at and song progress bar), and desktop-205 Reverse (EDT-029; Pro; Simple the same menus). Every board's top bar is checked for alignment before it is shown.
- desktop-183 note (18 December 2026): the standard end screen shown on the board takes its art from the 256 x 192 detailed cassette logo (logo set v5); final art pending.
- Re-approved by D0k, 18 December 2026 17:53 ("ideal, all approved"): desktop-178 to 183, 186, 204 and 205 with the exact top bar (every control on one centre line; buttons 38 px, boxes 42 px).
- Approved under D0k's rule of 18 December 2026 23:39 (minor changes within his rules and decisions, boards especially, approved without asking; listed for him to see): desktop-206 coming back after a cut, Pro tracker (the over mark, Shift O; right-click If something cuts in with the four ways and their settings; the Ends / Over switch for a typed note in the pattern toolbar; inset of the four ways) and desktop-207 coming back, sound and song (right-click a sound: When cut in; Song settings: the song's way, a list of the four). Both follow FMT-037 as decided; top bar checked aligned. Redrawn the same day under D0k's board ethos of 23:40 (usable with very little knowledge): the typed-note switch reads Replace / Play over; each of the four ways carries a one-line meaning in its menu; Hear it (Space) named in the menu.
- Header alignment fixes, 20 December 2026, approved under D0k's rule of 18 December 2026 23:39 (exact alignment, nothing else changed): desktop-200 to 203 (Play at group moved down 1 px to the row's centre line) and desktop-191 (the five boxes 39 px tall like the buttons). The fixed renders supersede the earlier ones; every one exits 0 on the exact alignment check. desktop-206 and desktop-207 coming back after a cut are withdrawn (design corrected, CH 804); their over-notes successors go to D0k.
- desktop-206 notes played over other notes, Pro tracker (redrawn 20 December 2026: notes in the spare columns, Replace / Play over switch on a second toolbar line, faint dashed hidden line): approved by D0k, 20 December 2026.
- desktop-207 notes played over other notes, Simple Write view (drag onto a longer note, faint run-on line, Move to a free channel offered only when a channel is free): approved by D0k, 20 December 2026.
- Which files are final for desktop-206 and desktop-207 (settled 1 January 2027): the approved boards are the notes-played-over set, the Pro tracker in its second version and the Simple Write view in its third version, both kept outside the repository under the media hold. The two "coming back after a cut" files in this folder with the same numbers show the withdrawn four-ways design and must not be built from.
- desktop-208 menus, Pro Menu panel on Edit (names and items touching, one Delete, "On the chosen notes" sub-list, Note names / Numbers in / Theme moved to Settings): approved by D0k, 20 December 2026 ("yes that looks better").
- desktop-209 right-click on a note cell, Pro tracker (the common order for every view; every row also reachable without a right-click; new Length box in the inspector): approved by D0k, 20 December 2026 ("yes this looks good").
  - desktop-209 order refined by D0k, 20 December 2026: within the note group, rows go by how often they are used: Sound, Length, Loudness, Move, then Add movement and Rows; the same in every view. The board stands with that note.
- desktop-210 (Simple menus, v2) and the round-3 redraws of desktop-209 and desktop-210 (the Sound list with every palette sound and Change: Notes | Channel or Part | Song): approved by D0k in advance, 20 December 2026 ("assume they are ok and move on"), on passing the alignment check. desktop-211 (the whole menu table) follows the same way once redrawn most-likely-first.
- desktop-211 the whole menu table, most likely first (v4-211, with menu-table.md for JL4): approved under D0k's advance approval of 20 December 2026 (CH 835), zoom-checked (no top bar).
- Standard end screen for tapes and cards (EXP-015), the detailed cassette with the chrome wordmark, 256 x 192, version 44: approved by D0k, 21 December 2026.
- App icon, .FrenzAY file icon and browser-tab icon: the end-screen cassette as a realistic 3D render on a transparent background, one set for all three, 1024 to 16 px: approved by D0k, 22 December 2026.

- desktop-212 (labels on any part of the song, Pro) and desktop-213 (labels, Simple): approved by D0k 22 December 2026 ("the boards look great"), with the 13 ready-made kinds as drawn (FMT-041).
- tablet-35 and tablet-36 changed by D0k 23 December 2026 ("a"): on a tablet the virtual channel's count sits beside its letter in the heading, not on its own line, so Classic shows 8 rows at 1024x768 (UIX-039).
- desktop-214 (Keep this note as written too?, Pro with small pictures of the other views and Simple): approved by D0k 23 December 2026 ("yeah that looks fine"), BGN-011.
- desktop-216 (23 December 2026): media bar on the listening tape screen (v44 screen, rows 112 to 127, nothing moved). Waiting for D0k.
- desktop-216b (23 December 2026): media bar redrawn with the song's loudness shape in place of the plain bar (D0k asked for a mini waveform). Replaces desktop-216. Approved by D0k 23 December 2026, then WITHDRAWN by him ("that bar wont work": attribute clash, too blocky); replaced by desktop-216c.
- desktop-216c (23 December 2026): the song's shape drawn in blue as it plays; cell colours set once and never changed; centre line variant A, blank variant B. Approved by D0k 23 December 2026 with variant A and the shape of desktop-216d way 3. Clock changed by D0k 23 December 2026 18:41: one clock, left of the bar, counting down the time remaining, with an infinity mark when the song loops; the total on the right is gone (EXP-015).
- desktop-216d (23 December 2026): four ways to work out the song bar's columns (stronger stretch, hits on top, against neighbours, notes over drums), for D0k to pick. D0k picked way 3, against its neighbours (23 December 2026).
- desktop-215b (23 December 2026): the one keyboard with every key showing its note (big) and its computer key (small, key-cap outline); notes follow Octave and the Note names setting; narrow keys drop the octave, then the key cap. Replaces desktop-215. Approved by D0k, 23 December 2026 ("that looks great"). The range text beside Octave follows the Note names setting too.
- desktop-220a, 220b, 220c (30 December 2026): the Steady chip timing switch in Save as, Game extras, directly after Music volume and fade, the same tick (18 x 18 in that row), its help line under it and its hover card beside it (help-text section CA); 1440 x 900 and 1024 x 768 touch. Approved under D0k's standing rule for boards that follow approved patterns (18 December 2026): it repeats the existing Game extras row. checkalign has no dialog mode, so alignment was checked by eye on the crops.
- desktop-221 (2 January 2027): the front page (UIX-046, docs/design/front-page.md) and Choices (the Start screen with how you like to work as its top row), rendered from the live page: desktop-221-front-page 1440 x 900, tablet-221-front-page 1024 x 768 touch, desktop-221-choices 1440 x 900. Approved by the design side under QAL-092, 1 January 2027.
