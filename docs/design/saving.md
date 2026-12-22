# Saving, opening and keeping songs

> **Current rule (D0k, 17 December 2026; foundation.md overrides this file where they differ):** The project file (.FrenzAY) is the save of record, the whole song and project irrespective of machine; the extended AY family (.xay for the ZX Spectrum, later MAY, CAY, SAY) also loads back as the same song in every view, labels included when present; everything the app saves it can load (foundation.md 2). See `docs/design/foundation.md`, which overrides this file where they disagree.

Status: **approved by D0k, 20 November 2026.** Ready to build, in the order of section 14.

Requirements: PLT-008 (autosave), PLT-016 (everything works from a folder), PLT-018 ("Restore your work"), FMT-016 (the project file). Approved boards that show parts of this: `desktop-78-start-ten.png` and `desktop-24-simple-restore.png` (the "Carry on" list and the restore offer), and their tablet and phone versions listed in `docs/design/mockups/README.md`. The pieces with no board (the save panel and the File menu) are small and standard; they are described here in words and checked from review pictures once built.

Figures are marked [M] measured, [P] published, [C] computed, [A] assumed.

## 1. The idea in one paragraph

Nobody should lose work, and a beginner should never be asked "Save changes?". So every song is **kept on this computer automatically**, a moment after each change, and listed under "Carry on" on the Start screen. That copy lives in the browser's storage, which the browser or the user can clear, so the app also offers **a song file**: the user's own copy, in a folder they choose, that can be backed up, moved and shared. The top bar always says which of the two is up to date.

## 2. Two ways a song is kept

| | Kept on this computer | Saved to a file |
|---|---|---|
| What | Automatic copies in the browser's own storage (PLT-008) | A project file (FMT-016) the user saves |
| When | About every 5 minutes while there are unsaved changes (D0k, 22 December 2026), and never when nothing changed. At once when the tab is hidden, the page is about to close, or another song is opened. One write per save, never the whole project on every edit | When the user saves |
| Where | This browser on this computer only | Wherever the user puts it |
| Can be lost by | Clearing browser data, a private window closing, another browser or computer | Only by the user |
| Listed under | "Carry on" on the Start screen; File, Open recent | The user's own folders |

Writing the copy when the tab is hidden matters because the page cannot rely on being told it is closing: browsers do not fire their closing event reliably, especially on phones [P: MDN, "Window: beforeunload event"].

## 3. Copies kept for each song

- The **newest copy** is rewritten at every autosave.
- An **older copy** is kept when the newest is more than 10 minutes [A] newer than the last older copy kept.
- **Five copies** in all for each song [A, the figure already in the platform code], so the restore list reaches back 30 to 40 minutes of work [C: three full 10-minute gaps between the older copies, and the newest up to 10 minutes past the last; corrected 21 November 2026, was "about 40"]. Undo covers anything finer within a session.
- Copies are never deleted by age. They go when (a) a newer copy pushes the oldest out, (b) the song is saved to a file through a save dialog or back into its own file, or (c) the user removes the song from "Carry on". A save that ended as a download does **not** delete them (section 6).
- If storage is full: the newest copy is written first, and only then is room made, as the platform code now does.

## 4. The top-bar indicator

Beside the song's name, as on every board. Four states:

| State | Shown | When |
|---|---|---|
| Saved to file | Tick, "Saved" | The song file is up to date: saved, nothing changed since |
| Kept on this computer | Tick, "Autosaved" | Changes since the last file save are in the automatic copy |
| Saving | "Saving…" | A copy or a file is being written |
| Not kept | Amber, "Not saved" | The browser refused the copy, or storage is switched off. Work exists only on screen |

**Clicking the indicator** (any view, any device) opens a small panel:
- one sentence for the state (wording in help text section R);
- **Save a file** (or **Save** when the song already has a file it can write back into);
- **Open…** (Simple view has no other way to open a file);
- **Earlier copies…** (the restore list, section 7);
- in the "Not kept" state, also **Keep a backup file…** (section 9).

This panel is how Simple view saves, because Simple view has no menu bar (`desktop-19` and the other Simple boards). The keys in section 5 work in both views.

## 5. Commands

| Command | Where | Key | Does |
|---|---|---|---|
| New song | File menu; Start screen; command search | none (see below) | Opens the Start screen's choices. The current song stays under "Carry on" |
| Open… | File menu; Start screen "Open a song…"; save panel | Ctrl+O | Opens a project file. The current song stays under "Carry on" |
| Open recent | File menu, a list | | The "Carry on" list: opens the newest copy of that song |
| Save | File menu; save panel | Ctrl+S | Section 6 |
| Save as… | File menu | Ctrl+Shift+S | Always asks where: the save dialog, or a download where there is none |
| Earlier copies… | File menu; save panel | | The restore list for this song (section 7) |
| Keep a backup file… | File menu; save panel when "Not kept" | | Section 9 |
| Import…, Export… | File menu | | Shown, switched off, until those steps are built |

