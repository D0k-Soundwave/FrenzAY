# Sound lanes: sounds built from separate looping lanes

Requirement SND-027 (D0k, 3 December 2026, release 1). Status: design for the build; the Pro lane view needs boards approved by D0k before its build.

## 1. What it is

Today a sound is one table of lines (up to 64) with one loop: every line sets volume, tone, noise, buzz and offsets together. A **lane sound** keeps each of those in its own lane, and each lane has its own length and its own loop. Lanes of different lengths drift against each other, so a long, changing sound comes from a few short lanes: a 3-step volume wobble over a 5-step pitch figure repeats only every 15 frames.

Both forms stay. A table sound is a lane sound whose lanes all share one length and loop; the app can turn any table sound into lanes, and any lane sound whose pattern repeats within 64 frames into a table (section 5).

## 2. The six lanes

| Lane | One step holds | Range | Absent means |
|---|---|---|---|
| Volume | loudness, and a slide | 0 to 15; slide none, one step down or one step up | 15, held |
| Switches | tone on, noise on, buzz may sound, buzz restart | four on/off marks | tone on only |
| Pitch | an offset to the note's period | -32,768 to 32,767 periods | 0 |
| Noise | an offset to the noise period | -16 to +15 | 0 |
| Buzz | an offset to the buzz (envelope) period | -128 to +127 | 0 |
| Buzz shape | a buzz shape to write, or none | shape 0 to 15, or none | none |

Each lane has: a **length** (1 to 64 steps), a **loop** (the step it goes back to after its last step) or **hold** (it stays on its last step), and for Pitch, Noise and Buzz a **keep** mark (each step's offset is added to a running total that stays, as a table line's "keep" bit does today).

## 3. How it plays (frame by frame)

- When a note starts, every lane starts at its first step.
- Each frame every lane plays one step, then moves on: to the next step, to its loop step after its last, or stays put if it holds.
- A held step is played again unchanged; with keep, a held step does not add again.
- The six lanes' steps of one frame make exactly the fields of one table line (volume, slide, tone, noise, buzz may sound, the three offsets and their keep marks), and the app's sequencer applies them exactly as it applies a line (`pt3-spec.md` sections 6 and 7): channel volume, effects and ornaments act on top as they do now.
- **Buzz shape:** a step with a shape writes it to the chip that frame, after the note's own buzz settings; writing a shape restarts the buzz. **Buzz restart** writes the current shape again (a restart with no change of shape). Only on a channel whose buzz is on.
- Ornaments stay separate, as now.

## 4. Pro: the lane view

- The Sound stage's sound editor gets a **Lanes** view beside today's table (a switch, Table / Lanes). Six rows, one per lane, each a strip of step cells drawn to scale; each row has its length and loop handles, a Hold switch, Keep where it applies, and a text box.
- **Text entry:** values separated by spaces; `/` before the step the lane loops back to; no `/` means the lane holds its last step. For example `15 12 / 8 6` plays 15, 12, then 8, 6, 8, 6 and so on. Switches are typed as letters (`t` tone, `n` noise, `b` buzz, `r` restart; `-` for none), shapes as numbers or `-` for none.
- Every edit is heard at once (UIX-024) and is one undo step.
- **Every view edits lanes** (D0k, 18 December 2026; foundation.md 1.3): lanes are edited wherever a sound is shaped; Pro has the Lanes view; Simple shows a lane sound on the picture of the sound (SND-031, draw-a-wave.md 7), one strip per lane, with plain controls first and every lane setting (length, loop or hold) under Show more. Simple's makers (Describe it, Shape it, Blend, Thicken, Copy a sound, Draw a wave) may make lane sounds where that is smaller or truer. A lane sound is stored the same whichever view shaped it. Boards first.

## 5. Storing and exporting

- **Project file:** a sound holds either `lines` (table) or `lanes` (six lanes, each with steps, length, loop or hold, keep). Versioned; files are read by their contents (NFR-009).
- **Smallest first (EXP-008):** a lane sound whose frames repeat within 64 lines, with no shape or restart steps, is stored as a table sound wherever that is smaller; otherwise as a lane sound.
- **XAY:** lane sounds are stored as `compact-player-spec.md` section 18 says. The player carries the lane code only for songs that use a lane sound (EXP-011).
- **PT3:** only when every lane sound turns into a PT3 sound exactly (EXP-012); otherwise the song goes to XAY, .tap or .asm, as now.
- **Stream form, WAV, stems, YM, PSG:** unchanged (they carry the chip's values each frame).
- **Imports** (PT3, STC, MOD, MIDI, MusicXML, sound files): table sounds, as now. A sound file may carry lane sounds (SND-011).

## 6. Words

Help text gives the words for the Lanes view before its build (stand-in ids until then).

## 7. Settled at the first board review (3 December 2026, design side)

1. **Table / Lanes is a view switch.** Both views edit the same sound; storage still follows section 5 (smallest first). Table is shown disabled, with its reason, when the sound cannot be written as a table (buzz shape or restart steps, or a repeat longer than 64 frames).
2. **Volume slide in text:** a `+` or `-` straight after a value slides one step up or down on that step (`15 12- / 8+`). On the strip a small up or down arrow sits on that step.
3. **Switches** are typed as one word per step (`tnb`, `tb`, `-` for none).
4. **No Speed for lane sounds:** every lane plays one step a frame, so the Speed row is hidden for a lane sound. Turning a table sound with a speed of n into lanes repeats each line n times.
5. **With Keep on** and a loop that does not add up to 0, the sound never repeats exactly: the line reads "Keeps changing: Keep adds {n} each loop on {lane}".
6. **Text entry:** a change is heard as soon as the text reads as a valid lane (UIX-024); text that does not read keeps the last good lane and marks the box with the reason.
7. Dragging the loop flag or length handle rewrites the text, and typing moves them; Hold on hides the loop flag, Hold off puts it back at the last step. On touch, handles have 44 px targets.

## 8. Settled at the second board review (3 December 2026, design side)

1. A move is edited on the Sound stage, in place of the sound editor, when it is chosen in the Moves list.
2. "Hear on Note / Buzz" and "Every n frames" in the move editor are listening settings only, never stored; the effect cell gives both.
3. The "As heard" strip stays.
4. **Counting:** everything in Pro counts from 0, as the grid's rows and lines do: lane steps, loop steps, frames and table lines (`loop 2`, not `loop 3`, for the third step).
5. An edit in Table view that breaks the lane pattern rebuilds the shortest lanes that give the same frames, with no question; one undo step.
6. Tablet: the project panel docks at the side, pushing the editor, as drawn.
7. Effect codes 7, 8, C and D are shown in the move colour.
8. When Keep makes a sound keep changing, the panel's "Then repeats every" reads "never".
9. The status bar's frame rate shows the machine's own rate (50.02 Hz on the 128K), as everywhere else (ENG-011); the boards' "50 Hz" comes from the older frame.

## 9. Settled after the engine build (3 December 2026, design side)

1. A table sound whose lines that move one lane disagree on keep cannot be shown as lanes: the Lanes view is disabled for it, with the reason "Its lines use Keep differently, so it cannot be split into lanes." Every other table sound can.
2. The project file's layout version goes to 3 for lanes; an older app refuses such a file with its usual message.
3. A song whose lane sound is started part-way (the sound line effect) or whose lanes and a buzz cell meet in one frame goes to the stream form, exactly as the exporter decides; no player code for it.
4. A lane song over NFR-005's 15% is reported as slow by the game export, which offers the quickest player, as for any song.
