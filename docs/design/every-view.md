> **Current rule (D0k, 17 December 2026; foundation.md overrides this file where they differ):** the two kinds of song this file designs around are replaced by one song, one format (docs/design/foundation.md). Jobs 1 to 5 as built carry over; jobs 6 to 10 are cancelled.

# Every display edits every song: design

15 December 2026 - UIX-026 "Every display edits every song" and "Simple is a simpler interface, not a lesser song" (D0k, 15 December 2026), with UIX-024, UIX-027, VCH-007 to VCH-010, EDT-021 to EDT-023, EDT-027, EDT-028. D0k's rulings of 15 December 2026 are in force throughout (section 9); the build order is section 10; the model's interfaces as built are in `docs/02-architecture.md` ("Every display edits every song").

D0k's words: "it is purely a visual issue: work out how to cross-pollinate all editing boards with the relevant data". And (15 December 2026): Simple is a simpler interface, not a lesser song: there is zero difference in the scope of audio Simple and Pro can make; a part note holds everything a tracker cell can, and nothing typed in any view is ever refused for being the wrong kind of note. This design keeps the song data as it is, adds the missing way of looking at it, and teaches part notes what they cannot hold yet (section 3.4). Figures carry [M] measured, [P] published, [C] computed (working shown), [A] assumed.

## 0. The fault, in one paragraph

A song written in Simple keeps its notes in `pattern.parts` (Tune, Chords, Bass, Drums, plus the counter line). The planner places those notes on the chip's three channels each time the block plays; nothing it decides is stored. Pro's tracker, piano roll and Timeline read only `pattern.channels` (the cells), which in such a block are empty, so they show nothing; and a note typed there is written into a cell that the block never plays. The reverse already works: a tracker song is shown in Simple as one part per channel and edited in its cells (`core.channelParts`, `docs/design/imported-songs.md`). This design builds the mirror image of that.

## 1. The one model

### 1.1 What is the single source of truth today

It is decided **block by block**, by the sequencer (`sequencer.js`, `core.hasPartNotes`):

