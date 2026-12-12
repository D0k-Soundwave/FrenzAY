# ADR-0032: One shared interaction layer for every view

- Status: accepted (6 December 2026)
- Requirements: UIX-002, EDT-009, EDT-023
- Design: `docs/design/interaction.md` (approved by D0k, 6 December 2026), help text BM

## Context

The interaction standard sets one rule for each gesture (choosing, moving and copying, the clipboard, keys on the choice) so that what is learned in one view works in every other. Before it, each view had its own pointer and key code: the Simple roll, the tracker and the Song stage each chose, dragged and deleted in their own way, and a note copied in one view could not be pasted in another.

## Decision

1. **`src/ui/interact.js` (`App.ui.interact`), loaded at start-up**, holds what every view shares:
   - the pure rules: what a press does to the choice (`how`, `pick`, `boxPick`), what a key asks for (`keyRule`), `interpolate`;
   - the clipboard every view shares (`put`, `latest`), with the conversions between notes and tracker cells (`notesOfBlock`, `blockOfNotes`, `notesOf`);
   - the common part of a drag (`beginDrag`): Ctrl copies, Alt moves freely, Esc cancels before anything else hears it, and the page's pointer says move, copy, resize or not allowed (`data-ia-pointer` on the page, `base.css`);
   - the keys: one listener on the page sends Ctrl+X, C, V, Ctrl+Shift+D, Delete, Ctrl+A, Esc and the arrows to the view holding the keyboard, or the view last pressed in;
   - the touch Choose switch (`chooseSwitch`, store setting `chooseAdds`).
2. **A view registers** (`register(name, adapter)`) with its root element and what it can do: `probe`, `selectAll`, `clear`, `copy`, `paste`, `remove`, `duplicate`, `nudge`, `pitch`, `length`. A rule a view leaves out is left to the page (the tracker keeps its own clipboard, Ctrl+A, Delete and Esc keys, and registers only its probe and Duplicate). The view still draws itself and makes one undo step per change.
3. **The rule-by-view table** (`tests/e2e/interaction-rules-responsive.spec.js`) lists every view of the standard against rules 1.1 to 1.4: each cell runs the shared tests on the view's probe, or says not yet and why. `tests/unit/ui/interact.test.js` fails if a view registers without a row, so a new view cannot skip a rule.
4. **Blocks share their rules through the song model** (`clipOfBlocks`, `pasteBlocks`, `removeBlocks`, `nudgeBlocks`, `copyBlockTo` in `src/ui/song-model.js`), so the Song stage and the Timeline do the same thing with the same code.

## Consequences

- Moving a view onto the standard is an adapter and its row in the table, not new key and drag code.
- Keys that changed for the standard (tracker): Shift+Insert and Shift+Backspace add and take out a row in every channel (Ctrl+Backspace still does), Ctrl+I interpolates, Ctrl+Up/Down moves the chosen cells a semitone (the edit step with none chosen), and Esc lets go of a choice before it stops the music. Shift+Insert is no longer Paste.
- The Simple roll's Shift+click chooses a range (Ctrl+click adds), as everywhere.
