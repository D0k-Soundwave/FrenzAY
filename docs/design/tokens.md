# Design tokens

Version 1 · 12 November 2026. The source for `src/ui/tokens.css` (CSS custom properties). Values were taken from the 35 approved boards in `docs/design/canvas/`; where the boards were inconsistent, the value here wins. Nothing in the UI may use a colour, size, radius or shadow that is not a token.

Theme is chosen with `data-theme="dark | light | contrast | retro"` on the app root. Dark is the default. All four themes define every colour token.

## 1. Colour

### 1.1 Surfaces and lines

| Token | Use | Dark | Light | High contrast | Retro |
|---|---|---|---|---|---|
| `--bg-app` | App background, editor area | #121418 | #F4F2EE | #000000 | #000000 |
| `--bg-chrome` | Menu bar, status bar | #0E1013 | #E7E4DE | #000000 | #000000 |
| `--bg-well` | Number fields, waveform wells, sunken areas | #0B0D10 | #FFFFFF | #000000 | #000000 |
| `--bg-panel` | Side panels, stage bar, mixer dock | #15181C | #ECE9E4 | #0A0A0A | #000018 |
| `--bg-bar` | Toolbars, panel headers, transport | #171A1F | #E7E4DE | #0F0F0F | #000020 |
| `--bg-card` | Cards, active tab, list rows | #1B1E23 | #FFFFFF | #141414 | #000028 |
| `--bg-control` | Buttons, chips, menus | #20242A | #FFFFFF | #1A1A1A | #000030 |
| `--bg-on` | A toggle or segment that is on (neutral, never amber) | #2E333B | #D9D5CD | #333333 | #00006A |
| `--bg-track` | Slider and meter tracks | #252930 | #D9D5CD | #333333 | #00004A |
| `--bg-row-alt` | Beat rows in grids, alternate rows | #191C21 | #F0EDE8 | #0F0F0F | #000020 |
| `--scrim` | Behind dialogs | rgba(8, 9, 11, 0.72) | rgba(27, 29, 33, 0.45) | rgba(0, 0, 0, 0.85) | rgba(0, 0, 0, 0.8) |
| `--line` | Panel and toolbar dividers | #2A2E35 | #CFCAC1 | #7A7A7A | #0000AA |
| `--line-soft` | Grid lines inside editors | #23272D | #DDD9D1 | #3A3A3A | #000060 |
| `--line-beat` | Beat lines in grids | #343941 | #C4BFB5 | #5A5A5A | #0000AA |
| `--line-control` | Border of buttons, fields and cards that can be pressed | #6B727C | #7A7468 | #9A9A9A | #4455FF |
| `--line-on` | Border of a control that is on | #8A9099 | #5F5A51 | #D0D0D0 | #AFAFD7 |
| `--grid-empty` | Empty cells and placeholders in the tracker | #3A4049 | #B9B4AA | #6A6A6A | #3A3AA0 |
| `--select-bg` | A selected segment (Tracker, Notes, Pro) | as `--bg-on` | as `--bg-on` | as `--bg-on` | #0000D7 |
| `--select-text` | Text on a selected segment | as `--text` | as `--text` | as `--text` | #FFFFFF |
| `--select-line` | Edge of a selected segment | as `--line-on` | as `--line-on` | as `--line-on` | #00D7D7 |
| `--select-cell-bg` | The current song-order cell | as `--accent-tint` | as `--accent-tint` | as `--accent-tint` | #FFFF00 |
| `--select-cell-text` | Text in the current song-order cell | as `--accent` | as `--accent` | as `--accent` | #000000 |
| `--select-cell-line` | Edge of the current song-order cell | as `--accent` | as `--accent` | as `--accent` | #FFFF00 |

**Change from the boards:** the boards draw button and field borders in #3A3F47, which is only 1.7:1 against the dark backgrounds. A control's edge must reach 3:1 (WCAG 1.4.11), so `--line-control` is #6B727C in the dark theme. Decorative dividers keep the quieter `--line`.

### 1.2 Text

| Token | Use | Dark | Light | High contrast | Retro |
|---|---|---|---|---|---|
| `--text` | Main text, values | #E8E6E3 | #1B1D21 | #FFFFFF | #FFFFFF |
| `--text-2` | Menus, status text | #D6D3CF | #2E3137 | #FFFFFF | #D7D7D7 |
| `--text-muted` | Labels, secondary text | #A3A9B1 | #4F545C | #E0E0E0 | #D7D7D7 |
| `--text-dim` | Captions, units, shortcut hints | #8A9099 | #5F646D | #D0D0D0 | #AFAFD7 |
| `--text-on-accent` | Text on an amber button | #1A1406 | #FFFFFF | #000000 | #000000 |
| `--text-on-part` | Note names drawn on a coloured note bar | #0B1A2E | #FFFFFF | #000000 | #000000 |

Measured contrast, dark theme, against the lightest surface each is used on (`--bg-control`): text 12.5, muted 6.6, dim 4.8. Light theme, against the darkest surface (`--bg-bar`): text 13.3, muted 6.0, dim 4.7. All pass 4.5:1. `--text-dim` is the floor: nothing smaller or fainter.

