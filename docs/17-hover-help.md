# 17 Hover help: every item fully explained

D0k's requirement (12 November 2026): everything in FrenzAY has a hover explanation. It says what the item does, gives the current value in everyday units, and explains every term for someone who isn't a musician or a programmer.

Example: "How fast the notes change: 4 frames" must explain that this is 80 milliseconds (0.08 seconds) per note, or 12.5 notes a second, and what a "frame" is.

Requirements: UIX-016 to UIX-020. Mockup: the Arpeggio Builder board shows the hover card on the "4 frames" button.

## 1. What has help

Everything a person can see and wonder about:
- every button, toggle, slider, knob, field, tab, menu item, chip and segment;
- every label and column heading;
- every displayed value (Speed `6`, `50Hz`, `125 bpm`, `AY 1.7734 MHz`, `Player time 6%`);
- every abbreviation and note name (`m7`, `+7`, `C-4`, `0xy`, `P07`, `0C`);
- every status chip, warning and resource meter.

The only exceptions are plain content the user typed themselves, such as a song title or note text.

## 2. The hover card

| Part | Content | Rules |
|---|---|---|
| Title | The item's name and its current value: "How fast the notes change · 4 frames" | Uses the same words as the on-screen label |
| What it does | 1–3 short sentences in plain English: what changes when you change it, and what you'll hear | No unexplained jargon. Second person. Says what *more* and *less* do. |
| In real units | The current value converted to everyday units (section 3) | Always shown when the value has a unit |
| Scale | For stepped values, each option with its conversion, current one highlighted ("1 = 20 ms · 50/s … 4 = 80 ms · 12.5/s") | Up to 8 options; ranges show min, current and max |
| What the words mean | Every technical term in the title, text or value, each with a 1–2 sentence plain explanation | Terms come from the glossary (section 5). A term appears in every card that uses it, not "see elsewhere". |
| Machine note | If the conversion differs on another target machine: "On a Pentagon: 82 ms per note" | Only when the difference matters (more than 1%) |
| Footer | "Press F1 for the full help page" (desktop) or "More" link | Opens the Help page anchored to this item |

Values update live while the card is open: dragging a slider changes the conversion text as you drag.

## 3. Unit conversions (always shown)

All conversions use the song's **target machine** timing. The maths lives in `src/ui/help/units.js`, and the same code formats the tooltip text.

| Value shown in the tool | Convert to | Example (128K) |
|---|---|---|
| Frames (arpeggio speed, instrument length, delays, slides) | milliseconds or seconds, plus "N a second" | 4 frames = 80 ms, 12.5 a second |
| Speed (frames per row) | time per row and rows per second | Speed 6 = 120 ms per row, 8.3 rows a second |
| Rows / steps | time, plus musical length at the current rows-per-beat | 16 rows at speed 6 = 1.92 seconds = 1 bar of 4/4 |
| Tempo (bpm) | "beats per minute": time per beat | 125 bpm = 0.48 seconds per beat |
| Player rate (50 Hz, 100 Hz…) | "times a second the music is updated", ms between updates | 50 Hz = every 20 ms |
| Tone period (register value) | pitch in Hz, nearest note name and how far off it is in cents | 4031 = 27.5 Hz = A0 |
| Envelope period | repeat time and Hz; for buzzer bass, the note it plays | 
| Noise period | noise rate in Hz, described as "high fizz / hiss / low rumble" | 1 = high fizz, 31 = low hiss |
| Volume 0–15 | "level N of 15", plus loudness in words (silent, quiet, medium, loud, full) | |
| Clock (MHz) | "million ticks a second", and why it changes the pitch | 1.7734 MHz |
| Sizes (KB, bytes) | KB, plus "about N% of a 128K Spectrum's memory" when relevant (the 128K is the reference machine, ENG-010) | |
| CPU / player time % | "% of each frame the music uses, leaving N% for the game", plus T-states as time | |
| Semitones (+7, m7) | interval name in words ("7 semitones = a perfect 5th: the 5th note of the scale") | |
| Cents | "1/100 of a semitone; under 5 cents most people can't hear" | |

