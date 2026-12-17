# Draw a wave (SND-025)

Status: **approved by D0k, 30 November 2026,** from the working prototype; the tools are Pick, Blocks and Line (no freehand, D0k, 11 December 2026). D0k asked for it on 30 November 2026 ("can these be done graphically so the user can draw the sound and the tool works out the best way to get it from the chip?"). **Revised by D0k, 11 December 2026** (sections 6 to 9): Draw a wave also draws how the sound changes over its length; drawing is by blocks, never freehand (there is no Freehand tool); the tone's one cycle has three modes, Pick, Blocks and Line; one picture of the sound with handles on every sound screen; every native way the chip makes sound on these screens. The sound picture boards were approved the same evening. Sections 1 to 5 stand where these do not change them.

Figures are marked [M] measured, [P] published, [C] computed, [A] assumed.

## 1. What the user does

1. In Make a sound (Simple) or the Sound stage (Pro), choose **Draw a wave**.
2. A box shows one cycle of a wave. Start from **Square**, **Sawtooth** or **Triangle**, pick one of the chip's real choices (**Pick**), fill blocks (**Blocks**) or draw straight lines (**Line**), with a finger, pen or mouse (section 6.2).
3. When they lift the finger, pen or mouse, the drawing **settles into the chip's closest copy**: the line moves over about a quarter of a second [A] from what they drew to the shape the chip will actually play, and that shape loops at the chosen note. The box only ever shows what the chip plays (D0k, 30 November 2026: "no disconnect between what you see and what is played"). What they drew stays as a faint outline until the next stroke, and **How close** says how near the chip got to it, the same score as Copy a sound.
4. The next stroke starts from the settled shape. Undo takes back the last stroke and its settling together.
5. A line says what the chip uses: for example "Sawtooth down buzz, following the note · uses the one buzz". Under it, the next two choices with their scores, for example "Square tone · 41%". Choosing one redraws the box as that way's shape and plays it.
6. **Use it** and **Keep in My sounds**, as in Copy a sound. Describe it and Shape it then work on the result over time (fade, wobble and so on).

### 1.1 Settling in each tool

