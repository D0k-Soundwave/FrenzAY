# ADR-0035: PT3 judges the scene's way per note, and writes the nearest where it cannot hold a frame

- Status: accepted (9 December 2026)
- Requirements: EXP-012, EXP-008
- Refines: ADR-0034 decision 1 (a step added between the closest sound and the kinds of feature)
- Builds on: ADR-0016, ADR-0033, ADR-0034; `docs/specs/pt3-spec.md` section 16.4 step 9 (version 1.12)

## Context

ADR-0034 counted "the most scene features" as kinds of feature in the file. One test case showed the cost: a tone slide written as one slide a note came out as a slide on every line plus accumulating tone, two kinds beating one. D0k's ruling (9 December 2026): the scene's way is judged per note; a note held by one effect or one sample feature beats the same frames spelt line by line; only then more kinds of feature; then size.

## Decision

1. **Per note before kinds.** Between two fits with the same closest sound, the one whose notes take fewer pattern lines as played is kept (`starts` in `src/formats/pt3-fit.js`): every line of a channel that starts a note or carries a sound effect, counted each time its pattern plays; the speed effect, which times the lines, is not counted. Then the most kinds of feature, then the smaller file, as ADR-0034. A note held by one slide, one portamento, one on/off or by its sample (looped, sliding or accumulating) takes one line; the same frames with a note or an effect on every line take one a line.

2. **The nearest where PT3 cannot hold a frame** (D0k, 9 December 2026; pt3-spec.md 16.4 step 9; replaces step 7's refusals other than the hard limits). Where the exact search (ADR-0016, ADR-0034, decision 1) finds no file that plays every frame, the same search runs again writing the nearest: beyond 31 samples (after the tails), the two closest are merged, again and again, until 31 are left, the given-up sample's notes playing the other from its start; an envelope start between lines or a line longer than a sample is written as near as PT3 can. Closest is measured over the frames the given-up sample's notes play: a tone, noise or envelope switch that differs on a frame heard counts most (16 steps), then the largest difference in volume steps plus a tenth of the largest in cents, then the same summed [A: weights chosen; the export reports the measured figures]. Among nearest fits: the more frames exact, then the fewer volume steps, then the fewer cents, then the smaller file. Every nearest file is read back by our reader and played, and the export names its largest difference (`pt3.export.nearest`, amber): cents over tone periods and envelope periods heard on both sides, volume steps over each channel's level (0 where silent or on the envelope). Hard limits still refuse: more than 85 patterns, 255 positions or 65,535 bytes, another player rate, more than one chip. `options.nearest` false is the exact search alone (the tests of each step's own refusals).

## Consequences

Measured on 9 December 2026 [M, every shipped song exported to PT3 on the 128K and the Pentagon in Node on the development PC, the fitter before this decision against after it]:
- All 70 files are still written, every frame exact.
- Pattern lines spelling notes, all files: 44,097 -> 36,011 (-18.3%, C: (36,011 - 44,097) / 44,097).
- Files using each feature, of 70, before -> after: channel volume 63 -> 26 (most of its uses came from a note restarted on every line to share lines at a channel volume); sample volume slide 69 -> 65; accumulating tone 64 -> 62; base noise 48 -> 47; portamento 5 -> 2; tone slide 2 -> 2. Median kinds of feature a file 4 -> 3; two files (starters reggaeSka and baroque on the Pentagon) now write none, their notes held whole in fewer lines without them.
- Bytes in all: 201,643 -> 214,359 (+6.3%, C: (214,359 - 201,643) / 201,643): a note held whole takes more sample lines than lines shared a line at a time.
- Export time for the 70 files: 40.0 s -> 39.8 s [M, same run; ADR-0034's 78.7 s was measured under other load on the same PC].
- Decision 2 [M, the same 70 files, 9 December 2026]: no shipped song needs the nearest; all 70 files are the same bytes with and without it, and the export time is unchanged (39.5 s for the 70). It reaches user songs and imports that the exact search refused: 33 sounds a period step apart (tests) are written with 31 samples, 1.14 cents away at most [M, the test frames], said as "up to 2 cents".
- A frame that differs only in its mixer switches or noise period is not in the two figures the export names; the merge avoids such differences first.

## Alternatives considered

- **Counting note starts only:** a portamento or an on/off note then loses to a plain fit that holds two notes in one long sample, since the glide's own note is a start. Not taken: the effect lines are counted with the starts, and sample lines are not (they are the sample's way of holding the note).
- **Counting every item that spells a note (starts, effects, sample lines):** a sample feature that takes one more line than the plain loop (a volume slide stepping down and up) would then lose to the plain loop, which is the same frames held by the sample. Not taken.