### 1.3 Accent and meaning

| Token | Meaning (and only this meaning) | Dark | Light | High contrast | Retro |
|---|---|---|---|---|---|
| `--accent` | Selected, the primary action, the playhead | #F5B942 | #9A5B00 | #FFD500 | #FFFF00 |
| `--accent-hover` | Hover on accent | #FFD27A | #7A4800 | #FFE866 | #FFFF7F |
| `--accent-tint` | Background of a selected item | #3A2F14 | #F6E7C8 | #4A3D00 | #3A3A00 |
| `--playing` | Something is playing now | #6FD08C | #1B7A3A | #66FF99 | #00FF00 |
| `--warn` | A problem to fix (with the warning icon and the word "Fix") | #FF8A65 | #B93D0A | #FF9F80 | #FF5050 |
| `--danger` | Record, delete, edit mode | #F28B82 | #C02626 | #FF9A91 | #FF3030 |
| `--idea` | A suggestion (with the bulb icon and the word "Idea") | #7FD1C1 | #00756A | #66FFE0 | #00D700 |
| `--focus` | Keyboard focus ring | #FFFFFF | #1B1D21 | #FFFFFF | #FFFFFF |

Rules (UIX-012): amber never means "on". Toggles that are on use `--bg-on` and `--line-on`. Meaning is never carried by colour alone: every severity has an icon and a word.

