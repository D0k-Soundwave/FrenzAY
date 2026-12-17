# The foundation: one song, one engine, our formats

Status: **D0k's decisions of 16 and 17 December 2026** (requirements UIX-026, ARC-001, QAL-001, ENG-016; CONVERSATION-HISTORY 633 to 639). This file overrides any other design file that disagrees with it. Every design, spec and build job is checked against it. A design choice that changes what is stored (not only what is shown) goes to D0k as a decision.

## 1. One song, one format

1. There is one kind of song: the tracker song. Simple is a simple, DAW-style way to work the tracker, not a second kind of song. Simple and Pro are fully compatible.
2. One song structure and one save method for every view. Every edit in Simple writes the tracker data directly.
3. Zero difference in the scope of audio Simple and Pro can make. Nothing typed in any view is refused, taken off or lost. Every song sounds identical in every view, and every display (tracker, Pro roll, Timeline, Simple roll, drum boxes, notation) edits every song.
4. The planner still shares Simple's parts (Tune, Chords, Bass, Drums, Echo) across the chip's channels, but it runs while the user edits and writes its result into real tracker cells. What is stored is exactly what plays, in every view and every export. Simple's clash fixes are written into the song as real, reported changes with Undo, never applied only at play time.
5. What only Simple uses (part names, the chord track, the drum grid, which part a note belongs to) is kept with the song as labels on the tracker data, never as a second copy of the notes.
6. Every existing song, starter, lesson, example and the beats library converts to the one format with every frame unchanged.
7. The two-kind model (blocks of parts beside blocks of cells, `pattern.parts`) is replaced. The every-view work (sources of each sound, notes holding every cell field) carries over as the way Simple shows tracker data.

## 2. Our formats

1. **.FrenzAY** is the tool's own project format: the whole song and project, irrespective of machine. It is the save of record.
2. **Our extended AY format family** carries a song for a machine. Each machine has its own suffix in one shared framework, one letter before AY: **XAY** is the ZX Spectrum version; others follow the same pattern (MAY for MSX, CAY for CPC, SAY for the ST, and so on; CH 526). They share one framework and stay compatible with each other.
3. **Everything the app saves, it can load.** A .xay (and every later member of the family) loads back as the same song in every view, the labels included when present. Labels travel in an optional section that the machine exports (.tap, .asm, binary) leave out, so player data stays as small as now (EXP-008).

## 3. Our engine is the basis

1. The one chip engine is the foundation everything is built on. It supports every AY function, tip and trick we have found (the research scans, SND-028 scene features and the rest), each proved by a test that plays it.
2. **Every machine in the engine now:** the engine supports, in this rework, every chip variation and combination we intend for the other computers: AY or YM, each machine's clock and frame rate, stereo layouts, more than one chip, the chip with the beeper and other sound sources. Each is proved by a test that plays it. The machines themselves, their settings and their screens are added in v2 (ENG-016).
3. Tricks not already in release 1 (the timer effects of ENG-014 among them) stay in v2; the engine is laid out so they bolt on, each held to these same checks.
4. Simple, Pro, the planner, the exports and every screen are checked to work on top of the engine and the formats, with nothing of their own.

## 4. No errors or issues on any page (QAL-001)

1. Every page and screen, in every view and mode (edit mode included), runs in Chromium-based browsers with nothing flagged: no console errors or warnings, nothing in DevTools' Issues panel.
2. A full audit first (every item with counts), then each fixed at its cause.
3. Then a check on every push fails the build if any page shows a single error, warning or issue.

## 5. How it is enforced

- Every job keeps the guard: every test song and starter, frame for frame, every export byte for byte, and (once built) the page check.
- Every new feature and every v2 machine or trick is held to sections 1 to 4.
- Order of work: a study (read-only) designs sections 1 to 4 against the code and gives a measured job plan; D0k approves it; then the build.
