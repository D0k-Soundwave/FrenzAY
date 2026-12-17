# Four parts: where the extra part can go

> **Current rule (D0k, 17 December 2026; foundation.md overrides this file where they differ):** The room map and the planner stay, but the planner writes its result into real tracker cells as the user edits (foundation.md 1.4); parts (Tune, Chords, Bass, Drums, Echo) are labels on those cells, not a separate store of notes (foundation.md 1.5). See `docs/design/foundation.md`, which overrides this file where they disagree.

Status: **design-side specification, 23 November 2026, from D0k's direction the same day:** the editor blocks out every place where a fourth sound cannot possibly fit, and allows an extra sound wherever it can, using every free way (`docs/research/fourth-channel.md` sections 2.1 and 2.4). Requirements VCH-007, VCH-009. Board `desktop-27-simple-room-map.png`, approved by D0k on 23 November 2026.

## 1. The idea

The user never writes a note that will not be heard. Instead of fitting notes after the fact and reporting what was dropped, the editor shows, before a note is placed, where the extra part has room. D0k, 23 November 2026: the allocator is the whole-song planner of `docs/research/fourth-channel.md` section 5, in release 1 (VCH-010). The room map shows its answers, so room includes faded tails, attack-only drums and shared chord notes, not only silence. The planner answers one question for any place in the song: **can a note of this sound, at this pitch, start here and last this long, and if so, how?**

## 2. What decides "room"

At each frame the chip has five things to share: three tone channels, one hiss (noise) and one buzz (envelope). The three main parts hold what they use. A note of the extra part fits if some way can give it what it needs for its whole length:

| Way | Needs | Depends on |
|---|---|---|
| Gap filling | A channel free for the whole note | Time only |
| Hiss on top | The hiss free; a channel playing a tone it can ride on | The sound (hiss-only drums and breath sounds only) |
| Buzz voice | The buzz free; a host note a related interval away | The pitch |
| Chord folding | A chord part on one channel that can take one more note | The pitch (must belong to the chord) |
| Taking turns | A part that allows interruption (Chords by default) | Time; the host note restarts after |
| Fast sharing | A part that allows sharing | Time; both notes sound as a trill |
| Envelope sounds, Acid bass | The buzz free | Time |
| Tail sharing | Another part's note faded below hearing under the rest | Time and the sounds' shapes |
| Attack-only | A drum or pluck kept to its first frames | The sound |
| Shared chord notes | The chord's other notes already sounding in other parts | The pitch and the chord |
| Hopping mid-note | A long note moving channel part-way; a last resort, since the move is heard | Time |
| Echo inside one channel | The part's own rests | Time |

The allocator tries the ways in order of least audible cost. The order comes from D0k's marks on the listening pieces (`docs/design/four-parts-listening.md`); until then, the order of the table.

## 3. What the user sees

Three states, on the piano roll (per note row and step, because some ways depend on pitch), on the drum grid (per drum row, because a hi-hat can ride on the hiss where a kick cannot) and in the Pro lane view:

| State | Look | Click |
|---|---|---|
| **Room** | Plain grid | Places the note |
| **Room by a trick** | Plain grid with a faint mark | Places the note; hover says which way and what it costs another part ("the chord restarts after this hit") |
| **No room** | Hatched | Simple view: nothing is placed; hover says why and offers the smallest change that makes room (one step later, one step shorter, a pitch the buzz can carry, the Lite sound) as buttons. Pro view: the note is placed and marked "not heard", as a warning, with the same suggestions |

- The marks follow the sound chosen for the part and the note length being drawn, and update as the other parts change.
- When an edit to a main part takes away room from notes already written, those notes are not deleted. In Simple view the allocator re-fits them by another way where it can, and reports any it cannot with Undo (`simple-mode.md` section 7). In Pro view they are marked "not heard".
- The state is shown for the part being edited. The three main parts are never hatched: they always have their own channel.

## 4. Which part is the extra one

Each part has a place in the order. The first three own a channel each; the fourth is fitted around them. Simple view's default order is Tune, Bass, Drums, Chords: Chords is the part that takes turns and folds, so the Drums are fitted by taking turns with it, and the room map is shown on whichever part is being edited. Pro view can change the order and the ways each part allows.

## 5. Exactness

The room map comes from the same allocator that makes the exports, so a note in a place with room is heard in every export exactly as in the app (rule 6, "what you hear is what exports"). Later, in Pro view, the Showcase ways (VCH-008) widen the room for music-only .tap files.

## 6. Owed before building

- A board: `desktop-27-simple-room-map.png`, redrawn 23 November 2026 for the whole-song planner, approved by D0k the same day. The Pro lane view is board 6 (approved); its list of ways gains the new free ways when it is redrawn. Then tablet and phone.
- Help text for the three states, each way's plain name and its cost.
- Tests: no note placed in Simple view where the allocator says no room; every note placed is heard in the render; the room map equals the allocator's answer at every step of the test songs.
