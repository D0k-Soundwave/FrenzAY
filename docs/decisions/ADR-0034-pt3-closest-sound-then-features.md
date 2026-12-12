# ADR-0034: PT3 keeps the closest sound, then the most scene features, then size

- Status: accepted (9 December 2026); ADR-0035 refines decision 1 (judged per note before the kinds of feature)
- Requirements: EXP-012, EXP-008
- Builds on: ADR-0016, ADR-0033; `docs/specs/pt3-spec.md` sections 6, 7 and 16.4

## Context

D0k, 8 December 2026, 23:38: "we want the scene features in the pt3 version, for smallest we can use xay." And at 23:44: "we want our music to export as it sounds on our system, and to be able to load as a pt3 on other trackers and replicate the same sound exactly or as close as is possible." The order is the closest sound, then the most scene features, then size.

## Decision

1. **One order for every choice between fits** (`better()` in `src/formats/pt3-fit.js`, `formats.pt3BetterFit`): a fit that plays every frame before one that does not; then the closest sound (the smaller largest difference in pitch from the app's frames, then the smaller sum of those differences); then the most of the scene's features written (counted as kinds: channel volume, tone slide, portamento, sample volume slide, accumulating tone, accumulating noise or envelope offset, base noise, envelope slide, on/off; one effect a line is a way of placing and is not counted); then the smaller file. It decides between the eight note placements, between the bar-shared fit and the plain one, and between the fit without features and the fits with them.
2. **Closest sound, as measured.** Every fit is checked frame for frame as before (ADR-0016); the one allowance is PT3's own tuning, which the export reports. No frame is moved to make room for a feature.
3. **The tries.** The plain fit; the features with all eight note placements; the same with each note's lines in the form with the most features even where that takes more lines; and, where slides or portamento are on, with notes kept whole through a glide and without slides and portamento. Within a note, a form with features is taken where it needs no more lines than the plain one.
4. **One fit for the dialog.** The export model keeps the fit by the song to its loop end, so the ready check, Save and "Hear the PT3 version" (`pt3.export.hear`, which plays the file as written through our PT3 reader on the export's machine) share it.

## Consequences

Measured on 9 December 2026 [M, every shipped song exported to PT3 on the 128K and the Pentagon in Node on the development PC, the fitter of the commit before this one against this one; the format audit, `scripts/format-audit.js`, over the files written]:
- All 70 files are still written, every frame exact; no file plays a larger difference in pitch than before.
- Files using each feature, of 70, before -> after: channel volume 11 -> 63; sample volume slide 13 -> 69 (down 63, up 25 in the audit); accumulating tone 2 -> 64; base noise 4 -> 48; portamento 1 -> 5; tone slide 2 -> 2; accumulating noise or envelope offset, envelope slide and on/off 0 -> 0 (the shipped songs' sounds give no frames they hold). Median kinds of feature a file: 0 -> 4.
- Bytes in all: 181,639 -> 201,643 (+11.0%, C: (201,643 - 181,639) / 181,639). The largest growth: starter reggaeSka on the Pentagon 3,564 -> 7,847 and Neon drive on the Pentagon 2,658 -> 4,940. Median samples a file [M, audit]: 23 (scene median 12 [M, audit of 8 December 2026]).
- Export time for the 70 files: 22.7 s -> 78.7 s; the longest 1.3 s -> 4.7 s (starter spooky on the Pentagon); six exports pass 2 s. The ready check, Save and hearing now share one fit, so the dialog fits once where it fitted twice with .pt3 ticked. The progress line D0k asked for where one export passes 2 s is not built yet: the fit runs inside the dialog's drawing, and a line can show only once the fit is moved out of it.

## Alternatives considered

- **Counting each use of a feature, not its kinds:** rewards writing the same effect on every line (a slide written again on each line) over one effect a note. Not taken.
- **Size first among the fits with features:** not taken; D0k's order is the closest sound, then the features, then size.
