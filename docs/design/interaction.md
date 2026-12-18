# Interaction standard: one way to do each thing, in every view

Status: **approved by D0k, 6 December 2026, with the release 1 cut of section 6.**

D0k (5 December 2026): the app is missing control methods, interface completion and natural ways to work with a song, as DAWs, trackers and sound editors have them. A read-only audit of 18 views against 15 kinds of interaction found 23 working in full, 121 in part and 126 missing [M, 5 December 2026]. This document sets one rule for each gesture, so that a thing learned in one view works in every other. Where a view's own design says otherwise, this document wins unless section 5 lists the exception.

Words used: an **item** is whatever the view edits (a note, a drum hit, a chord, a block, a tracker cell, a clip, a sound in a list, a step of a sound). The **time axis** is the direction the song runs in that view (sideways in rolls, the Timeline, notation, tab and Song; downwards in the tracker and Classic).

## 1. The rules

### 1.1 Choosing (selecting)

| Gesture | Result |
|---|---|
| Click an item | Chooses it and nothing else |
| Shift+click | Chooses everything from the last chosen item to this one (in the tracker: the block of cells between them) |
| Ctrl+click | Adds this item to the choice, or takes it out |
| Drag on empty space | Draws a box; everything it touches is chosen. Shift+drag adds to the choice. In the tracker a drag over cells chooses that block of cells |
| Ctrl+A | Chooses every item in this view (this block or pattern; pressed again, the whole song where the view shows it) |
| Esc | Clears the choice (when nothing is being dragged) |
| Drag to the view's edge | While drawing a box, or dragging or lengthening chosen items, the view scrolls that way, faster nearer the edge (D0k, 17 December 2026); every roll, the tracker, the Timeline, the drum boxes and the Song stage; mouse and touch |
| Touch | Tap chooses; long press then drag draws the box; a "Choose" switch on the tool row makes every tap add to the choice |

A view that draws with a click on empty space (the Simple roll, the drum grid) keeps that: there the box is drawn with the Select tool or with Shift held, as now.

### 1.2 Moving, copying, changing length

| Gesture | Result |
|---|---|
| Drag a chosen item | Moves every chosen item together, snapped to the grid |
| Ctrl+drag | Copies them to where they are dropped; the originals stay |
| Drag an item's end | Changes its length (every chosen item's, by the same amount) |
| Alt held while dragging | Moves freely, ignoring the snap, for as long as it is held |
| Esc while dragging | Cancels the drag; nothing has changed |
| The pointer | Shows what will happen: move, copy (with a plus), change length, not allowed |
| Undo | One step for the whole drag |

Dragging never makes or joins anything it was not asked to (the Song blocks rule of 5 December 2026: a moved block stays one block).

### 1.3 Cut, copy, paste, duplicate, delete

