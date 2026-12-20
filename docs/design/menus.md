# Pro menu bar: what is in each menu

Status: **approved by D0k, 29 November 2026** (proposal of 27 November 2026, approved as written). Section "Always reachable" below was approved by D0k on 1 December 2026 from the mock-up shown in chat. Keys follow `pro-grid.md` section 3; a key is shown at the right of its row in muted text, never in the label (help text R.2). Every item already built keeps its id; new items get ids here and their words in help text section AP. An item whose feature is not built yet is **not shown** until it is (no greyed-out promises).

Rules: no item exists only in a menu (each also has a button, a key or a place in a panel, so touch and Simple users can reach it); no menu holds more than 14 items; separators group items as listed. **Most likely first** (D0k, 20 December 2026): in every menu, top and right-click, in every view, the groups and the rows within each group go in order of how likely they are to be used, the most likely at the top; well-known sets keep their familiar order inside (Undo, Redo; Cut, Copy, Paste); the same object has the same rows in the same order in every view; a row that cannot apply is left out, never greyed (UIX-037). The full menu rework (boards desktop-208 to 211) will replace the tables below.

## File

| Item | Id | Key |
|---|---|---|
| Start page | `file.start` | |
| — | | |
| New song | `file.new` | |
| Open… | `file.open` | Ctrl+O |
| Open recent | `file.recent` | |
| — | | |
| Save | `file.save` | Ctrl+S |
| Save as… | `file.save-as` | Ctrl+Shift+S |
| Earlier copies… | `file.earlier` | |
| Keep a backup file… | `file.backup` | |
| — | | |
| Print score… | `file.print` | Ctrl+P |
| — | | |
| Settings… | `file.settings` | Ctrl+, |

## Edit

| Item | Id | Key |
|---|---|---|
| Undo | `edit.undo` | Ctrl+Z |
| Redo | `edit.redo` | Ctrl+Y |
| Undo history… | `edit.history` | (M4.6) |
| — | | |
| Cut | `edit.cut` | Ctrl+X |
| Copy | `edit.copy` | Ctrl+C |
| Paste | `edit.paste` | Ctrl+V |
| Paste and merge | `edit.paste-merge` | Ctrl+Alt+V |
| Duplicate | `edit.duplicate` | Ctrl+Shift+D |
| — | | |
| Choose all | `edit.select-all` | Ctrl+A |
| Clear | `edit.clear` | Delete |
| — | | |
| Move up a note | `edit.transpose.up` | Alt+Up |
| Move down a note | `edit.transpose.down` | Alt+Down |
| Tidy timing… | `edit.tidy` | |
| Find anything… | `find.open` | Ctrl+K (M4.6) |

## View

| Item | Id | Key |
|---|---|---|
| Simple view | `view.simple` | |
| Pro view | `view.pro` | |
| — | | |
| Tracker, Piano roll, Notation, Tab or Split | `view.display` | Alt+1 to 5 |
| Project panel | `view.project` | Ctrl+B |
| Mixer | `view.mixer` | Ctrl+J |
| Layout: Timeline / Classic / Standard (Pro; UIX-026) | `view.layout` | |
| Order: Chip order / As heard (Pro; UIX-025) | `view.order` | |
| — | | |
| Fit | `view.fit` | Ctrl+0 |
| Zoom to the choice (the view in use; greyed with nothing chosen; 8 December 2026) | `view.zoom-choice` | |
| — | | |
| Show note names as | `view.note-names` | (C-4 / C4) |
| Numbers in | `view.radix` | (hex / decimal) |
| Theme | `view.theme` | (M4.6) |

## Song

| Item | Id | Key |
|---|---|---|
| Play | `play.play` | Space |
| Play from the cursor | `play.from-here` | Shift+Space |
| Repeat | `play.loop` | |
| Stop | `play.stop` | Escape |
| — | | |
| Tempo… | `song.tempo` | |
| Key and time… | `song.key` | |
| Made for… | `song.machine` | |
| — | | |
| Songs in this project… | `song.list` | (M4.25, when its board is approved) |
| Check my song | `check.run` | (M6.3) |

## Pattern

| Item | Id | Key |
|---|---|---|
| New pattern | `pattern.new` | |
| Copy pattern | `pattern.copy` | |
| Rename… | `pattern.rename` | |
| — | | |
| Insert a row | `pattern.insert-row` | Insert |
| Delete a row | `pattern.delete-row` | Backspace |
| Pattern length… | `pattern.length` | |
| Double the pattern | `pattern.double` | |
| Halve the pattern | `pattern.halve` | |
| — | | |
| Next pattern | `pattern.next` | |
| Previous pattern | `pattern.prev` | |

## Instrument

| Item | Id | Key |
|---|---|---|
| Choose a sound… | `instrument.choose` | |
| Make a sound… | `sounds.make` | |
| — | | |
| Instrument Studio | `instrument.studio` | (M4.2) |
| Ornaments | `instrument.ornaments` | (M4.2) |
| — | | |
| Octave up | `octave.up` | Shift+Page Up |
| Octave down | `octave.down` | Shift+Page Down |

## Tools

| Item | Id | Key |
|---|---|---|
| Room map | `tools.room-map` | |
| Tap tempo… | `tempo.tap` | |
| Metronome | `simple.metronome` | |
| Record | `simple.record` | |
| — | | |
| Conversion Lab… | `tools.lab` | (M3) |
| Sound effects… | `tools.sfx` | (M4.25, when its board is approved) |

