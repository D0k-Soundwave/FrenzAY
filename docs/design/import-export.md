# Import and export, first part

> **Current rule (D0k, 17 December 2026; foundation.md overrides this file where they differ):** A .xay is not export-only: it loads back as the same song in every view, with the Simple labels in an optional section that the machine exports (.tap, .asm, binary) leave out (foundation.md 2.3). The Pro-only and Simple-only wording of any export below does not limit a song to one view. See `docs/design/foundation.md`, which overrides this file where they disagree.

Status: **approved by D0k, 21 November 2026.** Ready to build after M4.1, in the order of section 7. D0k agreed the order on 21 November 2026: import and export through the File menu first, then the Spectrum players and .tap (M5), then the Simple view.

Requirements: FMT-001, FMT-002, FMT-007, EDT-005, EXP-004, EXP-008, ENG-011. Board: `desktop-09-export.png` (approved 12 November 2026 as an interim design). Wording: help text C (export section) and section S.

Figures are marked [M] measured, [P] published, [C] computed, [A] assumed.

## 1. What this step gives the user

- **Import a PT3 file** and edit it as a song.
- **Export** the song as PT3, PSG, YM, VGM or WAV, for 128K or Pentagon timing.
- Nothing yet for the Spectrum itself: .tap and .asm come with the players (M5), .nex in v2, MP3 and MIDI in v2.

## 2. Import

- **File, Import…** opens the browser's file picker for `.pt3`. A project file chosen here is simply opened, as File, Open… would.
- The imported song opens as a new song, named from the file's title (or the file name when the title is empty). The song being left stays under "Carry on", as with Open (saving.md 5).
- **What the import changed** is shown once, if there is anything to say: a dialog titled `import.report.title` listing the sentences from help text Q.1, Q.3 and the like, each on its own line, with **OK**. If there is nothing to say, the status bar says `import.done` and no dialog opens.
- A file that is not PT3 or is damaged: the status bar says `import.failed` with the reason. Nothing else changes.

**PSG, YM and VGM are not imported as songs.** They are recordings of the chip's registers, frame by frame, with no notes, patterns or instruments to edit. Turning one into an editable song is the "YM import" conversion of v2 (M8.5, FMT-008). Their readers stay in the app for the tests and for that later work. Choosing one in Import says `import.recording`.

## 3. Export

The dialog follows `desktop-09-export.png`, with these differences:

| On the board | In this step | Why |
|---|---|---|
| Title "AY Music Creator" in the top bar | The name from the identity file | The board predates the name |
| ".ay · Player + song" tile | **Removed** | Withdrawn (FMT-004) |
| ".tap", ".asm" tiles | **Shown switched off, with `export.coming`** | Need the players (M5) |
| "Spectrum Next" target and ".nex" tile | **Not shown** | v2; the Next stays out of the target picker until then |
| "2 · How will it be used?" (Game-safe, Showcase) | **Not shown** | Only means something for the Spectrum players (M5, EXP-002) |
| MP3, MIDI tiles | **Shown switched off, with `export.coming`** | v2 |
| "Fits: 6.2 KB song + 1.9 KB player" | **Not shown** | Spectrum files only (M5) |
| "Plays at 50 Hz on 128K timing" | "Plays at 50.02 Hz on 128K timing" | ENG-011 |

**Targets:** ZX Spectrum 128K (default, ENG-010), Pentagon, PC. The target sets the frame rate and the chip clock written into PSG, YM, VGM and WAV. "PC" uses 128K timing and leaves only the PC files available: PT3, PSG, YM, VGM, WAV.

**Files ticked by default:** .tap and WAV for the 128K and Pentagon targets, PT3 and WAV for PC (changed 22 November 2026, now that .tap exists) [A: what most people will want]. The choice is remembered for the next export.

**Per-file details**, shown under a ticked tile only when it has a choice:

| File | Choice | Default |
|---|---|---|
| PT3 | none: the version and note table are chosen as `pt3-spec.md` 16.1 says, and the ready check says what was done (`pt3.export.*`) | |
| YM | none in this step: always a compressed archive (FMT-002). The unwrapped form is a later option | |
| WAV | **Bits:** 16 or 24. **Times through the loop:** a number field. **Fade out at the end:** a tick box (EXP-014, D0k, 3 December 2026) | 16 bits; 1 time (then the last number typed); fade off |
| PSG, VGM | none | |

WAV is always stereo in the song's own spread (ENG-004), at 44,100 samples a second [A: the common rate for sharing; to be checked against what the WAV writer already defaults to].

