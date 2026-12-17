# Clash fixes (Simple slice 9)

> **Current rule (D0k, 17 December 2026; foundation.md overrides this file where they differ):** Clash fixes are written into the song as real, reported changes with Undo, never applied only at play time (foundation.md 1.4). Check my song changes the cells, and what is stored is exactly what plays. See `docs/design/foundation.md`, which overrides this file where they disagree.

Status: **approved by D0k on 26 November 2026** (written overnight under his standing practice 6, approved on review) (it follows rules he has already approved: `simple-mode.md` section 7, `four-parts.md` section 3 and `planner-rules.md`). Requirements: BGN-011, SND-008, SND-015, VCH-010. Roadmap M4.14 (slice 9 of `simple-build-plan.md`). Figures are marked [M] measured, [C] computed, [A] assumed.

## 1. What a clash is now

The whole-song planner (`planner-rules.md`) already shares the one hiss, the one buzz and the three channels frame by frame, and the room map stops a Simple user placing a note where it cannot be heard. So in Simple a clash can only arise **after** notes are written, when a change elsewhere takes room away: another part is added or lengthened, a sound is swapped for one that uses the hiss or buzz, the tempo or the kit changes, or a block is copied over. The user's notes are never deleted (`four-parts.md` section 3); the planner re-fits them, and slice 9 makes that visible.

A **fix** is any change the planner makes to a note **the user wrote** that the user might hear as different from what they wrote. Only these are listed:

| Fix | Listed when | Not listed |
|---|---|---|
| A note **left out** | Always | |
| A note **moved** in time | Always | |
| A note **cut short** | Cut by more than one step | Drum turns' normal 2-frame attack on the Chords channel (a planner way D0k marked as fine) |
| A note **hopped** mid-note to another channel | Always | |
| A sound **played as its Lite version** | For more than one step on one note | A frame or two lost to a drum |
| A drum **silenced** for losing the hiss | Always | |
| The ways of `planner-rules.md` section 2 rows 1 to 6 (shared chord notes, doubled notes, drum turns, Echo in tails, gaps and rests) | | Never: they are how four parts fit, not fixes |

## 2. The gentlest fix first

When room is taken away from a written note, the planner tries, in this order, and uses the first that works (each step is gentler than the next) [A: the order follows D0k's listening marks, where small timing moves of drums were heard as harmless and lost notes were not]:

1. **The Lite version** of the sound for the frames it loses the buzz or hiss.
2. **Move a drum hit by one step,** earlier or later, onto a step with room. Only drum hits; only one step.
3. **Shorten the note,** never below half its written length, and never a Tune or Bass note below 1 step.
4. **Leave out an Echo note** (as `planner-rules.md` section 3, rule 2).
5. **Hop mid-note,** once at most on one note.
6. **Leave out a Chords note** (the chord keeps its other notes).
7. **Nothing safe works:** a Tune or Bass note is never left out. The note is kept as written, the part that took the room is the one fixed by steps 1 to 6 instead, and if that fails too the list shows the place under "Needs your choice" with the room map's suggestions as buttons.

## 3. What the user sees (Simple)

- **The status line** at the right of the status bar, before "Hover anything for help" (board desktop-19): `simple.adjusted` "FrenzAY adjusted {n} notes so they don't clash", where {n} counts the listed fixes in the whole song. It appears after the change that caused them, stays while any fix is listed, and is a button.
- **The list** (a panel over the status bar, the same width as the Saved panel): one row per fix, newest first, grouped by block. Each row: the part's colour and name, where ("Verse 1, bar 2"), what was done in plain words (section 5 ids), **Hear it** (plays the bar with the fix, then as written where that can be heard, or the room map's view where it cannot), **Show me** (jumps the roll to the place and selects the note), and **Undo**.
- **Undo** puts the user's note back as written and asks the planner for the next gentlest fix of section 2 that does not use the one undone. If none is left, the row moves to **Needs your choice** with the room map's suggestions. Undo never makes a note that cannot be heard in Simple.
- **Needs your choice** rows sit at the top of the list in amber. The status line then reads `simple.adjusted-choice`.
- The list closes with Esc or the close button; nothing in it blocks editing.
- **Check my song** (`simple.check`) opens the same list, with "Nothing to fix" when it is empty.

## 4. Pro view

- Nothing is fixed automatically. The same cases are marked in the grid with the existing `tracker.clash` mark, and the Inspector shows the Fix card as on board desktop-29 ("Fix · Hi-hat cuts the snare short", Hear it, and the gentlest fix of section 2 as its button).
- **Switching views keeps both:** the song stores the notes as the user wrote them, and the planner's fixes are worked out again whenever the song changes, never saved as edits. So switching from Simple to Pro shows the notes where the user put them, marked; switching back applies the fixes again. A fix the user accepted by editing the note becomes an ordinary edit.

## 5. Wording

Help text section AD.

## 6. Tests

- For each kind of fix in section 1, a song that causes it: the planner uses the gentlest step of section 2 that works, the list shows one row with the right sentence, and Hear it plays both versions.
- No Tune or Bass note is ever left out; no listed fix is missing from the list and nothing outside section 1's table is listed.
- Undo restores the written note and the next fix is never the one undone; with none left, the row goes to Needs your choice and the room map's suggestions fix it.
- The song file holds the notes as written; switching Simple to Pro and back changes nothing in the file.
- Each fix rule, broken on purpose, is caught.

**Lighter versions are one row per part (27 November 2026).** When a part plays a sound's lighter (Lite) version because another part has the buzz, the list shows one row for that part and sound, however many notes it covers: `fixes.lite-row` "{part} plays a lighter version of {sound} all through: the chip has one buzz." with **Use another sound**, which opens Sounds for that part. These rows are not counted in the status line's {n}. The songs and starters the app ships use one buzz sound each, so they open with none.

**Tips step aside** while the list or any panel is open.

**When only lighter versions are listed** (27 November 2026): Simple's status bar shows `simple.lite-line` instead of nothing; "See why" opens the list. Lighter-version rows have no Undo; Use another sound is their action.
