# Layout: fitting every screen

Status: design note for UIX-039 (fits every screen) and UIX-040 (app settings live in the tool), D0k, 18 December 2026. Pro is drawn and built first; Simple follows the same rules with its own items (UIX-036). Boards come before any build. Figures carry their source: [M] measured, [P] published, [C] computed, [A] assumed.

## 1. What decides the layout

1. **The space the window has, never the screen resolution.** The layout is worked out from the window's inner size in CSS pixels. That size already includes the system's display scaling and the browser's zoom. A 1920 x 1080 laptop at 150% gives 1280 x 720 [C]; at 125% it gives 1536 x 864 [C]. The same 1280 x 720 comes from a half-screen window on a large monitor. All of these get the same layout, which is what the user needs.
2. **It adapts at once.** Resizing the window, changing the browser zoom, dragging the window to another monitor or turning a tablet all re-lay the screen within one frame. The song, the place, the selection, any open sheet and playback are untouched (UIX-024).
3. **Each area also adapts to its own box.** A toolbar, panel or editor decides how to show itself from the width and height it is given, not from the window. That way a narrow inspector or a split display lays out correctly on any screen.
4. **The screen types stay** (UIX-001, UIX-021): desktop (mouse, 1280 wide and up), tablet (768 to 1279, or touch), phone (a touch screen under 500 high on its side). The screen type sets how things are used: drawers or docked panels, keyboard or touch note entry, target sizes. The rules below set how big things are within each type.
5. **Text size setting** (D0k, 18 December 2026; board desktop-195): Settings > Look > Text size: Automatic (default), Smaller 90%, Normal 100%, Larger 115%, Largest 130% [A]. It scales all text in the app, and the buttons, rows and fields that hold it grow with it; the layout then rearranges by the rules below (rows fold into More, panels give way). It never changes the screen type: a desktop stays a desktop. Choosing a size changes the whole app at once, the Settings window and the screen behind it alike, with no Apply button (D0k, 18 December 2026). Browser zoom (Ctrl + and Ctrl -) still works on top. Kept in the app settings on the device (UIX-040). Hover help text sizes (11, 12, 14, 16 px, board desktop-204) are sizes at Normal and grow with Text size, so 12 at Larger shows as about 14 [C].
6. **Large screens grow gently on their own** (Text size Automatic only; a chosen size is kept as chosen). When the window is 2200 CSS px wide and 1200 high or more [A], the whole interface scales up step by step, reaching 115% at 2560 x 1440 [A], so text and controls stay comfortable to read instead of staying small with empty space around them. Browser zoom still applies on top.

## 2. Who gets the space first

The work area is the roll, the tracker, the Timeline, notation, tab and the drum boxes. It always gets its minimum first. Everything else gives way in the order below.

| Area | Minimum it is always given |
|---|---|
| Pro tracker | 12 rows visible on a desktop (240 px at 20 px a row) [A]; 8 rows on a tablet with the touch keyboard open (28 px touch rows) [A]; every channel of the chip visible without sideways scrolling |
| Pro and Timeline rolls | 10 note rows [A] |
| Simple roll | 10 note rows (240 px at 24 px a row) [A] |
| Simple drum boxes | 3 lanes; more scroll inside the grid [A] |
| Work area width | 640 px [A] |

When the screen is too small for the minimum, areas give way in this order:

1. The bottom dock (mixer, keyboard, registers) folds to its bar. This generalises today's rule that folds the mixer below 800 high.
2. The left project panel folds to its rail.
3. The right inspector becomes a drawer over the work area, opened by its button.
4. Lines of explanation (Backing line, room key) fold into their row's More menu.
5. Toolbar items fold into More (section 3).

A panel the user has opened on purpose stays open. The work area then scrolls instead, and the panel's edge can be dragged smaller.

On a big screen it works the other way round. Spare height goes to the work area: more rows and more note rows. Spare width goes first to the gentle scaling of section 1.6, then to opening the left panel (300 px [A]) and the bottom dock, then to a wider inspector (400 px [A]), then to the tracker's channel columns. Room left inside a channel column is where its extra columns (UIX-025) appear when added.

## 3. Rows of controls never get cut off