**Ready check:** the timing line, then every sentence the chosen exports will give (PT3 tuning and volume, VGM text, WAV clipping), worded from help text Q. A sentence that means something will not sound the same is amber; the others are plain.

**File name:** the song's name made safe for a file name; each file gets its own ending.

**Export {n} files:** writes the ticked files.
- One file: the save dialog where there is one, else a download (as Save does).
- Several files: in Chrome and Edge, **ask for a folder once** and write them all there, if the browser lets a page do that from a folder [A: the implementer measures it]. Otherwise one download each.
- Afterwards the status bar says `export.done` (or `export.downloaded` when they were downloads).

**Ctrl+E** exports again with the same settings, without the dialog, as the board's status line says. Measured with the key check first; if a browser keeps Ctrl+E, it is reported and the board's line changes.

**What is exported is what you hear** (principle 2): every file comes from the song as it is now, through the same sequencer and renderer as playback.

### 3.1 The user's choice always wins (D0k, 26 November 2026)

D0k: "the user should always be able to override the choice. If the user wants to export all work in a set format this should be an option and remembered in the settings."

- **Per export (Pro view):** the .tap and .asm tiles' details row gains **Form · Smallest / Compact (XAY) / Stream**, default Smallest; the .asm row keeps **Player · Smallest / Quickest**. A form the user picks is used even when it is larger, and the ready check says how much larger (`export.form-chosen`).
- **For all work (Settings, both views):** a "Files" section in Settings holds **Spectrum song form** (Smallest, Compact (XAY), Stream) and **Files to export** (the tiles ticked by default, per target). Both are remembered on this device (the app's own storage, like the other settings) and used by every export, by Ctrl+E and by Simple view's Share stage, until changed. The Export dialog's per-export choice overrides the setting for that export only.
- **When the chosen format cannot hold a song** (a song PT3 cannot play exactly, EXP-012; a song the compact form cannot hold, such as an envelope restarting between lines), nothing is changed silently: the tile says why (`pt3.export.not-fit`, `export.form-cannot`) and offers the nearest that plays the song exactly, which the user picks with one click. With a setting of PT3 for all work, such a song is the one exception the dialog asks about.
- **Smallest stays the default** for everyone who changes nothing (EXP-008).

## 4. Simple view

Simple view's Share stage (`desktop-26`) has "Play on a Spectrum" and "Share". "Share" is WAV until MP3 exists; it has the same "times through the loop" field and "Fade out at the end" tick box as Pro, with the same starting values (EXP-014, D0k, 3 December 2026). "Play on a Spectrum" waits for M5. Both come with the Simple view; nothing to build for them in this step.

## 5. Not in this step

.tap, .asm and their player choice (M5); Game-safe and Showcase (M5); .nex (v2); MP3, MIDI, Vortex text, .aks, .fur (v2); importing recordings (v2); the unwrapped YM option.

## 6. Tests to write with it

- Import a PT3 from the six test songs: the song plays and equals the reference recording, as the format tests already prove; the report dialog lists the expected sentences for the songs that have any.
- Import a damaged PT3 and a PSG: the right sentence, nothing else changes.
- Export each file from the dialog for each target, and read it back: the same frames as the song, at that target's rate.
- WAV options give the expected length and bit depth.
- Several files: one folder question where allowed, else one download each; the remembered choice.
- Ctrl+E repeats; the key is measured first.
- From a folder and from a web address, in Chrome, Edge and Firefox.

## 7. Order of building

1. The loader for files that load on first use (M4.17, review finding 12): the importers and exporters load when Import or Export is first chosen.
2. Import with its report.
3. The Export dialog and the five PC files.
4. Several files at once, the remembered choice, Ctrl+E.

Review pictures after step 3: the Export dialog with PT3 and WAV ticked at 1440 x 900 and 1366 x 768, and the import report for one of the test songs.

## 8. Settled at the first review (22 November 2026)

- **WAV clipping** is reported in the status bar after the export, not in the live ready check: making the WAV takes about 2 s for a 2.5-minute song [M], against 10 to 15 ms for the other four files together [M].
- **While a WAV is being made** the status bar says `export.making`, so the 2-second pause is explained. Moving the work off the page's thread is for later.
- **"Fade out at the end"** fades over the last 10 s, or over the whole last pass of the loop if it is shorter [A].
- **Section numbers** follow the sections shown: "2 · Files" in this step.
- **Reasons** in `import.failed` and `export.cannot` are the reader's or writer's own sentence.
- **The Export dialog's styles and wording load with it**, on first use, not at start-up (plan for the 1,000,000-byte target, NFR-002).
- **Closing the Export dialog without exporting keeps nothing**: the remembered choice and Ctrl+E always mean the last real export (22 November 2026).

## 9. MIDI and MusicXML (29 November 2026)

- **File, Import…** accepts `.pt3`, `.mid`, `.midi`, `.musicxml`, `.mxl` and `.xml` (a `.xml` that is not a score is refused with the reason), and the project file. The report dialog of section 2 shows the MIDI or MusicXML report lines (help text Q and W.5). The picker's hint is `import.formats`.
- **Export:** a **.musicxml** tile (`export.fmt.musicxml`) beside the WAV tile, for every target, ticked off by default and remembered like the others (3.1). It writes an uncompressed `.musicxml` file. The MIDI tile stays switched off with `export.coming` until MIDI export is built.
- **Simple:** not on the Share stage; reached through "Show more" in the Export dialog, as the other PC files are.

## 10. Copy a whole song from a recording (approved by D0k, 1 December 2026)

CNV-006, M4.28. The engine is built (`src/conversion/copy-song.js`); this is its screen. It reuses the Copy a sound board's parts (`desktop-28`) so nothing new has to be learnt.

1. **Where it starts.** File, Import… also accepts recordings (`.wav`, `.mp3`, `.ogg`, `.flac`, `.m4a`, what the browser can decode); the Start screen gets a card "Copy a song from a recording" (`start.copysong.*`) in Simple and Pro. Choosing a recording opens the Copy a whole song dialog; it never replaces the open song until **Make the song**.
2. **The dialog**, top to bottom (desktop 960 px wide; a full sheet on tablet and phone):
   - The recording as a strip with its waveform, a playhead and two trim handles (as Copy a sound); **Play** and the length chosen ("0:30 of 3:12"). The whole recording is chosen at first; trim it to copy part. A note under it: "Longer recordings take longer to copy." There is no length limit (D0k, 1 December 2026).
   - **What to listen for:** the four parts as chips, all on: Tune, Chords, Bass, Drums. Turning one off leaves that part empty.
   - **Made for:** the machine (128K first), as in the Export dialog.
   - **Make the song** (primary). While it works, a progress line with Stop ("Listening for the tune…", "… the bass…", "… the drums…").
3. **The result** opens as a new song (the song being left stays under Carry on, saving.md 5) with the **report** on top, the import report of section 2 with its sentences (help text W.4 and W.21) and its buttons: **Listen to both** (the recording's chosen part and our song, one after the other, as Copy a sound), **Add drums anyway** when offered, **Undo** (back to the song before), **OK**.
4. **Simple and Pro** see the same dialog; Pro's report adds the figures (tempo heard, key heard, notes per part, How close).
5. Nothing is uploaded; everything happens on the computer (NFR-006).

6. **Repeats are reused** (D0k, 1 December 2026): the song made reuses its patterns wherever the music repeats. Bars and blocks whose notes come out the same are one pattern played again in the order; a repeat that differs only by notes the recording's noise put there (2 notes or fewer in a block [A]) is played as the same pattern too, and the report says so with **Keep every repeat as heard**. Sounds, arpeggios and drum patterns that come out the same are shared the same way. The report says how many patterns the song uses and how many repeats were found.

Boards (approved through the mock-up shown in chat, 1 December 2026; the build's screenshots become them): `desktop-41-copy-song` (the dialog, a recording trimmed to 30 s, all four chips on), `desktop-42-copy-song-report` (the new song with the report open), and their tablet and phone forms after the desktop is approved.

## 11. The song's loop: start and end set by the user (EXP-014, D0k, 3 December 2026)

1. **Every song has a loop.** It has a start and an end, both set by the user on whole rows (Simple: on block edges in Song, and inside a block on the roll's ruler; Pro: in the order list and on the grid's row numbers). A new song loops from its start to its end. The app never moves them by itself; a change that would put the end before the start is refused with a line saying why.
2. **What plays.** Live playback plays the song from the start; on reaching the loop end it goes back to the loop start, for ever, until Stop. What lies after the loop end (an outro) is heard only where a number of times is given: in the WAV and stems, after the last time through the loop.
3. **WAV and stems.** One time through plays the song from its start to the loop end; each further time adds the loop once more; then the outro, if there is one; then the fade, if "Fade out at the end" is ticked (section 5). Its length is shown beside the field before export [C: start to loop end, plus (times - 1) x loop length, plus the outro].
4. **Files that loop for ever** (PT3, .xay, .tap, .asm, game binary, PSG, YM, VGM): they hold the song from its start to the loop end and loop back to the loop start, as their players do at their end. The outro is left out of them, and the ready check says so in one line where there is an outro ("The part after the loop end is not in this file: it plays only in a sound file."). No new player feature is needed: each of these forms already loops from its last position to a loop position.
5. **Rule 7 holds:** live playback and every file loop at the same frames. A loop end that falls inside a row is not possible (rows are whole); one inside a block cuts that block at the row for the files of point 4.
6. **Stored in the project file** with the song (loop start and loop end as positions and rows); an older project with only a loop position gets the loop end at the song's end.

Figures: none new. The 10 s fade length stays [A] (section 5).


## 12. One Open, one Save (D0k, 5 December 2026, release 1)

D0k: Import and Open are one function; Save and Export are one function. This section overrides sections 2 to 4, `saving.md` 5 and 6 and `menus.md` wherever they differ. Boards: drafts to be approved by D0k before it is built.

### 12.1 Open

1. **File, Open… (Ctrl+O) takes every file the app can read:** the project file, `.pt3`, `.mid`, `.midi`, `.mod`, `.musicxml`, `.mxl`, `.xml`, and recordings (`.wav`, `.mp3`, `.ogg`, `.flac`, `.m4a`, what the browser can decode). **File, Import… is removed.** The Start screen's cards and Simple's buttons that bring a file in all call the same function.
2. **A file dropped anywhere on the window is opened the same way,** on every stage and over every dialog. The browser never takes the file.
3. A project opens as it is. Any other song file becomes a new song, named from its title or file name, with its report of what was changed shown as now (the Convert stage in Pro, the short report in Simple). A recording opens the Copy a whole song dialog as now. The song being left stays under "Carry on".
4. **Open recent** lists every file opened or saved, of any type, with its type shown.

### 12.2 Save

1. **File, Save as… (Ctrl+Shift+S) is the one place every file is written.** It is the Export dialog of section 3 with one more tile, placed first: **Project file · keeps everything** (ticked when the dialog is first used). The other tiles, their details, the target, the ready check, the file name and the folder rule are as sections 3 and 3.1. The button reads "Save" (one file) or "Save {n} files". **File, Export… and Ctrl+E are removed.**
2. **File, Save (Ctrl+S) saves again** what Save as last wrote for this song: the same types, to the same files where the browser lets the app write in place, else by the same route as before. A song never saved opens Save as.
3. **Only the project file keeps everything.** After a save that did not include it, or when the song has changed since the project file was last written:
   - the top-bar indicator reads `saved.partial` and is amber, never plain "Saved";
   - the leave warning and the reminder to save a file (`saving.md` 8 and 10) treat the song as not saved to a file;
   - the browser's own copies (`saving.md` 3) carry on unchanged.
4. **When a type cannot hold the song any more** (a PT3 that no longer fits, section 3.1), Save does not write it silently wrong: it says why in the dialog, as the tile does, and offers the project file and the nearest type that plays the song exactly.
5. **Pro's Export stage and Simple's Share stage stay,** as the same function shown as a page: the same tiles (the project file among them), details, ready check and size report, from the same code. Share keeps its two plain choices ("Play on a Spectrum", "Share") and gains a third, first: "Keep working on it later" (the project file). Settings, Files (section 3.1) now includes the project file in "Files to save".
6. **Words** change from "export" to "save" wherever the user reads them (help text BJ). Ids keep their names where renaming gains nothing.

### 12.3 Tests

Open: every type by the one command and by a drop on every stage; no menu item named Import. Save: the project tile first; Save again writes the same set; the indicator after a save without the project file; the leave warning after one; a type that stopped fitting; the Export and Share pages and the dialog give the same files byte for byte.
## 13. Tape files: .tzx and .csw (D0k, 7 December 2026; FMT-028)

In Save as and on the Export and Share pages, wherever the .tap tile shows, two more tiles show beside it: **.tzx** and **.csw**, ticked off by default and remembered like the others. They write the same tape as the .tap (same player, same song, same choices), so they take the .tap tile's details, ready check and reasons; the size report gives each file's own size. Share's "Play on a Spectrum" button still writes the .tap. Opening .tzx or .csw files is not part of this. Words: stand-in ids xport.fmt.tzx, xport.fmt.csw and their hover help until help text gives them.

**Changed the same day (D0k, 7 December 2026): the .csw tile is dropped.** Only the **.tzx** tile is added beside the .tap tile. Everything else in this section holds for it.