| The block holds | What plays it | What it reads |
|---|---|---|
| any part note or hit (`pattern.parts.*` not empty) - a **parts block** | the planner, fresh every time | `pattern.parts`, `pattern.chords` (through Fill for me only, at write time), `song.partSounds`, `song.palette` (a note's own sound), `song.planner`, `pattern.planner`; **and from the cells only:** speed effects on any channel (tempo, `core.blockPace`), the extra columns A2 to C4 (they cut the planned part on their channel while they sound, EDT-022), the virtual channel (it lands as one more extra column, `core.placeVirtual`), and the event markers (`pattern.events`) |
| no part note, some cell - a **cells block** | the sequencer, cell by cell | `pattern.channels`, extra columns, virtual channel, events |
| nothing - an **empty block** | silence | - |

So the truth is already single: every place in a block is played from exactly one stored thing. What is wrong is only that a display can show, and write to, a stored thing the block does not play: Pro's grid writes main-channel cells into a parts block (unheard), and Simple's roll, notation and tab decide parts-or-cells for the **whole song** (`isCellSong`, notation's `inParts`), so in a song that mixes the two kinds, the blocks of the other kind look empty there too.

### 1.2 What must change in the model

Nothing in how a song is stored or played. Parts stay parts, cells stay cells, every export and the project file are byte for byte as today for a song nobody edits. Four small additions, none of them a second copy of the music:

1. **The planner says where each sound came from.** `App.allocator.plan` adds `sources`: per frame `[A, B, C]`, the key of the written thing heard on that channel (`'tune:3'`, `'chords:12'` for the chord starting at row 12, `'drums:7'`, `'echo:tune:3'`, `'counter:2'`, `'thicken:tune:3'`) or null. `core.blockPlan` keeps the map from the planner's input lists back to the indexes in `pattern.parts` (Tune and Bass are one to one today; a chord is the notes of one row; a drum roll's quick hits name their written hit through `rollOf`). Frames, lanes and voices are unchanged: a test proves the frames identical with and without it.
2. **The block's kind is a function, used by every display:** `core.blockKind(song, patternIndex)` -> `'parts' | 'cells' | 'empty'` as the table above. Displays choose their lens per block, never per song.
3. **An empty block takes the song's kind** (`core.songKind(song)`: `'parts'` where any block is a parts block, else `'cells'` where any block has a cell note). A song with no notes at all needs one word to break the tie: optional `song.kind: 'parts' | 'cells'`, kept only while the song has no notes, set by how the song was started. Without it: `'parts'`. The kind is internal: never shown, never a limit (section 9, Q1): parts by default; the Classic way in makes new songs of cells.
4. **Part notes hold everything a cell can** (section 3.4). A part note that names a song instrument plays it exactly as a cell would (the palette's `kind: 'instrument'` sounds, EDT-027); `core.sampleAsSound(song, sampleIndex)` remains only as a helper where a palette tone sound is wanted, and nothing depends on it being exact.

Everything a display shows beyond the stored notes (which channel, where a note was cut, where a drum took the channel) is worked out on the fly from the plan, kept only in the existing cache by `core.blockKey` (as `ui.channelModel` does today), never saved and never in the undo stack.

## 2. How each display reads

Two lenses, each the mirror of the other. Every display already edits one of two shapes of data: **parts** (Simple's roll, drum boxes, notation and tab in a parts song) or **columns of cells** (Pro's tracker, piano roll, Timeline roll). Each display keeps its own shape and is given the other kind of block through a lens.

| Display | Edits in its own shape | A block of the other kind, through |
|---|---|---|
| Simple roll, part pages, phone music page | parts | cells block: `core.channelParts` (built; one part per channel) |
| Simple drum boxes | parts' drum hits | cells block: the cells' drum hits (`channelParts.drumOf`, as `drumModel.hitsOfCells` does for paste); drum boxes work on tracker songs (section 9, Q3) |
| Notation, tab | parts staves (parts song) or channel staves (cells song) | per block, as the roll |
| Pro piano roll, Timeline roll | columns (`channelParts.columnNotes` / `writeColumn`) | parts block: **`core.partColumns`** (new, section 2.2) |
| Pro tracker (Standard, Classic, Timeline's grid, phone sideways) | cells | parts block: **`core.partCells`** (new, section 2.3) |
| Timeline clips (the coloured strips per channel) | `clips(song).notes` per channel | parts block: a channel has notes where `sources` has any on it |

### 2.1 The heard notes of a channel (shared by both new lenses)

`core.partColumns.heard(song, patternIndex)` walks the block's plan frame by frame and cuts each channel into **heard pieces**: a run of frames with one source key, a new piece wherever the key changes or the voice's age goes back to 0 (a note started again after a drum's turn). Each piece:

```
{ channel, from, to (frames), row, rowEnd (steps, from core.rowStarts; a piece starting mid-step keeps its frame),
  note (pitch heard, or null for a drum), source: { part, index } | { part: 'chords', row, indexes } | ...,
  role: 'head' | 'rest' | 'echo' | 'thicken' | 'counter' | 'drum',
  cut: frames short of the written end (0 if none), shared: true where a chord note was left out (way 1) }
```

`head` is the first piece of a written note (where it starts); `rest` is any later piece of the same note (after a drum's turn, after a hop to another channel). Chord notes left out because the Tune or the Bass holds them (way 1) and doubled notes merged (way 2) come as `shared` pieces that are not heard: drawn as outlines, never as sound.

### 2.2 Pro piano roll and Timeline roll on a parts block

They draw each channel's heard pieces exactly in time (the rolls already draw in steps; a piece that starts mid-step is drawn from its frame):

- **Head** pieces as normal notes in the channel's colour, with the part named on hover ("Tune, E4, 2 steps") and, where the part's usual channel is another, the UIX-027 mark of the channel it plays on.
- **Rest** pieces joined to the head by a thin tie line; a hop to another channel draws the tie across channels.
- **Chords** on one channel are played as a fast pattern; every chord note is drawn at its own pitch for the whole chord, hatched to say "played in turn", so a chord reads as a chord, not as a smear.
- **Drums:** a strip at the foot of the roll, one mark per hit on the channel it takes (as Simple's roll shows drums in a cells song), each drum's first frames solid and the rest of the step clear when it took turns with the Chords.
- **Echo, counter line, Thicken's second layer** paler, named on hover ("Echo of the Tune's E4").
- **Shared** chord notes as outlines ("held by the Tune").

### 2.3 Pro tracker on a parts block

The grid shows, for each channel, the cells the block **would hold** if it were written as a tracker song of what is heard, built from the heard pieces; they are drawn, not stored:

| Column | Shows |
|---|---|
| Note | a head piece's pitch on the row it starts (`C-4`); a chord's lowest heard note; a drum hit as the drum's short name (`KCK`, `SNR`, `HAT` ...: one word table, help text's); `R--` where a note's written end leaves the channel silent before anything else starts; a rest piece's row (after a turn or a hop) as `~` plus the note, dimmed; nothing elsewhere |
| Instrument | a two-character tag for the sound from the block's sound list (section 3.3): `T1` the Tune's sound, `C1`, `B1`, `D1` the kit, `P1` to `P9`, `PA`... a palette sound; never a sample number, because a part note never plays a song sample |
| Envelope | the buzz shape when the note's sound starts one (read only, section 3.4) |
| Ornament | for a chord: a mark that it is a chord (`*`), the inspector names it ("C minor seventh"); empty otherwise |
| Volume | the note's loudness (absent = `F`) |
| Effect | the note's effect in grid form where the note carries one (`1`/`2` its tone slide, `3` portamento, `4` sound from, `5` pattern from, `6` on/off, `7`/`8` vibrato moves, `C`/`D` curve moves, `9` buzz slide); the row's tempo (`B`) from the real cell; `+` where there is more than one, the inspector lists all |
| Noise (row) | the base noise of a note starting on the row |
| Event (row) | the block's event marker (the same stored field in both kinds) |
| Extra columns, virtual | their own cells, exactly as today (they are cells in both kinds of block) |

Where two things start on one row of one channel (a drum's 2 frames, then the chord again), the cell shows the first and the inspector lists both: "Snare for 2 frames, then the Chords start again". A row where a part's note is heard but did not start shows nothing, as a tracker shows a held note.

The grid's row colours, the room bar, the Channels strip and "What is playing here" (EDT-025) already read the played frames and need no change.

### 2.4 Notation and tab

Unchanged in shape: a parts block is drawn on the parts staves (Tune, Chords, Bass, Drums), a cells block on the channel staves (A, B, C). The only change is that the choice is made per block, so in a song mixing the two, each block is drawn on its own staves and the empty staves of the other kind are drawn as rests (section 4.8).

### 2.5 Simple on a cells block

As built (`docs/design/imported-songs.md`), with two changes: the choice is per block (a cells block inside a parts song shows its channel parts A, B, C beside the four parts, only in that block), and the drum boxes show and edit the cells' drum hits (section 9, Q3).

## 3. How each edit writes back

### 3.1 The rule

**An edit in any display changes the stored thing the block plays, and only that.** In a parts block, a typed, drawn, moved or deleted note changes a part note; in a cells block, a cell. The display never writes a main-channel cell into a parts block (it would not be heard) and never writes a part note into a cells block (it would silence the block's cells: imported-songs.md section 1). Every edit is one `store.edit` call, so it is one undo step (section 4.7), heard at once (UIX-024).

The cells a parts block does read (tempo, extra columns, virtual channel, events) are written as cells, as today.

### 3.2 Which part a new note goes to (parts block)

A note added in the tracker, the Pro roll or the Timeline roll on channel X goes to **the part whose home is X in this block** (`ui.channelModel.forBlock(...).part`: where the planner plays most of it; else the default layout Tune A, Chords B, Bass C). Then:

- On the channel the Drums share (B by default), a typed or drawn note goes to the Chords, unless the instrument field (carried from the row above, as a tracker carries its instrument) names a drum: then it is a hit of that drum (`D1` + the drum).
- A channel no part calls home in this block (a part was moved by EDT-028 and one channel is left to the Echo): the note goes to the part chosen last on the Write bar (`state.lastPart`), and the status line names it.
- The Echo, the counter line and Thicken's layer never receive typed notes: they come from their part's notes and settings.

### 3.3 The edits, one by one

"Parts block" column: what is stored. "Cells block" column: today's behaviour, unchanged unless said.

| Edit | Parts block | Cells block |
|---|---|---|
| **Type a note** on an empty row | new part note at that row (3.2), pitch as typed, sound and loudness carried from the part's last note before it; it lasts until that part's next note starts or the block ends (a tracker note's length); the part's note sounding at that row, if any, is cut to end there | cell note, as today |
| **Type a note** over a head | that part note takes the new pitch, keeping row, length, sound, loudness, effects. Over a chord: the whole chord moves so its lowest note is the typed one (a tracker's note plus its arpeggio ornament) | as today |
| **Type a note** over a rest piece (`~`) | a new note in the channel's home part at that row (3.2); the earlier note keeps sounding wherever the planner can still place it | - |
| **Rest / note off** (`R--`, the Rest key) | the part note sounding on that channel at that row ends there (its length shortened); if none sounds, nothing changes and the status line says so | as today |
| **Delete** on a head | that part note is taken out (a chord: the whole chord; with Shift: only the note under the cursor, its pitch from the inspector's list); a drum hit: the hit and its quick roll hits | as today |
| **Delete** on `R--` | the note that ended there runs on to its part's next note or the block's end (a removed note off lets a tracker note ring on) | as today |
| **Delete** on a rest piece, an echo, a thicken layer, a shared outline | nothing is taken out; the status line says what it is and offers the exact way: "This is the Tune's E4 again after the snare: Delete on row 8 takes the note out"; an echo offers "Echo off for this note" (`moves.echo` false); a thicken layer offers the part's Thicken setting | - |
| **Hold a key and drag** (note length) | the part note's length is the rows held (first step: the note; second: its length; each one undo step, as the cells version has two) | as today |
| **Change length** in a roll (right end) | the part note's `length` | as today (moves the off) |
| **Move** (roll drag, tracker block move, nudge) | the part note's `row` and `note`; a move onto another channel's lane moves it to that channel's home part (shown before the drop, "becomes a Bass note") | as today |
| **Sound** (instrument column, a palette drop, the item menu) | the note's own `sound` (EDT-027), or none where it is the part's sound; a kit drum turns a note into a hit of that drum; a song instrument: the part note takes it and plays it as a cell would (section 3.4) | as today |
| **Volume** column, Fade in / Fade out (EDT-023) | the note's `loudness` (Fade steps it over the notes in the selection, one undo step) | as today |
| **Effect** column | the part note field of the table in 2.3 (`toneSlide`, `portamento` Tune and Bass only, `soundFrom`, `patternFrom`, `onOff`, `buzzSlide`, `move` for 7, 8, C, D: a C or D copies the Moves list curve into the note); `B` writes the tempo cell as today; every other effect: the part note takes it (section 3.4) | as today |
| **Noise** column | the base noise of the note starting on that row on the cursor's channel; where no note starts there, the part note sounding on that channel takes it from that row on (section 3.4) | as today |
| **Envelope** column, envelope period column | the part note takes the buzz shape and period as its own, played as a cell's would be (section 3.4) | as today |
| **Ornament** column | on a chord: opens the chord selector (EDT-028) for that chord; on a Tune or Bass note: the part note takes the ornament as its own (section 3.4) | as today |
| **Copy** | the clipboard keeps both forms: the cells as drawn, and the part notes the selection covers (with their part, row, length, sound, loudness, effects) | cells, plus the part notes form made through `channelParts.notesOf` |
| **Paste** into a parts block | the part-notes form: each note to its own part when it came from a parts block, else to the home part of the channel it lands on; a pasted Tune or Bass note replaces the part's note starting on the same row (as a pasted cell replaces a cell); magic paste (EDT-023) keeps the notes already there instead; one undo step | the cells form, as today; from a parts block the cells drawn are pasted, each sound tag as the matching instrument where one exists exactly, else the instrument left empty and a notice |
| **Insert / delete a row** | on one channel: the notes of the parts whose home is that channel, from that row on, move by one step; on the whole row: every part and the tempo cells move; the chord track moves only by whole bars, else stays and the status line says so | as today |
| **Swap channels** (EDT-023) | the song's channel order for the planner (`song.planner.channels`, EDT-028), which is song wide; it applies to every block, and the confirmation says so before it happens (section 9, Q4) | as today |
| **Transpose** (EDT-009) | the part notes in the selection (today it moves only cells; in a parts song it changes nothing heard) | as today |
| **Interpolate** | volume: loudness over the notes in the selection; effects: the same fields as the effect column | as today |
| **Extra column, virtual channel** | their own cells, as today | as today |

Every row of this table is exact: it changes one stored thing in a way the user can name, and one Undo puts it back. Nothing is approximated and nothing is refused for being the wrong kind of note: where a cell field has no part field today, the part note takes it (section 3.4).

### 3.4 The part note takes it: what part notes must learn to hold

D0k's ruling (15 December 2026): a part note holds everything a tracker cell can, so nothing typed in any view is refused for being the wrong kind of note. Where a part note cannot hold a cell's field today, the part note learns to hold it; the edit is never refused and the block is never turned into cells behind the user's back. What part notes must learn (build job 2, before the write-back):

| A cell holds | A part note today | What the part note must learn |
|---|---|---|
| **Every cell field**: note, instrument (sample), ornament, volume, envelope shape, envelope period, noise | note, its own `sound` (a palette tone or drum), `loudness`, `baseNoise` | to name a song instrument and play it as a cell does (with the instrument's own ornament and envelope); to carry its own ornament; to carry its own buzz shape and period; noise from any row it sounds on, not only its start |
| **Effects**: every tracker effect a cell can carry, two at a time as a cell can (the effect column, its parameters) | one of `toneSlide`, `portamento` (Tune and Bass only), `soundFrom`, `patternFrom`, `onOff`, `buzzSlide`, `move`; one effect a note | every effect a cell can carry, on every part (a Chords note's portamento included), as many at once as a cell holds, each played as the sequencer plays the cell's |
| **Buzz shapes**: any envelope shape, restarted or held, following the note or fixed, the buzz slide | only the buzz its sound starts (the part's or the note's own sound), and `buzzSlide` | any buzz shape and period of its own, followed or fixed, restarted or held, over the sound's |
| **Every tracker setting** that acts through cells: note off, the keep-slide mark, the placement mark (`placedAt`), the row's speed and tempo, events | length (its end), the block's tempo cells, the block's events | a note off at any row (its end, already), the keep-slide and placement marks, and whatever later tracker settings cells gain, so a part note never falls behind a cell |
| A second note of the Tune or the Bass starting on one row | a part plays one note at a time | replaces the first (as a tracker cell does); the inspector names the one replaced. (This is the tracker's own rule, not a refusal.) |

Each new field is played by the planner exactly as the sequencer plays the cell field (the same engine, rule 7), so a note copied from a cell into a part and back sounds the same. Each is added to the song checks, the project file (its layout raised only for a song that holds one) and every export, with the guard proving every existing song unchanged.

## 4. The hard cases

### 4.1 A part the planner spreads over several channels

Tune and Bass each keep a channel while they sound (planner-rules.md 1); a note can still hop mid-note (way 7, last resort) or a block can move a part (EDT-028). **Rule:** every piece is shown on the channel it plays on; the head is where the note is edited; rest pieces show `~` with the note and are tied to the head in the rolls. Editing a rest piece's note edits the head's note (same note). Typing a new note on a rest piece's row starts a new note there in that channel's home part (3.3).

### 4.2 Chord parts played as arpeggios

On one channel, a chord is one fast pattern. **Rule:** the tracker shows one cell per chord (its lowest heard note, `*` in the ornament column, the name in the inspector); the rolls draw each chord note at its pitch, hatched. Typing over the cell moves the whole chord (3.3); Shift+Delete takes out one chord note; adding a note to a chord is done in a roll (a click at the chord's row on its channel adds a chord note there) or in the chord selector. Chord notes left out by shared chord notes (way 1) or merged (way 2) are outlines, listed in the inspector as "held by the Tune".

### 4.3 Drums on the drum grid and in Pro

The Drums take turns with the Chords on one channel, 2 frames each [P: planner-rules.md section 2, way 3, approved 24 November 2026]. **Rule:** in the tracker a hit is its drum's short name in the note column on the row it starts; the chord's restart on the same row is in the inspector; in the rolls a hit is a mark in the drum strip and the chord's line shows the gap. A hit typed in the tracker (instrument column on a drum, 3.2) is a `pattern.parts.drums` hit, its level from the volume column (1 to 3 by the drum grid's levels: volume 1-10 is 1, 11-13 is 2, 14-15 is 3 [M: read in src/ui/drum-model.js `hitsOfCells`, 15 December 2026], as cells are read today). Drum boxes in Simple show the same hits; they were always the stored truth.

### 4.4 A cell edit that has no part note under it

Section 3.2: the channel's home part takes it. Where that is not possible (a row where the part is refused by the room map: VCH-009 "Pro view warns"), the note is still placed, the Pro warning shows as today, and the status line names where it was heard, if anywhere.

### 4.5 Effects only Pro has

There are none once build job 2 is done: Simple and Pro make the same scope of audio (D0k, 15 December 2026). Every effect in the effect column goes onto the part note: those with a part field today (the scene features, SND-028, and moves, EDT-021) as the table in 3.3 maps them, and the rest through the fields part notes learn (section 3.4). Simple keeps its pared-back interface and reaches them through Show more.

### 4.6 The virtual channel and the extra columns

They are cells in both kinds of block and are read as cells by the sequencer in a parts block already (EDT-022, UIX-025). **Rule:** unchanged in Pro. In Simple, a parts block that holds them shows each extra column and the virtual channel as one more part chip ("A2", "Virtual"), edited through `channelParts.columnNotes` / `writeColumn`, exactly as a cells song's channels are today. This closes the last gap: today Simple does not show these notes at all.

### 4.7 Undo as one step

Every display edit is one `store.edit`, which records the song before and after; the plan, the heard pieces and the drawn cells are worked out again from the stored song and are never stored. So one Undo puts back exactly what one edit changed, in every display at once, and the planner's re-placing is undone with it because it was never saved. An edit that changes two stored things (a typed note that cuts the part's previous note; a paste of part notes and tempo cells) is still one `store.edit`. The hold-and-drag stays two steps, as today in cells.

### 4.8 Songs that mix both kinds

They exist today: typing into an empty block of a Simple song in Pro made a cells block. **Rule:** every display chooses per block (`core.blockKind`), so both kinds show everywhere; an empty block takes the song's kind (1.2 point 3). In Simple a cells block of a parts song shows its channel parts (A, B, C) beside the four parts; in notation each block is drawn on its own staves.

### 4.9 Notes that are stored but never heard

A parts block may already hold main-channel cell notes typed in Pro before this change; they are not played. **Rule:** they stay in the file untouched (the export and the sound are as today); Check my song lists "Notes typed in Pro that this block does not play (n)" with two buttons, "Add them to the parts" (each to its channel's home part, one undo step) and "Remove them" (one undo step). No display draws them, and they are never added, removed or changed automatically (section 9, Q5).

## 5. What the user sees when an edit lands somewhere else

The planner decides channels, so a note can be heard on a channel other than the one it was typed on (EDT-028's moved parts, a hop, a channel with no home part). It is the exception: a note typed on a part's own channel is heard there (Tune and Bass always keep theirs).

1. **The cursor stays where the user typed**, so typing flow is never broken.
2. **The typed cell shows a ghost** of the note with the letter where it went (`C-4 > C`), until the next edit or cursor move; in the rolls the note is drawn where it plays with the UIX-027 channel mark, and a fading outline at the place it was drawn.
3. **The status line says it in plain words**, once per edit: "Heard on C (Right): the Chords play on B here." (wording: `placeholder.every-view.landed`, help text to write).
4. **Nothing is heard at all** (a Chords note with no room, way order of planner-rules.md 1): the note is kept (it is stored), drawn as an outline, and the status line gives the planner's suggestion, as Simple's room map does.
5. The Undo button's label names the edit ("Undo: add E4 to the Tune").

## 6. Speed

Each edit changes one block, which is planned again once; the plan is cached by `core.blockKey` and shared by every display. Measured so far: one block's whole room map (many plans with shared work) took 85 ms [M, 25 November 2026, Node on this machine, 64 steps x 61 notes; docs/02-architecture.md]; a single plan has not been timed on its own [A: well under that]. Threshold: about 0.1 s is the limit for an action to feel instantaneous [P: J. Nielsen, Usability Engineering, 1993, response time limits]. **Rule:** if one block's plan takes longer than 100 ms in the browser, the typed note is drawn at once where it was typed and the planned view follows when the plan is ready (no wait for the user's typing). Build job 1 measures it: the figures are in `docs/02-architecture.md` ("Every display edits every song").

## 7. Tests that prove it (summary; section 10 lists them per job)

- **Nothing moves by itself:** for every test song and starter, with no edit, the frames, the project file and every export are byte for byte as before (the guard).
- **Every heard note is shown:** for every parts block of the test songs, every frame where a channel sounds belongs to exactly one heard piece, and every part note that is heard has a head piece.
- **Every edit is exact:** each row of the table in 3.3 changes exactly the stored thing it names, nothing else in the song; one Undo gives the song back identical.
- **Every display agrees:** after an edit in any display, the others show it (tracker, Pro roll, Timeline, Simple roll, drum boxes, notation).
- **Both kinds:** each edit test runs on a parts block and on a cells block.

## 8. Readings taken (unattended)

- "Every display" is read as the editing displays named in the ruling; the chord row (Simple's backing) is a parts-song control and stays hidden in cells blocks, as today.
- The tracker's note length rule (a note lasts until the part's next note) is used for notes typed in the tracker, so a tracker user's typing reads the same in both kinds; notes drawn in the rolls keep the drawn length.
- Copying a Moves list curve into a part note (C, D) loses the link to the list; a later change to the list does not change that note. Recorded, not asked.
- The drum short names, the sound tags and every status line are stand-ins (`placeholder.*`) until help text gives the words.

## 9. D0k's rulings (15 December 2026)

- **Every display edits every song; Simple is a simpler interface, not a lesser song.** Zero difference in the scope of audio Simple and Pro can make. A part note holds everything a tracker cell can (section 3.4); nothing typed in any view is refused for being the wrong kind of note. Drum boxes work on every song.
- **Q1, the kind of a brand-new song:** internal, never visible as a limit. Parts by default; the Classic way in makes new songs of cells (section 1.2 point 3). Once a song has notes, its notes decide.
- **Q2, turning a block into cells when a part note cannot take an edit:** moot. Nothing is refused: the part note takes it (section 3.4).
- **Q3, drum boxes on a tracker song:** yes. They show the kicks, snares and hats found in the channels and add or take away hits there; a hit the boxes cannot place (that channel already starts a note on the step) is not placed, and the line names the parts free there, as the roll does.
- **Q4, Swap channels in a Simple song:** applies to every block (the song's channel order for the planner, EDT-028), and the app says so before it happens.
- **Q5, notes typed in Pro into a Simple block before this change and never heard:** listed in Check my song with "Add them to the parts" and "Remove them" (one Undo each); never added, removed or changed automatically (section 4.9).
- **Q6, typing a note over a chord in Pro's grid:** the whole chord moves so its lowest note is the typed one; Shift+Delete takes out one note of a chord (sections 3.3, 4.2).

**D0k's rulings of 16 December 2026** (on the readings of build job 1):

- **Saving the kind of an empty song:** agreed; build job 8 sets `song.kind` from the way in and saves it.
- **Clash fixes:** a song must sound identical in every display (UIX-026). Where Simple's clash fixes change what is heard against Pro playing the same song, that is a fault against UIX-026, reported, not fixed in build job 2; where they do not, the heard pieces stay as they are (the plan as Pro plays it).
- **Two sounds on one channel** (hiss on top, the buzz voice): one heard piece each: agreed.

**Build job 2 as built (16 December 2026).** A part note's cells are one field, `cells: [{ at, ...a cell's fields }]`, the cells of the note's own column (its own step and the later ones), played by the sequencer's own cell machine where the planner places the note, so a note copied from a cell into a part and back sounds the same by construction. Its volume on its own step is its loudness. A note with cells holds its effects there, not in the one-effect scene fields, its own moves or a palette tone sound beside them (the write-back, job 3, moves them in). A chord with cells turns its notes as its sound's chord pattern does. A drum hit holds no cells (a hit is its kit drum; a cell on the drums' channel that names an instrument is a Chords note, 3.2). A palette `instrument` sound named by a note's `sound` still plays the part's sound: its number is read 1 to 255 by the checks and from 0 by Pro's palette list, so job 3 gives a note the instrument through its cells instead. Interfaces: `docs/02-architecture.md`, "Every display edits every song".

**D0k's rulings of 16 December 2026** (on the readings of build job 2; they replace what "Build job 2 as built" says on these three points):

1. **Drum hits hold cells too:** nothing is refused in any view (UIX-026). A drum hit's cells play on the channel the hit lands on, like any other cell there. Built in job 3: a hit may hold `cells: [{ at, ... }]` (`at` from its own step to the block's end; its own step's volume is its level); the hit is then played as a column of cells, its drum as the instrument of its own step (`core.drumAsSample`: the drum's frames as instrument lines at `core.DRUM_NOTE`, each line's tone the drum's own pitch, its noise the drum's noise over the base noise, its volume the drum's level), at its level as the cell's volume, until the next step a hit starts on; a cell naming another instrument plays that one.
2. **One instrument numbering everywhere:** the song checks and Pro's palette list count the same way (from 0, as cells count them: a palette `instrument` sound's `sample` is 0 to 254). A palette instrument on a note plays that instrument, exactly as the same instrument in a cell would: the note is played as a column of cells with the instrument on its own step (a cell's own instrument there wins); a note with cells may name a palette instrument (a palette tone still goes without cells).
3. **Base noise set in a note's cells follows the chip,** exactly as it does for cells: one noise register shared by all channels, with the same reset rule cells use (XAY: the base noise resets at each position). Built: the block's base noise is worked out from every part's cells first (a note's own step always sets it; a later step while the note still sounds in its column), from 0 at the block's start, parts read on one frame in the order of their usual channels A to C (the Tune and the counter line, the Chords and the drums, the Bass), the last setting it, as channel C's cell does after A's; every note played as cells hears it. A parts song and the same notes typed as cells give identical frames.

The clash fixes stay as they are: that ruling is with D0k.

**Build job 3 as built (16 December 2026).** `core.partCells` (`src/core/part-cells.js`) and `core.partColumns.write`: every row of the table in 3.3 as a function of the song, changing the stored thing the block plays and nothing else, each returning what changed and where the note landed (interfaces: `docs/02-architecture.md`).

**D0k's rulings of 16 December 2026** (on the readings of build job 3, by UIX-026: an edit changes only what it names; nothing is ever refused, taken off or lost; they replace those readings):

1. **Adding any cell field to a part note never changes anything else about that note.** The note keeps its part's sound, its palette tone, its own move and every movement exactly as before, and gains only the field added. Built: a part note holds its cells alongside its own sound, moves and movements, and the planner plays both. A note holding cells that names no song instrument plays its own sound under them: the part planned alone, as written, read from the note's channel frame by frame from its first frame to the part's next note (its fade included), played as an instrument by the cell machine, its cells over it (`core.soundUnder`). A note naming a song instrument (a palette instrument, or `sample` in its own step's cell) plays that instrument as a cell does, its one-effect fields as its own step's effects. Nothing is moved into the cells and nothing is taken off: the "taken off" notice cannot occur. Test: for every cell field, on a note of the Tune, the Bass, the Chords and the counter line and on a Tune note with its own palette tone, move and movement, every frame on its channel is as the same field added to the equivalent cell over the same sound, and without the field the note plays as it always did (`tests/unit/core/part-note-keeps.test.js`). The counter line keeps its own rule (tone only, a note left out where it is not heard whole), so an instrument or on and off that leaves its note silent or toneless on a frame leaves it out, as a counter sound with hiss always has.
2. **Typing over a drum hit:** agreed as built (the hit is replaced by a note of the channel's home part; the instrument column naming a drum still makes a hit).
3. **Paste from a block of cells into a block of parts brings everything:** pitch, step, length, the instrument and every effect and field (the instrument, ornament and volume the column carries to a note are written into the note, so it plays as it did; the speed effects become the block's tempo cells). Pasted back the other way the cells come out identical: a note's instrument, ornament and volume are written only where the column does not already carry them. Tested both ways.
- **Insert or delete a row on one channel** moves the notes of every part whose home is that channel (the drums too where it is theirs); a note sounding across the row is lengthened or shortened by one step (reading of job 3, not asked).

- **The counter line and notes a person wrote (ruling of 16 December 2026, on the readings of build job 4):** a note the person has written or edited is never dropped (UIX-026). The counter line's rule (tone only, heard all the way through) applies only to counter notes the app writes itself; a counter note holding cells, or one the person typed or edited, plays as written, with its instrument, noise and buzz, and is never left out for being silent or toneless on a frame. Built: a counter note holding cells plays as written (`tests/unit/core/part-note-keeps.test.js`); counter notes without cells keep the rule, so no song that exists sounds different.

## 10. Build order

Ten jobs in order, each about 100 turns [A: the usual job size; jobs 5 and 6 carry the most risk of running over]. Each job: tests first, lint and SPDX, the browser specs it touches plus the smoke test. No job changes what a song sounds like or exports unless it says so: **the guard** runs in every job: for every test song, starter, style and fixture, with no edit, the frames, the project file and every export (.tap, .asm, binary, .xay, PT3 where offered, WAV, YM) are byte for byte as before the job (the foundation guard, and the planner guard of job 1).

1. **The planner says where each sound came from; the block's kind** (core only, no screen). `App.allocator.plan` returns `sources`; `core.blockKind`, `core.songKind`, optional `song.kind`; `core.partColumns.heard` (the heard pieces, section 2.1), kept by `core.blockKey`; one block's plan time measured in Chromium and Firefox. Tests: the planner's answer identical with `sources` added, on every block of the test songs and starters (the planner guard); every sounding frame of every channel in exactly one heard piece; one head per heard written note; a hop, a drum's turn, an echo, a counter note and a Thicken layer named; shared and merged chord notes as `shared` pieces; the block's and the song's kinds.
2. **Part notes hold everything a cell can** (core and planner, no screen; section 3.4). Part notes learn every cell field (a song instrument, an ornament, a buzz shape and period, noise on any row), every effect a cell can carry on every part and as many at once as a cell holds, and every tracker setting; each played by the planner exactly as the sequencer plays the cell field. The song checks, the project file (layout raised only for a song holding a new field) and every export carry them. Tests: for each field, a part note and a cell with the same field play the same frames on their channel; the checks accept every field on every part; a song holding none saves and exports byte for byte as before.
3. **The parts lens writes back** (core): `core.partColumns.write` and `core.partCells.edit` plus the block operations, each returning what changed and where it landed. Tests: one per row of section 3.3, each on a parts block and the same edit on a cells block; the part a new note goes to (section 3.2); each edit changes exactly the stored fields it names; nothing refused for being the wrong kind of note (section 3.4).
4. **Pro piano roll and Timeline roll on a parts block** (screens; section 2.2 and 5). Tests: every display shows notes in every block of the demo song; add, move, lengthen, delete in the Pro roll show at once in Simple's roll and notation, one Undo restores; the landed-elsewhere ghost and status line.
5. **Pro tracker reads a parts block** (screens; section 2.3). Tests: one note cell per head, `R--` exactly where a written end leaves the channel silent; the demo song in Standard and Classic shows the Tune on A, the Bass on C, the Chords and drums on B.
6. **Pro tracker writes to a parts block** (screens; section 3.3, first eleven rows), with the two grid tests written for cells kept word for word on a cells block and each given a twin on a parts block. Tests: every grid edit on a parts block is one undo step and heard at once while playing; no grid action writes a main-channel cell into a parts block.
7. **The grid's block operations on a parts block**: copy, paste both ways, magic paste, insert and delete row, Fade, interpolate, transpose, swap channels (every block, said first), the cell menu.
8. **Per block everywhere; songs that mix both kinds; unheard notes**: every Simple display, notation and tab choose their lens per block; `song.kind` set by the way in (Q1); Check my song lists unheard main-channel cells with Add and Remove (Q5).
9. **Simple shows what only Pro wrote**: extra columns and the virtual channel as part chips; drum boxes on a cells block (Q3).
10. **Documents, words, the release check**: the architecture doc, every new word as a `placeholder.every-view.*` id for help text, review pictures, the release check.