1. Every toolbar and header row has a written priority order. When the row is too narrow, items leave from the lowest priority end into a More button ("...") at the end of the row. The More menu lists them in their usual groups, with the same names, shortcuts and hover help. Nothing is ever cut off past the edge or left unreachable.
2. Before items leave, a row first compacts: segmented choices drop to their short labels, and text labels beside icons drop to icons with hover help, never below the 28 px mouse target or 44 px touch target (UIX-002).
3. A label never sits on top of another. On rulers and time bars, a label that would collide with another is left out, and the end-of-block marker wins over the time label.
4. **Exact alignment, no tolerance** (D0k, 18 December 2026): every control in a row (buttons, readouts, selectors, fields, boxes) shares one centre line, exactly, in every bar of the app and every view, size and Text size; controls of the same kind have the same size. A labelled group (Keys, Play at) is a box the same height as the readouts beside it, with its label inside on the left, never a label stacked above that pushes its controls off the line.
5. A first-run tip is placed beside its target, never over the work area's middle. On a phone it sits in the bottom bar's space.

Priority orders (first stays longest):

- **Pro editor toolbar:** pattern name; display (Tracker, Piano roll, Notation, Tab, Split); on a tablet, the Inspector button that opens its drawer; New; Notes, Volumes, Effects; zoom (- + Fit); Snap; Layout (Timeline, Classic, Standard); Order (Chip order, As heard); Spread text; Zoom to the choice.
- **Simple Write toolbar:** block name and time; part chips (Tune, Chords, Bass, Drums and the rest); New block; draw, select and erase tools; zoom; Snap; Zoom to the choice. The part chips compact first: the word "editing" drops (the tick and outline still mark the part being edited) and the channel tag drops to the letter alone (A instead of A · Left), then to a coloured dot with the part name. They never fold into More, because choosing the part is the heart of Simple.
- **Simple drum header:** Drums with its channel; Beats; Change kit; Hide drums; Show more; key items (Room by a trick, No room); the help line.
- **Transport and title bars (the play bar):** play controls, Keys (UIX-042) and Play at (UIX-044) stay; then position and tempo. Play at shows all four choices (half, 1x, 2x, 4x) where the window is 1600 CSS px wide or more [A], and one button showing the current choice ("1x") below that, which opens the four. As space runs short, in this order: the level meter hides, Octave and Step share one box, the chip box shows its short name, the channels meter hides (both meters stay in the mixer), the word "Keys" inside its box hides, and the Speed readout drops its rate in Hz (still in its hover help). The song title shortens with an ellipsis and shows in full on hover. Play at sits right of Metronome in Simple; in Pro it sits in the menu row beside the search, as board desktop-215b shows (24 December 2026: with Record in the Keys box, the play bar has no room for it at 768 px tall). Last of all, the bar's gaps and padding close up (the `close` level, 22 December 2026), before any second line.

## 4. Panels you can resize

| Panel | Where | Range | Automatic size |
|---|---|---|---|
| Project panel (Pro) | left | 180 to 400 px [A], or the 48 px rail | 236 px (tokens) |
| Inspector | right | 240 to 480 px [A] | 286 px Pro, 300 px Simple (tokens); 400 px on large screens (section 1.6) [A] |
| Bottom dock (mixer, keyboard, registers) | bottom | its bar, or 120 px up to 45% of the window height [A] | as today |
| Simple roll and drum boxes | between them | each keeps its minimum (section 2) | the drum boxes at their natural height, the roll the rest (as before; 22 December 2026) |
| Split display (the two panes one above the other) | between them | each at least 120 px [A] | half and half |
| Tablet drawers | the drawer's open edge | the drawer's first width (264 px for the project drawer [M]) up to 60% of the width [A] | as today |

Phone sheets keep their fixed stops (half and full) and are not dragged to a size.

How resizing works:

1. Each resizable edge shows a thin line. With a mouse the edge can be grabbed 12 px wide [A]; with touch, 44 px (UIX-002). The pointer changes on hover, and hover help says "Drag to resize. Double-click for the automatic size."
2. Dragging moves the edge live. The work area re-lays as it moves, and playback continues.
3. From the keyboard, the edge can take focus. Left and Right (or Up and Down) move it 16 px [A], Home and End go to the smallest and largest size, and Enter folds or unfolds the panel. Screen readers hear it as a separator with its current size.
4. A double-click or double-tap on the edge returns the automatic size.
5. A panel dragged below its smallest size snaps to folded (rail or bar), as folding does today (UIX-010).
6. When the window gets smaller than a remembered size allows, the panel is shown smaller to keep the work area's minimum. The remembered size is not overwritten, so it comes back when the window grows again.