Note: the Simple boards draw selected items with a slightly darker tint (#2A2414). Use `--accent-tint`.

### 1.4 Parts and channels

| Token | Use | Dark | Light | High contrast | Retro |
|---|---|---|---|---|---|
| `--part-1` | Channel A / first part ("Tune") | #4EA1FF | #1565C0 | #66B2FF | #00D7D7 |
| `--part-2` | Channel B / second part ("Bass") | #FFB347 | #A85400 | #FFC266 | #D7D700 |
| `--part-3` | Channel C / third part ("Drums") | #C792EA | #7B3FB5 | #E0B0FF | #D700D7 |
| `--part-4` | First extra (virtual) part; drawn dashed | #7FD1C1 | #00756A | #66FFE0 | #00D700 |
| `--part-5` | Second extra part; chip 2 on the Next | #F28B82 | #C02626 | #FF9A91 | #FF3030 |
| `--noise` | The chip's one noise generator: the mixer's Noise strip and the noise column of the Pro grid | #F28B82 | #C02626 | #FF9A91 | #FF3030 |
| `--part-6` | Third extra part; chip 2 on the Next | #9CCC65 | #4E7A1E | #B6FF7A | #87D700 |

- The Next's nine channels use the six hues with a chip marker (1, 2, 3) on the label; hue alone never identifies a channel.
- Extra (virtual) parts are always drawn with a dashed outline and a 20% fill as well as their colour.
- `--part-5` and `--part-6` are new in this document; they do not appear on the boards yet.
- In the older Pro boards, drum instruments in the instrument list are coral (#F28B82). In the app, an instrument takes the colour of the part that uses it.

### 1.5 Piano keys

| Token | Dark and retro | Light | High contrast |
|---|---|---|---|
| `--key-white` | #D9D6D0 | #FFFFFF | #FFFFFF |
| `--key-white-line` | #B8B5AF | #B9B4AA | #000000 |
| `--key-black` | #0E1013 | #1B1D21 | #000000 |
| `--key-lit` | `--accent` | `--accent` | `--accent` |

## 2. Type

| Token | Font | Use |
|---|---|---|
| `--font-ui` | Inter, then system-ui, sans-serif | All interface text |
| `--font-mono` | JetBrains Mono, then ui-monospace, monospace | Tracker grid, numbers, file endings, shortcuts |
| `--font-display` | Space Grotesk, then `--font-ui` | The FrenzAY name, screen headings, dialog titles |
| `--font-music` | Noto Music | Notation symbols outside the score renderer |

- Fonts are **bundled with the app** and loaded locally. The boards load them from Google Fonts; the app must not (NFR-006, no network calls after loading).
- All four are believed to be under the SIL Open Font License. The implementer must confirm each licence at the source before bundling and add them to the notices file.

| Token | Size | Weight | Use |
|---|---|---|---|
| `--fs-2xs` | 10px | 400 | Mono only: grid row numbers and key labels. Never for sentences. |
| `--fs-xs` | 11px | 400 | Captions, shortcut hints, badges |
| `--fs-sm` | 12px | 400–500 | Labels, status bar, panel headings (uppercase, 0.06em spacing, weight 600) |
| `--fs-md` | 13px | 400–500 | Default body and control text |
| `--fs-lg` | 14px | 500–600 | Titles in toolbars, list items, card titles |
| `--fs-xl` | 15px | 500–600 | Simple-view stage tabs and card titles |
| `--fs-h3` | 18px | 600 | Dialog and lesson titles (display font) |
| `--fs-h2` | 20px | 600 | Large card titles (display font) |
| `--fs-h1` | 26px | 700 | Page titles (display font) |

Line height 1.45 for sentences, 1 for single-line controls. Weights used: 400, 500, 600, 700. Simple view uses one step larger than Pro for tabs and primary buttons.

Touch layouts never go below `--fs-sm` (12px) for anything that can be tapped.

## 3. Space and size

| Token | Value | Use |
|---|---|---|
| `--sp-1` | 4px | Icon-to-label gap, tight groups |
| `--sp-2` | 8px | Gap between controls |
| `--sp-3` | 12px | Panel padding, card padding |
| `--sp-4` | 16px | Dialog padding, gaps between cards |
| `--sp-5` | 24px | Section gaps on pages |
| `--sp-6` | 32px | Page margins |

Half steps of 2px and 6px are allowed inside components (for example a 6px gap between chips).

| Token | Value | Use |
|---|---|---|
| `--h-control-sm` | 28px | Small buttons inside cards |
| `--h-control` | 32px | Default button, field, segment |
| `--h-control-lg` | 40px | Transport buttons, Simple-view chips |
| `--h-touch` | 44px | Minimum for anything tappable on touch layouts (UIX-002), and for primary buttons in Simple view |
| `--h-menubar` | 34px | Pro menu bar |
| `--h-transport` | 56px (Pro), 60px (Simple) | Transport bar |
| `--h-stages` | 38px (Pro), 46px (Simple) | Stage tabs |
| `--h-toolbar` | 46px | Editor toolbars |
| `--h-status` | 28px (Pro and Simple) | Status bar. Was 26px in Pro until 15 November 2026; raised so that controls in it reach the 28px minimum |
| `--w-inspector` | 286px (Pro), 300px (Simple) | Right panel |
| `--w-project` | 236px (48px collapsed) | Left panel (Pro) |
| `--row-tracker` | 20px | Tracker row |
| `--row-roll` | 17px (Pro), 24px (Simple) | Piano-roll row |
| `--step-roll` | 26px (Pro), 30px (Simple) | Piano-roll step width at 100% zoom |

## 4. Shape

| Token | Value | Use |
|---|---|---|
| `--r-xs` | 2px | Grid cells, tiny marks |
| `--r-sm` | 4px | Notes, fields, segments |
| `--r-md` | 6px | Buttons, chips |
| `--r-lg` | 8px | Cards, large buttons |
| `--r-xl` | 12px | Dialogs, hover cards, large Simple cards |
| `--r-pill` | 999px | Toggle chips, badges |

Borders are 1px. Selected items use a 1px `--accent` border plus `--accent-tint` fill. A part's colour bar on a card is 3px on the left edge.

| Token | Value | Use |
|---|---|---|
| `--shadow-pop` | 0 10px 28px rgba(0, 0, 0, 0.5) | Menus, hover cards |
| `--shadow-dialog` | 0 24px 60px rgba(0, 0, 0, 0.5) | Dialogs, lesson card |
| `--glow-playhead` | 0 0 8px, `--accent` at 40% | Playhead line |
| `--glow-playing` | 0 0 6px `--playing` | The small "playing" dot |

Light theme shadows use rgba(27, 29, 33, 0.18) in place of black. High contrast uses no shadows; pop-ups get a 2px `--text` border instead.

**Focus:** a 2px solid `--focus` outline with a 2px offset, on every focusable item, in every theme. Never removed.

## 5. Icons

One stroke set: 16 × 16 grid, 1.6px stroke, round caps and joins, drawn in `currentColor`. Sizes 12, 14, 16, 18 and 28. No emoji and no filled glyphs, except the play triangle and the record dot. The names in use are those of the app's icon module; redraw them as the app's own icon module.

## 6. Motion

| Token | Value | Use |
|---|---|---|
| `--t-fast` | 80ms | Hover and press feedback |
| `--t-base` | 160ms | Panels, drawers, cards opening |
| `--t-pulse` | 1.6s ease-in-out, repeating | The "live" pulse on playing indicators |

With `prefers-reduced-motion`, all transitions become instant and the pulse is replaced by a steady state. The playhead still moves, because it is information.

## 7. Layers

| Token | Value | Use |
|---|---|---|
| `--z-sticky` | 3 | Sticky key column and headers |
| `--z-overlay` | 20 | Scrim and dialogs |
| `--z-pop` | 30 | Menus, hover cards, lesson card |
| `--z-toast` | 40 | Notices |

## 8. Notes for the implementer

- The light theme has no board. Its values are worked out from the dark theme and checked for contrast: every text and part colour is at least 4.2:1 on every surface it is used on, and 4.5:1 or better on cards and the app background. Expect small changes when it is reviewed on screen.
- The high-contrast theme must reach 7:1 for text (UIX-009). The values above are taken from the approved board.
- The retro theme uses the Spectrum's bright colour set on black and blue. It is a theme only; it does not change layout or text.
- Hard-coded colours on the boards that are not listed here (for example dark text tints on coloured notes) map to `--text-on-part`.

`--line-control` in Light and Retro (29 November 2026) is set so every theme's control outlines reach 3 to 1 on their surface, as measured by the contrast test. The tokens file and `tokens.css` are the reference; the canvas files may show other values.
