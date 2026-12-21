# 04 File formats

> **Superseded in part (17 December 2026):** in "One project file, a format for each machine", XAY (and each later family member, one letter before AY) is a format the app also loads back as the same song in every view; an optional labels section carries Simple's part names, chord track and drum grid, and machine exports leave it out. The project file is the save of record (foundation.md 2).

Implement from these descriptions and the cited public documentation. Never copy code from implementations without a compatible licence (see docs/10). Where a detail is uncertain, write a spec note in `docs/specs/` and verify against real files and reference players (black-box).

## Project file (FMT-016)

The app's own file, and the only way to save a song without losing anything. Built in M2.4 (`src/core/project.js`).

**It is JSON text, UTF-8, with four fields:**

```json
{ "mark": "ay-song-project", "version": 15, "savedWith": "<app name and version>", "song": { ... } }
```

| Field | Meaning |
|---|---|
| `mark` | Always `ay-song-project`. **A file is a project if and only if it has this mark.** It is recognised by what is inside it, never by its name or extension, and the mark does not contain the product name (NFR-009), so a file saved under an earlier name still opens |
| `version` | The layout version, a whole number: 22 (FMT-029, FMT-030, FMT-032, FMT-033, FMT-036, 20 December 2026), the one layout of release 1, written for every song: the address form (15) with instruments named by their permanent ids (16), every sound the song holds in the written lane form (17), the kit drums of its own kit so too (18), its palette's drums so too (19) the parts' sounds in the song's sounds list with ids of their own (20) and the kits' drums in that list, each kit a row of `kits` (21), and a note may end with a release (22). From release 1 on it is raised only when the layout changes, and every later version reads every layout a released version wrote. The layouts 1 to 21 below were test versions before release 1 and are not read |
| `savedWith` | Which app wrote the file. For people and fault reports only; nothing depends on it |
| `song` | The song model: see `docs/02-architecture.md`, "Data model (Song)" and "Fields in detail", with every channel named by its address (below) |

**Rules.**

- **Nothing is lost.** Saving and opening gives back exactly the song that was saved, every field included. Fields this version does not know (written by a later version within the same layout) are kept and written back.
- **Empty names stay empty.** A song, sound or block with no name is saved with an empty name. The words the interface shows instead ("Untitled song" and so on) are never written into the file.
- **Only valid songs are saved.** A song that `validateSong` rejects is not written: a file that would not open again is worse than an error at save time.
- **A newer layout is refused.** A file whose `version` is higher than this app knows is not opened, and the app says why: opening and saving it here could lose what the newer app added.
- **A file from before release 1 is turned away** (FMT-029, 18 December 2026). A file whose `version` is lower than 15 was saved by a test version before release 1: it is not opened, converted or brought up, and the app says so in one plain message (string id `open.before-release`, on File, Open, a dropped or imported file, a shared link and a recovery copy), never a console error. Nothing in it is read.
- **A damaged song is refused,** with the place of the first fault. The app never opens a song it cannot hold correctly.
- **Reading never fails by crashing:** whatever it is given, it answers with the song or with a plain sentence saying what is wrong.

**What the numbers mean (ENG-016).** Every number in a song is in the units of the machine and chip it was made for, which the song's `target` names, and `target.machine`, `target.clock` and `target.rate` are required in every layout (`validateSong`). Tone, hiss and buzz periods (in cells, sounds, instruments, note tables and moves) count cycles of `target.clock`. Lengths counted in frames (speeds, a sound's frames and lanes, restarts, echo steps) count frames of the machine's frame rate, as the machine table gives it for `target.machine`, times `target.rate` / 50. Levels are steps of the chip in `target.chipType`. Lengths in seconds, pitches in Hz and `bpm` belong to no machine. Opening or saving a file never changes these numbers. Carrying a song to another machine is one step (tempo fitted, periods retuned, with its report) that makes the song for the new `target`; it is the user's choice, never done on opening.

**File name and extension.** The extension comes from the identity file (now `.FrenzAY`). The suggested file name is the song's title with characters that file systems refuse taken out. When opening, the app offers the current extension, any used under earlier names, and `.json`.

**Size** (measured 14 November 2026): a new empty song is 1,704 bytes; the test songs are 1.9 to 3.3 KB; a song at every PT3 limit (85 patterns of 100 full rows, 31 samples of 64 lines) is 3.7 MB. Files over 64 MB are refused as not being projects; that figure is an assumption, chosen to be more than ten times the largest realistic song.

**Autosave and recovery copies** hold the same text as a saved project.

**Lane sounds (SND-027, 3 December 2026).** A sound may hold `lanes` in place of `frames` and `loop` (`docs/02-architecture.md`, "Lane sound"): six optional lanes, each with its steps, its loop step or `hold: true`, and `keep` on pitch, noise and buzz. The layout version is 3 for lane sounds (design ruling, 3 December 2026): an app from before them refuses the file as a newer layout rather than opening it without its lanes. Layout 2 files open unchanged.

**Moves (EDT-021, 3 December 2026).** A song may hold a Moves list, `moves` (`docs/02-architecture.md`, "Moves"): each move its name, 1 to 64 steps and its loop step or `hold: true`; and a cell may hold the effects `vibrato`, `buzzVibrato`, `move` and `buzzMove`. The Moves list rides on layout 3 (the same step as lane sounds); an older app refuses the file as a newer layout.

**Every channel named by its address (layout 15, FMT-030, 18 December 2026).** The file names every channel by its chip, counted from 1, and its letter: `1A`, `1B`, `1C`, `2A` and on (`core.songChips`, the one place that knows a song's chips and channels and lists its addresses in order). A source that is no chip channel is a letter and a number: `v1` the virtual part; `s1` the sampled drum track, `b1` the beeper and `d1` a DAC are kept for later and not written. Stored by address:

- `pattern.channels`: `{ "1A": rows, "1B": rows, "1C": rows, ... }`, exactly the song's channels, and `"v1": rows` where the block has a virtual part.
- `pattern.extra`: `{ "1A": lists, ... }`, every channel of the song.
- `song.extraColumns`: `{ "1A": 0 to 3, ... }`, every channel of the song.
- `song.planner.channels`: the channel each of the planner's A, B and C plays on, as addresses of the planner's chip (`["1C", "1A", "1B"]`).
- `pattern.labels.cells`: each label's key is `<address>.<column>.<row>` (below).
- `song.labels.parts`: a part's home channel, `home`, is an address (`"1A"`, or `"v1"`).

**Labels (FMT-030, docs/design/foundation.md 1.5, 18 December 2026).** What only Simple uses (which part a note belongs to, its role, the few fields its cells cannot say) is kept beside the cells as labels, never as a second copy of the notes; what plays is the cells. Both are optional and left out when empty, so a song without labels is written exactly as before (labels did not change the layout):

```json
"labels": { "cells": { "1A.0.0": { "id": "n1", "role": "head" }, "2B.1.12": { "id": "n2", "role": "rest" } },
            "notes": { "n1": { "part": "tune", "length": 8 }, "n2": { "part": "counter" } } }
```

- A key is the cell's address, its column (0 the channel's own cells, 1 to 3 its extra columns) and its row, joined by dots: `1A.0.12`, `2B.1.12`, `v1.0.12`. No leading zeros.
- A label is `{ id, role }`: `id` names a record of the block's `notes`; `role` is `head`, `rest`, `drum`, `echo` or `thicken` (for echo and thicken, `id` is the note echoed or thickened).
- A record is `{ part, length?, tone?, echo?, fix?, keep?, drum?, level?, roll? }`: `part` one of `tune`, `chords`, `bass`, `drums`, `counter`; no field repeats a cell's pitch or row. Record ids are a small letter then up to 15 small letters or digits (`n1`, `n2` ...); a block copied by the app gets ids of its own.
- `song.labels` is `{ parts: { <part>: { name?, home? } } }`.
- **Refused as damaged** (at save and at open, `validateSong`, each with a plain reason naming the key): a key that is not of the form above; a key whose source (`s1`, `b1`, `d1` are not built), channel, column or row the song does not have; a key naming an empty cell; a label naming no record of its block; a record no label names; an unknown role, part or field.
- Labels never play and never reach a machine export: a block cut for playing or for bar sharing leaves them out, and every export is byte for byte as for the same song without labels (`tests/golden/labels-exports.test.js`).