## 5. Where sizes are remembered (D0k, 18 December 2026)

1. Panel sizes and folds are kept in the app's own settings on the device, per screen type (desktop, tablet, phone), beside today's folded panels (UIX-010). A laptop and a big monitor that are both "desktop" share one set.
2. They are never written into a song, a .FrenzAY project or any export. Opening a file never changes the layout (UIX-040).
3. "Start completely fresh" clears them with everything else. Settings also gets "Reset panel sizes" for the current screen type.

## 6. Phones and tablets

1. On a tablet the touch keyboard dock and the mixer are never both open when that would leave the tracker or roll under its minimum. Opening one folds the other, and the folded one shows on its bar.
2. The keyboard dock's height is resizable like the bottom dock; its automatic height on a 768 high tablet is 136 px [A]. Its side buttons (Rest, Delete, Choose, Hide) sit two by two so all four show at that height.
3. Tracker channel headers on a tablet keep the letter, side and the mute and solo buttons on one line, with the room bar under them.
4. The Simple Write bar on a tablet (22 December 2026): the part chips never scroll sideways. When the bar is short of room, its controls move into the tablet's own menu in this order: the zoom controls first (pinch zooms on a tablet), then Choose, then Loop; the chips shrink as on a desktop.
4. Everything in sections 1 to 5 applies on a phone held sideways too: rows compact, then fold into More.

## 7. Simple and Pro

Both follow the same rules. A size never takes anything out of Simple or Pro: whatever folds into a More menu or a drawer is still there and reachable (UIX-036). Only what can play is shown (UIX-037) is unaffected; size changes how things are shown, never which places are offered.

## 8. How it is checked

1. A browser check opens every main screen (Simple Write, Sounds, Song, Share; Pro Write in Timeline, Classic and Standard, each display; the Sound, Chords, Arrange, Convert, Polish and Export stages) at these sizes:
   - desktop: 1280 x 720, 1366 x 768, 1440 x 900, 1536 x 864, 1920 x 1080, 2560 x 1440;
   - 1920 x 1080 at browser zoom 125%, 150% and 200%;
   - phone on its side: 844 x 390, 932 x 430;
   - tablet: 1024 x 768, 1180 x 820, 1366 x 1024.
2. At each size it fails if any two controls in one row have centres that differ at all (measured in the page, not by eye: section 3.4); if any button, field or menu is outside the window and not inside a scrolling area or a More menu; if two text labels overlap; if the work area is under its minimum; or if any page shows a console error, warning or Issues entry (QAL-001).
3. It also checks that a dragged panel size survives a reload, that it is kept per screen type, and that no panel size or fold appears in a saved .FrenzAY file.
4. Review screenshots at each size are saved for comparison with the boards.

## 9. Boards to draw (Pro first)

1. Pro Standard at 1366 x 768: toolbar with More menu open, resize edges on the panels.
2. Simple Write at 1366 x 768: compacted part chips, the edge between the roll and the drum boxes.
3. Pro Standard at 2560 x 1440: the gentle 115% scale, project panel, wider inspector and mixer open, toolbar folding into More.
4. Tablet Pro at 1024 x 768: keyboard dock open and the mixer folded, 8 tracker rows (4 today [M]).

## 10. The Keys selector (UIX-042, board desktop-194)

1. One labelled selector, "Keys", sits in the play bar right after Play, in Simple and Pro and on every screen size. Its three choices: Try out (keys only sound), Write (keys write notes at the cursor and move it on by Step), Record (play along live after a one-bar count-in). Write is shown amber and Record with a red dot (UIX-012).
2. It replaces Pro's red Edit mode button and Simple's Record button. The status bar names the choice in words.
3. In the play bar's priority order it stays with Play and Stop. On a 1366 wide laptop, Octave and Step share one box and the chip box shows its short name to make room. On a phone the selector shows only the current choice as one button, and a tap opens all three.
4. It covers the computer keys, the touch keyboard and a MIDI keyboard. The choice is app state, never written into a song or project file (UIX-040).