- **Line:** the whole cycle settles when the stroke ends.
- **Blocks:** the grid is the chip's own: 16 rows are the chip's 16 volume levels, spaced as it plays them [P: the AY's 16-step logarithmic volume curve], and each column is a step of the shape. After a change, the columns settle to the chip copy's heights, and a column that the chosen way cannot hold moves to the nearest one it can.
- **Starts:** already the chip's shapes, so nothing moves.

The drawing sound ("Your drawing") is not offered: only the chip's copy is ever played.

## 2. What the chip can offer for one cycle

| Way | Sounds like | Cost |
|---|---|---|
| Tone (square, 50%) | Hollow, reedy | Nothing special |
| Buzz shape 8 or 12, following the note | Sawtooth: bright, raspy | The one buzz [P: the AY has one envelope generator] |
| Buzz shape 10 or 14, following the note | Triangle: soft, round | The one buzz |
| Tone and buzz together on one channel | Sharper, "sync" sounds that change with the ratio of the two pitches | The one buzz |
| Tone with hiss | Breathy | The hiss is shared by all three channels |
| Tone at an octave or fifth set against the buzz | Thicker colours | The one buzz |

The drawing is compared with each way at the note chosen, by how its overtones line up (the same comparison Copy a sound uses for tone colour). The best match wins. When the best uses the buzz and the song already uses the buzz on another part at the same time, the planner's usual Lite stand-in applies, and the line says so.

## 3. Limits said plainly

- A drawing can only be matched, never played exactly: the chip makes a square and eight buzz shapes, nothing else. How close tells the user how near it got.
- High notes in buzz sounds go a little out of tune (the buzz's pitch steps are coarse), so the score is worked out at the note chosen, and the line warns above the range where the error passes 15 cents [A: the tuning warning of the figures register].
- Playing a drawn wave exactly, as a sample, is the v2 digital part (M8.1, Showcase files only). It is not offered here. Free-drawn cycles that the chip plays as drawn need timers inside a frame and are v2 (ENG-014; D0k, 11 December 2026).

## 4. Engine work

The drawing becomes a short recording (one cycle repeated at the note), and the Copy a sound analysis finds the recipe, with the "ways" of section 2 added to its candidates. Nothing new is shipped at start-up: it loads with Make a sound.

## 5. Tests to write with it

- The Square, Sawtooth and Triangle starts are drawn as the chip plays them (Sawtooth and Triangle curved and stepped, from its 16-level volume curve). Each comes back as its own way at 90% or more [A target; measured 92 to 99 at C3 and C4, 30 November 2026]. A straight-line triangle scores lower (50 to 64 [M]), because the chip cannot play one exactly.
- A drawing between two ways scores both, the better one first.
- The result plays the same in the app, in WAV and on the Spectrum players (one engine).
- A song that already uses the buzz on another part gets the stand-in, and the line says so.

## Pro: Use it (ruled 30 November 2026)

An instrument cannot hold a buzz below the note, so when the best way is an octave or fifth way, Use it gives the instrument the closest way it can hold and says so (`draw.used.near`, help text W.16). Keep in My sounds is Simple only.

## 6. How the sound changes (D0k, 11 December 2026, release 1)

### 6.1 Strips of blocks

Draw a wave also draws how the sound changes over its length: its **loudness**, its **pitch** and its **hiss**, each on its own strip under the one cycle. The chip plays every strip exactly as drawn, because each strip is a grid of blocks the chip can play: one column is one frame (a fiftieth of a second on the 128K), and each row a value the chip has (16 loudness levels, pitch steps, 32 hiss settings). Nothing is drawn freehand (D0k, 11 December 2026, 22:23). A **straight-line helper** fills the blocks between two points, and **ready-made shapes** fill a strip at once (among them Punch, Fade, Hold, Tail and Drum hit).

### 6.2 The one cycle of the tone: Pick, Blocks and Line

The one cycle keeps three ways to set it (D0k, 11 December 2026, 23:07), each settling to what the chip can really play:

- **Pick**: the chip's real choices as cards, each drawn as the chip plays it (the square, the buzz shapes, the square with the buzz, hiss, and the More page of section 8).
- **Blocks**: the board of section 1.1; the columns settle to the nearest real choice.
- **Line**: straight lines; the cycle settles to the nearest real choice when the stroke ends.

There is no Freehand tool. A cycle drawn freely and played exactly as drawn needs timers inside a frame and is v2 (ENG-014).

## 7. One picture of the sound, with handles (D0k, 11 December 2026, release 1; SND-031)

- **Every shaping screen.** Wherever a sound is shaped (Shape it, Make a sound, the Instrument studio, the sound effects designer), every slider and value is shown on a picture of the sound and can be changed there. Moving a slider moves the picture; dragging a handle on the picture moves the slider. Both ways, at once.
- **Shapes by hand.** The shapes on the picture can be dragged and redrawn by hand, in blocks (section 6.1). The sliders and values change to match wherever they can describe the result; a shape the sliders cannot describe is kept as drawn, and the sliders show that they no longer describe it.
- **Strips and one composite.** Each shape has its own strip (loudness, pitch, hiss, and where the sound has them the buzz pitch and the square's on and off steps). One composite picture shows the whole sound as the chip will play it, with **Play** to hear it.
- **Labels never meet.** Each strip places its own labels first, then each handle's tag in the first free place inside the strip.

Boards first; nothing is built until the boards are approved.

## 8. Every native way the chip makes sound (D0k, 11 December 2026, 23:37, release 1; SND-032)

The sound screens offer every way the AY makes sound by itself or with one register change a frame: 38 ways, counted against the chip's data sheets and the engine, and three more found by the AY and YM research of 12 December 2026. The ones these screens did not show before:

| Way | Where the user meets it |
|---|---|
| The buzz that plays once and stops: Falls once; Rises once, then silent; Rises once, then holds; Falls once, then loud | The More page of Pick, with a **Takes** handle for the length in seconds; a **Plays once** switch on Blocks and Line |
| A buzz a little out of tune (a slow beat), and an octave or a fifth below, on every repeating buzz shape | A "The buzz sits" row (At the note, An octave below, A fifth below) and a **Beat** choice; Pro: the ratio and Detune |
| The buzz at a free ratio to the note: bells, metal, ring-like sounds (research, 12 December 2026) | **Bell** and **Metal** in that row, and a line on the Buzz pitch strip dragged to any distance below the note; Pro: **Free** and the ratio typed |
| The buzz started again partway through a sound | Markers on the picture ("Start the buzz again"), each a handle: add, drag, drag off to remove |
| The buzz shape changed partway (research, 12 December 2026) | A marker's own shape ("Same shape", or another shape) |
| A slow buzz as tremolo or a swell | Slow buzz cards on the More page, with **How fast** |
| Sweeping the buzz's pitch, in Simple too | A **Buzz pitch** strip with a Sweep handle |
| A plain level click: no tone, no hiss, the level is the sound | The **Level only** card; the Loudness strip is the sound |
| The tone and the hiss switched on and off step by step: the chip drum (research, 12 December 2026) | A **Square** strip (Pro: Tone) of on and off blocks, off blocks on the Hiss strip, and the **Drum hit** shape |

**The YM2149.** On a song whose chip is set to the YM2149 (the song's chip, not the machine: no release 1 machine carries a YM as standard), every buzz picture is drawn in 32 steps: the repeating buzz, the slow buzz, the buzz that plays once, buzz with hiss and buzz with the square, and the buzz drawn on the Loudness strip. The levels the user sets stay 16 blocks, and the Loudness strip says that low levels are quieter on a YM. Pitch, the buzz's tuning and hiss are the same on both chips, so there is no YM tuning control.

**Not offered.** A very high square used as a quiet steady level (how it sounds on a real 128K is not measured, so the app could not promise it plays as heard), and the YM's in-between envelope levels (no source uses them). Ways that need timers inside a frame (samples, sync-buzzer, SID-style voices, pulse width, faster players) are v2 (ENG-014).

**What the build needs first.** A part's sound must be able to hold the buzz that plays once, level only, restarts with a shape and the tone switched under the buzz (SND-033). The rest is screen work over what the engine already plays.

## 9. Copying a drawn wave (D0k, 11 December 2026, release 1)

The whole drawn wave of a sound (its cycle and its strips) copies and pastes onto another sound, by the clipboard keys and menus of `docs/design/interaction.md` 1.3. A part of a wave does not copy (EDT-026).
