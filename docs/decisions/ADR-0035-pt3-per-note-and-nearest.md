# ADR-0035: PT3 judges the scene's way per note; what saves as PT3 and what does not

- Status: accepted (9 December 2026); saving rules restated 17 December 2026 (D0k)
- Requirements: EXP-012, EXP-008
- Refines: ADR-0034 decision 1 (a step added between the closest sound and the kinds of feature)
- Builds on: ADR-0016, ADR-0033, ADR-0034; `docs/specs/pt3-spec.md` section 16.4

## Context

ADR-0034 counted "the most scene features" as kinds of feature in the file. One test case showed the cost: a tone slide written as one slide a note came out as a slide on every line plus accumulating tone, two kinds beating one. D0k's ruling (9 December 2026): the scene's way is judged per note; a note held by one effect or one sample feature beats the same frames spelt line by line; only then more kinds of feature; then size.

EXP-012 asks that a PT3 save is exact: every frame as the app plays it. Where a song cannot be held that way, the user needs the reason and a format that can hold it, not a file that sounds different.

## Decision

1. **Per note before kinds.** Between two fits with the same closest sound, the one whose notes take fewer pattern lines as played is kept (`starts` in `src/formats/pt3-fit.js`): every line of a channel that starts a note or carries a sound effect, counted each time its pattern plays; the speed effect, which times the lines, is not counted. Then the most kinds of feature, then the smaller file, as ADR-0034. A note held by one slide, one portamento, one on/off or by its sample (looped, sliding or accumulating) takes one line; the same frames with a note or an effect on every line take one a line.

2. **The app's own songs** (D0k, 17 December 2026). A difference that comes only from PT3's own note tables still gets Save as PT3: the export reports it in cents and warns over 50 cents. Any other difference means no PT3: XAY is the default, and the export says why in plain words. The nearest file is never written: no merged samples, no moved envelope starts, no approximated pitch beyond the note-table difference.

3. **Imported songs save back as they came in** (D0k, 17 December 2026). An imported PT3 saved as PT3 is not altered: same note table, same data; byte for byte if unedited, and only the edited parts change otherwise. STC, SQT, STP and the other tracker formats stay import-only. An imported song may be saved as any format the app writes where the song fits it.

4. **Hard limits** refuse as before: more than 85 patterns, 255 positions or 65,535 bytes, another player rate, more than one chip.

## Consequences

Measured on 9 December 2026 [M, every shipped song exported to PT3 on the 128K and the Pentagon in Node on the development PC, the fitter before decision 1 against after it]:
- All 70 files are still written, every frame exact.
- Pattern lines spelling notes, all files: 44,097 -> 36,011 (-18.3%, C: (36,011 - 44,097) / 44,097).
- Files using each feature, of 70, before -> after: channel volume 63 -> 26 (most of its uses came from a note restarted on every line to share lines at a channel volume); sample volume slide 69 -> 65; accumulating tone 64 -> 62; base noise 48 -> 47; portamento 5 -> 2; tone slide 2 -> 2. Median kinds of feature a file 4 -> 3; two files (starters reggaeSka and baroque on the Pentagon) now write none, their notes held whole in fewer lines without them.
- Bytes in all: 201,643 -> 214,359 (+6.3%, C: (214,359 - 201,643) / 201,643): a note held whole takes more sample lines than lines shared a line at a time.
- Export time for the 70 files: 40.0 s -> 39.8 s [M, same run; ADR-0034's 78.7 s was measured under other load on the same PC].

A song PT3 cannot hold exactly is carried by XAY, .tap and .asm, which are exact.

## Alternatives considered

- **Counting note starts only:** a portamento or an on/off note then loses to a plain fit that holds two notes in one long sample, since the glide's own note is a start. Not taken: the effect lines are counted with the starts, and sample lines are not (they are the sample's way of holding the note).
- **Counting every item that spells a note (starts, effects, sample lines):** a sample feature that takes one more line than the plain loop (a volume slide stepping down and up) would then lose to the plain loop, which is the same frames held by the sample. Not taken.
- **Writing the nearest file where PT3 cannot hold a frame** (merging the closest samples, moving starts to lines): not taken; a PT3 that plays other frames than the app does is never written (EXP-012).