**A song's sounds in the lane form (FMT-032, layout 17, 19 December 2026).** Every sound a song holds as a sound, its parts' sounds (in its sounds list since layout 20, below; before, `partSounds.tune`, `.chords`, `.bass`, `.counter`: `{ id, name, sound, ... }`) and its palette's tones (`palette.sounds[]` of kind `tone`), is held as its written lane form ("The written sound form" below) at the song's chip clock (`target.clock`), with the settings it was made with as `labels.settings`; in memory as in the file, so nothing is converted on save or load. The settings never play: the editors write the lanes from them when the sound is chosen or edited, and every copy into a song (Sounds stage, starters, tab sounds, Check my song's fix, a MOD import's sounds, a palette set-up loaded) writes them so. When the song's chip clock changes (its machine, the chip switch, an export for another machine) every such sound is written again from its labels at the new clock, since a fixed pitch in Hz and a buzz in seconds are in periods of the clock. A sound the lane form cannot hold yet (a glide from the note before: outrunLead, until the cross-part decisions are written into cells) is held as its settings. Refused as damaged: a written form that does not read or fails the form's check, settings that fail the sound check, lanes that are not the ones its labels write at the song's clock, and settings held where the lane form holds them. A palette set-up file (SND-034) holds its tones as the song held them; loaded, each is written at the song's clock. The kit drums of a song's own kit copy are held so too since layout 18 (below), and a palette's drums since layout 19: `drum: { role, sound }`, its `sound` the drum's written lane form at the song's chip clock, as a kit drum's (a set-up file holds it as the song held it, or as its frames; loaded, it is written at the song's clock), written again from its labels when the clock changes; frames held in a song are refused. The sequencer plays a cell naming such a sound from its stored lanes; the planner and the parts path read its labels, which give the same lanes.

**A kit drum in the lane form (FMT-032, layout 18, 19 December 2026).** Each drum of a song's own copy of its kit (in its sounds list since layout 21, below; before, `partSounds.drums.kit.drums[]`, `{ id, name, role, sound }`) holds its drum id, its name, its planner role, and its sound as the lanes it plays at the song's chip clock, written as every sound is ("The written sound form" below): `{ lanes: { volume, switches?, pitch?, noise? }, labels?: { hz } }`. `volume`: the drum's level on each of its frames (1 to 256 frames), held; a drum plays its volume lane's steps once and then ends (no loop, no release). `switches`: the tone and the noise on each frame (left out: the tone alone on every frame); a frame with neither is silent. `pitch`: `{ fixedPeriod }` on each frame whose tone is on, in periods of the song's chip clock; a frame with the tone off holds the step before it. `noise`: the noise period on each frame whose noise is on; a frame with the noise off holds the period before it (the first, before the first). Every lane but the volume holds its last step and ends where its steps stop changing; a lane whose every step is the default (tone on, no pitch of its own, noise period 0) is left out. `labels.hz`: the pitch in Hz of each frame whose tone is on, in order, a run of equal pitches written once with its count `[n, hz]` where that is the shorter; a drum with no tone has no labels. The pitch in Hz is the drum as it was made: when the song's chip clock changes, each drum's fixed periods are written again from it, as a part's fixed pitch is. Refused as damaged: a written form that does not read, a lane that loops or is not a drum's (a buzz lane), a level past 15, a frame with the level alone or a gate's mute, a pitch other than a fixed period, a frame with its tone on and no fixed period, `labels.hz` not one pitch above 0 for each frame with its tone on, any other field, and lanes that are not the ones its labels write at the song's clock. The preset kits (`src/presets/part-sounds.js`) and a starter's own drums (`src/presets/starter-tunes.js`) are stored the same way at the 128K's clock. Files of layout 17 are from before and are turned away (FMT-029).

**Instruments by id (FMT-033, layout 16, 19 December 2026).** An instrument of `samples` may hold `id`, a whole number 0 to 254, on every instrument or on none, each once; a list without ids reads each id as the instrument's place. The list's edits write ids: an instrument keeps its id when the list is put in another order, another is deleted or one is pasted; a new instrument takes the lowest free id; a list whose ids all equal their places is written without them (so a song never reordered, and every song from before, holds none and is written as before, its version apart). Every reference to an instrument (a cell's `sample`, a palette instrument's `sample`, a part note's own `cells[].sample`, a kit drum's `sample`) names its id, so the list's order is only the order shown. Refused as damaged: an id out of range, twice, or on some instruments only, and a reference to an id the list lacks. The machine exports number the instruments in the list's order, as before.

The blocks of the other songs (`subsongs`) and of the kept versions (`versions`) are stored the same way. A file naming a channel the song does not have, or missing one it has, is refused as damaged. No flat channel number is stored. Machine exports keep each machine's own layout (EXP-008), and a PT3 import's three channels are `1A` to `1C`. The song in memory holds every one of these by address too, so a song is written and read as it is, with no conversion step, and the song check names a wrong or missing address in its message (a block holding its virtual part anywhere but `channels.v1` is refused).

**Extra columns (EDT-022, 4 December 2026).** A song may give a channel extra columns: `song.extraColumns` (per channel by its address, 0 to 3) and `pattern.extra` (per channel by its address, a list of rows lists). They were first written in layout 4; since release 1 every song is written in the one layout (15, above).

