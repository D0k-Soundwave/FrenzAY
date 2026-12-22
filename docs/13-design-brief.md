# 13 Design brief

For the implementer and the mockup designer. This brief defines what the interface must achieve. Mockups come first and are approved before the UI is built.

## 1. Design goals
1. **Beginners first:** a newcomer makes a pleasing tune in 15 minutes without knowing what a register is. Simple view is the default everywhere and covers every stage; nothing is removed, and everything stays reachable in Pro (`docs/design/simple-mode.md`, BGN-001..018).
2. **Fast for experts:** full keyboard workflow, tracker conventions, dense information when wanted.
3. **Show the sound:** waveforms, scopes and lanes make the AY's behaviour visible.
4. **Honest about limits:** when hardware limits bite (3 channels, shared envelope/noise), the UI explains and offers a fix.
5. **Same experience everywhere, scaled to the device:** identical UI in every browser, from the folder and from a web address, with tablet and phone layouts of the same components (see `docs/14-responsive-ui.md`).

## 2. Users and key tasks
| User | Top tasks |
|---|---|
| Newcomer | Start from a template, pick presets, enter notes in the piano roll, export a .tap |
| Chip musician | Pattern editing at speed, custom instruments, PT3 export |
| Game developer | Game-safe export, SFX bank, asm/binary output |
| Converter | Import MOD/MIDI/YM, compare methods in the Conversion Lab |

