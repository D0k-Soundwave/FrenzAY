# The Pro pattern grid: columns, effects and keys

> **Current rule (D0k, 17 December 2026; foundation.md overrides this file where they differ):** Pro's grid and every other display edit every song; nothing here is limited to songs written in one view (foundation.md 1.3). See `docs/design/foundation.md`, which overrides this file where they disagree.

Status: **approved by D0k, 15 November 2026: columns, effects and keys, and the redrawn Pro write board** (`docs/design/mockups/desktop-02-write-pro.png` and `desktop-12-laptop-1366.png`). Ready to build.

D0k decided on 15 November 2026 that the Pro grid follows Pro Tracker 3 and Vortex Tracker II conventions for its columns, effect numbers and keys, because that is what Spectrum musicians already know. Simple view is not affected: it never shows this grid.

This is the effect list for help text C.7 and the Pro write board; it matches the song model.

Basis for the conventions: the public description of Vortex Tracker II's columns and effect commands on the Battle of the Bits lyceum ("Vortex Tracker II Effects Commands"), and the PT3 specification in `docs/specs/pt3-spec.md`. Nothing here is taken from any program's source.

## 1. Columns

Two columns belong to the whole row, not to a channel, and sit to the left of channel A:

| Column | Width | Holds | Values |
|---|---|---|---|
| Envelope period | 4 | The hardware envelope's period for this row | 0000 to FFFF, hex |
| Noise | 2 | The noise period for this row | 00 to 1F, hex |

Each channel then has, left to right:

| Column | Width | Holds | Values |
|---|---|---|---|
| Note | 3 | Note and octave, or a note-off | `C-1` to `B-8`; `R--` for note-off; `---` empty |
| Instrument | 2 | The instrument (PT3 calls it the sample) | 01 to 1F, hex, numbered from 1 as in the instrument list |
| Envelope | 1 | Envelope shape for this channel | 1 to E = shape; F = envelope off; `.` unchanged |
| Ornament | 1 | The ornament (the arpeggio list) | 0 to F; 0 = none; `.` unchanged |
| Volume | 1 | Channel volume | 1 to F; `.` unchanged |
| Effect | 4 | One effect: a number and three digits | See section 2 |

Example row for one channel: `C-4 01 E 2 F 1105` reads: note C-4, instrument 01, envelope shape E, ornament 2, volume F, slide up every frame by 05.

The columns control on the toolbar (Notes, Volumes, Effects) shows and hides groups: Notes = note and instrument (always on); Volumes = volume; Effects = envelope, ornament, effect, and the two row-wide columns. All on by default in Pro.

On the redrawn board every column is shown and four channels plus the row-wide columns fit without sideways scrolling at 1440 and at 1366 wide with the inspector open [M: the two board pictures, 15 November 2026].

## 2. Effects

The effect column is four characters: the effect number, then three hex digits written here as x, y, z.

| Shown as | Name | x | y z | In the song model |
|---|---|---|---|---|
| `1xyz` | Slide up | frames between steps (1 = every frame) | size of each step | Tone slide, upward |
| `2xyz` | Slide down | frames between steps | size of each step | Tone slide, downward |
| `3xyz` | Glide to note | frames between steps | size of each step | Glide from the previous note to this row's note |
| `4.yz` | Sample position | not used | line of the instrument to start from | Sample position |
| `5.yz` | Ornament position | not used | step of the ornament to start from | Ornament position |
| `6.yz` | On/off | not used | y = frames on, z = frames off | On/off |
| `9xyz` | Envelope slide up | frames between steps | size of each step | Envelope slide, upward |
| `Axyz` | Envelope slide down | frames between steps | size of each step | Envelope slide, downward |
| `B.yz` | Speed | not used | new speed, 01 to FF | Speed |

- One effect per cell.
- A step larger than FF (possible in an imported file) is shown as `++` in the last two places and is edited in the inspector, which always shows the full values.
- Numbers 7, 8 and C to F are not used and cannot be typed.
- The inspector's "Effect help" list shows this table's first two columns.
- Names in Simple wording are not needed: Simple view has no effect column.

## 3. Keys (approved 15 November 2026)

Basis: the key list in the readme published with Vortex Tracker II (read as carried by the "Vortex Tracker Improved" repository, readme only, 15 November 2026). Nothing was taken from any program's source. The "From" column says where each key comes from: VT = the same key does the same job in Vortex Tracker II; own = this app's choice.

