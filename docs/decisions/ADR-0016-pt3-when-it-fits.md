# ADR-0016: PT3 for every song that fits it cleanly, and how the fitter decides

**Status:** Accepted (25 November 2026), with D0k's ruling of the same day on what "exactly" means (below: "Exact apart from PT3's own tuning").

**Superseded in part (17 December 2026) by foundation.md:** songs are one kind (tracker cells); whether PT3 fits is read from the cells, and "Simple parts" are labels, not a second kind.

**Requirements:** EXP-012 (as narrowed by D0k on 25 November 2026), FMT-001, VCH-008. Roadmap M5.10. Wording: help text section AC.

## Context

EXP-012 first asked for every song to export to PT3, approximating where PT3's limits forced a change. The same day D0k narrowed it: "every song to PT3 is only for songs that can fit into PT3 cleanly. Our new XAY format is for songs that will need our own play routine and can't fit naturally." So a PT3 file is written only when it plays every frame as the app does; no approximated PT3 is ever written; a song that does not fit is told why and is saved as XAY, .tap or .asm, which carry our own player.

Two kinds of song reach the PT3 exporter:

- **Songs of cells that PT3 can hold as they are** (no notes in a block's parts, inside every PT3 limit). The exporter has written these cell for cell since M2.3 (`docs/specs/pt3-spec.md` section 10). They always fit.
- **Every other song**: blocks with parts (the whole-song planner's frames), and songs of cells past a PT3 limit. For these there are no PT3 cells to copy; only the register frames the app plays.

## Decision

**1. The cells path is unchanged.** A song of cells PT3 can hold is written exactly as before, byte for byte (pinned in `tests/unit/formats/pt3-fit.test.js` for the six real PT3 songs and the five compact test songs). Its tuning and volume-table notes are those of `pt3-spec.md` section 16.

**2. Every other song goes to the fitter, whose target is the app's register frames.** The song is played by the sequencer (the planner's frames for a block with parts), first chip, once (and its loop a second time where the loop carries sound over). The fitter writes those frames as PT3:

1. **Lines and patterns.** The song's rows and speeds are the file's lines; each position is a pattern of at most 100 lines; patterns that come out the same are stored once. A line whose length differs from the one before carries a speed effect.
2. **Envelope starts.** A start the app writes on a line's first frame is written on that line, on every channel that will use the envelope and has not yet been given it (one frame, one start). The envelope period may move by -16 to +15 from the last start on the line of the channel using it (`pt3-spec.md` section 3).
3. **Notes.** Each channel's notes start on lines: on each pattern's first line, where an envelope start is written on the channel, where the channel starts to sound after a silent line, and then either where the sound changes as a new note does or on every line. Both ways are tried for each channel (eight combinations); a file that fits is kept, the smallest if several do.
4. **Samples and ornaments.** A note's sample holds, frame by frame, everything its channel does until the next note: volume (at channel volume 15, through the file's volume table), the tone and noise switches, the envelope switch, the noise period as the line's offset, the envelope period's movement, and the difference between the period and the note table's period. Its ornament holds the whole semitones the pitch moves by. The note is the one most of its frames are nearest to. A note longer than a sample starts again on a line (nothing hears a note start again). A sound that repeats is a loop. Samples and ornaments that are the same frame for frame are stored once, and so is one whose every use plays, frame for frame, what another plays at those frames. Ornaments over 15 are folded into their notes' samples, which then carry the semitones in their offsets.
5. **The check.** The file is read back by our own reader, played by our own sequencer and compared with the target frame by frame. The file is given only when every frame is the same.

**Exact apart from PT3's own tuning (D0k, 25 November 2026).** "Fits PT3 cleanly" is judged by the round trip of `pt3-spec.md` section 10: everything equal frame for frame, except that a tone period may differ from the app's by no more than the leftover tuning error of section 16.1, which the export reports. So the fitter writes each of the app's notes as the table's entry for that note moved by the section 16.1 shift, and keeps in the sample only the frame's own distance from the app's note (a slide or a wobble keeps its shape): a sound played on several pitches needs one sample, not one a pitch. Where the table's pitch plus that distance would leave the allowed error, the frame keeps its exact period. A channel that sounds with the envelope and the tone together (a buzz) keeps its exact tone period, because its tone and its envelope are set to each other and only the tone would move. The report gives the table, the shift and the largest difference in pitch the file was measured to play (`pt3.export.tuning`, `pt3.export.tuning-unmoved`), which the check never lets exceed section 16.1's figure. Where the table is the machine's own tuning (table 2 on the Pentagon), nothing is left over and every period is exact.

