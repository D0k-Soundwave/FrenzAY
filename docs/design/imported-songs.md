# Imported songs in Simple view: channels as parts

> **Current rule (D0k, 17 December 2026; foundation.md overrides this file where they differ):** An imported song is already a tracker song, and stays one: it is shown in Simple through labels on its cells, not converted to a second kind of block (foundation.md 1.1, 1.5, 1.7). See `docs/design/foundation.md`, which overrides this file where they disagree.

Status: **approach approved by D0k, 6 December 2026** (each channel becomes a part; all data kept). Boards to be approved by him before it is built.

D0k (5 December 2026): an imported song "should even be editable in simple mode and fully be translated to fit inside the simple structure and retain all its data."

## 1. The fault this cures

Simple edits parts (Tune, Chords, Bass, Drums). A tracker song (a `.pt3` or `.stc`, or a song written in Pro's grid) is three channels of cells with no parts. Today Simple's roll shows none of its notes [M: 0 of 96 in the first block of the test song, 5 December 2026], and a note added in Simple makes that block play only the new note.

## 2. The rule

**A song whose music is in channel cells is shown in Simple with one part for each channel, and Simple edits those cells directly.** Nothing is fitted again, moved between channels or re-planned, so the song plays, saves and exports exactly as it did, and every edit changes only the cell it touches. Pro and Simple show the same song; a change in one is in the other at once.

This covers every such song, however it arrived: imported tracker files, and songs written in Pro. Songs made in Simple are unchanged. MIDI, MOD and MusicXML imports already become Simple parts and are unchanged.

## 3. Parts

1. **One part for each channel that has notes** (A, B, C; a channel's extra columns belong to its part and show as further rows of notes in it). In the channel's colour.
2. **Named by what the channel mostly plays,** worked out when the song is opened: "Lead", "Bass", "Chords" (mostly fast chords), "Drums" (mostly hiss or drum sounds), or two joined where a channel shares two jobs ("Bass and drums"). Two parts that would get the same name are numbered ("Lead 1", "Lead 2"). The user can rename a part; the name is kept in the project. Pro still shows A, B, C.
3. **The part buttons** on the Write bar are these parts, in place of Tune, Chords, Bass, Drums.

## 4. Write: the roll

1. **Every note in the block is on the roll:** it starts on its row and lasts until the channel's next note, note off or the block's end.
2. **Each note keeps everything it had:** its sound (the tracker's sample and ornament together are one sound in Simple), its loudness, and any effect on it. A note with an effect shows the small movement mark Simple already uses; its panel names it in plain words ("Slides down", "Glides to the next note", "Wobbles") and lets it be taken off, not edited. Pro edits it.
3. **Editing:** move a note (its cell moves; pitch and row change), change its length (its note off moves; a note cannot run past the channel's next note), delete it, add one. A new note takes the sound of the note before it on that part, or the one picked in the panel. One undo step each. Heard at once.
4. **One note at a time on a part,** as a channel plays one. Where the user tries to put a second note at the same time, the roll says so in the status line and offers the other parts.
5. **Drum hits inside a part** are notes on the roll with the drum mark and their drum's name ("Kick", "Snare", from the sound's category). There is no separate drum grid for these songs: the drum area shows one line, "This song's drums are inside its parts", and a button to the part that holds most of them.
6. **The chord row is not shown** (the song has no chord track); "Fill for me" is off with the reason.
7. **Steps and bars:** one row is one step. Bars are drawn every 16 steps unless the song's Key and time box says otherwise ("Steps in a beat", "Beats in a bar"); a block whose length is not a whole number of bars shows a short last bar.
8. **Key:** the key is guessed and shown, and the scale lock starts off, so no note that is already there is refused.
9. **Speed changes** inside the song are kept and shown where Simple shows tempo; Simple does not edit them here.

## 5. Song and Sounds

1. **Song:** the blocks are the song's patterns in the order they play, named in the order they are first heard, with a bar for each part. Moving, repeating, copying and removing blocks change the order list, as Pro's order list does. The loop start and end are the song's own.
2. **Sounds:** the song's own sounds, each under the category the library would give it, named from the file where it names them and otherwise by category and number ("Lead 1", "Kick 2"). Any of them can be changed for a library sound or kept in My sounds; changing a part's sound changes it on the notes chosen, or on every note of that sound in the part ("everywhere in this part").
3. **Room:** the room key shows each part as its own channel, full where it has a note.

## 6. What Simple does not do to these songs

- It never re-fits, moves notes between channels, fixes clashes or "tidies" them.
- "Add a part" is off (there is no free channel to plan into) with the reason; a fourth sound is a Pro job here.
- A deliberate **"Rebuild as Tune, Chords, Bass and Drums"** (the app works out the roles and makes Simple parts, with a report of what changed) is not in release 1.

## 7. Tests

- Open each tracker fixture in Simple: every note of every block is on the roll (count equals the cells' notes), on the right part.
- With no edit: the frames, the project file and every export are the same as before the song was shown in Simple.
- One edit in Simple changes exactly one cell (or one note off); every other frame is the same; Pro shows it; undo restores it.
- A note added to a block does not silence the block's other notes.
- Renamed parts, the scale lock off, the chord row hidden, the drum line: as sections 3 and 4.
- Desktop, tablet and phone, both ways up.

## 8. Words (stand-ins until help text gives them)

Part names: Lead, Bass, Chords, Drums, "{a} and {b}". "This song's drums are inside its parts." "Show {part}". "A part plays one note at a time: this step already has one. Try {part}." "This song came from a tracker, so it has no chord track." "Add a part needs a free channel: this song uses all three. Pro view can share a channel by hand." "everywhere in this part". The effect names: "Slides up", "Slides down", "Glides to the next note", "Wobbles", "Cuts on and off", "Buzz slides".
