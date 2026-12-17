# Simple view: build plan for release 1

> **Current rule (D0k, 17 December 2026; foundation.md overrides this file where they differ):** This plan built Simple around notes stored in a block's parts. That two-kind model is replaced by one song and one format (foundation.md 1.7); what was built is converted by the foundation rework, every frame unchanged. See `docs/design/foundation.md`, which overrides this file where they disagree.

Status: **design-side plan, 23 November 2026.** Order agreed by D0k on 21 November 2026: import and export, then the Spectrum players and .tap, then the Simple view. The first two are done (M4.22, M5). This file turns M4.12 to M4.16 into slices that can each be built, reviewed and pushed on their own. The behaviour is in `docs/design/simple-mode.md`; the words are in `docs/design/help-text.md` sections N and O; the pictures are the approved boards listed in `docs/design/mockups/README.md`.

Figures are marked [M] measured, [P] published, [C] computed, [A] assumed.

## 1. What release 1 leaves out of the boards

D0k, 23 November 2026: the chord track, "Chord for this bar" and "Fill for me" are **release 1** (BGN-007, roadmap M4.26), and Echo is release 1 now that the planner is (VCH-010). Only one thing on the boards stays out:

| On the boards | Release 1 |
|---|---|
| "Add a part" and the extra part row (desktop-21) | Hidden: release 1 has the four parts of the boards; a fifth part comes with v2 |

"Check my song" is release 1 but needs the sound check (M6.3). Its button is hidden until M6.3 is built. The room map board (desktop-27) was drawn without the chord row; the built screen has both, the chord row from desktop-19.

## 2. Slices, in order

Each slice is built at desktop sizes first, with review pictures at 1440 x 900 and 1366 x 768, then stops for review. Touch layouts follow in slice 10. Help ids are those of help text sections N and O; a sentence with no id there gets a `placeholder.*` id and is reported.

| Slice | What | Boards | Roadmap |
|---|---|---|---|
| 1 | **The view switch and the Simple frame.** The View switch (Simple, Pro) in the top bar, remembered. Simple shows four stage tabs (Write, Sounds, Song, Share) and the Simple top bar (Where, Tempo, Key, Metronome, Made for); Pro keeps all seven. One string table with Simple and Pro variants, so a control asks for its id and gets the word for the current view. The "Show more" control, reusable. The label test (`simple-mode.md` section 8). A Simple stage not built yet shows one muted line (`simple.stage.soon`). **Pro stays the default** until slice 3 lands | desktop-19 top area, desktop-21 top area | M4.6 (switch), M4.13 |
| 2 | **Share stage.** "Play on a Spectrum" (.tap for the machine chosen, with its size), "Hear the file", "Share" (WAV until MP3 ships), "More formats" (the Export dialog), "Get it onto your Spectrum" steps for the chosen machine, "Your music is yours". Everything under it is built already | desktop-26 | M4.16 (Share part) |
| 3 | **Piano roll and parts.** The roll for the current block: notes added, moved, lengthened and deleted, each click sounding the note. Parts by name and colour (section 3), shown or hidden. Snap Step or Beat. The Selected note panel: Part, Sound, Length, Loudness, Add movement (Vibrato, Slide in, Fade out). **Scale lock and the Key chooser** with Happy and Sad. Block title, rename, New block. **Simple becomes the default for new users when this slice lands** | desktop-19 | M4.12, M4.14 (scale lock) |
| 4 | **Drum grid and beats.** The grid under the roll, rows from the kit, three loudness levels, the Beats menu (24 beats), Change kit. Drums share a channel with another part (section 3) | desktop-19 | M4.14 |
| 4b | **Chord track and Fill for me.** The chord row over the roll, chord pads that fit the key, chord sets, "Fill for me" writing a bass line and chord part as ordinary notes, the offer to update them when a chord changes | desktop-19 | M4.26 |
| 5 | **Sounds stage.** The library by family with preview on hover or tap, Use for, kits as one choice, badges (uses buzz, uses hiss), Shape it (six sliders) with the live waveform, Make it a chord. The four real-instrument sets and the chip classics | desktop-20 | M4.15 |
| 6 | **Song stage.** The row of named blocks: drag to reorder, pull the edge to repeat, copy, add. One row per part showing where it plays. Repeats from. The This song panel | desktop-21 | M4.13 |
| 7 | **Write tools.** Record with metronome and count-in, Replace or Add, tidy timing on by default with "Keep my timing", tap tempo, play from here and play the selection, Move up and Move down | desktop-25 | M4.14 |
| 8 | **Start and the first lesson.** Start screen with the demo song loaded on first open, style starters, example songs, the seven-step lesson, the four first-run tips | desktop-18, desktop-23 | M4.16 |
| 9 | **Clash fixes.** Automatic fixes with the status-bar line, the list and Undo for each; Pro shows them as warnings. Rules from the design side before this slice starts | desktop-19 status bar | M4.14 |
| 10 | **Touch layouts.** Every Simple screen on tablet and phone in both orientations; the first-tune test at desktop, tablet and phone sizes | tablet and phone boards | M4.7, M4.16 |