**What "the same" means.** A frame is the same when everything the chip can be heard to do is the same: each channel silent in both (volume 0, no envelope) or else with the same volume or envelope use, the same tone and noise switches and the same tone period where the tone is on (or one within PT3's own tuning, above); the same noise period where a channel sounds with noise; and, where a channel sounds with the envelope, the same envelope period with the envelope started on the same frame with the same shape. What is left out cannot be heard: a silent channel's period and switches, a period while its tone is off, the noise period while no channel sounds with noise. The judge is written twice, once in the fitter and once, independently, in the tests.

**3. A song that does not fit is refused, and nothing is written.** The reasons, as help text AC words them:

| Reason | When |
|---|---|
| `pt3.reason.samples` | it needs more than 31 samples |
| `pt3.reason.between-lines` | an envelope starts between lines, or a channel sounds with the envelope before any start is written on it, or the check finds a frame that differs for any other cause (each run of differing frames counts once), named by the part the planner had there |
| `pt3.reason.sample-length` | a single line is longer than a sample can hold exactly |
| `pt3.reason.length` | more than 85 patterns, 255 positions or 65,535 bytes |
| `pt3.reason.showcase` | a faster player rate (VCH-008); the other Showcase ways have no place in the song model yet |
| `pt3.limit.chips` | more than one chip |

No step approximates: there is no merging of samples or ornaments that differ, no moving of a change to a line start, no part left out, no note moved an octave, no long sound shortened onto a loop, no splitting into several files, no Showcase way written the closest way.

**4. Interface.** The PT3 tile is off when the exporter refuses; the ready check (and the Share stage's More formats) says `pt3.export.not-fit`, each reason and `pt3.export.not-fit-next`. The check is made for the song and target on screen and kept until either changes. A song that fits shows `pt3.export.fits` in the ready check.

## Consequences

- No PT3 file the app writes ever differs from what the app plays, apart from what section 16 already reports for songs of cells.
- Under the first, strict reading (every tone period equal), most four-part Simple songs with drums needed more than 31 samples on the 128K and were refused [M: 25 November 2026: listening pieces 27 of 52; the full four-part song 64 samples], because the note tables were made for a clock near 1.75 MHz and on the 128K's 1.7734 MHz each pitch differs from its table entry by its own amount. Under the ruling [M: 25 November 2026, `tests/unit/formats/pt3-fit.test.js`]: on the 128K, 45 of the 52 listening pieces and 3 of 7 Simple test songs fit (the full four-part song among them), with a leftover error of 18 to 22 cents; on the Pentagon, where table 2 is the machine's own tuning, 17 of 52 pieces (made at its clock and frame rate) and 3 of 7 songs fit, every period exact. The songs still refused need more than 31 samples, mostly for sounds whose wobble or slide is in cents and so differs on every pitch.
- Songs PT3 cannot play exactly are carried by XAY (M5.11), .tap and .asm.
- The check costs one more play of the song; it is made once per song and target in the interface.

## Alternatives considered

- **Approximating to fit (the first form of EXP-012):** merging the nearest samples, moving starts to lines, leaving parts out, splitting into files. Not built or shipped (D0k, 25 November 2026).
- **Writing pitches from the note table without the difference in the sample:** first rejected as not "the same" (every note differs from the app by up to 22 to 26 cents on the 128K [M: the table and shift section 16.1 chooses for the listening pieces' notes and for every note from A1 to C7]); adopted by D0k's ruling within section 16.1's reported error, above.
- **Using the tuning allowance for a wobble's shape too** (one sample for a wobbling sound on several pitches): not done; a wobble in cents is a different set of periods on each pitch, which is not PT3's tuning.
- **Changing the sample in the middle of a note, or starting a sample part way through:** possible PT3 commands, but the first rests on a reading no capture has confirmed (`pt3-spec.md` 16.2, reading 13); not used.
