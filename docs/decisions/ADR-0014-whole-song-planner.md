# ADR-0014: How the whole-song planner plans

**Status:** Accepted (D0k, 24 November 2026). Proposed the same day.

**Superseded in part (17 December 2026) by foundation.md:** the planner's rules stand, but it runs while editing and writes real tracker cells instead of deciding channels only at play time.

**Requirements:** VCH-001, VCH-002, VCH-003, VCH-007, VCH-010. Roadmap M4.23. Rules: `docs/design/planner-rules.md` sections 1 to 4 (approved by D0k on 24 November 2026).

## Context

Four parts (Tune, Chords, Bass, Drums) and an optional fifth, the Echo, must share one chip's three channels, its one noise generator and its one buzz. The planner plans the whole song at once (`docs/research/fourth-channel.md` section 5), so that an early choice never blocks a better later one, for the least audible damage, instead of placing notes one at a time in start order and dropping the lowest-priority note in a clash.

D0k's listening marks then settled most of what a general search would otherwise have to decide (`planner-rules.md`):

- Tune, Chords and Bass each keep a channel of their own; the Drums take turns only with the Chords; the Tune and the Bass never give way.
- What gives way, and in what order, is fixed: Echo notes, then the Chords, then the Drums' length (never below 2 frames), then a hop mid-note.
- Seven ways are used, in a set order; nine more are never used unless a song switches them on.

So the open choices left are few: where each Echo note goes (which way, which channel, how late, whether it hops), and the frame-by-frame share of the noise generator.

## Decision

The planner works in two layers over the whole song.

1. **The four parts, laid down by rule.** For every frame of the song the planner works out what the Tune, the Chords (after shared and doubled chord notes are left out), the Bass and the Drums ask of their channels. The Drums take turns with the Chords: a drum keeps its first 2 frames while a chord note is held and its whole sound where none is, and the chord then starts its note again from its attack. There is no choice to make here: the rules decide every frame, and the result is the same whatever the Echo does.
2. **The Echo, against the room that leaves.** With every frame of the four parts known, the room on each channel is known for the whole song: faded tails (a part below loudness 5 [M: piece 11]), gaps (a part silent) and the Tune's own rests. Each Echo note is then given the placement that loses least of it: the first, in the order of the ways and the channels, that plays it whole and on time; failing that, the one that keeps most of it, starting up to 6 frames late [M: pieces 05b and 15]; failing that, swapping every frame with the Chords (only when switched on); failing that, one hop to a second channel. A note kept for less than half its written length is left out [A: from D0k's hearing of 10f, `planner-rules.md` rule 3.2].

**Why choosing note by note is still whole-song planning here.** An Echo note sounds from its start to the next Echo note's written start at most, and starts no earlier than its own written start, so no two Echo notes ever want the same frame. The room each note can use depends only on the four parts, which are fixed in layer 1 for the whole song before any Echo note is placed. Each note's choice therefore cannot block another's, and the best choice for each note is the best for the whole song. No search over combinations is needed, and none would find anything better.

**The noise generator** is handed out last, frame by frame, to the highest claim: the Snare, a hi-hat, a Kick's click, then the Bass's pick, then the Tune's or the Echo's breath. A part that loses it plays that frame without it; a drum with no tone that loses it is silent for that frame.

**Every decision is listed** in the report: chord notes left out and why, drums cut short, each turn the Chords gave the Drums, every Echo note (placed, moved, hopped, merged or left out, and why), every frame a part lost the noise, and each switched-on way that could not apply.

The planner is pure JavaScript in `src/allocator/planner.js`, loaded on first use. Its interface is in `docs/02-architecture.md`.

## Alternatives considered

- **Note by note in start order** (`docs/07`). Rejected by D0k's decision of 23 November 2026 (VCH-010): an early choice can take room a later, more important note needed. Under the approved rules that harm cannot arise for the four parts, which do not compete, but the docs/07 order would also let a lower part take a main part's channel, which section 1 forbids.
- **A general search** (for example a best-first search or a solver over every part's placements, scored by a damage figure). Not needed: with the approved rules the only free choices are the Echo's, and those are independent (above). A search would add code and time and find the same answer. It becomes the right tool if a later rule lets parts compete for the same room, for example sound effects placed by the planner (VCH-011) or a fifth part that is not soft (release 2).

## Consequences

- The result is exact and repeatable: the same song always gives the same frames, which is what makes the room map (VCH-009) and every export agree (rule 6).
- Given the listening pieces' song with the same ways switched on, the planner makes the listening tool's frames exactly, frame for frame: pieces 10c, 12, 02, 02b, 01, 13, 10e, 10, 10b, 04a and 07 (`tests/unit/allocator/planner.test.js`).
- The time taken grows with the song's length and the number of Echo notes, not with combinations of them.
- If a later rule lets two parts compete for the same frames, this record must be revisited: the independence argument above would no longer hold.