**A column's first note names its sound (19 December 2026; no layout change).** In a song's cells, the first note of each column (a channel's own column and its extra columns, in the order the song plays) has its sound named at or before it by `sample`, `sound` or `hit`; the song check refuses a file where it does not, and the PT3 reader writes the first sample into a channel's first note where the file names none. Every file written until now already did.

**A song holds what it uses (layout 5, 6 December 2026; D0k's rule of 5 December 2026).** A saved song holds its own copy of every sound and kit its parts use, the part defaults and the default kit included: `writeProject` fills `song.partSounds.tune`, `.chords` and `.bass` (`{ id, name, sound }`) and `song.partSounds.drums` (the kit, `{ id, name, kit: { main, drums } }`, each drum `{ id, name, role, sound }`, its sound in the lane form since layout 18: "A kit drum in the lane form" below; until layout 17 `{ id, name, role, frames: [{ level, hz, noise }] }`) for each part with a note or hit in any block, so a later change to a default or a kit never changes a saved song. A part the song does not use holds nothing. A song holding a kit copy is written in layout 5: an app from before kit copies refuses it as a newer layout. Every other song is still written in layout 3 or 4. **The scene's features (layout 8, 9 December 2026; SND-028).** A part's note or a part's sound (its Lite version and ranges included) may hold `toneSlide: { delay, step }`, the tone slide in period steps, and a song may hold `partLoudness: { tune, chords, bass }`, each part's own channel volume (1 to 15). A Tune or Bass note may also hold `portamento: { delay, step }`, the glide in period steps from the note before, and a part's sound `volumeSlide` (a volume slide mark a frame) and `toneOffsets` (a period offset a frame, which may accumulate) (job 2). A part's note may also hold `baseNoise` (0 to 31), `buzzSlide: { delay, step }`, `onOff: { on, off }`, `soundFrom` and `patternFrom` (1 to 255), and a sound `noiseBuzzOffsets` (one `{ by, accumulates }` a frame of its volume, by -16 to 15) (job 3). A song holding any of them is written in layout 8, so an app from before them refuses it as a newer layout rather than as a damaged song; both are kept exactly. A song with a noise order (`noiseOrder`: the order a chip's channels set the one noise period where more than one plays noise, the last winning; absent A, B, C; an SQT import names C, B, A; 9 December 2026) is written in layout 8 too, since an app from before it would play it with C's noise winning. **Drum rolls (layout 7, 7 December 2026).** A drum hit may hold `roll`, the number of quick hits it plays inside its one step (2, 3 or 4; absent is one hit). A song with any roll is written in layout 7, so an app from before rolls refuses it as a newer layout rather than as a damaged hit; the roll is kept exactly. A file of layout 4 or older, which named a default by leaving it out or a kit by its id only, is given by the reader the earlier default sound (Flute, Electric piano, Bass guitar (picked)) or a copy of the kit it names (the earlier Rock kit where it names none, or one this version does not have), from a set kept only for that, so it sounds as it did.

**Seventh chords (layout 6, 7 December 2026; D0k's decision of the same day).** A block's chord `quality` may be `seventh` (7), `majorSeventh` (maj7) or `minorSeventh` (m7) besides `major` and `minor`. A song holding one anywhere in its chord tracks is written in layout 6: an app from before seventh chords refuses it as a newer layout rather than as a damaged song. Every other song is still written in layout 3, 4 or 5, and files of layout 5 or older open as before.

**The Echo's settings and a block's own planner switches (layout 9, 10 December 2026).** A song may hold `echo: { steps, down }`: how many steps late its Echo notes sound (1 to 255) and how many levels quieter than their notes (0 to 15), each optional; without it the Echo is 2 steps late at half its note's loudness, as before, and a copy brought to level 0 is left out. A block may hold `planner: { ways, partWays }`, its own switches for the planner's ways, over the song's `planner.ways` and `planner.partWays` (the part order stays the song's), so a way can be used in some blocks only. A song holding either is written in layout 9: an app from before them would play the song differently, so it refuses the file as a newer layout. Both are kept exactly; every other song is written as before, and files of layout 8 or older open as before. A cell's `keepSlide` (true on a note: the note starts without clearing the slide amount built up so far; set by SQT import only, 9 December 2026) is written in layout 8, as the scene's features are.

**The counter line (layout 10, 10 December 2026).** A block may hold `parts.counter`, a fifth line of notes `{ row, length, note, loudness }` (loudness optional) beside the four parts, played by the planner's way `counterInGaps` only where a channel is free for a note's whole length, in the song's `partSounds.counter` (the counter line's own sound, kept as a part's sound is: `{ id, name, sound }`) where it holds one, else in the Tune's sound. A song holding either is written in layout 10: an app from before it refuses the file as a newer layout rather than as a damaged song. It is kept exactly; every other song is written as before, and files of layout 9 or older open as before.

**A sound for every note, and the sound palette (layout 12, 13 December 2026; EDT-027, SND-034).** A song may hold a sound palette, `song.palette = { name, sounds: [...] }`, and a note, a chord's note or a drum hit may name one of its sounds, `sound: id`, to play in it in place of its part's sound (the part keeps its usual sound; the next note without `sound` plays the part's). A palette sound is `{ id, name, kind, colour, out?, sample? }` (the parts' sounds are sounds of the same list since layout 20, below) (its `id` never a kit drum's name, so a cell names either by one id: FMT-033; a palette or set-up file holding one is refused) with `kind: 'tone'` and a `sound` as a part keeps it, `kind: 'drum'` and `drum: { role, sound }` as a kit keeps a drum (its sound in the lane form since layout 19, above), or `kind: 'instrument'` and `sample` (Pro: an instrument of the song by index, given to cells by their own `sample`). `out: true` marks a sound taken out of the palette that notes still use: it stays in the song, out of the palette. A tone sound is for the Tune, Chords and Bass, a drum for Drums; the checks refuse a note naming a sound the palette does not hold or of the wrong kind. A chord plays the sound of its first note that has one. A song is written in layout 12 when it holds a palette or any note with `sound`; every other song is written as before, and files of layout 11 or older open unchanged. A palette is also a file (`{ mark: 'ay-sound-palette', version: 1, name, sounds }`, the set-up saved and loaded from the palette card) that loads into any song. **Beats** (13 December 2026): the palette may also hold `beats: [id, ...]` (ids of the ready-made beat library, each once, at most 500), `suit: true` (the option "Suit the beat to the tempo", present only when on) and `keep: false` (the option "Keep beats in set-ups", present only when off); a palette with beats alone is still layout 12. The set-up file carries `beats` too unless `keep` is false; a set-up without `beats` loads without touching the song's beats.

**The song's sounds list: the parts' sounds in it (FMT-033, layout 20, 20 December 2026).** The parts' sounds are sounds of the song's one sounds list, `palette.sounds` (the list the palette's sounds are in), each `{ id, name, kind: 'tone', part, from, sound, shape?, chord?, chordSpeed?, thicken? }`: `part` (`tune`, `chords`, `bass` or `counter`) is the label of the part whose sound it is, one sound a part; `from` is where it came from (a library sound's id, `made`, `mine-N`), as `partSounds.<part>.id` said before; `sound` and the labels as a part's sound held them (layout 17, above). Its `id` is the song's own, `#` and a number (the lowest free, `#1` first), and never changes: a cell names the part's sound by it (`{ id }`, layout 14), and choosing another sound for the part (the Sounds stage, a starter, a tab sound, Check my song's fix, a MOD import) puts the new sound in its place under the same id, so every note naming it follows. A part's sound is not shown in the palette, never goes in a set-up file and holds no `colour`, `out` or `sample`; only a part's sound holds `from` and the labels. A part's sound taken away is removed from the list, or, where a note names it, kept as a sound out of the palette (`out: true`, no `part`). A sound given to the palette under an id a part's sound holds is given an id of its own. `partSounds` held only the Drums' kit in a file of layout 20, and holds nothing since layout 21 (below): a file holding a part's sound there is refused as damaged. Refused too: two sounds for one part, and a part's sound that is not a tone or names no `from`. Every song plays and exports as before, frame for frame and byte for byte.

**The song's kits: their drums in the sounds list (FMT-033, layout 21, 20 December 2026).** `kits` is the song's kits, each `{ id, name }`, and a kit's drums are sounds of the song's one sounds list (`palette.sounds`) with the kit's id as their `kit` label, in the kit's order. The Drums part's kit (the song's own copy of its kit; before, `partSounds.drums`) is the row with `part: 'drums'` and `main` (the drums Change kit shows first), at most one; its drums are `{ id, name, kind: 'drum', kit, drum: { role, sound } }`, a palette drum's form (layout 19), `id` the drum (`kick`, `snare` ...; `App.core.PART_DRUMS`), the id a drum hit and a cell's drum's turn name it by, which never changes, once each, at least one. Choosing another kit puts the new kit's drums where the old kit's stood under the same ids, so every hit and cell naming one plays the new kit's drum; a drum the new kit lacks still plays as the nearest it has until the shipped songs are remade (FMT-029). A Pro kit (a row without `part`) holds the instruments it names as `{ id, name, kind: 'instrument', kit, sample }`, `id` the song's own (`#` and a number), as `kits[].drums[] = { name, sample }` held them before. A kit's drum is not shown in the palette, never goes in a set-up file and holds no `colour`, `out` or `part`; a drum's id is a drum of the Drums part's kit only. A file holding `partSounds` at all is refused as damaged, as are a kit row holding `drums` or any field but `id`, `name`, `part` and `main`, a kit's drum naming no kit, a Drums part's drum that is not a drum or not a drum id, and a Pro kit's drum that is not an instrument. Every song plays and exports as before, frame for frame and byte for byte.

**A part note holds everything a cell can (layout 13, 16 December 2026; UIX-026).** A note of the Tune, the Bass, the Chords or the counter line may hold `cells: [{ at, ... }]`, the cells of its own column: `at` the step counted from the note's own (0 to its length less one), in order, one entry a step, each with a cell's fields but the note (`sample`, `ornament`, `volume`, `envelope`, `noise`, `effects`, `keepSlide`, `placedAt`), each as a cell holds it. At 0 the note's own cell (its volume is the note's `loudness`; no `speed` effect, which is the block's tempo cell; the keep-slide and placement marks only there); at a later step a cell under the sounding note. A note with `cells` holds no scene field, own move, movement other than `echo` or palette tone beside them (a palette instrument it may: it is the instrument of its own step). A drum hit may hold `cells` too (D0k, 16 December 2026): `at` from its own step to the block's end, its own step's volume being its level. The note plays its cells as a column of cells plays them. A palette `instrument` sound's `sample` counts from 0 (0 to 254), as cells count instruments. A song holding any is written in layout 13, so an app from before refuses it as a newer layout; every other song is written as before, and files of layout 12 or older open unchanged.