| Key | Does | From |
|---|---|---|
| Z S X D C V G B H N J M , | Notes C to B and the next C, lower octave row (S D G H J are the sharps) | VT |
| Q 2 W 3 E R 5 T 6 Y 7 U I | The same, one octave up | VT |
| Shift + a note key | That note one octave higher | VT |
| A | Note-off (`R--`) | VT |
| K | Delete the note (`---`); the rest of the cell stays | VT |
| Delete | Clear the chosen rows, or the part under the cursor | VT |
| Ctrl+Delete | Clear this row in every channel | VT |
| Backspace | Delete this row in this channel and pull the rest of the pattern up | VT |
| Shift+Backspace | Delete this row in every channel and pull the rest up (Ctrl+Backspace also works) | VT |
| Insert | Insert an empty row in this channel and push the rest down | VT |
| Shift+Insert | Insert an empty row in every channel | VT |
| Ctrl+I | Interpolate: fill the chosen cells evenly between the first and last value | |
| 0 to 9, A to F | In a number column: type the digit | VT |
| Numpad 1 to 8 | Choose the octave | VT |
| Shift+Page Up, Shift+Page Down | Octave up and down (for keyboards with no number pad) | own |
| Tab, Shift+Tab | Next and previous channel | own |
| Ctrl+Right, Ctrl+Left | Next and previous channel | VT |
| Arrows, Page Up, Page Down, Home, End | Move | VT |
| Ctrl+Up, Ctrl+Down | Step up and down | own |
| Space | Play and pause | own |
| Shift+Space | Play from the cursor | own |
| Enter | Play the pattern from the cursor until another key is pressed | VT |
| Escape | Stop playing; when nothing is playing, let go of the chosen rows | VT, own |
| Shift+arrows | Choose rows | VT |
| Ctrl+A | Choose the whole pattern | VT |
| Alt+Up, Alt+Down | Move the chosen rows, or the note under the cursor, up or down a note; with Shift, an octave | own |
| Numpad + and - | The same, up or down a note; with Ctrl, an octave | VT |
| Ctrl+C, Ctrl+X, Ctrl+V | Copy, cut and paste the chosen rows (also Ctrl+Insert, Shift+Delete) | VT |
| Ctrl+Alt+V | Paste and merge: an empty copied cell leaves the cell it lands on alone | VT |
| Ctrl+Z, Ctrl+Y | Undo and redo (also Alt+Backspace and Alt+Enter) | own (VT for the two in brackets) |
| Ctrl+B, Ctrl+J | Show and hide the project panel and the mixer | own |

Keys: K, Enter, the octave keys and the sharps on the lower row (S, D, G, H, J) are as the table says. Playing one row has no key of its own: typing in a cell already sounds the row.

Where the app does not follow Vortex Tracker II, and why:

| Vortex Tracker II | Here | Reason |
|---|---|---|
| Space turns auto step on and off | Space plays and pauses | What every beginner expects; auto step has Ctrl+Up and Ctrl+Down |
| F5 to F8 play | Space, Shift+Space and Enter | In a browser F5 reloads the page |
| Shift+Ctrl + a note key enters it an octave lower | Not used | Browsers keep several of those combinations for themselves |
| Ctrl+Y deletes a row in every channel | Ctrl+Y is redo | The usual meaning; Ctrl+Backspace does the row job |
| Ctrl+R, Ctrl+E, Ctrl+L, Ctrl+T | Not used | Browsers keep them, or the job has a button |
| Numpad * doubles the pattern, numpad - halves it | Not keys | They belong in the Pattern menu |
| Note keys beyond the first thirteen of each row | Not used | Can be added later without changing anything above |

Measured [M: 16 November 2026, `tests/e2e/keys-proof.spec.js`, Chrome 157, Edge 157, Brave 157, Chromium 158 and Firefox 159, from a folder and from a web address]: every key above reaches the page and can be taken by it. Still assumed [A] until a person presses them at a real keyboard on `tests/folder-run/keys-proof.html`: that no browser window shortcut takes one first.

Three notes from the measurement:
- **Ctrl+Alt+V** is not treated as Paste by any browser, so the page is not handed the clipboard. It merges the rows last copied, cut or pasted in the same window; rows from another window need one ordinary paste first.
- **Number pad with Num Lock off:** the pad's keys are arrows, Home, End and so on, and move the cursor. Shift+Page Up and Shift+Page Down change the octave whatever Num Lock says.

Readings accepted with the build: Enter plays from the cursor's row to the end of the pattern and then round the pattern, and the next key in the grid stops it and returns the cursor; Escape stops the music and a second press lets go of the chosen rows; Backspace and Insert keep the pattern's length; the step runs from 0 to 16 [A]; the octave runs from 1 to 8.

The noise column uses the `--noise` token (`docs/design/tokens.md`), the same colour as the mixer's Noise strip.

## 4. How the columns fit the song model (added after the implementer's review, 15 November 2026)

The model keeps envelope and noise on a cell (one channel, one row), because a PT3 file can hold them on any channel. The grid shows them once a row, as Vortex Tracker does, because the chip has one envelope and one noise generator. These rules join the two.