## 3. Brand and visual direction
- **Personality:** warm retro-modern. A modern, clean tool with 8-bit character in details, not a pastiche.
- **Do not use** Sinclair, Amstrad or ZX Spectrum Next logos, the Sinclair rainbow-stripe trade dress, or any other brand's marks. Use our own name and an original logo.
- **Themes:** dark (default), light, high contrast and retro 8-bit colours, all meeting WCAG AA contrast (UIX-009).
- **Colour rules (UIX-012):** amber (`--accent`, #F5B942) means only *selected*, *primary action* or *playhead*. Playing state is green (#6FD08C). Warnings are #FF8A65. On/off toggles use a neutral grey "on" state, never amber. Severity always pairs colour with an icon shape and a word: Fix (warning triangle), Better (info circle), Idea (bulb).
- **Colour:** neutral greys for chrome; one accent colour per channel (A, B, C, then 3 more hues for Next chips 2-3), chosen to be distinguishable for common colour-vision deficiencies and always paired with a label or pattern. Semantic colours: success, warning (resource clash), error.
- **Typography:** a clear UI sans-serif for labels; a monospaced font for pattern data and numbers. Optional pixel-style font for headings only, toggleable.
- **Iconography:** simple line icons; envelope shapes and waveforms drawn as small live graphics.
- **Motion:** minimal; playback cursor, scope traces and meters animate; no decorative animation. Respect `prefers-reduced-motion`.

## 4. Layout and information architecture
Three layout classes share these parts; the desktop arrangement is below. Tablet and phone arrangements, breakpoints and touch rules are in `docs/14-responsive-ui.md`. Every panel is collapsible (UIX-010).

```
+--------------------------------------------------------------------------------+
| Top bar: logo | Song title | Target (128K / Pentagon; Next in v2) | Chip AY/YM | Help |
+--------------------------------------------------------------------------------+
| Transport: Play Stop Loop | Position | Speed | Rate | Master volume | Export    |
+----------------+---------------------------------------------+-----------------+
| Left panel     | Main area (tabs)                            | Right panel     |
| - Song/positions| [Patterns] [Piano roll] [Instruments]      | Inspector:      |
| - Parts list   | [Arpeggios] [Conversion Lab] [Quality]      | selected note/  |
| - Instruments  |                                             | instrument      |
|   (presets)    |                                             | details, help   |
+----------------+---------------------------------------------+-----------------+
| Bottom: per-channel scopes A B C (x3 on Next) | resource meter | spectrum       |
+--------------------------------------------------------------------------------+
```

## 5. Screens (mockups required)

### 5.1 Welcome / new song
Templates (Empty, Chiptune pop, Game loop, Bass + drums starter), recent files, "Import a file" (PT3, MIDI, MOD, YM), target machine picker. One click to start.

### 5.2 Pattern editor
- Classic tracker grid: rows x channels; columns note, instrument, ornament, volume, envelope, effect. Hex/decimal toggle; friendly names on hover.
- Row highlights every 4/16 rows; playback cursor; follow mode.
- Clash markers in the row gutter when channels fight over noise/envelope, with a fix popover.
- Keyboard: tracker layout (Z-M / Q-P rows for notes), octave +/-, edit step, copy/paste blocks, transpose.

### 5.3 Piano roll
Same data as the pattern editor. Lanes per part (virtual parts allowed), colour by part; velocity/volume strip underneath; snap to rows; drag notes; chord stamp tool.

### 5.4 Instrument Studio
- Top: instrument name, type, preset browser, AY/YM toggle, play keyboard.
- **Simple view:** large friendly knobs/sliders (Attack, Decay, Sustain, Release, Brightness, Vibrato, Pitch drop, Buzzer) with plain-language tooltips.
- **Draw view:** stacked lanes (Volume, Pitch, Noise, Tone/Noise/Env switches, Envelope shape) over a timeline in ms; drag handles for loop and release; pencil and line tools.
- **Advanced view:** raw per-frame table.
- Always visible: **live waveform** (layers: tone, noise, envelope, combined) with zoom; envelope shape thumbnails; resource badges ("uses noise", "uses envelope").
- Helpers as side panels: Buzzer bass wizard, Drum designer, SFX designer (Randomise, Mutate), Make from audio (drop a WAV).

### 5.5 Arpeggio Builder
Chord picker (chips: major, minor, 7, maj7, m7, sus2, sus4, dim, aug, power, octave), inversion, pattern (up/down/up-down/random), speed; on-screen piano where steps light up as they play; capture button for play-to-capture; library list.

### 5.6 Virtual channel lane view
Rows = real channels (3 or 9); coloured blocks show which part plays where, frame by frame; dropped/nudged notes marked; strategy selector and toggles (nudge limit, drums on top, merge duplicates, time-share).

### 5.7 Conversion Lab
- Source panel (file info, original playback).
- Version cards (one per method) with play buttons, short summary of changes and a quality score.
- A/B/C switcher bar keeping playback position; per-channel solo/mute.
- Section timeline to assign a method per pattern/bar range.
- MOD sample mapping table: each sample with waveform thumbnail, detected type and pitch, candidate AY instruments to audition and choose.
- "Use this version" opens it as a song.

### 5.8 Sound quality check
List of findings grouped by severity, each with location (jump to row), explanation in plain words and a one-click fix with preview.

### 5.9 Export dialog
Target (128K / Pentagon / PC; Next and .nex in v2), profile (Game-safe / Showcase), format grid (.tap, .nex, .pt3, .psg, .ym, .vgm, WAV, MP3, MIDI, asm), compatibility warnings and substitution list before export, file name.

### 5.10 Settings and About
Settings: theme, keyboard layout, audio device/latency, MIDI input, defaults. About: version, licence (GPL-3.0-or-later), "Your music is yours" statement, credits and third-party notices, source code link.

### 5.11 Simple and Pro views
A switch in the top bar. Simple: piano roll, plain-language note settings ("Add movement: vibrato, slide in, fade out"), no effect codes. Pro: tracker grid and effect codes. Same song data. Default: Simple for every new user on every device; the choice is remembered. Simple covers every stage, shown as four (Write, Sounds, Song, Share), with "Show more" in each panel. Full spec: `docs/design/simple-mode.md`.

### 5.12 Command search and undo history
Ctrl+K opens a search box listing commands with their stage and shortcut. The History panel lists every change; clicking a step returns to it; snapshots can be saved.

### 5.13 First-run hints
Four numbered tips with a highlighted area (play, type notes, pick a sound, mixer). Skip and Next buttons; shown once; re-enable from Help.

### 5.14 Display modes: notation and tab
The Write stage switches between Tracker, Piano roll, Notation, Tab and Split (two linked panes). Notation shows a staff per channel coloured by channel, chord symbols and a note-entry bar (durations, dot, accidentals, rest, tie). Tab shows guitar and bass tab under optional notation, with a "play it on" chooser for other strings. See `docs/15-notation-and-tab.md`.

### 5.15 Tablet and phone screens
See `docs/14-responsive-ui.md` section 2 and the mockups `docs/design/mockups/tablet-*.png` and `phone-*.png`.

### 5.17 Beginner tools
Scale lock, chord track, drum step grid with beats, record with metronome, style starters, a demo song on first open, an interactive first lesson, automatic clash fixes and a two-button Share stage. Real-instrument sound sets: `docs/design/presets/real-instruments.md`. Boards for these screens are to be added to `docs/design/mockups/`.

### 5.16 Hover help on everything
Every item in the tool has a hover card: what it does, its value in real units (for example "4 frames = 80 milliseconds (0.08 seconds), 12.5 notes a second") and a "What the words mean" list for every term. See `docs/17-hover-help.md` and the Arpeggio Builder board, which shows the card on the "4 frames" button.

## 6. Components (design system)
Buttons (primary, secondary, ghost, icon), knob, slider, toggle, segmented control, chip, tabs, panel with collapsible header, tracker grid cell, lane editor, waveform/scope canvas, meter, card (version card), table, dialog, toast, popover, tooltip, help card (section 5.16), keyboard (on-screen piano). Each with default, hover, focus, active, disabled states; focus ring always visible. Touch variants: drawer, bottom sheet (with grab handle), note pad, touch keyboard, long-press menu, large slider (44 px hit area, thumb stays inside the track).

## 7. Accessibility
- Every control reachable and operable by keyboard; documented shortcuts; no keyboard traps.
- ARIA roles: the pattern editor is a `grid`; the app root uses `role="application"` with the accessible name "FrenzAY" (used by e2e tests).
- Colour never the only signal (labels, patterns, icons).
- Scalable UI (90-150%); text minimum 12 px at 100%.
- Touch targets at least 44×44 px on touch layouts; 28 px minimum with a fine pointer (UIX-002).
- Text contrast at least 4.5:1 (small text), including muted and dim text.
- Screen-reader announcements for playback state and export results.

## 8. Empty, loading and error states
Every screen defines: empty (with a helpful next step), loading (skeletons for Conversion Lab renders), error (plain-language cause and a fix). Imports that partially fail still open with a report.

## 9. Handoff to implementation
- Approved mockups: `docs/design/mockups/` (PNG per screen) and the editable boards in `docs/design/canvas/`. Sizes: desktop 1440×900 and 1366×768, tablet 1024×768, phone 390×844.
- Design tokens exported to `src/ui/tokens.css` (CSS custom properties: colours, spacing scale 4/8/12/16/24/32, radii, font sizes, shadows).
- Components implemented as plain JS web components in `src/ui/components/` matching the design system names.
- Acceptance: each screen matches its approved mockup at its reference size within normal browser rendering differences; keyboard, accessibility and responsive checks (`tests/e2e/responsive.spec.js`) pass.

## 10. Suggested design prompts
1. "Design the main editor screen for a retro-modern AY chip music tool, dark theme, 1440x900, using the layout in section 4 and the pattern editor in 5.2. No third-party logos or rainbow stripes."
2. "Design the Instrument Studio (5.4) with Simple, Draw and Advanced tabs and a live layered waveform."
3. "Design the Conversion Lab (5.7) with version cards, an A/B/C switcher and a MOD sample mapping table."
4. "Create a design system page: tokens, components and states from section 6, dark and light."
