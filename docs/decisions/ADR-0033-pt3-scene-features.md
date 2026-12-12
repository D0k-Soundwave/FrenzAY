# ADR-0033: The PT3 fitter writes the scene's PT3 features where they give the same frames

- Status: accepted (8 December 2026)
- Requirements: EXP-008, EXP-012
- Builds on: ADR-0016 (PT3 for every song that fits it cleanly); `docs/specs/pt3-spec.md` sections 3, 6 and 16.4

## Context

The format audit of 8 December 2026 [M, `scripts/format-audit.js`] read 112 scene PT3 files and the PT3 files the app writes for every shipped song. The scene relies on features our files never wrote, though the song model and the PT3 writer hold them all: channel volume (C1-CF, 98.2% of scene songs), tone slides (81.3% down in pitch, 63.4% up), sample volume slides (71.4% down, 33.0% up), the base noise period in a pattern (62.5%), portamento (59.8%), accumulating tone offsets (50.0%), envelope slide (46.4%), accumulating noise or envelope offsets (39.3%), on/off (15.2%). Our fitter wrote every frame as sample lines at channel volume 15, so our songs used more samples (median 24 against the scene's 12) and the Rock band starter on the Pentagon was refused for 34 samples. 14 of our 69 files put two effects on one line; no scene file does, and trackers show one effect column (D0k's rulings 1 and 2 on the audit).

## Decision

1. **Each feature is written only where the frames come out the same.** The fitter (`src/formats/pt3-fit.js`) finds each from the frames, writes it, and the file is read back, played and compared frame for frame as for every PT3 (ADR-0016). Nothing is approximated.
   - **Channel volume:** a sample whose every use plays what another sample plays at some channel volume (the file's volume table) is stored as that one; its notes carry the channel volume, written on each pattern's first note of the channel and where it changes, so a pattern never depends on the one before.
   - **Tone slide and portamento:** a note whose heard period moves by the same step every `delay` frames (at least two steps) is a tone slide; one that glides from the note before on the channel (same pattern, no portamento itself) and stops on its own note, as the sequencer plays it, is portamento. The sample then holds one tone offset.
   - **Sample volume slides, accumulating tone and noise offsets:** each note's lines are written the way that holds the note in the fewest lines (furthest reach in one sample, then the shortest list): as they are, with tone or noise offsets as changes that accumulate, and each with the volume stepped by the lines' slide bits. A sample with running totals is never started at a later line (the totals would be lost).
   - **Base noise period:** set on the line where a note with noise starts (its first noise period) where it changes, and on each pattern's first line; sample lines hold noise as offsets from it.
   - **Envelope slide:** where the envelope period heard after a start moves by the same step at the same pace until the next start in the same pattern or at the next's first line; written on the last channel that starts the envelope (each start stops a slide, channels are read A, B, C).
   - **On/off:** a note heard and silent at a steady pace from its first frame, at least twice on, whose heard frames fit one sample and one ornament.
   - **One effect a line:** where channel A's cell carries the speed effect beside another effect, the speed moves to a channel with no effect (one with a cell first). This applies to every fit, with the features or without.
2. **Which fit is kept** is decided by ADR-0034 (the closest sound, then the most features, then size) and ADR-0035; the tries are those of ADR-0034.

## Consequences

Measured on 8 December 2026 [M, the format audit's export of every shipped song, 35 songs on the 128K and the Pentagon]:
- The Rock band starter on the Pentagon now fits (31 samples, 4,060 bytes; before refused for 34 samples). Two Simple test songs refused on the Pentagon (33 and 46 samples) now fit.
- No file writes two effects on a line (before 14 of 69). Moving the speed effect costs a few bytes where it needs a cell of its own.
- The 69 files that fitted before total 194,628 bytes, from 197,960 (-1.7%, C: (194,628 - 197,960) / 197,960).
- Export time for the 70 files 18.5 s in all, the longest 1.0 s, from 6.7 s and 0.3 s (Node, this machine). Trying all eight ways in the feature tries made the files 384 bytes smaller in all and took 47.3 s, the longest 3.4 s.
- Shipped songs use few glides, envelope movements or gates (their sounds' wobbles and slides are in cents, not steady period steps), so tone slide, portamento, envelope slide and on/off rarely fit them; they fit frames made that way (`tests/unit/formats/pt3-features.test.js`).

## Alternatives considered

- **A channel volume chosen per note from its loudest level:** tried first; the app's levels fall in 3 dB steps and PT3's table scales them, so it seldom gave a shared sample and the volume bytes made files larger. Sharing only where a sample's frames are another's at some channel volume is used instead.
- **The channel volume written only where it changes along the song:** fewer volume bytes, but patterns stored once for several positions then differed, and files came out larger.
