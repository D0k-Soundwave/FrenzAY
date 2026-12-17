# ADR-0023: Songs with parts in the compact form

**Status:** Accepted (26 November 2026). Built with roadmap M5.11, after its six steps.

**Superseded in part (17 December 2026) by foundation.md:** songs no longer keep notes in a block's parts, so the fitting step for a second kind of song goes away with one song, one format.

**Requirements:** EXP-008, EXP-012, FMT-003, VCH-010. `docs/specs/compact-player-spec.md` sections 11 and 15; `docs/design/game-export.md` section 2; help text AF.

## Context

The compact form held only songs of cells. A song written in Simple view keeps its notes in a block's parts and plays the whole-song planner's frames, so it always went to the stream form, and so could never be saved as .xay, which EXP-012 promises for the songs PT3 cannot play. The ruling of 26 November 2026: planner songs get the compact form, .xay and the compact player wherever that is smaller, using the PT3 fitter's sample building with XAY's limits and the compact form's exactness rule.

## Decision

1. **A fitter of its own, sharing the PT3 fitter's steps** (`src/formats/compact-fit.js`; the steps from `pt3-fit.js` through `formats.pt3FitSteps`, with no line of the PT3 fitter changed): the song's rows as lines, at most 100 to a pattern; envelope starts on the line they fall on; notes where the sound starts or changes as a new note does, or on every line, each channel either way, all eight ways tried; each note's frames as one sound line a frame and one ornament step a frame, cut where a sound would pass 64 lines, stored once, repeats as loops; ornaments folded into their sounds only past 255.
2. **Every register on every frame**, as the compact form's own check (section 11, point 1), not only what can be heard: a silent channel keeps the tone period and the switches the planner gives it, and the noise and envelope periods are held while nothing uses them. So a note is never ended by a note off (which would clear the switches): a silent line carries on the note before. A note starts on a silent line only on the song's first line, a pattern's first line, or where an envelope start is written on that channel.
3. **The song's own tuning.** The note table is the song's (the app's tuning for the machine), so every tone period is exact; a line's pitch holds the frame's whole difference from its note.
4. **The envelope period's movement** is carried on each frame by one channel whose line has no noise (the one sounding with the envelope, else the first): the player adds every channel's offset, so only one may hold it.
5. **The check.** The song of cells, with the song's machine, tuning and event markers, is played by our sequencer and compared with the song on every register of every frame, its loop frame and its event markers. Only a song that is the same is used; the compact form then checks its own player against it as for any song of cells. Of the ways that pass, the one whose compact data is smallest is kept. A song that fits no way is refused with the first reason: `differs` (an envelope start between lines, a line longer than a sound holds, or the check), `sounds` (more than 256), `positions` or `chips`.
6. **Where it is used.** `buildCompact` fits a song with notes in a block's parts before anything else, so the combination search, the .tap, the .asm and the .xay all take it as a song of cells; the exporter keeps the smaller of compact and stream as before. A song's fit is remembered for its next export (the last 4). A song of cells takes the old path and is stored byte for byte as before.
7. **The dialog.** The .xay tile follows .pt3 under the other formats, in Pro view only; the PT3 refusal then names .xay. The .tap tile has the .asm tile's Address and Song address in Pro view. A song address typed for the .tap uses the compact player wherever it holds the song (said as a form asked for), since only it can keep the song apart; otherwise the stream form is used and a stand-in line says the song address is not used.

## Consequences

- The compact form now holds 51 of the 52 listening pieces and all 7 Simple test songs on both machines (08b restarts its envelope on every frame, between lines). Whether it is kept is a matter of size: on these one-block pieces the stream form is smaller, because the compact player's code (about 1,000 bytes more) is more than the data saves; on a song whose blocks repeat the compact form wins. Sizes are in the figures register.
- Sounds dominate the compact data of a planner song: a wobble whose phase differs from note to note gives each note a sound of its own. Starting a shared sound part-way through (`#E2`) would let notes share, and is not built.
- Not built here (later, with the deferred XAY items): sounds made from settings (15.3) for planner sounds.
