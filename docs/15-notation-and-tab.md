# 15 Notation, tab and display modes

The Write stage can show the same song in five display modes. Every mode edits the same song model (`src/core/song.js`); nothing is converted or copied when you switch. Mockups: `docs/design/mockups/desktop-15-notation.png`, `-16-tab.png`, `-17-split.png`, `tablet-05-tab-fretboard.png`. Editable boards: `docs/design/canvas/`.

Decision record: `docs/decisions/ADR-0010-notation-and-tab.md`.

## 1. Display modes

| Mode | Shows | Best for | Edit with |
|---|---|---|---|
| Tracker | Rows × channels; note, instrument, volume, effect columns | Chip musicians, exact control | Computer keyboard (tracker layout) |
| Piano roll | Notes as bars on a pitch grid, drums as hits | Newcomers, drawing melodies | Mouse, touch, pen |
| Notation | Standard staff notation: one staff per channel (treble, bass or percussion clef) | Musicians who read music, printing | Keyboard (A–G, 1–5 for length), mouse, touch with a duration pad |
| Tab | Guitar or bass tablature, optionally with notation above | Guitarists and bassists | Type fret numbers on a string; tablet fretboard |
| Split | Two panes, each showing any of the above, linked | Learning, checking, converting | Either pane |

Switching: the display-mode control in the Write toolbar (desktop), the same control in the tablet toolbar, and round chips on phones. Shortcuts: Alt+1 Tracker, Alt+2 Piano roll, Alt+3 Notation, Alt+4 Split, Alt+5 Tab (when Tab exists); Ctrl+\ swaps the split panes. (Changed 29 November 2026 from Ctrl+1 to 5, which Chrome and Edge keep for their tabs; the keys proof shows Alt+1 to 4 reach the page in every browser project.) The last mode is remembered per song and per layout class. Simple view defaults to Piano roll; Pro view defaults to Tracker.

Linked behaviour in every mode: the playhead, selection, follow mode, undo history and channel mute/solo are shared. Selecting a note in one pane selects it in the other (Split view "Link selection", on by default).

## 2. Timing model: rows to beats

Tracker songs are counted in rows; notation needs beats and bars. Each song stores:
- `rowsPerBeat` (default 4, so one row is a 16th note at 4/4)
- `timeSignature` (default 4/4; any n/2, n/4, n/8)
- `key` (fifths: −7 to +7, plus major/minor; detected on import and editable)

`tempo (bpm) = 60 × frameRate / (speed × rowsPerBeat)`; for example speed 6 at 50 Hz with 4 rows per beat is 125 bpm. Changing `rowsPerBeat` only changes how notes are displayed, never how they sound.

## 3. Rendering notation

`src/notation/` turns patterns into a score model; VexFlow draws it.

| Module | Job |
|---|---|
| `rhythm.js` | `splitAtBars(startRow, lengthRows, rowsPerBar)` splits notes at bar lines; `splitDuration(lengthRows, rowsPerBeat)` turns a length into note values (whole, half, quarter, eighth, 16th, 32nd, with single dots up to a dotted half; never a dotted whole), tied in order of size. |
| `pitch.js` | `spellPitch(midi, fifths)` returns `{ step, alter, octave, name }`; sharps in sharp keys and C/A minor, flats in flat keys. |
| `score.js` | Builds measures, voices, beams (by beat), rests, clefs per channel (treble for leads, bass for parts whose notes sound below middle C (C-4, MIDI 60) most of the time, counted by how long they sound; the Tune always treble; the MusicXML writer uses the same rule, percussion for drum instruments), and chord symbols from the harmony detector. |
| `ornaments.js` | Shows AY effects as notation: vibrato → `tr~~` line, slides → glissando line, arpeggio → chord symbol plus "arp", volume slides → hairpins, envelope buzz → text "buzz". Optional (setting "Show effects as ornaments"). |
| `frets.js` | Tab fret choice (section 4). |
| `render.js` | Draws the score model with VexFlow into SVG; colours noteheads by channel when the setting is on; handles hit-testing for editing. |

Virtual channel D appears as its own staff (hidden by default). Drum instruments map to percussion staff positions (kick F4, snare C5, hi-hat G5 with x noteheads) using a mapping the user can edit.

## 4. Tablature