| Point | Rule |
|---|---|
| What the row-wide envelope period shows | The period of the envelope that sounds on that row: the last channel, in the order A, B, C, whose cell sets an envelope there |
| What the row-wide noise shows | The same, for noise |
| More than one channel sets it on the same row (an imported file) | The winning value is shown with a `+` after it; the inspector lists each channel's value |
| Typing an envelope shape in a channel | Uses the period in the row-wide column if one is shown on that row, otherwise the last period used above it in the pattern, otherwise 0000 |
| Typing a period in the row-wide column | Changes the period of every cell on that row that has a shape. If no channel has a shape on that row, nothing is stored and the status bar says "Give a channel an envelope shape on this row first" |
| Typing noise in the row-wide column | Written to every channel on that row that already has a noise value. If none has, to the first channel, in the order A, B, C, that has a note; channel A if none has a note (changed 21 November 2026: before, only the first channel with a note or noise, so a typed digit could seem to do nothing) |
| Delete in the row-wide columns | In the noise column: removes the noise from every channel on that row. In the period column: removes the envelope, shape and period, from every channel on that row that has one. One undo step each (21 November 2026) |
| Move-a-note keys on the row-wide columns | Alt+Up, Alt+Down and the number pad's + and - do nothing while the cursor is on these two columns: they hold no notes (21 November 2026) |
| Envelope column values | 1 to E, and F for "off", as the model has them. 0 cannot be typed |
| Instrument numbers | Shown as the model's number plus one, in the grid and in the instrument list (01 is the first). Saved songs do not change |
| More than one effect in a cell (an imported file) | The first is shown, followed by `+`; the inspector lists them all and is where the others are edited |
| A value too large for its place (a delay above F, a step above FF) | `+` is shown in that place; the inspector shows the full value |

## 5. Settled at the review of 21 November 2026

| Point | Rule |
|---|---|
| Delete on the effect part | Removes the first effect only, the one shown. If the cell had more, the next one then shows. The inspector removes any of them |
| A slide of size 00 (effects 1, 2, 9, A) | Allowed, because typing passes through it a digit at a time. It does nothing, and is shown with the "up" number (1 or 9), since the model keeps direction in the sign of the step |
| Typing an effect | One key per place, the dot places skipped; a new number keeps the digits already shown; with several effects only the first is typed over. A thin line under the next place shows where the next key goes |
| More than one envelope or noise on a row | With the cursor on the row-wide columns, the inspector lists each channel that sets one, in A, B, C order, with its value (`inspector.row-shared`) |
| Adding or removing a second effect in the inspector | Not in release 1: only imported files have two, and the inspector edits their values. To be designed when needed |
| The per-channel list | Shown only when more than one channel sets the envelope or the noise on that row (22 November 2026) |

## 6. Moves: effects that follow a drawn curve, on the note or on the buzz (D0k, 3 December 2026, release 1; EDT-021)

A **move** is a short list of offsets (1 to 64 steps, signed, in periods) with a loop or a hold, edited like one lane of a lane sound (`sound-lanes.md`: drawn or typed, `/` before the loop step). Moves live in the project's **Moves** list (Pro project panel, beside Arpeggios), numbered 01 to FF. A move is played on a channel's **note** (added to its tone period) or on the **buzz** (added to the envelope period), one step every x frames, from the row that starts it until another move effect on that target replaces it or `.00` stops it; new notes do not restart it.

Four effects join section 2's table (numbers 7, 8, C and D, unused until now):

| Shown as | Name | x | y z | In the song model |
|---|---|---|---|---|
| `7xyz` | Vibrato | frames per step (1 to F) | depth in periods, 00 stops | A built-in up-and-down curve of 16 steps on the note |
| `8xyz` | Buzz vibrato | frames per step | depth in periods, 00 stops | The same curve on the buzz period |
| `Cxyz` | Note move | frames per step | move 01 to FF, 00 stops | The move on the note |
| `Dxyz` | Buzz move | frames per step | move 01 to FF, 00 stops | The move on the buzz period |

- The buzz effects act on the buzz period shown in the row-wide Envelope column, so a buzz bass bends and wobbles like a note; with "follow the note" on, the move is added after the follow.
- PT3 cannot hold any of the four: a song that uses one exports to XAY, .tap or .asm (EXP-012). Vibrato is stored as a move (the exporter makes the curve), so the player has one piece of code for all four.
- The inspector shows a move's curve and its name; Effect help lists the four.
- Simple view has no effect column; Simple's sounds and starters may use moves inside the song.

## 7. Extra columns on a channel (D0k, 3 December 2026, release 1; EDT-022)

In Pro, a channel can be given **extra columns**: right-click (or long-press) a channel's header, **Add a column to A** (B, C). The new column, A2, sits to the right of A and has A's own columns (note, instrument, envelope, ornament, volume, effect). Up to four extra columns per channel (A2 to A5; FMT-037); **Remove column** takes one away (its notes go with it, one undo step).