- **No key for New song.** Chrome and Firefox keep Ctrl+N for a new browser window and do not hand it to the page [P: Chromium issue 33056; Mozilla bug 1777254]. Command search reaches it.
- Ctrl+O, Ctrl+S and Ctrl+Shift+S must be taken by the app so the browser's own "open file" and "save page" do not appear. The implementer measures them with the existing key check, as for the Pro grid keys.
- **Opening or starting another song never asks "Save changes?"** The song being left is already kept (section 2). The one exception is the "Not kept" state: then the app asks first (wording `save.leave-unkept`).

## 6. What Save does

In this order, as the platform code already does:

1. **Back into the song's own file**, with no question, when the song was opened from or last saved to a file the browser lets the page write to (Chrome and Edge [M: 13 November 2026, `tests/e2e/platform-proof.spec.js`]).
2. Otherwise **the browser's save dialog**, where there is one (Chrome and Edge).
3. Otherwise **a download** (Firefox [M: the same test], and any browser whose dialog is refused).

The suggested file name is the song's name, or "Untitled song" (`placeholder.song`), with the project extension from the identity file.

**After a download** the page cannot know whether the user kept the file, cancelled it or the browser blocked it [M: finding 3 of the 16 November code review]. So:
- the indicator shows **Saved**, because in nearly every case the file was kept [A];
- the status bar says where to look: `save.downloaded`;
- the automatic copies are **kept**, so nothing is lost if the download was cancelled; they stay reachable through Earlier copies… and "Carry on";
- the restore offer at the next start does **not** count work saved this way as unsaved (section 7).

This is the answer to the review's question of how the restore offer ends when every save is a download: the offer is about changes made **after the last save of any kind**, while the copies themselves are only deleted by a save the browser confirms.

## 7. "Restore your work"

As drawn on `desktop-24-simple-restore.png` and its tablet and phone versions. The same dialog serves Pro view, over the Pro frame.

- **Shown at start** when a song has an automatic copy newer than its last save of any kind, and the app did not close cleanly with that song saved. Songs are listed newest first; the first is offered with the big button.
- **Restore {song}** opens the newest copy.
- **An older copy** in the list opens that copy. Newer copies stay in the list.
- **Don't restore** opens the Start screen. The copies stay ("kept until a newer one replaces it", help text `restore.discard`) and the song stays under "Carry on", but it is not offered again at start until it has new changes.
- **Earlier copies…** during work shows the same list for the open song, with the same choices, and no start-up wording.

## 8. The leave warning

When the user closes the tab or reloads, the browser's own "Leave site?" question is asked **only when work could be lost**:
- an automatic copy is still waiting to be written; or
- the song is in the "Not kept" state.

It is not asked just because the song has no file: the automatic copy has it. The wording cannot be ours: browsers show only their own sentence, and only after the user has clicked or typed on the page [P: MDN, "Window: beforeunload event"].

## 9. When the browser keeps nothing

Rare: the database worked from a folder in every browser measured [M: the same test]. It happens in private windows and when the user has switched site storage off [A].

- The indicator shows **Not saved** from the first change.
- Once per song, the status bar says so (`save.not-kept`) and offers **Save a file**.
- **Keep a backup file…** asks for a file once and, where the browser allows writing back to it (Chrome and Edge), rewrites it at every autosave instead of browser storage (PLT-016). Elsewhere it explains that each save is a download and offers Save a file.

## 10. A reminder to save a file

Browser storage can be cleared, so PLT-008 asks for a reminder. Kept gentle:
- after 15 minutes of work on a song that has never been saved to a file [A], the status bar says `save.reminder` once, with **Save a file**;
- the restore dialog's last line already says it (`restore.note`);
- nothing pops up and nothing repeats in the same session.

## 11. More than one tab

Two tabs writing the same song's copies would overwrite each other.
- A song can be open in **one tab at a time**. Opening it in a second tab (from "Carry on" or Earlier copies…) says `save.open-elsewhere` and offers **Open a copy**, which gives the copy a new name ("{song} (copy)") and its own copies.
- Opening the same **file** twice gives two separate songs, each with its own copies: the copies belong to the open session, not to the file (as built: `songId`).
- When another tab upgrades or closes the browser database, the app reopens it and carries on (finding 20 of the code review).
- How a tab learns that another tab has a song open is the implementer's choice; it must work from a folder in Chrome, Edge and Firefox, and is measured.