## Help

| Item | Id | Key |
|---|---|---|
| Help for this… | `help.this` | F1 (M4.11) |
| Your first tune | `help.lesson` | |
| Lessons | `help.lessons` | |
| How do you like to work? | `help.ways` | |
| Tips again | `help.tips` | |
| Keys | `help.keys` | |
| Glossary | `help.glossary` | |
| — | | |
| About {app} | `help.about` | (M4.4) |

## Wording (help text AP)

New labels only; hover help comes from the item's own help row where one exists.

| Id | Label |
|---|---|
| `edit.history` | Undo history… |
| `edit.paste-merge` | Paste and merge |
| `edit.select-all` | Choose all |
| `edit.clear` | Clear |
| `view.simple` / `view.pro` | Simple view / Pro view |
| `view.display` | Tracker, Piano roll or Split |
| `view.project` / `view.mixer` | Project panel / Mixer |
| `view.note-names` | Show note names as |
| `view.radix` | Numbers in |
| `view.theme` | Theme |
| `play.stop` | Stop |
| `song.tempo` / `song.key` / `song.machine` | Tempo… / Key and time… / Made for… |
| `song.list` | Songs in this project… |
| `pattern.new` / `.copy` / `.rename` | New pattern / Copy pattern / Rename… |
| `pattern.insert-row` / `.delete-row` | Insert a row / Delete a row |
| `pattern.length` / `.double` / `.halve` | Pattern length… / Double the pattern / Halve the pattern |
| `pattern.next` / `.prev` | Next pattern / Previous pattern |
| `instrument.choose` | Choose a sound… |
| `instrument.studio` / `.ornaments` | Instrument Studio / Ornaments |
| `octave.up` / `octave.down` | Octave up / Octave down |
| `tools.room-map` / `tools.lab` / `tools.sfx` | Room map / Conversion Lab… / Sound effects… |
| `help.this` / `.lesson` / `.tips` / `.keys` / `.glossary` / `.about` | Help for this… / Your first tune / Tips again / Keys / Glossary / About {app} |

## Always reachable (approved by D0k, 1 December 2026)

D0k, 1 December 2026: "ensure the menu system is always visible and accessible no matter which mode or browser we use, even if this uses a collapsible menu style to leverage screen estate; keep the styling in line with previous work."

1. **Everywhere.** Simple and Pro view, every display mode (Tracker, Piano roll, Notation, Tab, Split), every stage, desktop, tablet and phone, upright and sideways, and every browser we test (Chromium, Firefox, Edge): the menus are always one click or tap away. No mode, panel or dialog hides them, apart from a modal dialog while it is open.
2. **Two forms, chosen by room, not by device.** When the bar's labels fit in the top bar beside its other controls, the full menu bar shows (Pro on desktop, as approved). When they do not fit, or in Simple view, the bar collapses into one **Menu** button at the far left of the top bar (icon of three lines and the word "Menu"; the word is dropped only below 400 px wide). The switch is measured from the space, so a narrow desktop window gets the button too.
3. **The Menu button opens the same menus.** On desktop and tablet: a panel under the button listing the menu names (File, Edit, View, Song, Pattern or Blocks, Instrument or Sounds, Tools, Help); pointing at or choosing one opens its items beside it, exactly as the bar's menus look. On phones: a sheet from the left, full height, with the menu names as sections that open in place; rows 44 px high.
4. **Simple view's menus.** The same menus and items, in Simple's words where the string table has a Simple form (Pattern is "Blocks", Instrument is "Sounds", hex never shown). Items that are Pro-only sit under a **Show more** row at the foot of their menu, as elsewhere in Simple (nothing removed). Choosing a Pro-only item in Simple opens it in Simple's words, or says it is in Pro view and offers to switch.
5. **Keys.** F10 or Alt (released on its own) focuses the first menu or the Menu button; Alt+the underlined letter opens a menu where the browser allows it (Firefox and Chrome keep some Alt letters: then F10 and the arrows always work). Arrows move, Enter chooses, Escape closes and returns focus.
6. **Styling.** Exactly the approved bar's: the same surface, text sizes, row height, separators, muted key text at the right of a row, the chosen row in `--select-*`, focus ring as the rest of the app; the Menu button is a standard top-bar button with the same height as Find anything and Help. Light, Dark and Retro themes alike.
7. **Tests.** In every browser project and at 1440 x 900, 1024 x 768 (both ways), 390 x 844 (both ways): the menus or the Menu button are visible and every menu opens, in Simple and Pro and in each display mode; the keys of point 5 work; nothing in the top bar overlaps.

On a sideways phone in Simple (D0k, 8 December 2026) the Menu button keeps its place at the far left of the top bar, before the logo; the display modes, zoom and How it fits are rows of the More button.

Boards to capture from the build (approved through the mock-up): `desktop-37-menu-simple` (Simple, Menu open, File shown), `desktop-38-menu-narrow` (Pro in a 1024 px window, Menu open), `phone-xx-menu` (upright sheet with File open).

## The first page from the menu (D0k, 7 December 2026)

The first page is always reachable from the menu, in Simple and Pro, every layout and size: File > Start page opens Simple's Start (starters, demo and examples, lessons; Pro switches to Simple to show it, as Start is Simple's), and Help > How do you like to work? opens the first-start choice again. Help > Lessons opens the lessons list. None of them changes the open song.
