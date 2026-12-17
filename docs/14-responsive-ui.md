# 14 Responsive and touch UI

One codebase and one set of components, arranged three ways depending on the screen. This doc is the source of truth for screen sizes, touch behaviour and the layout rules. The visual design is in `docs/13-design-brief.md`. Reference mockups for every layout are in `docs/design/mockups/`; the editable boards are in `docs/design/canvas/`.

Decision record: `docs/decisions/ADR-0009-responsive-touch.md`.

## 1. Layout classes

The layout is chosen by `layoutFor({ width, height, pointer })` in `src/ui/layout.js` (tests: `tests/unit/ui/layout.test.js`). Use CSS container queries for component-level tweaks, but the *structure* (which panels are docked, drawers or sheets) always comes from `layoutFor`, so it can be tested.

| Class | Width (CSS px) | Navigation | Left panel (project) | Right panel (inspector) | Bottom | Note entry | Default view |
|---|---|---|---|---|---|---|---|
| `desktop` | 1280 and wider | Stage tabs under the transport | Docked (collapsible to a 48 px rail) | Docked (collapsible) | Mixer dock; collapsed by default when height < 800 | Computer keyboard | Simple (new users; choice remembered) |
| `tablet` | 768 – 1279 | Stage tabs, 52 px tall | Drawer from the left | Drawer from the right | Touch keyboard dock; mixer as a pull-up sheet | Touch keyboard | Simple |
| `phone` | under 768 | Bottom tab bar (Write, Sound, Song, Convert, More) | Full-screen sheet | Bottom sheet | Note pad; mixer as a bottom sheet | Note pad | Simple |

Rules:
- `pointer: coarse` (touch) always uses 44 px minimum targets, even on a desktop-width screen (touch laptops, large tablets in landscape).
- The user can override panel state (dock/collapse); the override is remembered per layout class.
- Rotating a tablet or phone keeps the song position, selection and open sheet.
- Respect safe areas (`env(safe-area-inset-*)`) on phones with notches and home indicators.

Reference sizes used in design and tests: desktop 1440×900 and 1366×768, tablet 1024×768 (landscape), phone 844×390 (landscape). Held upright, a phone or tablet (390×844, 768×1024) shows the turn screen only.

## 2. What each class shows

### Desktop
The full workspace: menu bar with command search, transport, project browser, stage tabs, editor, inspector, mixer dock and status bar. Every feature is available.

### Tablet
- Top bar: project drawer button, song name, undo/redo, transport (44 px buttons), position, Simple/Pro switch, ⋯ menu.
- Stage tabs as large touch tabs.
- Write (Simple): piano roll with a touch keyboard dock (octave buttons, Rest, Delete, Hide).
- Write (Pro): tracker grid with 28 px rows; long-press a cell for its menu; inspector as a right drawer. The loop is set at the cursor row with "Loop starts here" and "Loop ends here" (44 px) in the Pro bar's More, and by position in the order list; the row numbers are not loop targets on touch (D0k, 5 December 2026).
- Sound: lanes drawn with a finger or a pen; presets as large chips.
- Arrange: song lanes; the mixer opens as a pull-up sheet with large sliders and mute/solo.

### Phone
Phones are for sketching, tweaking sounds, listening, converting and exporting. Dense tracker editing stays practical but is not the focus.
- Start screen with **Tap to start sound** (required by mobile browsers before audio can play).
- Write: one channel at a time; swipe or tap A/B/C/D to switch. Rows 38 px tall, monospaced at 16 px. A note pad (one octave of piano keys, octave buttons, Rest, Delete, Step) replaces the computer keyboard.
- Sound: presets, waveform preview, one lane at a time (Volume / Pitch / Noise / Mix switch), envelope shapes as big buttons.
- Mixer: a bottom sheet with a row per channel: volume slider, mute, solo, T/N/E.
- Convert: version cards with large play buttons, an Original/A/B/C switch, a pinned "Use this version" button.
- Export: target and profile pickers, a file checklist, the ready check and a pinned Export button.
- "More" tab: Chords, Polish, Export, settings, About.

## 3. Touch rules

| Rule | Detail |
|---|---|
| Target size | Every tappable control is at least 44×44 px on touch layouts (`minTarget` from `layoutFor`). Sliders have a 44 px tall hit area and a 26 px thumb that never leaves the track. |
| Right-click | Long-press (500 ms) opens the same context menu. The menu must open fully inside the viewport. |
| Shortcuts | Everything a shortcut does is also in a visible button or the ⋯ menu. |
| Drag | Drag-and-drop works with touch (pointer events, not mouse events). Long-press then drag to move a pattern block or an instrument. |
| Drawing | Lane drawing supports finger and pen; pen pressure is ignored (values are stepped). Two fingers scroll, one finger draws. |
| Zoom | Pinch zooms the piano roll and lanes horizontally; the page itself never zooms. |
| Audio unlock | Audio starts only after a user gesture. The start screen's primary button starts the AudioContext. If audio is suspended later (tab in background), a "Tap to resume sound" banner appears. |
| Keyboard | A hardware keyboard on a tablet enables the full tracker shortcuts automatically. |

## 4. Performance and battery on phones
- Playback on phones uses the cheaper resampling path in the engine (same register output, simpler interpolation). Exports (WAV/MP3) always use full quality.
- Scopes and meters update at 30 fps on phones and stop when the sheet showing them is closed.
- Respect `prefers-reduced-motion`: no glow pulses or animated playheads beyond the position update.

## 5. Shell targets
| Shell | Status |
|---|---|
| Browser on desktop (Chrome, Edge, Firefox, Safari) | Release 1 |
| Browser on tablets (iPadOS Safari, Android Chrome), installable PWA | Release 1 |
| Browser on phones (iOS Safari, Android Chrome), installable PWA | Release 1 |
| Installed web app (PWA) on computers, tablets and phones | Same release as the browser version for that device |

## 6. Acceptance
For each layout class and reference size:
1. No horizontal page scroll; editors scroll inside their own area.
2. No clipped text (labels truncate with an ellipsis or wrap).
3. Touch layouts: every visible control is at least 44×44 px.
4. Context menus, drawers and sheets open fully inside the viewport.
5. The screen matches its mockup in `docs/design/mockups/` within normal rendering differences.

These are automated in `tests/e2e/responsive.spec.js` (run in desktop, tablet and phone Playwright projects).

## Sideways only (D0k, 6 December 2026; UIX-021)

Phones and tablets have one layout each, held on their side. Held upright the app shows one screen asking to turn the device sideways and draws nothing else.

| Device | Reference size | Layout |
|---|---|---|
| Phone | 844 x 390 | Stage tabs in a rail on the left; a whole bar of 16 steps visible; sheets rise from the bottom in two columns |
| Tablet | 1024 x 768 | Stage tabs across the top; transport and song details in one top bar |

Rules:

- **Choosing the layout:** width alone is not enough. A phone on its side is 844 wide, which the width rule in UIX-001 would call a tablet, but it is only 390 high. The layout function must also look at the height: a touch screen under about 500 high gets the phone landscape layout. The implementer sets the exact figures and updates `tests/unit/ui/layout.test.js`.
- **Turning the device** keeps the song, the playing position, the selection and any open sheet or dialog.
- **Boards:** `docs/design/mockups/README.md` lists which orientations are drawn for each screen. A screen without a board for one orientation follows the rules in this table.