**Formatting rules** (tested):
- Under 1 ms: one decimal ("0.5 ms").
- 1 ms to 999 ms: whole milliseconds ("80 ms").
- 1 second or more: seconds with up to 2 decimals, trailing zeros dropped ("1.2 seconds", "1 second").
- A time too short to show in 2 decimals of a second keeps two digits instead of becoming 0: 0.5 ms is "0.0005 seconds". This applies under 5 ms only.
- Cents are rounded to whole numbers and never shown as "-0".
- Rates: up to 1 decimal ("12.5 a second", "50 a second", "16.7 a second").
- Always show both the short form and seconds when under 1 second: "80 milliseconds (0.08 seconds)".

**Frame timing per machine:**

| Machine | Frame length | Frames per second |
|---|---|---|
| 128K, +2, +2A, +3 | 70,908 ÷ 3,546,900 Hz = 19.99 ms | 50.02 |
| Pentagon 128 | 71,680 ÷ 3,500,000 Hz = 20.48 ms | 48.83 |
| 48K (reference only) | 69,888 ÷ 3,500,000 Hz = 19.97 ms | 50.08 |
| ZX Spectrum Next | The timing of the machine type selected on the Next (48K, 128K, Pentagon or HDMI mode). The HDMI and 60 Hz timings are to be researched and specified before the Next release (1.1). | — |

## 4. How it opens

- **Mouse:** hover for 3 seconds by default (Settings > Look, "Hover help appears after": 1 to 10 whole seconds; D0k, 20 December 2026, UIX-016), or at once if another card was open in the last second. The card opens below the item, never over it or over an open menu. It stays open while the pointer is on the item or the card, so links in it can be clicked. Esc closes it.
- **Keyboard:** focusing an item shows a short one-line version. Pressing F1 or ? opens the full card, and Esc closes it.
- **Touch:** long-press (500 ms) opens the card as a bottom sheet. In Simple view, every control also shows a small ⓘ button.
- **Screen readers:** the card text is linked with `aria-describedby`. The full card is reachable with F1.
- **Settings (Settings > Help, kept on this device, never in a song):** Hover help: "Show after a pause" (default) or "Only when I press F1", where F1 shows the card for whatever the mouse is over and F1 again or Esc closes it. Card: Short (default; one line, the title and its value in real units, with "Press F1 for the full card") or Full. Text size of the card: 11, 12 (default), 14 or 16 px. Board desktop-204.
- Cards never cover the item they describe. They flip side to stay on screen and respect `prefers-reduced-motion`.

## 5. Glossary (single source)

`src/ui/help/glossary.js` holds every term once: `{ term, aka[], plain, more? }`.
- `plain` is 1–2 sentences written for a non-musician and non-programmer, with no other unexplained terms.
- Hover cards pull terms from it automatically. Any glossary term (or alias) found in a card's text is added to "What the words mean".
- The Help page lists the whole glossary A–Z.

Minimum terms at launch: frame, arpeggio, ms, second, Hz, bpm, beat, bar, row, pattern, position, speed, tempo, channel, virtual channel, note, octave, semitone, interval, cents, chord, root, major, minor, 7th, sus, power chord, instrument, envelope, hardware envelope, buzzer, noise, tone, mixer, volume, period, clock, MHz, AY, YM, PT3, tracker, piano roll, notation, tab, export, .tap, KB, byte, T-state, player, loop, ornament, sample, register.

**Writing rules for help text:**
- Short sentences. Explain the effect on the sound first and the technical detail second.
- Never define a term using another undefined term.
- British English, matching the rest of the UI.
- All help text is written on the design side: it lives in `docs/design/help-text.md` and is mirrored into `src/ui/help/registry.js`.

## 6. Implementation

| File | Job |
|---|---|
| `src/ui/help/units.js` | Timing and pitch maths and formatting (section 3). Pure functions, no DOM. |
| `src/ui/help/glossary.js` | Terms (section 5). |
| `src/ui/help/registry.js` | One entry per help id: `{ title, what, value?(state) → string, scale?(state), terms? }` |
| `src/ui/components/help-card.js` | The hover card web component. |
| Every control | Has `data-help="<id>"` matching a registry entry |

Tests: `tests/unit/ui/help-units.test.js` (conversions and formatting) and `tests/e2e/help.spec.js` (every visible control has help, the arpeggio speed card shows the right conversion, and keyboard and touch access work).