| Key | Result |
|---|---|
| Ctrl+X, Ctrl+C | Cut or copy the chosen items |
| Ctrl+V | Paste at the cursor; where the view has no cursor, at the playhead; where neither, after the last chosen item |
| Ctrl+Shift+D | Duplicate: a copy straight after the chosen items (Ctrl+D is the browser's own key and cannot be taken [M]) |
| Delete, Backspace | Remove the chosen items |

What is copied in one view can be pasted in any other view that holds the same kind of thing (notes between the rolls, the tracker, notation and tab; blocks between Song, the order list and the Timeline). All are on the Edit menu and every item's own menu (section 2), and all can be re-bound in Settings.

- **Into the chosen part** (D0k, 11 December 2026). Pasted notes go into the part the user has chosen, not the part they were copied from.
- **Between projects** (D0k, 11 December 2026). Notes pasted into another project bring their sounds with them, so the music sounds as it did where it was copied. A sound already in that project that is identical is used, not added a second time. The user can change the sounds afterwards.
- **Between kinds, release 1** (D0k, 11 December 2026). Notes paste between any roll and the tracker, both ways. Drum hits paste between the drum boxes and the tracker, both ways. Chords paste between chord rows, into another song too. Anything pastes between songs of one project. Not for now: notes into the drum boxes, drum hits into a tune, sound lane shapes into notes.
- **A drawn wave** (D0k, 11 December 2026, release 1). The whole drawn wave of a sound copies and pastes onto another sound (Draw a wave, SND-025). A part of a wave does not.

### 1.4 Keys on the choice

| Key | Result |
|---|---|
| Arrows along the time axis | Nudge the chosen items one grid step earlier or later |
| Arrows across it | One note up or down (in the tracker the arrows move the cursor, as trackers do; the note keys below change pitch) |
| Shift+arrows across | An octave up or down |
| Shift+arrows along | Longer or shorter by one grid step |
| Tracker and Classic also | Ctrl+Up/Down: semitone; Ctrl+Shift+Up/Down: octave; Insert and Backspace: add or take out a row, moving what follows in that channel (Shift: in every channel); Ctrl+I: fill the cells between the first and last chosen with evenly spaced values (volumes, effect values); edit step and octave keys as now |

### 1.5 The item's own menu, and opening it

- **Right click** (mouse), **long press** (touch), **the Menu key or Shift+F10** (keyboard) open the item's own menu: section 2. The browser's own menu never shows over an editing view.
- **Double click** (double tap) does the item's main action: section 2's first column.
- An item with no action of its own shows its help on long press, as now.

### 1.6 Where the song plays from

| Gesture | Result |
|---|---|
| Click the ruler (or a row number in the tracker) | The playhead goes there; if the song is playing it carries on from there |
| Drag along the ruler | Scrub: the song is heard at the place under the pointer while it moves |
| Shift+Space, or "Play from here" on any menu | Plays from the cursor or the place clicked |
| "Play this" on a block, pattern or clip | Plays only that, round and round, until Stop |
| "Play the choice" | Plays only the chosen items' span, round and round |
| Stop, pressed again | Back to the start, as now |

The ruler's present use in the Simple roll (a click opens the loop start and end menu) moves to the ruler's own right-click menu and the Loop button; a plain click sets the place.

### 1.7 Zoom and moving the view

| Gesture | Result |
|---|---|
| Ctrl+wheel, or pinch | Zoom along the time axis, keeping the place under the pointer or fingers still |
| Ctrl+Shift+wheel | Zoom across it (taller or shorter rows), where the view has rows of pitch |
| Wheel | Scroll the natural way for the view |
| Shift+wheel | Scroll along the other axis |
| Drag with the middle button, or two fingers | Move the view freely |
| Ctrl+0 / "Fit" | Fit the whole block (pressed again: the whole song) in the view |
| "Zoom to the choice" | Fit the chosen items in the view |

Zoom has a button pair and a Fit button in every view's tool row, so none of it needs a wheel. Following the song (1.15) pauses when the view is moved by hand.

### 1.8 Numbers and sliders

Every number box and slider in the app:

| Gesture | Result |
|---|---|
| Wheel over it (while it has the pointer and focus) | One step up or down; Shift: ten steps |
| Drag up or down on a number | Changes it, a step every few pixels |
| Arrow keys | One step; Page Up and Down: ten |
| Double click | Type a value; Enter takes it, Esc leaves it |
| Right click, "Back to normal" (or Ctrl+click) | Its starting value |

### 1.9 Hearing what you do

Every item placed, clicked, moved or changed is heard at once with its own sound (a note after its length changes too; a chord when chosen; a drum box when ticked; a sound when picked in a list or changed in an editor), unless the song is playing, when the change is simply heard in the song (UIX-024). One switch in Settings turns this off.

### 1.10 Picking up

Alt+click an item takes what it is made with for the next items entered: a note's sound (and, in Pro, its volume and effect), a drum box's loudness, a chord's kind. On touch: the item's menu, "Use this sound for new notes".

### 1.11 Drawing and rubbing out

- A click on empty space adds an item of the last length used; a drag draws its length (as the Simple roll now).
- **Rub out without a menu:** Delete on the choice; a double click on an item in the rolls and the drum grid removes it; with the Rubber tool, a click or a drag across items removes them.
- **Draw a slope:** in any lane of values (loudness under the rolls, a sound's lanes, tracker volumes with Ctrl+I), a drag draws the values freehand; Shift+drag draws a straight line.

### 1.12 The grid

Each view's tool row has **Snap** (Step, Beat, Bar, Off), shared by every view. Alt held means "freely" while it is held (1.2).

### 1.13 Finding your way

- **Keys sheet:** Help, Keys lists every shortcut of the view on screen, and all views on request; every menu item and hover-help card shows its key.
- **Pointer hint:** the status line says what a click, a drag and a right click will do to the thing under the pointer ("Drag to move · Ctrl+drag to copy · Right click for more").
- **Markers:** named places in the song ("Verse", "Drop"), set on the ruler, listed in a jump menu, kept in the project.
- **Overview:** a thin strip of the whole song with the part in view marked; click or drag it to move.

### 1.14 Everything by keyboard

Every drag has a keyboard way (1.3 and 1.4 give them); every menu opens from the keyboard (1.5); focus is always visible.

### 1.15 Following the song (D0k, 5 December 2026; reworded 11 December 2026)

- **Every view follows** (D0k, 11 December 2026, release 1). While the song plays, every view that shows it shows the place playing now (UIX-015) and moves to keep it in sight: the tracker in each layout scrolls its rows, every roll, notation, tab, the Timeline and the Song stage scroll or turn the page sideways, and the rest likewise (UIX-028).
- **Pro: one Follow switch for every view** (D0k, 11 December 2026). Follow is one switch, shared by every view, display mode and layout of Pro, Notation and Tab included: turned off or on in one, it is off or on in all. It is on when the app first starts, and the choice is kept in Settings.
- **Simple always follows** (D0k, 11 December 2026). In Simple view the song is always followed while it plays, whatever the Pro switch is set to. Simple has no Follow switch.
- **A hand move pauses it.** Moving the view by hand while the song plays (the wheel, a finger, the scroll bar, a block chosen by hand in the Timeline) pauses following, so the user can look elsewhere. Follow pressed again resumes it, and so does the next Play. In Simple, where there is no switch, the next Play resumes it. The pause does not change the Pro switch.
- **Scroll: Centred or Pages** (D0k, 17 December 2026). One setting for every view, Simple and Pro, kept in Settings and switched by an on-screen two-way button (Pro: beside Follow; Simple: in the play bar). Centred, the default: the playing position stays in the middle and the music scrolls smoothly past it; near the start and end of the song the playhead moves off centre rather than showing empty space. Pages: the view stays still and turns a page when the playing position reaches the edge, the position a quarter of the way in.
- **Back to the music** (D0k, 17 December 2026). When a hand move pauses following, a "Back to the music" button appears at the edge of the view, on the side where the music is playing, with an arrow that way. One tap scrolls back and resumes following. Follow is part of Scroll (D0k, 18 December 2026): no separate Follow switch; the Scroll selector in the play bar offers Centred (default), Pages and Off (the view stays where the user puts it).
- **Editing does not pause it** (D0k, 11 December 2026). Editing, or moving the cursor, while the song plays does not pause following, and the view does not jump away from the playing line.

## 2. Each item's main action and menu

Menus are built from the same commands as the Edit menu and the top menus, in this order: the item's own actions, then Play, then Cut / Copy / Paste / Duplicate / Delete, then "What is this?" (its help). Simple shows Simple's words.

| View | Item | Double click | Menu, its own actions |
|---|---|---|---|
| Simple roll | Note | Removes it | Sound…, Loudness, Length (shorter, longer), Add movement…, Use this sound for new notes, Play from here |
| Simple roll | Empty step | Adds a note (as a click) | Paste here, Play from here, Choose all, Snap |
| Simple roll | Ruler | Sets the loop to this bar | Loop starts here, Loop ends here, Play from here, Add a marker… |
| Drum grid | Box | Ticks or unticks | Loudness (soft, normal, accent), Roll (two, three, four quick hits), Clear this row, Copy this bar's beat, Paste beat |
| Chord row | Chord | Opens the chord picker | Change chord…, Kind (major, minor, seventh, major seventh, minor seventh), Longer, Shorter, Remove, Fill for me from here |
| Song blocks | Block | Opens it in Write | Rename…, Plays (once, twice, more…), Copy as a new block (its own notes), Play this, Loop starts here, Loop ends here, Colour |
| Song blocks | Part bar | Opens that part in Write | Sound…, Mute, Solo, Clear this part in this block |
| Sounds lists (library, My sounds, the song's sounds) | Sound | Uses it for the part chosen | Hear an example, Play it yourself, Keep in My sounds, Favourite, Rename…, Change category…, Export…, Remove |
| Tracker, Classic | Cell | Starts typing in it | Insert row, Delete row, Interpolate, Transpose (semitone, octave), Set sound…, Clear, Magic paste, Play from this row |
| Tracker, Classic | Row number | Play from this row | Loop starts here, Loop ends here, Add a marker… |
| Tracker, Classic | Channel header | Solo | Mute, Solo, Swap with…, Add a column, Clear channel in this pattern |
| Pro piano roll, Timeline roll | Note, empty step, ruler | As the Simple roll | As the Simple roll, plus Effect…, Sound and ornament… |
| Notation, Tab | Note or rest | Edits its pitch or fret | Length, Dot, Tie, Up or down an octave, String (tab), Chord name… |
| Order list | Position | Shows that pattern | Insert pattern…, Duplicate, Make a separate copy, Remove from the order, Play this, Loop starts here, Loop ends here |
| Timeline tracks | Clip | Opens it in the roll below | As Song block |
| Timeline tracks | Track header | Solo | Mute, Solo, Sound…, Rename… |
| Arrange | Box | Opens its notes | As now (its menu exists) |
| Project panel | Instrument, arpeggio, move | Opens its editor | Rename…, Duplicate, Move up, Move down, Keep in My sounds, Export…, Where is it used?, Remove (asks first when used, saying how many notes use it; the last instrument cannot be removed). Dragging moves it in the list; every note keeps sounding the same (8 December 2026) |
| Mixer | Strip | Solo | Mute, Solo, Back to normal, Show this channel |
| Sound editors | Step | Types its value | Back to normal, Copy lane, Paste lane, Loop starts here, Hold here, Draw a straight line to here |

## 3. Touch

Tap = click; double tap = double click; long press = right click (the item's menu, or help where it has none); long press then drag = box choice; two fingers = move the view; pinch = zoom. A "Choose" switch stands in for Ctrl and Shift. Every menu row and handle is at least 44 px (UIX-002).

## 4. Words

New commands have their words in help text BM: Duplicate, Interpolate, Fit, Zoom to the choice, Play this, Play the choice, Use this sound for new notes, Back to normal, Add a marker, the Snap choices, the Rubber tool, the pointer hints, and the menu rows of section 2 that have no id yet.

## 5. Exceptions

- **The tracker's arrows move the cursor,** not the choice (1.4): that is what tracker users expect, and the note keys change pitch.
- **Escape stops the song** when nothing is being dragged and nothing is chosen; a drag or a choice takes it first (1.1, 1.2).
- **Simple's roll and drum grid draw on a plain click** (1.1).
- **Ctrl+D** cannot be used (the browser keeps it).

## 6. The cut for release 1 (approved by D0k, 6 December 2026)


| In release 1 | Why |
|---|---|
| 1.1 choosing, 1.2 moving and copying, 1.3 clipboard, 1.4 keys | The first things anyone tries; half-built everywhere now |
| 1.5 and section 2: every item's menu and double click | D0k's finding: no right-click menus |
| 1.6 except scrub | Click to set the place, play from here, play this, play the choice |
| 1.7 zoom and moving the view | Missing in every view |
| 1.8 numbers and sliders | Small, and felt in every panel |
| 1.9 hearing, 1.10 picking up, 1.12 snap | Small; make entry feel alive |
| 1.11 rub out by double click and the Rubber tool | Small |
| 1.13 keys sheet and pointer hint; 1.14 | Teach the rest by themselves |
| 1.15 following the song in every view; Simple always follows | D0k, 11 December 2026: release 1 |
| The tracker's insert and delete row, and interpolate | Tracker users expect them on day one |

| After release 1 | Why |
|---|---|
| Scrub (1.6) | Needs the engine to play at a moving place; the largest single item |
| Markers and the overview strip (1.13) | New things on screen that need boards |
| Freehand slopes under the rolls (1.11) | Needs a loudness lane the rolls do not have yet |

## 7. Tests

One browser spec per rule, run against every view it applies to (a table of rule by view, so a new view cannot skip one), desktop and touch; the audit's 270 lines become its expectations.
