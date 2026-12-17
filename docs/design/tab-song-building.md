# Building a song in guitar tab

> **Superseded in part (17 December 2026):** Notation and Tab edit every song, whichever view wrote it; one song structure underneath (foundation.md 1.3). See `docs/design/foundation.md`, which overrides this file where they disagree.

Status: **option A chosen by D0k, 16 November 2026: the first part is in release 1** (section 9). Requirements NOT-006, 007, 009 and NOT-013 to NOT-016 are release 1; NOT-017 and NOT-018 are release 2. **The boards of section 10 were approved by D0k on 30 November 2026** (`docs/design/mockups/README.md`, Guitar tab).

D0k asked on 16 November 2026 for guitar tab as a way to build a song. This document says what that needs beyond what is already planned, and how to split it.

Figures are marked [M] measured, [P] published, [C] computed, [A] assumed.

## 1. What is already planned

`docs/15-notation-and-tab.md` section 4 and requirements NOT-006 to NOT-009 describe Tab as one of five ways to **look at and edit a channel that already exists**: tunings and capo, automatic fret choice, typing a fret number on a string, a tablet fretboard, out-of-range notes marked. Boards: `desktop-16-tab.png`, `tablet-05-tab-fretboard.png`. It is on the roadmap in release 2 (M8), priority "should". It needs the notation drawing of M4.9 first.

That is enough for someone who has a tune and wants to see it as tab. It is not enough for a guitarist who wants to **start with an empty page and write the whole song in tab**.

## 2. What a guitarist needs that the plan does not have

| # | Need | Why the present plan falls short |
|---|---|---|
| 1 | Start a new song as tab | The Start screen offers style starters and the demo song; none opens on an empty tab page with a guitar ready |
| 2 | Chords: several strings at once | A channel plays one note at a time and the chip has three channels. A six-string chord does not fit |
| 3 | Note lengths while writing | Typing a fret number places a note; nothing yet says how long it lasts or how far the cursor moves |
| 4 | Guitar techniques: slide, hammer-on, pull-off, vibrato, palm mute, dead note | Only slides and vibrato are mentioned, and only for display |
| 5 | A guitar sound without visiting the Sound stage | The sound library has guitars and basses (`docs/design/presets/real-instruments.md`), but nothing picks one when a tab part is made |
| 6 | Bring in tab that already exists as text | Most tab on the internet is plain text, six lines of dashes and numbers. Nothing reads it. Guitar Pro import is "later" (NOT-012) |
| 7 | A beginner's form | Simple view has no tab at all |
| 8 | Phone | No phone tab board exists; phones and tablets need portrait and landscape (UIX-021) |

## 3. The hard part: chords on a three-channel chip

A guitar chord is up to six notes. The chip has three channels, and a song usually wants one for bass and one for drums. Four ways to play a chord, all of which the app already has or plans:

| Way | How it sounds | Channels used | Needs |
|---|---|---|---|
| **Strum** | The chord's notes played one after another very fast, over and over, on one channel. The classic chip chord | 1 | An ornament made from the chord's notes. Works today in the song model |
| **Power chord** | Root and fifth only, as one thick sound | 1 | The "Power chord" sound in the Band set |
| **Spread** | Up to three of the chord's notes, one on each channel | 2 or 3 | Free channels on those rows |
| **Shared** | The chord's notes take turns with other parts, moment by moment | none of its own | The virtual-channel allocator (release 2, M8.1, VCH-004 "chord folding") |

**Proposed rule.** A tab part belongs to one channel. A single note plays as a note. A chord plays as a **strum** by default: the app makes the ornament from the frets typed and reuses it wherever the same chord shape comes back. The part has one setting, "Chords play as": Strum (default), Power chord, or Spread. Spread borrows the other channels only on rows where they are empty and falls back to Strum where they are not, with a line in the report. "Shared" arrives with the allocator and is not part of this proposal.