- Instruments: guitar (6-string, standard EADGBE by default), bass (4-string EADG by default), plus presets: drop D, DADGAD, open G, 5-string bass, 7-string guitar; custom tunings; capo.
- `assignFrets(notes, tuning, { maxFret = 24, pinned })` picks a string and fret for each note: the first note goes at the lowest fret; later notes take the position closest to the previous fret (ties go to the lower fret). Pinned choices (the user picked a different string) are kept and the following notes continue from them. Strings are numbered from 1 = highest-pitched.
- Notes the instrument cannot reach return `null`; the tab shows them an octave up or down with a marker and the sound check lists them ("Better · out of guitar range"). The song itself is never changed.
- Editing: type a fret number (0–24) on the selected string; ↑/↓ change string; on tablets, tap the fretboard.
- AY effects in tab: slides → `/` and `\`, vibrato → `~`, bends are not offered (the AY cannot bend smoothly within a note beyond pitch envelopes; a pitch envelope shows as a bend arrow with its size).

## 5. Entering notes in notation

- Keyboard: A–G enter a pitch at the cursor (octave nearest the previous note), 1–5 choose whole to 16th, `.` dot, `+`/`-` sharp/flat, `0` rest, `T` tie, arrows move, Shift+arrows select, Ctrl+↑/↓ octave.
- Mouse: click on a line or space to add a note at the chosen length; drag up/down to change pitch.
- Touch: duration pad and one-octave note pad (phone); tap the staff to place the cursor.
- Entering in notation writes tracker rows: a quarter note at 4 rows per beat fills 4 rows with the note on the first and an empty or "note off" marker according to the setting "End notes with note-off".

## 6. Files

| Format | Import | Export | How |
|---|---|---|---|
| MusicXML (.musicxml, .mxl) | Yes | Yes | Own reader/writer in `src/formats/musicxml.js` (XML via DOMParser in the browser; a small XML parser in tests) |
| MIDI | Yes | Yes | Import: our own reader. Export: to be decided (@tonejs/midi is licence-checked) |
| PDF / print | — | Yes | Print stylesheet of the rendered SVG (browser print to PDF); section 6.1 |
| Guitar Pro (.gp3–.gp, .gpx) | Later | — | Via alphaTab's importer (MPL-2.0), only if ADR-0010 option is taken up |
| ABC notation | Later | Later | Own reader/writer if requested |

Import from notation formats goes through the Conversion Lab when there are more than 3 parts (same 4→3 methods as MOD import).

### 6.1 Print and PDF (NOT-011, 1 December 2026)

The browser's own print window does the printing and the saving as PDF; the app adds a print stylesheet and nothing else. Works from a folder as from a web page.

- **Where:** the Print / PDF button in the Notation and Tab toolbars (board desktop-15), and File, Print score... (Ctrl+P), which also opens from the Menu button in Simple view and on tablets and phones. Ctrl+P is taken by the app only while the app has focus, so the browser's own print of the whole page never runs.
- **What prints:** the score as Notation or Tab shows it (the staves chosen in Staves, tab staves in Tab). From Tracker, Piano roll or Split, the Notation view of the whole song with every staff that has notes. Always the Paper look: black on white, no channel colours, no selection, playhead or hover cards. The one exception: a guessed chord name (help text AZ) keeps its marking on paper, italic and grey (D0k, 3 December 2026: print and PDF mark guesses as the screen does). Nothing of the app's frame (menus, panels, transport) is printed.
- **Page:** the paper size and orientation the print window chooses (A4 portrait by default where the browser decides); margins 15 mm [A]. The score is drawn again at the printable width, so lines fill the page. A line of music (a system) is never split across two pages.
- **First page header:** the song's title, centred; under it "by {author}" when the song has an author. Untitled songs print "Untitled song". The tempo mark is drawn with the score as now.
- **Page numbers:** at the foot of each page where the browser supports page numbers in a print stylesheet; where it does not, none. No product name, date or address is printed.
- **Empty song:** the item and the button are switched off, with the reason in their hover card.
- **Long songs:** every page is drawn before the print window opens; while that takes longer than half a second [A], the status line says "Getting the score ready to print...".

## 7. Accessibility
- The score is an SVG with `role="img"` and a text alternative; the selected note is announced ("D5 quarter, bar 1 beat 4, Lead").
- Every notation and tab action is available from the keyboard; the note pad and fretboard meet the 44 px touch rule.
- Colour by channel is optional and always paired with staff labels.

## 8. Tests
- `tests/unit/notation/notation.test.js`: `splitDuration`, `splitAtBars`, `spellPitch`, `assignFrets` (written; expectations checked).
- To add with each roadmap task: `score.test.js` (beaming, rests, clef choice), `musicxml.test.js` (round trip of the golden fixtures), and e2e tests for switching modes keeping the selection and playhead.
