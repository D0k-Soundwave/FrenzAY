# The foundation: one song, one engine, our formats

Status: **D0k's decisions of 16 and 17 December 2026** (requirements UIX-026, ARC-001, QAL-001, ENG-016). This file overrides any other design file that disagrees with it. Every design, spec and build job is checked against it. A design choice that changes what is stored (not only what is shown) goes to D0k as a decision; a storage choice that changes nothing seen or heard, where one option is clearly better on size or simplicity, is made by the design and reported to D0k afterwards (D0k, 18 December 2026).

## 1. One song, one format

1. There is one kind of song: the tracker song. Simple is a simple, DAW-style way to work the tracker, not a second kind of song. Simple and Pro are fully compatible. **Pro is the tool; Simple is Pro with less on show** (D0k, 18 December 2026; UIX-036): Pro is the view every design and build is made for, with every option visible and adjustable; Simple is Pro with the more complex items not shown on its main screens, every one still reachable through menus and settings. They are one thing, not two.
2. One song structure and one save method for every view. Every edit in Simple writes the tracker data directly.
3. Zero difference in the scope of audio Simple and Pro can make. Nothing typed in any view is refused, taken off or lost. Every song sounds identical in every view, and every display (tracker, Pro roll, Timeline, Simple roll, drum boxes, notation, tab) edits every song. **Every view fully edits every song** (D0k, 18 December 2026): there are many views of one tool on one engine and tracker, not two; no view only shows a song, and nothing a cell holds is out of reach in any view.
4. The planner still shares Simple's parts (Tune, Chords, Bass, Drums, Echo) across the chip's channels, but it runs while the user edits and writes its result into real tracker cells. What is stored is exactly what plays, in every view and every export. Simple's clash fixes are written into the song as real, reported changes with Undo, never applied only at play time.
5. What only Simple uses (part names, the chord track, the drum grid, which part a note belongs to) is kept with the song as labels on the tracker data, never as a second copy of the notes.
6. Every song the app ships (example and demo songs, starters, lessons, the beats library) is remade with the new engine in the one format so that it meets every current rule, and so is every song added later (D0k, 18 December 2026). Files saved before release 1 are test versions and are not loaded; from release 1 on, every file the app saves loads in every later version (D0k, 18 December 2026; FMT-029).
7. The two-kind model (blocks of parts beside blocks of cells, `pattern.parts`) is replaced. The every-view work (sources of each sound, notes holding every cell field) carries over as the way Simple shows tracker data.
8. **Only what can play is shown** (D0k, 18 December 2026; UIX-037): Only what can play is shown: in every view, for every kind of sound (notes, chords, drums, rolls, echoes, tricks), a place or choice is offered only where something put there will genuinely play; places and choices that would not play are not present at all (not greyed). Where a channel is free, a new note or chord is offered there; where the channels are taken, a trick (for example a drum taking turns, a shared buzz) is offered only where it really fits; a roll count is offered only where the step's frames can play it.
9. **The tracker shows everything stored in the song** (D0k, 22 December 2026): every cell the song holds is shown in the tracker, with nothing hidden, whichever view wrote it. D0k: "Absolutely, thats kinda the point of all of this bullcrap".

## 2. Our formats

1. **.FrenzAY** is the tool's own project format: the whole song and project, irrespective of machine. It is the save of record.
2. **Our extended AY format family** carries a song for a machine. Each machine has its own suffix in one shared framework, one letter before AY: **XAY** is the ZX Spectrum version; others follow the same pattern (MAY for MSX, CAY for CPC, SAY for the ST, and so on; CH 526). They share one framework and stay compatible with each other.
3. **Everything the app saves, it can load.** A .xay (and every later member of the family) holds the whole song: all the data a play routine needs to play it exactly, written from the song's cells, and nothing else. It holds no player code. It always keeps the song's identity: its title, author and comment, and the name of every instrument (sound) it uses. It loads back as that same song into Simple or Pro with zero difference: one format, one player, one file; Simple and Pro are only two ways of looking at and working the same song, Simple made so beginners can use the format easily (D0k, 17 December 2026). **A .xay holds every song detail** (D0k, 31 December 2026, replacing his 17 December rule that Simple-only things stay in the project file only): the .xay holds the whole song as the project file holds it, Simple's parts, the chord track, the drum grid, palettes and kits included, beside the one player's song data; only settings and other project-only things stay in the .FrenzAY project file.
4. **The player is its own piece of code.** It is saved on its own, and put together with the song where a file must play by itself: .tap, .tzx and the other emulator and load files start playing the song on their own. Every machine export stays as small as it can be (EXP-008).

## 3. Our engine is the basis

1. The one chip engine is the foundation everything is built on. It supports every AY function, tip and trick we have found (the research scans, SND-028 scene features and the rest), each proved by a test that plays it.
2. **Every machine in the engine now:** the engine supports, in this rework, every chip variation and combination we intend for the other computers: AY or YM, each machine's clock and frame rate, stereo layouts, more than one chip, the chip with the beeper and other sound sources. Each is proved by a test that plays it. The machines themselves, their settings and their screens are added in v2 (ENG-016).
3. Tricks not already in release 1 (the timer effects of ENG-014 among them) stay in v2; the engine is laid out so they bolt on, each held to these same checks.
4. Simple, Pro, the planner, the exports and every screen are checked to work on top of the engine and the formats, with nothing of their own.
5. **Shared systems everywhere** (D0k, 20 December 2026, NFR-011): wherever possible each job is done by one shared system across the whole tool (one hover system, one menu part, one keyboard, one time text, one note-name table, one loudness rule); there is no use in duplicating when we can share. A new part is built only when nothing does the job; a copy found is merged.

## 4. No errors or issues on any page (QAL-001)

1. Every page and screen, in every view and mode (edit mode included), runs in Chromium-based browsers with nothing flagged: no console errors or warnings, nothing in DevTools' Issues panel.
2. A full audit first (every item with counts), then each fixed at its cause.
3. Then a check on every push fails the build if any page shows a single error, warning or issue.

## 5. How it is enforced

- Every job keeps the guard: every test song and starter, frame for frame, every export byte for byte, and (once built) the page check.
- **Every view displays every song correctly** (D0k, 17 December 2026): a song loaded from any file the app saves (.FrenzAY, .xay and the rest) shows the same song correctly in every view: the Simple roll, part pages, chord row and drum boxes, the Pro tracker in each layout, the rolls, the Timeline, notation and tab, in both view modes. A test holds every test song and starter to it in every view, checking what each view draws against the song's cells (not by picture alone), and the review screenshots are compared with the boards. **The view reflects the sound on every machine** (D0k, 17 December 2026): what the views show matches exactly what is heard on the machine the song is set for, for every machine the tool supports (the 128K and the Pentagon now; each later machine, chip, clock and channel count as it comes); changing the machine changes the view with the sound, and the test runs for every supported machine.
- Every new feature and every v2 machine or trick is held to sections 1 to 4.
- Order of work: a study (read-only) designs sections 1 to 4 against the code and gives a measured job plan; D0k approves it; then the build.