**The limit that follows.** A song holds 15 ornaments [P: `docs/specs/pt3-spec.md` section on limits; `docs/specs/compact-player-spec.md` section 7], and each different chord shape needs one. Fifteen different chord shapes is plenty for most songs [A], but not all. The app counts them, shows the count on the tab part ("9 of 15 chord shapes"), and when the limit is reached says so and offers Power chord or Spread for the extra ones. Nothing is dropped silently.

How fast the strum cycles (one frame a note, or two) is a setting of the sound, as it already is for "Clean guitar" (two frames) and "Power chord" (one frame).

## 4. Writing in tab

**The page.** As on `desktop-16-tab.png`: one tab staff for each tab part, with notation above it if wanted. New: a chord shows as numbers stacked on their strings at one position, and the chord's name above it when the app recognises it.

**Entering notes** (desktop, extending `docs/15` section 4):

| Action | Key or gesture |
|---|---|
| Put a note on the string under the cursor | Type the fret, 0 to 24. Two digits typed quickly make one number (1 then 2 is fret 12) |
| Add another string to the same position (a chord) | Up or Down to the string, type its fret. The cursor moves on only when Right or Enter is pressed |
| Move on by the current step | Right, or Enter |
| Note length | 1 to 5 for whole to 16th, `.` for dotted, as in notation entry (`docs/15` section 5). Sets the step |
| Rest | Right on an empty position |
| Hear what was typed | Every fret typed sounds, as everywhere in the app |

The keys are a proposal [A] and are to be checked against published guitar tab editors before any board is drawn, as the Pro grid keys were.

**Techniques.** Each is typed as a letter after the fret, the way text tab writes it, and each maps to something the song model already has, or is marked as not yet possible:

| Written | Means | In the song |
|---|---|---|
| `/` and `\` | Slide up or down to the next note | Glide to note (effect 3) |
| `h`, `p` | Hammer-on, pull-off: the next note without a fresh pick | A note that carries on from the one before instead of restarting its sound. **Checked 21 November 2026: the song model cannot hold this yet.** It needs a "carry on" mark on a note (a small change to the model and the sequencer), the PT3 export turning it into an ornament change or sample and ornament positions (exact only for some instruments), and a flag in the compact player's data. Release 2, as planned; until then shown and played as an ordinary note |
| `~` | Vibrato | A vibrato version of the part's sound (vibrato is drawn in the sound, not typed as an effect) |
| `PM` | Palm mute | The "Muted guitar" sound for those notes |
| `x` | Dead note | A short noise click |
| `b` | Bend | Slide up (effect 1) for the length of the note. A real bend-and-hold is not offered: the chip cannot do it within one note |

**Sound.** Making a tab part chooses a sound from the library by itself: "Clean guitar" for a guitar part, "Bass guitar (fingered)" for a bass part. One click changes it (Overdriven, Nylon, Steel-string, Picked bass). This depends on the sound library of M4.15.

**Range.** As planned (NOT-009): a note the tuning cannot reach is marked and listed; the song is not changed.

## 5. Starting from tab

On the Start screen, beside the style starters: **"Write in guitar tab"**. It makes a new song with a guitar tab part on one channel, a bass tab part on the second, a drum kit on the third, a tempo of 120, and opens Write in Tab view. In Simple view the drum grid stays below the tab, as it does below the piano roll.

## 6. Text tab in and out

**Paste or open text tab.** The reader finds groups of six lines (four for bass) that look like strings: a string name or nothing, then dashes, fret numbers and technique letters. It reads the tuning from the string names when they are there.

Text tab does not say how long notes last. The reader takes **each character column as one step** and asks one question before bringing it in: "How many columns make one beat?", with a guess already filled in from the bar lines when the tab has them. The result opens as a tab part and is ordinary notes from then on. Anything it could not read is listed in the import report, by line.

**Copy as text tab.** The reverse: a tab part written out as six lines of text, for sharing on a forum or in a message.

**Guitar Pro files** stay as planned: later, by NOT-012 and ADR-0010.

## 7. Simple view, tablet and phone

- **Simple view:** a "Guitar" way to write beside the piano roll. A picture of the fretboard; tapping a string at a fret adds the note. A row of **chord buttons** (the chord set of the song's key: for example Am, F, C, G) adds a whole chord with one tap. No fret numbers need to be typed. Plain words throughout: "string", "fret", "chord", "strum".
- **Tablet:** the fretboard of `tablet-05-tab-fretboard.png`, with chord buttons added. Portrait and landscape.
- **Phone:** one tab part at a time, fretboard below. Portrait and landscape. No board exists yet.

Strum patterns (down, down-up, and so on, repeated along a bar) belong with the chord track and "Fill for me" (BGN-007, release 2) and are not part of this proposal.

## 8. Requirements (now in `docs/01-requirements.md`, 16 November 2026)

| Id | Requirement |
|---|---|
| NOT-013 | A tab part can hold chords. "Chords play as" Strum, Power chord or Spread; ornaments made and reused automatically; the count of chord shapes is shown against the limit |
| NOT-014 | Tab entry with note lengths and the technique letters of section 4 |
| NOT-015 | "Write in guitar tab" on the Start screen; a tab part chooses its own guitar or bass sound |
| NOT-016 | Text tab: paste or open, with the columns-to-a-beat question and an import report; copy a tab part as text |
| NOT-017 | Simple view guitar entry: fretboard and chord buttons, on desktop, tablet and phone, portrait and landscape |
| NOT-018 | "Shared" chords through the virtual-channel allocator |

## 9. How to split it: the decision for D0k

| | Option A: first part in release 1 | Option B: all in release 2 | Option C: all in release 1 |
|---|---|---|---|
| Release 1 gets | Tab mode (NOT-006, 007, 009, moved forward from release 2), chords as Strum and Power chord (NOT-013 without Spread), entry with lengths and slides (part of NOT-014), start from tab (NOT-015), text tab in and out (NOT-016) | Nothing new | Everything in section 8 except NOT-018 |
| Release 2 gets | Spread and Shared chords, the other techniques, Simple view guitar entry, phone, Guitar Pro | Everything | NOT-018, Guitar Pro |
| Cost to release 1 | Four roadmap tasks after M4.9 (notation drawing), and five new boards [A: counted from this document, not measured] | None | About twice option A, and nine or more boards [A] |
| Risk | Tab in release 1 is desktop and tablet Pro only; beginners get it in release 2 | A guitarist cannot use release 1 the way they think | Delays release 1 noticeably |

**Decided: option A (D0k, 16 November 2026).** A guitarist can write a whole song in tab from the first release, with chords, and bring in text tab from anywhere. The parts that need the allocator or many new boards wait for release 2, where the allocator already is. It keeps release 1 from growing much, and every piece of it builds on work already on the roadmap.

## 10. Boards needed before anything is built (each needs D0k's approval)

Option A: (1) Write in Tab view with chords, chord names and the "Chords play as" setting (a redraw of `desktop-16-tab.png`); (2) the same at 1366 wide; (3) the Start screen with "Write in guitar tab"; (4) the text tab dialog with the columns-to-a-beat question; (5) tablet Tab with chords, portrait and landscape.

Release 2: Simple view guitar entry on desktop, tablet and phone in both orientations; phone Tab.

## 11. To settle before the boards

- Check the proposed keys against published guitar tab editors.
- Ask the implementer whether the song model can hold a note that does not restart the sound (hammer-on, pull-off).
- Measure how a strummed chord sounds at one and at two frames a note with the "Clean guitar" sound, by ear, once the sound library can render a preset.
- Decide the wording of every new control in `docs/design/help-text.md` before it is built.

## 12. Tests to write with it

- Chord to ornament: the same shape gives the same ornament; a sixteenth shape is reported, not dropped.
- Text tab: round trip (copy as text, paste back, same notes); a tab with no bar lines; a bass tab; an unreadable line is reported by number.
- Start from tab: the first-tune browser test, done in tab, makes sound and a valid Spectrum file.