## 3. Parts on a three-channel chip

D0k, 23 November 2026: **four parts on one chip is the essential feature.** The boards' four parts (Tune, Chords, Bass, Drums) stand. The allocator moves into release 1 as roadmap M4.23 and uses only the free ways of `docs/research/fourth-channel.md` (VCH-007). In Simple view it is always on and automatic: the user sees four whole parts and never the machinery. Pro view shows where each note went and lets the user choose. Showcase ways come later, to Pro view only (VCH-008).

Order: the listening pieces (`docs/design/four-parts-listening.md`) can be rendered at any time, since the engine exists. The allocator is built after D0k has judged them and **before slice 3**, so the piano roll and the drum grid are built on four parts from the start.

## 4. Size at start-up

Start-up is 616,507 bytes [M, 23 November 2026] against the 1,000,000-byte plan (NFR-002, a guideline). The Simple frame and the piano roll load at start-up, because a new user starts there. The Sounds library and its presets, the Song stage, the Share stage, the beats, the lesson and the example songs load on first use. The demo song loads at start-up. Each slice's report gives the start-up size.

## 5. Content the design side supplies

All of it is CC0 1.0, our own work only (`docs/09-licensing.md`).

| Content | Needed by | Source |
|---|---|---|
| Real-instrument presets and kits | Slices 4 and 5 | `docs/design/presets/real-instruments.md` (written) |
| Synthwave and darkwave sounds, two kits | Slices 4 and 5 | `docs/design/presets/synthwave-darkwave.md` (written 23 November 2026) |
| Chip classics presets and a chip kit | Slices 4 and 5 | `docs/design/presets/chip-classics.md` (written 23 November 2026) |
| 25 beats | Slice 4 | `docs/design/presets/beats.md` (written 23 November 2026) |
| Style starters | Slice 8 | `simple-mode.md` section 5, with chord sets; twelve more in `presets/more-styles.md` (written 26 November 2026) |
| Demo song and thirteen example songs | Slice 8 | Tunes chosen by D0k 26 November 2026 (`demo-and-examples.md` 2 and 2.1); note data being written by the design side |
| Chord sets and Fill for me patterns | Slice 4b | `docs/design/presets/chord-sets.md` (written 23 November 2026; six sets) |
| Clash rules | Slice 9 | `docs/design/clash-fixes.md` (written 26 November 2026, overnight; for D0k's look) |

## 5. Settled at the slice 1 review (23 November 2026)

- **No File menu in Simple view,** as the boards show. Until the Share stage (slice 2) and the Start screen (slice 8), Open, Save and Export are reached by Ctrl+O, Ctrl+S and Ctrl+E, and from the Saved panel; Find anything will list them when command search is built.
- **The status bar** in Simple view shows notices on the left and "Hover anything for help" on the right; the Pro items (theme, edit mode, clock) are Pro only.
- **Where** names the block from its pattern name, or "Block {n}" counting from 1; bars count from 1.
- **Show more** reads "Show less" while open, with the chevron turned up.
- **The View switch** sits in the top bar in Simple view and on the stage bar in Pro view, as each board shows.

## 6. Settled at the slice 2 review (24 November 2026)

- **Wording:** help text section V. "See every format" replaces the board's "Open full export"; the Pentagon gets its own SD card step.
- **At 1366 x 768 and lower:** the stage may scroll, but the "Your music is yours" line stays pinned to the bottom of the stage, above the status bar, so it is always on screen (`simple-mode.md` 2.4). More formats scrolls with the rest.
- **The label test** must catch every form of a Pro-only word, not only the word itself: "Exported" reached the screen in `export.yours.body`.
- **Left out until built:** "Checked and ready" (M6.3) and MusicXML.
- **Second review (24 November 2026):** the pinned line works at 1366 x 768. Give it a 1 px top divider in the panel border colour, so text scrolling under it reads as passing beneath a footer rather than being cut. The label test also covers the Export dialog opened from Simple view, with the wording in help text V.

## 7. Settled at the slice 3 review (25 November 2026)

- **Scale lock starts on** for a new song in Simple view, as the board shows (the roll lists only the key's notes). Pro starts off. Update the test that holds it off so it covers Pro only.
- **The part being edited stands out:** other parts' notes are drawn at about half strength, as on desktop-27.
- **Dotted places** get the board's tinted background, not dots alone, so "Room by a trick" reads at a glance.
- **Loudness slider** fills in the part's colour, never amber (amber means selected, the primary action or the playhead).
- **The Part field** in the Selected note panel is styled as the panel's other fields, not as the browser's own list box.
- **"Use {note} · rides on the bass"** waits until a way that carries a note on the bass's buzz exists.
- **Movement amounts** (Vibrato 25 cents at 5.5 Hz from frame 4; Slide in from 100 cents below over 6 frames) are [A], to be set by D0k's ear with the sound sets.
- **PT3 whenever the song fits** (D0k, 17 December 2026, EXP-012): Save as PT3 is offered for every song whose cells PT3 can hold exactly, whichever view wrote it; a song beyond PT3 in features or capacity gets XAY as the default, with the reason in plain words; an imported PT3 saved as PT3 is not altered.
- **Wording:** help text section X.

## 8. Settled at the slice 4 review (25 November 2026)

- **Readings 1 to 15 accepted,** except 10: **while Drums is being edited,** the Selected note panel shows `drums.editing.panel` with the kit and `drums.editing.hint`, the room legend reads only `drums.always`, and a click on a note in the roll switches editing to that note's part. A click on an empty place in the roll does nothing while Drums is edited.
- **Hit loudness** (strong 15, normal 13, soft 10) and **the main rows of the Chip, Synthwave and Darkwave kits** are [A], to be set by D0k's ear and eye.
- **Browser runs** use `--workers=4` every time.
- **Wording:** help text section Y.

## 9. Settled at the slice 4b review (25 November 2026)

- **Readings 1 to 15 accepted,** except 6: **Fill for me asks before replacing the user's own notes.** Where a bar with a chord already holds Bass or Chords notes the user wrote (not Fill for me's), it asks `fill.replace` first; "Keep mine" fills only the bars without the user's own notes. Undo still reverses either.
- **One chord slot a bar** (D0k, 25 November 2026). A later **"Split this bar"** halves a slot so a bar can hold two chords; its board is `desktop-31-simple-split-bar.png` (approved by D0k on 26 November 2026). desktop-19's eight slots over two bars are read as an example of split bars, not the default.
- **Where Fill for me places notes** (bass roots F1 to E2 since batch 07, section 13; chord roots G3 to F♯4), stab and pulse lengths, and the three borrowed feel words are [A], to be judged by D0k's ear.
- **Label test:** chord names are allowed (`simple-mode.md` section 8).
- **Slice 5 is split:** 5 is the Sounds stage of board desktop-20 (library, preview, Use for, kits, badges, Shape it, Make it a chord, the four real-instrument sets and chip classics). **5b** is Make a sound (desktop-28), after the microphone has been proved working from a folder in Chrome, Edge and Firefox (a short proof, like M0.5).
- **Wording:** help text section Z.

## 10. Settled at the slice 5 review (25 November 2026)

- **Readings 1 to 13 accepted.** Reading 8: the Orchestra and Hand percussion kits wait (they have no snare or hi-hat roles for the grid); reading 9's stand-in names are kept.
- **Sliders** fill in the neutral light tone of the board (`--text-2`), not amber.
- **Toggles that are on** (Make it a chord, Use for) use `--bg-on` with a tick, never amber (`tokens.md`).
- **Withdrawn pending D0k:** Acid bass and Detuned lead (`presets/chip-classics.md`), which use the acid sweep (09) and the buzz beating (08d) he marked Drop. Wobble buzz bass (a gentle buzz vibrato, not the 12% sweep of 08c) stays, for his ear.
- **Shape it's mapping** (reading 4), the Lite versions the design did not give (reading 7) and what is heard on hover (reading 11) are [A], for D0k's ear.
- **Wording:** help text section AA.

## 11. Drum rows and mixing kits (D0k, 25 November 2026)

- **Every kit shows the same five main rows:** Kick, Snare, Hi-hat, Clap, Crash, each played by that kit's own drum or its nearest (beats.md's order). Changing kit never moves the rows. Every other drum stays under Show more.
- **Mix and match on demand:** each row's name is a button that opens a list of that kind of drum from **every** kit (and any drum in My sounds), with a hover to hear. Choosing one swaps only that row; the rhythm and levels stay. Any row can also hold any other drum the user picks ("Another drum…"), not only its own kind.
- **A mixed set** shows as "Custom kit" in the grid's head. "Keep this kit" saves it in My sounds as a kit; Change kit still offers the four kits and the user's kept kits.
- **Nothing breaks:** the planner treats each row by its drum's role (kick, snare, hat, cymbal, tom), wherever it came from, so the noise and turn-taking rules hold. A drum from a kit that uses the buzz follows the one-buzz order.

## 12. Order from here (D0k, 25 November 2026)

1. Batch 07 (settings by ear), then the values adjusted from D0k's marks.
2. The size study (smaller players, smarter data, packing, RAM methods), then XAY 1.5.
3. The microphone proof (before slice 5b).
4. **Every song to PT3** (EXP-012, roadmap M5.10, essential).
5. The Pro grid Ev column (board approved 25 November 2026).
6. Simple slices in the order **6 (Song stage), 8 (Start and first lesson), 7 (Write tools)**; then 5b (Make a sound), 9 (clash fixes) and 10 (touch layouts). Mixing drums and kits (section 11) goes with the next drum work.

## 13. Values set by ear (batch 07, 25 November 2026)

- **Vibrato:** 30 cents at 5.5 a second, from frame 4. **Slide in:** from 200 cents below over 6 frames. **Fade out:** unchanged.
- **Hit strengths:** strong 15, normal 13, soft 10 (kept).
- **Fill for me:** bass roots F1 to E2 (an octave lower); chord roots G3 to F♯4 (kept).
- **Withdrawn:** Wobble buzz bass.
- Shape it's mapping and the kits' main rows were not in this batch; they stay as built until D0k hears them in the app.