## 12. What the song model and store need

- An **unsaved** flag: changed since the last save of any kind. It drives the indicator, the restore rule and finding 14 of the review.
- A **waiting** flag: a change not yet in an automatic copy. It drives the leave warning.
- The song's file **handle**, when there is one, and **how** it was last saved (`handle`, `picker`, `download`).
- The undo list is capped (finding 14) so a long session does not grow without limit; the cap is the implementer's to propose with a measurement.

## 13. Tests to write with it

- Reload restores: type notes, reload, the restore offer names the song and the time; Restore brings back exactly the notes.
- The offer's rule: after a save by dialog, no offer and no copies; after a download, no offer but the copies are still listed under Earlier copies.
- Older copies: the copy spacing rule with a fake clock.
- No "Save changes?" when opening another song; the question does appear in the "Not kept" state.
- Ctrl+O, Ctrl+S and Ctrl+Shift+S never reach the browser's own commands.
- The leave warning is armed only when a copy is waiting or nothing is kept.
- Two tabs: the second gets "open elsewhere" and Open a copy works.
- Storage refused: indicator, message once, and Save a file works.
- All of it from a folder and from a web address, in Chrome, Edge and Firefox.

## 14. Order of building

1. The flags, the autosave loop and the indicator (sections 2, 4 and 12).
2. Restore at start and Earlier copies… (section 7).
3. Save, Save as, Open, Open recent, the File menu and the save panel (sections 5 and 6).
4. The leave warning, the reminder and the "Not kept" path (sections 8 to 10).
5. More than one tab (section 11).

Review pictures after step 3: the File menu open, the save panel in each state, at 1440 x 900; the save panel in Simple view; and the restore dialog over the Pro frame.

## 15. Readings settled at the first review (21 November 2026)

1. "Saving…" shows from a change until its copy is written, the 2-second wait included.
2. A new song with no changes shows "Autosaved", also when the browser keeps nothing, until the first change.
3. Choosing one song at start, by Restore or an older copy, treats the other songs offered as "Don't restore".
4. Restoring an older copy gives it a new identity, so its copies cannot write over the newer ones, which stay listed.
5. A song left for another (Open, New song, Open recent, Open a copy) keeps its copies and stays under Open recent, but is not offered at the next start.
6. Don't restore leaves the new empty song open until the Start screen is built; from then on it opens the Start screen.
7. The panel in the Saving state shows the Autosaved sentence.
8. The panel has Open… (section 4).
9. The restore dialog uses `restore.body` and shows the song's length, as on the board.
10. A song with no name is "Untitled song" everywhere.
11. In the Saved state, nothing has changed, so Save in the panel is shown switched off.
12. The undo list keeps the number of steps the user sets in Settings, 10 to 600, default 100 (UIX-029). As a memory safeguard it also holds at most 20,000,000 characters of song text [A; about 96 changes to the whole of the largest test song, or about 83,000 typed notes, C]; if that limit drops older steps before the user's number is reached, the app says so. To be checked on a phone when the phone layout is built.

## 16. Readings settled at the second review (21 November 2026)

13. The leave warning is armed while a copy is waiting, while one is being written, and while the song is kept nowhere.
14. The `save.leave-unkept` question comes before Open… (before the file dialog), New song, Open recent, Open this copy and Open a copy. "Save a file" goes on only if the save is done; a cancelled save leaves the song open. Escape is Cancel. The question is the dialog's heading, with no other text.
15. The status bar's "Save a file" (and "Open a copy") is a button at the right of the sentence, in the accent colour, and goes when another sentence takes the line.
16. The reminder counts from the song's first change in the session and is checked on a change; it does not come for a song with a file (a download counts) or in the "Not kept" state, and it comes once a session for all songs together.
17. Keep a backup file… is switched on only in the "Not kept" state. It writes a project file named as Save would name it; it is not the song's own file, so Save still asks where. While it is written the indicator says Autosaved; if writing fails the song is "Not saved" again, and no dialog or download ever appears during an autosave. A new song does not take over the previous song's backup file.
18. One tab per song: the second tab's question is a status-bar sentence with Open a copy. Open a copy names the song `save.copy-name`, gives it its own identity and keeps it at once. An older copy of a song open elsewhere may still be opened, with its own identity.
19. "Restore your work" leaves out a song that is open in another tab: it is not lost.
20. Tabs learn of each other through the browser's locks [M: 21 November 2026, Chrome, Chromium, Brave and Firefox, from a folder and from a web address]. A browser without locks treats every song as free.