- **Who sounds** (one rule with notes played over other notes, FMT-037): frame by frame, the sounding extra column whose note started latest wins the channel; when no extra column sounds, the channel's own line is heard. A column is sounding when its level is above 0 or its buzz is on; a silent frame (no note, note off, its sound ended, level 0) lets the next column down through. So a kick in A2 cuts into a bass in A for exactly as long as the kick sounds, and the bass carries on underneath.
- **Hearing what is hidden:** a cell whose note is cut by a column to its left is drawn dimmed on the frames it loses.
- **The planner:** a channel with extra columns follows the columns; the planner does not move those notes. Channels without extra columns, and Simple view, are planned as now (VCH-007, VCH-009, VCH-010). The room map shows a channel with extra columns as taken.
- **Mute and solo** work per column.
- **Exporting:** the frames that result are written like any planned song (the compact form's planned-song path, ADR-0023); PT3 only where the result is exact (EXP-012).
- **Import:** PT3, STC and Vortex songs have none; a project or sound file keeps them.

Board: the Pro Write board with A2 added (header menu, a cut cell dimmed) goes to D0k before the build.

## 8. Which channel makes which sound; room; the Classic layout (D0k, 4 December 2026, release 1; UIX-025)

1. **Channel header.** Letter, where it is heard and the instrument: "A · Left · Bass". The side comes from the song's spread (ACB: A left, C centre, B right; ABC: A left, B centre, C right; mono: "Centre" for all) and changes at once with it. Extra columns sit under one bracket in their channel's colour, headed "A2 of A".
2. **Grid order** (View menu and the grid's toolbar): **Chip order** (A, B, C; the default) or **As heard** (left to right as the speakers play them; ACB gives A, C, B). Only the order of the columns changes; letters, keys and the song do not.
3. **Room bar.** A thin bar under each channel header, for the block on screen, one mark per row: free (empty), used by the channel, used by an extra column (hatched in its colour), or used by the virtual channel (its colour, dashed). Hovering a mark says which part is there.
4. **Classic layout** (a preset in View, for those who want a plain tracker): three channels in chip order, numbers in hex, extra columns hidden until one is added, and the virtual channel as a fourth column after C. In the virtual channel's column every row shows where an extra sound can go: a place with room on some real channel is open, one with none is blocked (the hover says why), and each note written there shows the real channel it lands on (for example "-> B"), as the planner places it.
5. **Live.** The room bars, the virtual channel's open and blocked places and each note's landing channel are worked out again on every change to the song, from the next frame it can affect, so they always show what is actually there (UIX-024). Measured cost to be reported by the build [A: within one frame for a block; the planner already shares one block's work across its probes].
6. **Simple view** is unchanged; its room map already shows this for its parts.

## 9. Three ways in: layouts and the first-start choice (D0k, 4 December 2026, release 1; UIX-026)

Boards (approved 4 December 2026): HowDoYouWork, ClassicChipOrder, ClassicAsHeard, TimelineLayout (to be copied in as desktop-55 to 58; tablet versions to follow).

1. **First start.** A box, "How do you like to work?", with three cards: *I'm new to music tools* (Simple view), *I use a DAW* (Timeline layout), *I use trackers* (Classic layout). It says the choice only sets the starting layout, that everything stays in the app and can be changed in Settings. Skip opens Simple. It shows once; Settings has the same choice later.
2. **Layouts** (Pro's three layouts of the same song; Simple is a fourth way of showing it). On the toolbar, the View menu and command search:
   - **Standard:** the grid as built (channels as columns, the dock, the inspector).
   - **Classic:** three channels in chip order, hex, extra columns hidden until added, the virtual channel as a fourth column (section 8). For tracker users.
   - **Timeline:** the song as a left-to-right timeline, the chip's channels as tracks, blocks as clips to drag, a piano roll below for the chosen block, bars and beats, tempo in bpm, the loop as a bar over the ruler. For DAW users.
3. **Switching** keeps the same song (one model, never converted), the cursor, the selection and the loop; it never stops or restarts playback (UIX-024); the app reopens in the last layout used. On a phone, the switch offers only layouts that fit the screen (Pro-on-phone is in progress).
4. **One thing, three names.** block = pattern = clip; part = channel = track. Hover help names the others ("also called a pattern (trackers) or a clip (DAWs)"); command search finds every name.
5. **Both ways shown.** Position as "bar.beat" beside "position - pattern - row"; tempo as bpm beside speed (frames a row). Neither replaces the other.
6. **The one new idea.** The chip plays three sounds at once. The room (free, used, shared by an extra column or the virtual channel) is shown the same way in every layout: the room bars of section 8, the virtual channel's column, and a "3 at once" strip under the Timeline's piano roll.