**A cell names a song sound (layout 14, 18 December 2026; UIX-026, one song, one format).** A tracker cell (a channel's, an extra column's or the virtual channel's) holding a note may hold `sound`: `{ id }`, a sound of the song's one id space (FMT-033, 20 December 2026): a sound of the song's palette of kind `tone` or `instrument`, or a kit drum (below); a part's sound is named so too, the song holding it in its palette under its id (no cell names a part or a list place: `{ part }` and `{ palette }` are refused), with `lite: true` for its Lite version (refused where the way of the sound the note plays has none, and for an instrument). A palette instrument is played as the cell's own instrument. Any other sound is played as the planner plays a part note with that sound (docs/02-architecture.md, "A cell naming a song sound"): a column's notes naming such sounds, up to its next other note or the block's end, play as a Tune part of those notes; each is held to the next note or note end in its column: after `off` it is silent at once, after `release` its sound's fade (or the release's own) plays on, to the next note, note end or the block's end (below); its loudness is the cell's `volume`, else the column's. Beside `sound` a cell holds only its note, `volume`, `placedAt`, `hit`, `delay` and `speed` effects: an instrument, ornament, buzz, base noise, the keep-slide mark and other effects are the sound's own and refused. A palette instrument takes these from the cell, as a cell playing it does (imports keep everything, D0k, 20 December 2026): beside a `sound` naming an instrument a cell may hold its ornament, buzz (`envelope`), base `noise`, the keep-slide mark and any effect, and an instrument named with no note changes the instrument under the note held, as a `sample` with no note does; only an instrument as well (`sample`) and a note end naming it are refused. The file's layout is unchanged. A part note's own `cells` never hold `sound` (the note names its own). A kit drum is named `{ id }` by its drum name (one of the kit's drum names, which no palette sound takes as its id, so an id names one sound; the song's kit plays it, or the nearest drum it has, as a drum grid's hit naming it), with no Lite version; such a note plays the drum as the planner plays a hit where nothing else starts, at the note's loudness, its note number unused. A song holding any such cell is written in layout 14, so an app from before refuses it as a newer layout; every other song is written as before, and files of layout 13 or older open unchanged. The exporters write such a song from its frames (the fitter: PT3 only where it plays exactly, EXP-012; the compact form), never cell for cell.

**An instrument in the one sounds list (FMT-033, 20 December 2026; layout unchanged).** The palette's list may hold an instrument's own sound: `{ id, kind: 'instrument', sample, list: true }`, `id` the song's own (`#` and a number), `sample` the instrument's id; no `name` (the instrument's own), `colour` or `out`, at most one for each instrument, never in a set-up file and never shown in the palette. A cell names such an instrument by the number of its id alone (`"sound":12` for `#12`, 21 December 2026: the shortest form that keeps the id permanent; the file holds the cell as memory does), holding everything a cell playing it holds. Refused as damaged as well: such an instrument named by `{ id }`, a number naming no instrument's own sound, and an instrument's own sound whose id is not `#` and a number. An imported PT3, STC, SQT or STP song lists every instrument so and names it by id in every cell, and so does every song made in the app (21 December 2026): its first instrument's own sound is `#1`, its other sounds' ids come after. A part note's own cells name their instrument the same way (`"cells":[{"at":0,"sound":1}]`); a number there naming no instrument's own sound, or beside `sample`, is refused as damaged. The machine exports write such a cell as the instrument's number, as before. Refused as damaged: `list` other than true, on a sound that is not an instrument, beside a name, colour or `out`, an instrument listed twice, or naming an instrument the song lacks.

**A drum's turn and a late start in a cell (layout 14, 18 December 2026; UIX-026, one song, one format).** A tracker cell may hold `hit`: a drum's turn before its note, `{ id }`: a kit drum (as above) or a drum of the song's palette, by its id, with `level` 1 soft, 2 normal (left out) or 3 strong as a drum grid's hit holds it, `whole: true` (the whole drum over a held note; left out, the drum keeps its first 2 frames while a note is held, the planner's "drums take turns, attack only") and `carryOn: true` (the note carries on under the drum; left out, it starts again from its attack after it, the planner's "chord carries on after a drum" off). It goes before any note but a kit drum named as a sound: a note naming a sound, a note an instrument plays (with everything such a note holds: its `sample` or a palette instrument as its sound, ornament, buzz, base noise, effects), a note-off, or no note (the drum takes its turn on the note the column holds, a note naming a sound or one an instrument plays, which goes on after it by the hit's rules and is never cut); beside a hit with no note a cell holds no instrument, ornament, buzz, base noise or effect but a speed. A cell may hold `delay`: it is read that many frames into its step, a whole number 1 to 254 (a step shorter than that reads it on its last frame); a speed beside it still sets the step's length from its start. A part note's own `cells` hold neither. Both play as the planner plays the same thing (docs/02-architecture.md, "A drum's turn and a late start in a cell"). A song holding either is written in layout 14 and exported from its frames, as a cell naming a sound.

**A note ends with a release (FMT-036, layout 22, 20 December 2026).** A cell's `note` is a note number, `"off"` or `"release"`. `"off"` silences the note at once. `"release"` fades it from the level it has at that moment, before the channel volume scales it, the first step on the release's own frame: by the sound's own release (one step down every n frames, the sound's `release`), or by the cell's own, which wins for that note: `release`, 1 to 15 frames a step, or `releaseFrames`, a whole length of 1 to 65,535 frames, over which the level is the level before times the frames left of it, rounded up, so the note is silent on exactly its last frame. A cell holds at most one of the two, and either only beside `"release"`. A sound with no release (a song instrument holds none) is cut by `"release"` as by `"off"`, unless the cell gives its own. A new note, `"off"` or another `"release"` ends a release; the next release fades from the level the note has then. The sound's pitch, switches and hiss move on through the release; its buzz stops where the note's hold ends, and the level falls from there. A release of a sound a cell names ends with its block, as the sound's fade always has (a run of such notes ends at its block's end); a release of a note an instrument plays carries on into the next block, as the note does. A part note's own `cells` hold no release (a part note ends by its length). Simple writes `"release"` where a note naming a sound ends (a note given its length, a note ended), so every fade plays as before; after any other note it writes `"off"`. Until the compact form and PT3 carry a release as their own items, a song holding one is exported from its frames (the fitter; PT3 only where it plays exactly). Files of layout 21 are from before and are turned away (FMT-029).

**The ways a song sound holds (layout 11, 13 December 2026; `docs/specs/one-shot-buzz-spec.md` 8.2).** A song is written in layout 11 when any of its sounds (part sounds, the counter line's sound, Lite versions and ranges included) holds a buzz shape outside 8, 10, 12, 13 and 14, `buzz.restarts`, `buzz.toneOff`, `buzz.free`, `buzz.strikeAgain` or `levelOnly`. An app from before layout 11 refuses such a file as a newer layout. Every other song is written as before (layout 3 to 10), and files of layout 10 or older open unchanged, except that a sound's `buzz.restartEvery` other than true or false in such a file is read as false; from layout 11 it is refused.

**Versions kept in the project (`song.versions`, optional, 14 December 2026; UIX-034, ADR-0036).** A song may hold `versions`: a list of `{ name, time, song }`, each the song as it was kept (without `versions` of its own), `time` in milliseconds since 1970. They ride in the song, so a saved project, an autosave and a recovery copy hold them, and no layout change is needed. A link to a song (UIX-032) and the files exported from it never carry them.

**What the last import did (`song.importReport`, optional, 3 December 2026).** A song that came from a file keeps the report of that import until another file is imported: `{ file, format, channels?, lines: [{ group, id, values? }], samples?: [...] }`. `group` is `in`, `changed` or `left-out` (the Convert stage's three groups); `id` is a string-table id and `values` its numbers and names, in the Pro words of the time. For a MOD file `samples` holds one `{ n, name, part, closeness?, note?, drum?, sound?, pcm? }` for each sample the song plays: `part` is `tune`, `chords`, `bass` or `drums`; `pcm` is the first 0.5 seconds of the sample at 8,000 bytes a second [C: 4,000 bytes], as signed bytes in base 64 text, for the Samples view to draw and play. No layout change: an older reader that keeps unknown fields keeps it.

**Attached files (not built yet).** The Conversion Lab will need to keep the original file a song was converted from (FMT-016, "conversion sources"). When that is built, a project with attachments will be a zip file holding `project.json` (exactly the JSON above) and the attachments under `sources/`, with the same mark inside `project.json`. A plain JSON project and a zipped one will both open. Today the song's `sources` list records the names and methods only.

## The written sound form (FMT-032)

How a sound in the one sound form (`docs/02-architecture.md`, "The one sound form") is written in a file: the preset files (`src/presets/chip-library.js`, `sound-library.js`, `part-sounds.js`, 19 December 2026) and every sound a song holds (layout 17, above), and the kit drums (layout 18, above: their `labels.hz` a list of numbers with runs written `[n, hz]`). `core.soundForm.write(form)` writes it and `core.soundForm.read(written)` reads it back, field for field; a written form that cannot be read is refused with the place named. Everything but the lanes and the labels' settings is written as the form holds it.

- **Text lanes.** The volume, switches and noise lanes are written as text, one character a step: the volume 0 to F (hex); the switches as a hex digit of their sum (tone 1, noise 2, levelOnly 4, mute 8); the noise 0 to V (base 32: 0 to 9, then A to V).
- **List lanes.** The pitch and buzz lanes are written as a list, a step as a short word. A pitch step of semitones alone is its number (0 for none); else a text of its parts apart by spaces: the semitones as a number, the cents ending `c`, a fixed period ending `p` (`"12 -50c"`, `"-100c"`, `"284p"`). A buzz step is `"-"` where the buzz is off, else its shape (one hex digit), then `t` where the tone plays under it, `r` where the shape is written again on that frame, and the periods added with their sign (`"8tr"`, `"C"`, `"A+2"`). Numbers are written so they read back exactly.
- **Runs.** A run of equal steps is written once with its count where that is the shorter: `X(n)` in a text (`"FEDC0(24)|0"`), `[n, step]` in a list (`["|", [12, 0], [12, 12]]`).
- **The loop.** A bar, `|` in a text or `"|"` in a list, stands before the step the lane loops back to; a lane without one holds its last step. A lane has at most one bar and at least one step after it, and at most 65,535 steps.
- **Labels read from the lanes.** A setting in `labels.settings` (and in its Lite version's and its ranges') written `"="` is read from the lanes of its own way, where they give it exactly and `"="` is the shorter: the volume text, a noise (its period and frames, or all), the tone's off frames, the pitch steps (the lane holding semitones alone), a slide (the first step's cents over the steps with cents), a chord pattern (one frame a step, the whole lane looping), the vibrato, and the buzz (its shape and how its period is found, the tone under it, its first frame and last). `write` marks a setting so only where reading it back gives the same.
- **A range that is the Lite version.** A range whose sound is the sound's Lite version, lanes and all, is written `"lite"`, and so is its label where it is the Lite version's.

A chip library sound's `unlevelled` label (its settings before the row's level step) is written only where undoing the step does not give it, and then only its volume texts; the library's loader works out the rest (`src/presets/sound-library.js`).

## One project file, a format for each machine (ENG-016)

- **The project file is the universal format**: it holds any song for any machine and any number of chips, says what its numbers mean (the machine and clock they were made for), and is never what goes to a machine. Carrying a song to another machine is one step; saved numbers are never rewritten.
- **XAY is the format for the ZX Spectrum and the Pentagon** and keeps its name. Each later machine gets its own export format and player, named by one letter for the machine before AY (working examples: MAY, CAY, SAY); the letter is data in the machine table and each name is settled when its machine is addressed.
- **A common base.** The machine formats share as much as they can: one base (how a file is laid out, how patterns, sounds and items are written, how versions are numbered) with a part for each machine. Each machine keeps its own implementation and player. The shared base never costs a Spectrum song a byte.
- **Room for later items.** XAY keeps room for items that later releases will add, each written only by a song that uses it, so a song that uses none is byte for byte the same: a longer item (`#FE` and a kind byte), a second layout byte (marked by the value 3 in the effect channel bits), with bits kept for the sampled drum track, timed voices and a second chip, and a machine byte in the file head; sync events are the event item that exists; effect slots belong to the player, not the data. The stream form keeps its room behind a flag bit. `docs/format-reference.md` 7.5 and 8.20, and the two player specs, set them out.
- **Minimise, on every format** (EXP-008): a file holds only the data and the player parts the one song needs.
- The tool can load a machine's exported files back in.

## Register streams

### PSG (.psg)
- Header: `"PSG"` + `0x1A`, then version and other header bytes to a total of 16 bytes (write zeros where unused).
- Body: `0xFF` = end of frame (one interrupt); `0xFE n` = skip n x 4 frames; `0xFD` = end of music; otherwise a pair `register, value` (register 0..13).
- Our writer: emit only changed registers per frame; always write R13 when the envelope must restart.

**Built in M3.1** (`src/formats/psg.js`). Details fixed there:

- The header is `PSG`, `0x1A` and twelve zero bytes.
- `0xFF` **ends** a frame: the writes before it belong to that frame. This is what the writer writes.
- **Files that mark the start of each frame instead** (measured, 15 November 2026: Ay_Emul 3.0 beta writes them this way). Such a file begins with `0xFF`; a file marked at the end has no reason to, since that would be an empty first frame. So a file whose first byte after the header is `0xFF` is read with every mark starting a frame: the writes after a mark belong to that frame, each of the n x 4 marks of a `0xFE n` starts a frame (so the writes after it land on the last of them), and the last frame started is kept. Both forms give the same frames, with no empty frame in front and none lost at the end; no offset is needed when comparing. The reader reports the form it found (`frameMarks`: `end` or `start`). One file cannot be told apart: one marked at the end whose first frame really is empty is read as marked at the start, and comes out with its frames one earlier.
- The writer writes all of registers 0 to 12 on the first frame, then only those that change; register 13 on every frame that asks for it; `0xFF` after every frame; and `0xFD` at the end. It does not write `0xFE`.
- The reader accepts `0xFE n` (n x 4 more frames, nothing changed; writes read since the last `0xFF` land on the first of them), stops at `0xFD` or at the end of the file, makes a last frame from writes that follow the last `0xFF`, and leaves out writes to registers 14 and up (the chip's ports) with a note. A file cut off in the middle of a write is read up to there.
- Measured (14 November 2026): a held note costs one byte a frame; the test songs come to 345 to 1,173 bytes for 84 to 192 frames, and the real PT3 songs to 53 to 83 KB for about 7,000 to 9,200 frames.

### YM (.ym)
- Usually an LHA archive (header level 0, method `-lh0-` stored or `-lh5-` compressed) containing one file; see "LHA" below.
- YM5!/YM6! layout (big-endian):

| Offset | Size | Field |
|---|---|---|
| 0 | 4 | `YM5!` or `YM6!` |
| 4 | 8 | `LeOnArD!` |
| 12 | 4 | number of frames |
| 16 | 4 | attributes (bit 0 = interleaved) |
| 20 | 2 | number of digidrums |
| 22 | 4 | master clock (Hz) |
| 26 | 2 | player frequency (Hz) |
| 28 | 4 | loop frame |
| 32 | 2 | size of additional data (skip) |
| 34 | | start of digidrums / strings |
| .. | | digidrums (size + data) |
| .. | | song name, author, comment (NUL-terminated) |
| .. | | register data: 16 bytes per frame (14 AY registers + 2 for effects), interleaved = all frames of R0, then all of R1, ... |
| end | 4 | `End!` |

- R13 = `0xFF` means "do not write R13 this frame" (don't restart the envelope).
- YM2!/YM3!/YM3b: `YM3!` + 14 interleaved bytes per frame; `YM3b` adds a 4-byte loop frame at the end. Import only.
- YM6 special effects (SID voice, sync buzzer, digidrums) are Atari timer tricks; on import, drop or approximate and report.

**Built in M3.3** (`src/formats/ym.js`). Details fixed there:

- **Checked against a real program** (measured 15 November 2026). Five YM6 files saved by Ay_Emul 3.0 beta from our own test songs (`tests/fixtures/ym/`) confirm the table above field by field: numbers high byte first, attributes 1, no digidrums, clock 1,773,400, rate 50, three zero-ended texts, 16 bytes a frame stored register by register, `End!`. Read by the app, every register of every frame equals the register-stream recording of the same song made at the same time (420 frames). Written by the app with the same texts, the file is **byte for byte** the one the program made, for all five.
- **Writing.** `YM5!` unless `YM6!` is asked for; the two differ only in how effects are stored, and the app writes none, so only the first four bytes differ. Registers 14 and 15 of every frame are 0. Stored register by register unless frame by frame is asked for (attributes 0). The clock defaults to the 128K's 1,773,400 Hz and the rate to 50. Title, author and comment are empty unless given: nothing is put into a song that was not asked for. Texts hold printable 7-bit characters; anything else is written as `?` and reported. Wrapped in a compressed (`-lh5-`) LHA archive, made by the app's own packer, unless the bare file is asked for; the file inside is named `song.ym` unless another name is given. A stored (`-lh0-`) archive is not offered: the reference player refused all five of the app's stored files ("Unsupported YM-file header"), and opened the same music both bare and compressed (measured 15 November 2026). A stored archive made elsewhere is still read.
- **Reading `YM5!` and `YM6!`.** Additional header data and digidrum samples are stepped over. A frame's values are cut to the bits the chip has (registers 1, 3, 5: 4 bits; 6, 8, 9, 10: 5 bits; 13: 4 bits, unless it is `0xFF`, "not written"). Anything in the spare bits or in registers 14 and 15 is an Atari effect: it is left out, and the report counts the frames that had any. Digidrums are left out and counted. A clock or rate of 0 is not believed (2,000,000 Hz and 50 are used, and it says so). A loop frame past the end becomes 0, reported. A missing `End!` is reported and the music read all the same. A file that says it has more frames than it holds is refused.
- **Reading `YM2!`, `YM3!`, `YM3b`.** Four bytes of mark, then 14 registers a frame, register by register; `YM3b` ends with a 4-byte loop frame. They carry no clock or rate, so the Atari ST's 2,000,000 Hz and 50 a second are assumed and the report says so. Bytes left over that do not make a whole frame are left out, reported. No file of these versions has been tried yet; the reading is from the published layout.
- **Reading `YM4!`** (assumed, not checked against any file): as YM5 but the header has no clock, rate or additional-data fields: frames at 12, attributes at 16, digidrums at 20, loop frame at 22, then digidrums and texts from 26. Because no YM4 file has been seen, the reader accepts one only if it adds up exactly (the register data ends at `End!` and `End!` ends the file) and refuses it otherwise, so a wrong layout cannot give wrong music.
- Never throws: anything that is not a YM file, or is damaged, gives a reason.
- Measured (15 November 2026): unwrapped, a file is 41 bytes with empty texts, plus the length of the texts, plus 16 bytes a frame. Compressed, the five test songs of 48 to 96 frames come to 217 to 337 bytes (unwrapped: 841 to 1,611), and six real songs of 110,657 to 147,536 bytes unwrapped come to 2,461 to 4,707, each packed in under a hundredth of a second on the development PC.

### LHA (.lzh; the wrapping of .ym)

**Built in M3.2** (`src/formats/lha.js`), our own code, written from the published description of the format as set out here.

An archive is a list of members, each a header followed by the member's data, ended by a `0` byte. The app writes archives of one member and reads the first member of any archive.

**Header, level 0** (what the app writes), little-endian:

| Offset | Size | Field |
|---|---|---|
| 0 | 1 | Size of the header from offset 2 on: 22 + the length of the name |
| 1 | 1 | Sum of the header bytes from offset 2 on, modulo 256 |
| 2 | 5 | Method: `-lh0-` (stored as it is) or `-lh5-` (compressed) |
| 7 | 4 | Size as stored |
| 11 | 4 | Size when unpacked |
| 15 | 4 | Time and date, MS-DOS form |
| 19 | 1 | Attribute: `0x20`, an ordinary file |
| 20 | 1 | Header level: 0 |
| 21 | 1 | Length of the name |
| 22 | n | The name |
| 22 + n | 2 | Check value of the unpacked data: CRC-16, polynomial `0xA001`, start 0 |

- **Level 1** has the same fields with level 1, then a system byte and the 2-byte size of the first extra header; the "size as stored" also counts the extra headers. **Level 2** starts with the 2-byte size of the whole header, has no name field (the check value is at 21, the system byte at 23, the size of the first extra header at 24) and keeps the name in an extra header. An extra header is a type byte, its data and the 2-byte size of the next one (0 = none); type `0x01` is the name, `0x02` a folder. The reader handles all three levels.
- **The writer** always uses level 0, and always writes the date 1 January 1980, 00:00, so the same song gives the same file every time and nothing about the user's PC is recorded. `wrapLh5` compresses (`-lh5-`) and is what the app uses for the files it saves; `wrapLh0` stores the data as it is and is kept for tests and tools only. Names are kept to printable 7-bit characters with no folder (`/`, `\`, `:` and anything else become `_`), at most 233 characters [C: the size byte holds at most 255, less the 22 fixed bytes]; an empty name becomes `file`.
- **The reader** gives the name without any folder, checks the header sum (levels 0 and 1) and the check value of the data, and refuses the file if either is wrong. It notes when the archive holds more than one member. Methods other than `-lh0-` and `-lh5-` are refused by name.

**Compressed data, `-lh5-`.** Bits are read from the most significant end of each byte. The data is a run of blocks; unpacking stops when the unpacked size is reached.

1. 16 bits: the number of codes in the block.
2. The code lengths of the *length alphabet* (19 symbols): a 5-bit count n; if n is 0, a 5-bit symbol follows and stands for everything, using no bits. Otherwise n lengths of 3 bits each, where 7 means "7 or more" and is followed by a 1 bit for each step above 7, then a 0 bit. After the third length comes a 2-bit count of zero lengths that are skipped.
3. The code lengths of the *main codes* (510 symbols: 256 literal bytes, then match lengths 3 to 256): a 9-bit count n; if 0, a 9-bit symbol that stands for everything. Otherwise symbols of the length alphabet: 0 = one zero length; 1 = 3 to 18 zero lengths (4 bits follow); 2 = 20 to 531 zero lengths (9 bits follow); 3 and up = a length of that value less 2.
4. The code lengths of the *distance codes* (14 symbols), stored as in step 2 with a 4-bit count and no skip count.
5. The codes: a main code below 256 is that byte. Otherwise it is a match of (code - 256 + 3) bytes; a distance code d follows; if d is above 1, d - 1 more bits follow and the distance is 2^(d-1) plus those bits. The match is copied from (distance + 1) bytes back. The window is 8,192 bytes and holds spaces before the start of the data.

Codes are given out in order of length and, within a length, in order of symbol, counting up from 0; no code is longer than 16 bits.

- **Limits, each with its reason.** The reader refuses a header whose unpacked size is more than 2,048 times the stored size [C: a code is at least 1 bit and gives at most 256 bytes; 8 x 256], or more than 64 MB [A: the same flat limit as the project file reader; an hour of music as a register stream is about 3 MB (C: 50 frames x 3,600 s x 16 bytes)]. Both are checked before any memory is taken.
- **One reading chosen without proof:** a block count of 0 is read as 65,536. No file seen so far uses it.
- **The packer** (built in M3.3a; moved into the app from the test tools, giving the same bytes as before). The data becomes a list of codes: a byte as it is, or a match, which is the longest run of 3 to 256 bytes found among the 64 most recent places within the window where the next three bytes were seen [A: 64 is a starting figure, not tuned]. Matches are taken as they come; no look-ahead. Codes are written in blocks of 16,384 [A: within the 16-bit count; not tuned], each with its own code lengths: the two rarest values are joined again and again, each join making its values one bit longer, equal counts in the order they were made, and if any code would pass 16 bits the counts are halved (rounding up) and the lengths made again. Nothing depends on the clock or the PC, so the same input always gives the same bytes. Data that cannot be made smaller grows slightly (6,000 random bytes become 6,042).
- **Proof of the packer.** Every archive it makes in the tests is unpacked by the app's own reader to the bytes that went in: the test data, the five test songs and six real songs as YM files, and 500 lots of random bytes. Because the packer and the reader share an author, the same archives are also unpacked by an independent program (7-Zip) wherever it is installed. A compressed archive from this packer was opened by the reference player and gave the right music (measured 15 November 2026, one song). The bits written for the three bytes 1, 2, 3 are worked out by hand in a test.
- **How it compares** (measured 15 November 2026): given the same bytes and the same name, the app's archive is 1 to 7 bytes larger than the reference player's for the five test songs (264 to 381 bytes), and about a tenth larger for three real songs (4,707 against 4,269; 4,140 against 3,787; 3,850 against 3,450). Looking ahead for a better match would close most of that; not done.
- **Proof** (measured 14 November 2026): 7-Zip 26.05, an independent program, unpacks what the app writes and finds its check value right; and the app unpacks eight compressed test archives to the same bytes 7-Zip does. Those archives were made by our own packer (then a test tool; since M3.3a part of the app), covering all three header levels, single-code blocks, small blocks and the long form of code lengths.
- **Archives from a real program** (measured 15 November 2026): twelve .ym files saved by Ay_Emul 3.0 beta, each a `-lh5-` archive with a level-0 header holding one file named `Ay_Emul.ym`, 228 to 4,269 bytes packed and 893 to 123,006 bytes unpacked. The app unpacks all twelve, with the check value right, to exactly the bytes 7-Zip 26.05 gives. The five made from our own test songs are kept in `tests/fixtures/ym/` and tested; the other seven are of other composers' songs and are not kept.

### VGM (.vgm)
- Write VGM 1.70+ with AY8910 clock field set (chip type AY8910 / YM2149 flag) and register write commands, 50 Hz waits. Verify with VGMPlay or JAM.

**Built in M3.4** (`src/formats/vgm.js`), from the published description of the format, version 1.70, and of its GD3 tag, version 1.00 (both read on 15 November 2026 at smspower.org: `vgmspec170.txt`, `gd3spec100.txt`). Nothing below is from memory except where marked.

A VGM file is a list of chip writes and waits, for any of some forty chips. Time is counted in samples of 1/44,100 s. All numbers are low byte first. A field that says where something is holds the distance from the field itself.

| Offset | Size | Field | What the app writes |
|---|---|---|---|
| 0x00 | 4 | `Vgm ` | |
| 0x04 | 4 | File length less 4 | |
| 0x08 | 4 | Version, in decimal digits: 1.70 is `0x00000170` | 1.70 |
| 0x14 | 4 | Where the GD3 tag is, less 0x14; 0 = none | 0 unless a text is given |
| 0x18 | 4 | Samples in the whole file | |
| 0x1C | 4 | Where the loop starts, less 0x1C; 0 = no loop | |
| 0x20 | 4 | Samples from the loop point to the end; 0 = no loop | |
| 0x24 | 4 | Player rate in Hz; 0 = not said | The rate, to the nearest whole number |
| 0x34 | 4 | Where the data starts, less 0x34 (from version 1.50; before that the data is at 0x40) | 0xCC: the data follows a 256-byte header |
| 0x74 | 4 | AY8910 clock in Hz (from version 1.51); 0 = no such chip; bit 30 set = two chips | The song's chip clock |
| 0x78 | 1 | Chip type: 0x00 AY8910, 0x01 AY8912, 0x02 AY8913, 0x03 AY8930, 0x10 YM2149, 0x11 YM3439, 0x12 YMZ284, 0x13 YMZ294 | 0x00 for AY, 0x10 for YM |
| 0x79 | 1 | Chip flags (output wiring of an emulated board); default 0x01 | 0x01 |
| 0xBC | 4 | Extra header (from 1.70); 0 = none | 0 |

Everything else in the header is another chip's and is 0. A header may be shorter than 256 bytes: fields at or past the start of the data count as 0.

| Command | Bytes after it | Meaning |
|---|---|---|
| `0xA0` | register, value | A write to the AY/YM. Bit 7 of the register byte picks the second chip [the description gives this rule for "all other chips" and does not name the AY; taken to apply] |
| `0x61` | 2 | Wait that many samples |
| `0x62`, `0x63` | 0 | Wait 735 samples (1/60 s), 882 samples (1/50 s) |
| `0x70` to `0x7F` | 0 | Wait 1 to 16 samples |
| `0x66` | 0 | End of the music |
| `0x67` | `0x66`, type, 4-byte size, data | A block of data for another chip |
| `0x68` | 11 | A memory write for another chip |
| `0x80` to `0x8F` | 0 | Another chip's sample write, then wait 0 to 15 samples |
| others | `0x30`-`0x3F`: 1. `0x40`-`0x4E`: 2 (1 in files before version 1.61). `0x4F`, `0x50`: 1. `0x51`-`0x5F`: 2. `0x64`: 3. `0x90`, `0x91`, `0x95`: 4. `0x92`: 5. `0x93`: 10. `0x94`: 1. `0xA1`-`0xBF`: 2. `0xC0`-`0xDF`: 3. `0xE0`-`0xFF`: 4 | Other chips; stepped over |

The description gives no length for `0x00`-`0x2F`, `0x60`, `0x65`, `0x69`-`0x6F` and `0x96`-`0x9F`.

**The GD3 tag:** `Gd3 `, the version `00 01 00 00`, a 4-byte length of what follows, then eleven texts in this order: track name, the same in Japanese, game, game in Japanese, system, system in Japanese, author, author in Japanese, date, who converted it, notes. Each character is two bytes, low byte first, and each text ends with two zero bytes.

- **Writing.** Version 1.70, one chip. Each frame is its register writes and then one wait. The first frame writes registers 0 to 12 in full, so the tune does not depend on what the chip held before; later frames write only what changed. **The frame the loop returns to also writes all of them**, because when the music comes round the chip holds what the end of the song left, not what the frame before the loop point left. Register 13 is written whenever a frame asks for it and never otherwise. Frame *f* starts at sample round(*f* x 44,100 / rate), so a rate that does not divide 44,100 (the Pentagon's 48.83) is held to the nearest sample for ever and does not drift; the header's rate field holds the nearest whole number. A wait is written in its shortest form. The chip type is AY8910 unless YM is asked for. The stereo layout is not written: the format has nowhere for it. Texts go in a GD3 tag (title, author, game, system, date, converter, notes), in any alphabet, and **the tag is left out altogether when no text is given**, so nothing is put into a song that was not asked for. The same input always gives the same file.
- **Reading** is of a plain .vgm, version 1.51 on (the first with an AY/YM field), and only its AY/YM part; other chips' commands are stepped over by the lengths above and the report says they were there. Time in samples is turned back into frames: a write belongs to the frame its sample falls in, taking a write within half a sample of a frame's start as that frame's. The rate is the header's; if the header gives none, 60 if every wait is a whole number of sixtieths of a second (and not also of fiftieths), otherwise 50, and the report says it was assumed [A: a guess at what the file's maker meant]; the caller may give a rate instead. If a register is written more than once within a frame only the last is kept, and the writes lost are counted in the report: such a file is not frame-based music (sampled sound through the volume register, for example) and a register stream cannot hold it. Register 13 is kept to its four bits. Writes to registers 14 and 15 (the chip's ports) are left out, and so are writes to a second chip the header does not declare; both are reported. With two chips declared, the second chip's frames are returned beside the first's. The loop point becomes the frame it falls in. A command with no published length stops the reading there, with what came before kept and the command named. A file with no AY/YM clock is refused. A compressed file (.vgz) is refused by name: the app has no gzip reader yet. A file that would come to more than 4,793,490 frames is refused before any memory is taken [C: the 64 MB flat limit of the other readers / 14 bytes a frame; A: the 64 MB itself]. Never throws.
- **A machine's real frame rate (ENG-011).** A song is written at its machine's real rate, 50.0212 frames a second on a 128K and 48.828 on a Pentagon [C: 3,546,900 / 70,908; 3,500,000 / 71,680]. The waits carry it: frame n starts at sample n x 44,100 / rate to the nearest whole sample, so each wait is 881 or 882 samples (903 or 904 on a Pentagon) and they never drift. The header's rate field has room only for the nearest whole number (50, 49). The reader recognises such a file when the caller gives no rate, the header gives one, the waits are of exactly two lengths one sample apart, and the rate they add up to rounds to the header's: it then takes each wait as one frame, and reports the rate as 44,100 x waits / samples with `rateFromWaits`. Over 5,000 frames that is within one part in a million of the real rate [M: test, 15 November 2026].
- **Measured** (15 November 2026): the five test songs of 48 to 96 frames come to 575 to 1,236 bytes with title and author; six real songs of 6,912 to 9,216 frames come to 76,451 to 120,985 bytes, against 53,073 to 83,245 as PSG, 110,657 to 147,536 as unwrapped YM and 2,461 to 4,707 as compressed YM. VGM is the largest of the three for real music: each write costs three bytes against two in a PSG. A held note costs one byte a frame.
- **Proof so far, and what is missing.** Every file the app writes in the tests reads back to the same frames: random frames at eight rates from 7 to 44,100 a second, the five test songs as a reference player recorded them, and six real songs. The header and data of a two-frame file are checked byte by byte against the tables above, and the reader is tested on hand-made files with every other command in them. **No independent program has opened a VGM file from the app yet**: the writer and the reader share an author, so their agreeing proves only that they agree. The five test songs are written as `.vgm` beside the other files for the reference recordings, to be opened in a VGM player.

## Sound files

### WAV (.wav)

**Built in M3.5** (`src/formats/wav.js`, FMT-007). The layout is the ordinary one for a WAV file, written from general knowledge of it [A: no description was open while writing; checked instead by an independent reader, below].

| Bytes | What |
|---|---|
| 4 | `RIFF` |
| 4 | Size of everything after this field |
| 4 | `WAVE` |
| 4, 4 | `fmt `, then 16: the size of this part |
| 2 | 1 = samples are whole numbers |
| 2 | Channels: 2, or 1 for mono |
| 4 | Samples a second |
| 4 | Bytes a second |
| 2 | Bytes for one sample of every channel |
| 2 | Bits a sample: 16 or 24 |
| 4, 4 | `data`, then the size of the samples in bytes |
| | The samples: left then right, low byte first |

All numbers are low byte first. A part with an odd number of bytes is followed by one zero byte, counted in the first size field but not in the part's own. Written as fractions (32 bits, `bits: 'float'`) the `fmt ` part is 18 long, with 3 in place of 1 and two zero bytes on the end, and a `fact` part (4 bytes: the number of samples) comes before `data`.

- **The sound is the engine's.** The file is made by the same frame mixer that plays live and renders offline, so it holds what is heard (ENG-007). A test checks every sample of the file against the offline renderer, for 16 and 24 bits, mono and stereo, both stereo layouts, a narrower width, the YM chip, another clock, a rate of 48.83 and two chips. As fractions the file is the renderer's output bit for bit.
- **Whole-number samples** are the sound multiplied by 32,767 (16 bits) or 8,388,607 (24 bits) and taken to the nearest whole number, halves away from zero, so up and down are treated alike. No noise is added (no dither): the same song always gives the same file. The engine's output level leaves room for the worst case, so nothing should ever pass full level; if a sample does, it is held there, counted and reported.
- **Defaults:** 44,100 samples a second [P: the rate of an audio CD, the commonest for WAV], 16 bits, the 128K's clock and its real frame rate (50.0212 a second [C: 3,546,900 / 70,908], ENG-011), AY, stereo ACB. A song's own clock, rate, chip and spread come from `App.core.soundOf(song)`. The caller passes the song's spread. Mono writes one channel.
- **Loops and fade.** With `loopFrame` and `loops`, the part from the loop frame to the end is played that many more times, exactly as live playback loops (the chip carries on; it is not restarted). `fadeSeconds` fades the end of the file to silence in a straight line; the last sample is silent. Both are 0 unless asked for: what length and fade a looping song should have by default is a design decision not yet made.
- **Long songs.** The file is made a second of sound at a time, so only the file itself is held in memory. A file that would pass 2 GB is refused before any memory is taken [A: the size fields are 32 bits (4 GB); some readers are said to take them as signed, hence 2 GB; not measured]. At the defaults that is 3 hours 22 minutes [C: 2,147,483,647 / (44,100 x 4)].
- **Not written:** title and author (the format's text parts are little used; say if wanted), and MP3 or other compressed sound (a separate task).
- Never throws: bad input gives a reason.
- **Measured** (15 November 2026, development PC, Node): six real songs of 138 to 184 seconds come to 24.4 to 32.5 MB and take 2.2 to 2.9 seconds each to make, about 60 times faster than they play. Loudest sample, with the centre channel at full level in both sides (ENG-004) and each song's loop played once more: 0.50 to 0.62 of full level in ACB, 0.56 for one song in mono; none held. (With the centre at half level, as first built: 0.48 to 0.61.)
- **A listening set.** `node scripts/make-listening-set.js` writes each of the six real songs as `<song>.ours.wav` into `capture-out/`: the song once through and its loop once more, no fade, 16 bits, in the song's spread; and one song in mono.
- **Proof.** Besides the checks against the renderer, Python's standard WAV reader (3.14, an independent program) opens the files and reports the same channels, sample size, rate, length and sample bytes, for six forms including 24 bits, mono, an odd-sized file, and a loop with a fade; the test repeats this wherever Python is installed. It does not read the fractions form, so that form's header is checked against the table above only. **Nobody has listened to a file yet.**

## Modules

### PT3 (.pt3): Pro Tracker 3.x / Vortex Tracker II

**Built in M2.3** (`src/formats/pt3.js`) from the full specification, `docs/specs/pt3-spec.md`, which replaces the outline below wherever they differ. Import and export are described in `docs/02-architecture.md`, "PT3 import and export".

- Magic `"ProTracker 3."` at 0x00 (13 bytes), version digit at 0x0D (`5` for 3.5, `6`, `7`).
- Title text at 0x1E (32 bytes) after `" compilation of "`, author at 0x42 after `" by "`.
- 0x63: note (frequency) table number; 0x64: speed (delay); then number of positions, loop position and the patterns-table pointer (exact offsets 0x65-0x68 to be confirmed against Weaver's document and real files before implementing).
- 0x69: 32 sample pointers (2 bytes each); 0xA9: 16 ornament pointers; 0xC9: position list (pattern index x 3), terminated by 0xFF.
- Samples: loop, length, then 4 bytes per frame (volume/noise/envelope flags, tone offset).
- Ornaments: loop, length, then signed semitone offsets.
- Pattern data: per-channel byte streams of notes, sample/ornament/volume/envelope commands, effects and durations.
- Note tables: four tables (Pro Tracker, Sound Tracker, ASM/PSC, "natural"/REAL); behaviour differs slightly between versions 3.4-3.7. Build tables from documentation and verify against reference playback.
- Public reference: Vince Weaver, "How to decode a Vortex Tracker II PT3 file" (2019).

### Vortex Tracker text (.txt)
Human-readable module export from Vortex Tracker. Specify from VT's own exported files (black-box) in `docs/specs/vt-text.md` before implementing.

### Arkos Tracker (.aks), Furnace (.fur)
- `.fur`: Furnace publishes its format in `papers/format.md` ("-Furnace module-" magic, zlib-compressible). Follow the published spec.
- `.aks`: specify from Arkos Tracker's behaviour and exported files; no code reuse until its source licence is confirmed.

### MOD (ProTracker / NoiseTracker / Soundtracker)
- 20-byte title; 31 sample headers (22-byte name, length in words, finetune, volume 0..64, loop start, loop length), all big-endian.
- At offset 1080, a 4-byte tag: `M.K.`, `M!K!` (more than 64 patterns), `FLT4`, `4CHN`, `6CHN`, `8CHN`. No tag = original 15-sample Soundtracker (header layout shorter: 15 samples, no tag).
- Song length, restart byte, 128-byte position table, then patterns: 64 rows x channels x 4 bytes (sample number split across nibbles, 12-bit period, effect, parameter).
- Period table (finetune 0): C-1 = 856, C-2 = 428, C-3 = 214, B-3 = 113. Map periods to the nearest table entry.
- Timing: speed (ticks per row, default 6) and BPM (default 125) via effect F; at 125 BPM a tick lasts 20 ms (50 Hz).
- Where the layout above leaves it open, read as follows (ruled 1 December 2026; built and tested in our reader, `src/formats/mod.js`):
  - **Loop start and loop length** are counted in words of two bytes, as the sample length is.
  - **Finetune** is the low four bits of its byte as a signed number: 0 to 7 up, 8 to 15 meaning -8 to -1.
  - **Number of patterns** stored is one more than the highest entry in all 128 slots of the position table, not only the first song-length slots.
  - **Checked before it is read** (3 December 2026): a file is refused as not a module where the layout's own limits do not hold: a sample volume over 64, a song length outside 1 to 128, or a played position naming a pattern of 128 or more. Found by a stress run of damaged and random files, where 12 of 26 files of pure random bytes and 18 of 28 of a good header followed by random bytes came in as songs before the check, none after it.

### MIDI (.mid, .midi)
Read by our own code (`src/formats/midi.js`), written from the published Standard MIDI File layout; no third-party code. It loads on first use.
- Header chunk `MThd`: 6 bytes of format type, track count and division, all big-endian. Types 0 (one track) and 1 (tracks played together) are read; type 2 (each track a separate song) is refused. A division with its top bit set counts time in frames a second (SMPTE) and is refused; otherwise it is ticks a beat.
- Track chunks `MTrk`: events, each after a variable-length delta time (7 bits a byte, top bit set on all but the last). Running status is kept across channel events; meta (`FF`) and system exclusive (`F0`, `F7`) events end it.
- Taken from the events: note on and off (a note on with velocity 0 is an off), tempo (`FF 51`, microseconds a beat; 500,000, that is 120 a minute, when the file gives none), time signature (`FF 58`), program change and track name (`FF 03`). Notes still sounding when their track ends are ended there, and a track that stops before its chunk length is read up to the cut; both are reported.
- Channel 10 is General MIDI percussion.
- Import (`src/conversion/midi-song.js`): the song keeps its grid of four steps a beat, so it plays at the tempo whole frames a step give at the target's frame rate; the report gives that tempo and the file's own (120 a minute in a file plays at 125 on the 128K: 50.02 x 60 / (6 frames x 4 steps) = 125.05).

## Spectrum containers

### TAP (.tap)
- Sequence of blocks: 2-byte little-endian length, then `flag`, data, `checksum` (XOR of flag and all data bytes). Length counts flag + data + checksum.
- Header block: flag `0x00`, 17 bytes: type (0 = BASIC program, 3 = CODE), 10-byte name (space padded), data length, param1 (autostart line / load address), param2 (program length / 32768).
- Data block: flag `0xFF`.
- Our export: BASIC loader (`CLEAR`, `LOAD "" CODE`, `RANDOMIZE USR`), then CODE block with player + song.

### TZX (.tzx) (FMT-028; written, never read)
- The same tape as our .tap, in another container: the blocks that load are the .tap's, unchanged. Spec: `docs/specs/tape-files-spec.md` section 2 (clean room, from the published TZX 1.20 description); published description: `docs/format-reference.md` 8.18. Writer: `src/formats/tape.js`.
- .tzx: `ZXTape!`, `#1A`, revision 1.20, then one standard-speed block (ID `#10`, 1000 ms pause, length, the .tap block's bytes) for each .tap block; no other block types.

### NEX (.nex) (v2)
- Header `"Next"` + version (`V1.2`), RAM required, bank count, loading screen flags, entry PC/SP, bank flags; then 16K banks. Use sjasmplus `SAVENEX` to produce reference files; our exporter must byte-match for the same inputs.

### TRD / SCL (later)
TR-DOS disk images for Pentagon users.

## Proposed additions (12 November 2026; details to be specified before each is built)

| Format | Direction | Requirement | Notes |
|---|---|---|---|
| TurboSound modules | Import, export | FMT-017 | Two PT3 modules in one file (6 channels), and the PT3.7 TurboSound variant. Layout to be confirmed in a spec; not yet verified. |
| .psg, .vgm, .vgz | Import (and .vgz export) | FMT-018 | Same register-stream path as YM import. .vgz is gzip-compressed VGM. |
| Vortex Tracker text | Import | FMT-019 | Pairs with the export. |
| .vtx | Import; export later | FMT-020 | Vortex Project register stream, LH5-compressed body (our LHA reader already handles -lh5-). |
| .afx / .afb | Import, export | FMT-021 | AYFX single effect and effect bank. Data only; exports use our own SFX player. |
| PT1, ST1, ST3, STP, AS0, PSC, PSM, FTC, GTR | Import | FMT-022 | Readers written clean room from our specs, as for PT2/STC/ASC. |
| FLS, FXM | Import | FMT-023 | Later. |
| .aks, .wyz, .fur | Import | FMT-024 | Later. |
| Hobeta | Export | FMT-025 | Later, with .trd/.scl. |
| 128 BASIC PLAY strings | Import, export | FMT-026 | Later. |
