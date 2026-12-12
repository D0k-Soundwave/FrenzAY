# 06 Conversions spec

All conversions: **import -> editable song or register stream -> export**, always with a report `{ changed[], approximated[], dropped[] }`.

## AY <-> YM (CNV-001)

`.ay` files are not imported or exported (withdrawn 12 November 2026), so there is no .ym to .ay file conversion. Switching a song between the AY and YM chips is unaffected.
- Chip switch: change `target.chipType`; re-render. Optional retune: `retunePeriod` on tone, noise and envelope periods when the clock changes; report notes that clamp at 1 or 4095. Built as `App.conversion.switchChip` (M6.4, `docs/02-architecture.md`): the periods moved also include slide steps, an instrument's offsets and the parts' chosen sounds; a value held at the end of any range is reported.
- .pt3/.psg/.vgm reuse the register-stream path.

## MIDI (FMT-010)
- Import: choose tracks -> parts; quantise to rows (grid from PPQ and tempo); choose speed so that frames per row best match tempo at the player rate; show tempo error %. Chords per part: keep highest / lowest / most recent / fold into ornament. Channel 10 -> drum instruments by GM note (35/36 kick, 38/40 snare, 42/44/46 hats, toms 41-50). GM program -> nearest preset category. Velocity -> `velocityToLevel`. Pitch bend -> slide effects.
- Export: channel per real channel; drums to channel 10; level -> velocity via inverse curve; slides -> pitch bend; speed -> tempo; ornaments as fast notes or root only.

## MOD / Soundtracker (FMT-011, CNV-004)
- Parse with `parseMOD`; build 4 virtual parts.
- Samples -> instruments via sample analysis (docs/08) with a mapping screen.
- Effects: 0xy arpeggio -> ornament; 1/2 slide; 3 portamento; 4 vibrato; A volume slide; C volume (`modVolumeToLevel`); F speed/BPM; B jump; D break; E commands where possible; report unsupported.
- 4-to-3 strategies (all rendered in the Conversion Lab):
  1. Drop one part (suggest the least busy/quietest).
  2. Merge drums into bass (drum notes interrupt bass for their length).
  3. Priority allocation per frame via the allocator.
  4. Fold two harmony parts into an ornament.
  5. No reduction on 6/9-channel targets.

## Conversion Lab (CNV-003)
- On import, render every applicable method in a Web Worker (register streams only, fast).
- UI: list of versions with play buttons; A/B/C switching at the same playback position; per-channel solo/mute; per-version summary.
- Mix and match by section (pattern or bar range), stitched into one song.
- Per-part auditioning (MOD sample mappings, MIDI track mappings).
- Favourites, alternative copies, remembered defaults (stored in settings).
- The chosen version opens as a normal song; the Lab can be reopened from the original file.
