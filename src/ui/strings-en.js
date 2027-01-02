// SPDX-License-Identifier: GPL-3.0-or-later
// English text (the only language for now, NFR-007).
//
// Where the text comes from:
//   - Names of controls are the titles in the help text (sections C and D)
//     and the words on the approved boards.
//   - Every id carries final words (help text BG); a test fails if an id under
//     the old stand-in prefix returns.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  ui.addStrings('en', {
    // Menu bar and top bar
    'menu.label': 'Main menu',
    'menu.file': 'File',
    'menu.edit': 'Edit',
    'menu.view': 'View',
    'menu.song': 'Song',
    'menu.pattern': { pro: 'Pattern', simple: 'Blocks' },
    'menu.instrument': { pro: 'Instrument', simple: 'Sounds' },
    // The one button that holds the menus where the bar does not fit, and in Simple view.
    'menu.button': 'Menu',
    'menu.tools': 'Tools',
    'menu.help': 'Help',

    // Saving, opening and keeping songs (help text section R)
    // R.1 The top-bar indicator: its label, and the sentence its panel shows.
    'save.state.saved': 'Saved',
    'save.state.kept': 'Autosaved',
    'save.state.saving': 'Saving…',
    'save.state.not-kept': 'Not saved',
    // Saved without a project file (import-export.md 12.2 point 3, help text BJ).
    'saved.partial': { simple: 'Saved as {types}. Not everything is kept.', pro: 'Saved as {types}: no project file since the last change.' },
    'saved.partial.title': 'Only a project file keeps everything. Click to save one.',
    'saved.partial.and': ' and ',
    // Dropping files (help text BK).
    'drop.hint': 'Drop to open',
    'drop.hint.sounds': 'Drop to add to My sounds',
    'drop.rest': 'Opened {name}. {n} other files were left: open them one at a time.',
    'drop.busy': 'Close this box first, then drop the file again.',
    // The Project file tile of Save as, Settings and Share (help text BJ).
    'save.tile.project': 'Project file',
    'save.tile.project.sub': 'Keeps everything. Open it again to carry on.',

    // Restore dialog (help text section O, restore.*, and R.5)
    'restore.offer': 'Restore your work',
    // The first page and the lessons list from the menus, the Start page and More (help text BP)
    'file.start': 'Start page',
    'file.start.help': 'Back to the first page: starters, example songs and lessons. Your song stays as it is.',
    'help.lessons': 'Lessons',
    'help.guide': 'How songs work',
    'help.lessons.help': 'Every lesson, with the ones you have finished ticked.',
    'restore.body': '{app} closed before this song was saved. Nothing is lost: restore it to carry on where you left off.',
    'restore.changed': 'Last changed {ago} · {length} long',
    // restore.length: "{m} minutes {s} seconds", "{m} minutes" when the
    // seconds are 0, "{s} seconds" under a minute, "1 minute" and "1 second"
    // in the singular.
    'restore.length': '{minutes} {seconds}',
    'restore.length.minutes': '{m} minutes',
    'restore.length.minute': '1 minute',
    'restore.length.seconds': '{s} seconds',
    'restore.length.second': '1 second',
    // restore.changed without the length, for a copy that cannot be read or
    // played to measure it.
    'restore.changed.short': 'Last changed {ago}',
    // R.3: Keep a backup file... where the browser cannot write to a file
    // as it goes.
    'save.backup.download': {
      pro: 'This browser can’t keep writing to a backup file, so each save is a download. Save a file to keep your song.',
      simple: 'This browser can’t keep a backup file for you. Save a file to keep your song.'
    },
    'restore.older': 'Older copies',
    'restore.discard': 'Don’t restore',
    'restore.note': 'Copies are kept on this computer only. Saving a file is still the safest way to keep a song.',
    'restore.earlier.title': 'Earlier copies of {song}',
    'restore.open-copy': 'Open this copy',
    'restore.button': 'Restore {song}',
    'status.hint.restore': 'Restore your song, or choose “Don’t restore” to start fresh',
    'restore.earlier.none': 'There are no earlier copies of this song yet.',
    'recent.none': 'No other songs are kept on this computer yet.',
    // R.6 shared words
    'common.close': 'Close',
    // What the open and save dialogs call a project file.
    'file.description': '{app} song',
    'time.now': 'just now',
    'time.minute': '1 minute ago',
    'time.minutes': '{n} minutes ago',
    'time.today': 'Today, {time}',
    'time.yesterday': 'Yesterday, {time}',
    'time.date': '{day} {month}, {time}',
    'time.months': 'Jan · Feb · Mar · Apr · May · Jun · Jul · Aug · Sep · Oct · Nov · Dec',
    // Help text section P.2
    'song': 'Untitled song',

    // R.1 the panel opened from the indicator
    'save.state.saved.panel': { pro: 'Saved to {file}. Nothing has changed since.', simple: 'Your song is saved in a file on this computer.' },
    'save.state.kept.panel': { pro: 'Changes are kept on this computer automatically. Save a file to keep your own copy.', simple: 'Your changes are kept automatically. Save a file too, so you have your own copy.' },
    'audio.stopped': { pro: 'Sound stopped by the browser.', simple: 'The sound stopped.' },
    'audio.resume': { pro: 'Resume', simple: 'Turn sound back on' },
    'audio.resume.help': { pro: 'The browser paused sound while this page was in the background. Click to carry on.', simple: 'Your browser turned the sound off for a moment. Tap to turn it back on.' },
    'save.state.not-kept.panel': { pro: 'This browser isn’t keeping automatic copies, so your changes are only on screen. Save a file to keep them.', simple: 'This song isn’t being kept anywhere yet. Save a file to keep it.' },
    'save.panel.save-file': 'Save a file',
    // A buzz note past the tuning limit plays the sound's Lite version (the
    // ready check, Draw a wave and Copy a sound). Stand-in wording.
    'buzz.out-of-tune-lite': 'Notes this high play without the buzz, so they stay in tune.',
    // Import refusals shared by MIDI, MusicXML and MOD, and the words for a
    // reader that fails in a way it does not name (stand-ins).
    'song.refuse.too-long': { pro: 'This file says the song lasts {minutes} minutes, {blocks} blocks; a song holds {most}.', simple: 'This song is too long to bring in: it would last {minutes} minutes.' },
    'importer.unforeseen': { pro: 'Something in this file was not what the reader expected.', simple: 'Something in this file could not be read.' },
    'save.panel.save': 'Save',
    'save.panel.earlier': 'Earlier copies…',
    'save.panel.backup': 'Keep a backup file…',

    // R.2 File menu
    'file.new': 'New song',
    'file.open': 'Open…',
    'file.recent': 'Open recent',
    'file.save': 'Save',
    'file.save-as': 'Save as…',
    // The Key column of R.2: shown at the right of the row.
    'file.open.key': 'Ctrl+O',
    'file.save.key': 'Ctrl+S',
    'file.save-as.key': 'Ctrl+Shift+S',
    'file.earlier': 'Earlier copies…',
    'file.backup': 'Keep a backup file…',
    // Settings in the File menu (help text AG's settings.title, with the
    // menu's three dots for a command that opens a dialog).
    'file.settings': 'Settings…',
    'find.none': 'Nothing matches',

    // R.3 Status-bar sentences
    'save.saved': { pro: 'Saved to {file}.', simple: 'Saved.' },
    'save.downloaded': { pro: 'Saved as a download: {file}. Check your Downloads folder.', simple: 'Your song was downloaded as {file}. Look in your Downloads folder.' },
    'save.failed': { pro: 'Couldn’t save: {reason}. Your changes are still kept on this computer.', simple: 'That didn’t save. Your changes are still kept here; try Save a file again.' },
    'open.failed': { pro: 'Couldn’t open {file}: {reason}.', simple: 'That file couldn’t be opened. {reason}' },
    // A project file from a test version before release 1 (FMT-029): words proposed, awaiting the help text.
    'open.before-release': { pro: 'This song was saved by a test version of {app} from before release 1, which this version does not open.', simple: 'This song was saved by a test version of {app} from before release 1, and cannot be opened.' },
    'open.not-project': { pro: '{file} isn’t a {app} song file. To bring in a song from another program, use Import.', simple: 'That isn’t a {app} song file.' },
    'save.not-kept': { pro: 'This browser isn’t keeping automatic copies. Save a file to keep your song.', simple: 'This song isn’t being kept anywhere yet. Save a file to keep it.' },
    'save.reminder': { pro: 'Changes are kept on this computer only. Save a file to have your own copy.', simple: 'Tip: save a file too, so you always have your own copy.' },
    'save.open-elsewhere': { pro: '{song} is open in another tab. Open a copy here instead?', simple: '{song} is already open in another tab. Open a copy here?' },
    'save.open-copy': 'Open a copy',
    'save.copy-name': '{song} (copy)',
    // R.4: the question, and its three buttons
    'save.leave-unkept': 'This song isn’t kept anywhere yet. Save a file before you go on?',
    'save.leave-unkept.save': 'Save a file',
    'save.leave-unkept.dont': 'Don’t save',
    'save.leave-unkept.cancel': 'Cancel',
    // Stand-in words until the help text gives its own: the question before a new project takes the place of the
    // open one and its undo history is cleared (UIX-029), and its two buttons.
    'project.new.ask': 'Start a new project? The changes made to this one can no longer be undone.',
    'project.new.go': 'Start new',
    'project.new.cancel': 'Cancel',

    // Import and export (help text section S)
    'import.report.title': { pro: 'What changed when {file} came in', simple: 'A few things changed when your song came in' },
    'import.none': 'none',
    'import.formats': 'PT3, STC, MIDI, MOD, MusicXML, guitar tab (.txt) or a {app} project',
    'import.progress': 'Reading the file... {percent}%',
    'import.stop': 'Stop',
    'import.stopped': 'Stopped. Nothing was changed.',
    // STC import report (help text W.18).
    'import.stc.approx': 'This song may sound slightly different from the original.',
    'import.stc.misaligned': '{n} parts of a block were longer or shorter than the block, so they were cut or filled to fit.',
    'import.stc.misaligned.one': '1 part of a block was longer or shorter than the block, so it was cut or filled to fit.',
    'import.stc.note-range': '{n} notes were too high or too low, so they play at the nearest note there is.',
    'import.stc.note-range.one': '1 note was too high or too low, so it plays at the nearest note there is.',
    'import.stc.pattern-long': '{n} blocks were longer than {max} rows; the rest was left out.',
    'import.stc.pattern-long.one': '1 block was longer than {max} rows; the rest was left out.',
    'import.stc.ornaments-many': 'The song needed {n} note patterns (arpeggios), one for each pairing the original used.',
    'import.stc.speed-zero': 'The file gave a speed of 0, so 1 is used.',
    'import.stc.loop-differs': 'When the song loops, one part starts with a different sound from the first time. {app} uses the first.',
    'import.stc.no-sample': '{n} notes played before the song chose a sound, so they use sound 1.',
    'import.stc.no-sample.one': '1 note played before the song chose a sound, so it uses sound 1.',
    'import.stc.sample-zero': "The song chose sound 0, which STC doesn't have, so sound 1 is used.",
    'import.done': { pro: 'Opened {file}.', simple: 'Your song is in.' },
    'import.unknown-kind': "This file isn't a kind of song {app} can open.",
    'import.failed': { pro: 'Couldn’t open {file}: {reason}.', simple: 'That file couldn’t be brought in. {reason}' },
    'import.recording': { pro: '{file} is a recording of the chip, with no notes to edit. Turning recordings into songs comes in a later version.', simple: 'That file is a recording, not a song, so it can’t be edited yet.' },
    // Wording to come from the help text: a sound recording opened as a song (NOT-020).
    'recording.not-song': { pro: '{file} is a sound recording, not a song, so it can’t be opened as one. To take a sound from it, use Copy a sound on the Sound stage.', simple: '{file} is a sound recording, not a song. You can copy a sound from it on the Sounds stage.' },
    'common.ok': 'OK',
    // Help text Q.1: what a PT3 import changed.
    'pt3.import.unset-spacing': {
      pro: '{n} channels end a line before the file has set a line spacing. Other players stay silent on such a channel until a later pattern sets one, and {app} does the same.',
      simple: 'Part of this song stays silent in places, the same as in other players. The file left out a setting it needed.'
    },
    'pt3.import.loop-differs': {
      pro: 'A channel carries a different line spacing into the loop than it had the first time, so other players change the song after it loops. {app} keeps the first way.',
      simple: 'This song would play differently the second time round in other players. {app} keeps the first way.'
    },
    'pt3.import.split-pattern': {
      pro: '{n} patterns play two ways depending on what came before them, so each is kept as two patterns.',
      simple: '{n} blocks were copied so that the song plays as it was written.'
    },
    'top.search': 'Search commands',
    'top.search.short': 'Search\u2026',
    'top.search.field': { pro: 'Search commands…', simple: 'Find anything' },
    'top.search.keys': 'Ctrl K',
    'top.undo': 'Undo (Ctrl+Z)',
    'top.redo': 'Redo (Ctrl+Y)',
    'top.chip': 'Chip',
    'top.chip.choose': 'Choose chip and machine',
    'top.chip.value': '{chip} · {machine}',
    'top.view': 'View',
    'top.view.label': 'Interface level',
    'top.view.simple': 'Simple',
    'top.view.pro': 'Pro',
    'top.level': 'Output level per channel',

    // The turn screen (help text BN)
    'turn.tablet': 'Turn your tablet sideways to carry on.',
    'turn.window': 'Make the window wider to carry on.',
    // A phone (UIX-001: phones are not supported): the only words it is shown.
    'turn.device': '{app} needs a tablet or a computer.',
    // A computer window under the smallest size the layout fits (UIX-001).
    'turn.small': 'Make the window bigger to carry on.',

    // Chips and machines
    'chip.AY': 'AY-3-8912',
    'chip.YM': 'YM2149',
    'machine.ZX128': '128K',
    'machine.PENTAGON': 'Pentagon',
    'machine.NEXT': 'Next',

    // Transport
    'transport.label': 'Transport',
    'transport.play': 'Play (Space)',
    'transport.playing': 'Playing (Space)',
    'transport.stop': 'Stop',
    'transport.stop.idle': 'Nothing is playing, and you are already at the start.',
    'transport.loop': { pro: 'Loop pattern', simple: 'Repeat this block' },
    'loop.menu': 'The loop',
    // Extra columns on a channel (EDT-022, boards desktop-54 and tablet-34): stand-ins
    'grid.column.menu.title': 'Column {col} of channel {ch}',
    'grid.column.menu.title.touch': 'Long-press \u00b7 column {col} of channel {ch}',
    'grid.column.add': 'Add a column to {ch}',
    'grid.column.add.full': '{ch} has four extra columns, the most it can have',
    'over.fifth': '{ch} already has four notes playing over, the most it can have. Wait for one to end, or put this note on another channel.',
    'grid.column.remove': 'Remove column',
    'grid.column.remove.own': 'A channel keeps its own column: remove one of its extra columns from the head of that column',
    'grid.column.mute': 'Mute {col}',
    'grid.column.solo': 'Solo {col}',
    'grid.column.more': '{n} more columns can be added to {ch}',
    'grid.column.header': '{col}',
    // Channel heads, room bars, the virtual channel, layouts and order (UIX-025, UIX-026)
    'grid.side': '\u00b7 {side}',
    'grid.side.left': 'Left',
    'grid.side.centre': 'Centre',
    'grid.side.right': 'Right',
    'grid.room.label': 'Room on {ch}, row by row',
    'grid.room.free': 'Row {row}: {ch} is free',
    'grid.room.own': 'Row {row}: {ch} plays its own note',
    'grid.room.extra': 'Row {row}: an extra column of {ch} plays here',
    'grid.room.virtual': 'Row {row}: the virtual channel plays on {ch} here',
    'grid.virtual.letter': 'D',
    'grid.virtual.name': 'D \u00b7 Virtual',
    'grid.virtual.count': 'Open {open} \u00b7 blocked {blocked}',
    'grid.virtual.lands': '-> {ch}',
    'grid.virtual.free': '{ch} free',
    'grid.virtual.no-room': 'no room',
    'grid.virtual.why.open': 'Row {row}: {free} free, so a note here can play.',
    'grid.virtual.why.lands': 'On row {row}, {sounding} sound, so this note plays on {ch}.',
    'grid.virtual.why.lands-free': 'On row {row} nothing else sounds, so this note plays on {ch}.',
    'grid.virtual.why.blocked': 'No room on row {row}: {sounding} all sound there.',
    'grid.virtual.why.blocked-note': 'No room on row {row}: {sounding} all sound there, so this note is not heard.',
    'menu.layout': 'Layout',
    'menu.order': 'Order',
    'inspector.room.title': 'Room for the virtual channel',
    'inspector.room.lands': 'Lands on',
    'inspector.room.lands.value': '{ch} \u00b7 {side}',
    'inspector.room.open': 'Open rows',
    'inspector.room.open.value': '{open} of {rows}',
    'inspector.room.notes': 'Notes on {list}',
    'inspector.room.blocked': 'No room on rows {rows}: {sounding} all sound there. Changes as you add or take away notes.',
    'inspector.room.blocked.more': ' and {n} more',
    'inspector.room.none': 'Every row has room. Changes as you add or take away notes.',
    'inspector.room.hear': 'Hear it',
    'inspector.room.hear-alone': 'Hear {ch} alone',
    'inspector.room.and': ' and ',
    'status.hint.classic': 'Classic layout \u00b7 {order} \u00b7 the virtual channel shows where an extra sound can go and which channel it lands on',
    'layout.label': 'Layout',
    'layout.timeline': 'Timeline',
    'layout.classic': 'Classic',
    'layout.standard': 'Standard',
    // The first-start choice and its row in Settings (UIX-026; boards desktop-55, tablet-39, tablet-40).
    'start-choice.title': 'How do you like to work?',
    'start-choice.body': 'Pick the one that sounds like you. It only sets how the screen is laid out to begin with. Nothing is taken away, and you can change it any time in Settings.',
    'start-choice.new': 'I\'m new to music tools',
    'start-choice.new.sub': 'Simple view',
    'start-choice.new.points': 'Click to add notes, every click makes a sound|Plain words, no numbers to learn|A {n}-step first tune',
    'start-choice.new.points.touch': 'Tap to add notes, every tap makes a sound|Plain words, no numbers to learn|A {n}-step first tune',
    'start-choice.daw': 'I use a DAW',
    'start-choice.daw.sub': 'Timeline layout',
    'start-choice.daw.points': 'Time runs left to right|Tracks, blocks you drag, a piano roll|Bars and beats, tempo in bpm',
    'start-choice.trackers': 'I use trackers',
    'start-choice.trackers.sub': 'Classic layout',
    'start-choice.trackers.points': 'Time runs top to bottom|Channels A B C, rows in hex|Patterns, order list, speed',
    'start-choice.skip.note': 'Skip opens Simple view.',
    'start-choice.skip': 'Skip',
    'start-choice.start': 'Start',
    'front.title': 'Welcome to {app}',
    'front.tracker': 'Straight to the tracker',
    'front.tracker.sub': 'Opens your last song, or an empty one',
    'front.tracker.hover': 'Goes straight to the tracker with the song you last worked on, or an empty song if there is none.',
    'front.choices': 'Choices',
    'front.choices.sub': 'How you like to work, styles, examples, opening a song, bringing music in',
    'front.choices.hover': 'Shows every way to start: your way of working, a style, an example, a song of yours or music from another tool.',
    'front.remember': 'Remember my choice',
    'front.remember.hover': 'Next time, {app} goes straight to the way you pick now. File > Start page brings this page back.',
    'settings.front.remember': 'Remember my choice on the front page',
    'settings.work-way': 'How you like to work',
    'settings.work-way.help': 'Sets how the screen is laid out: Simple view, or Pro in the Timeline or Classic layout. The song stays as it is.',
    // One thing, three names (UIX-026): the line hover help adds.
    'names.block': 'One thing, three names: a block, a pattern (trackers) or a clip (DAWs).',
    'names.part': 'One thing, three names: a part, a channel (trackers) or a track (DAWs).',
    // The Timeline layout (UIX-026; boards desktop-58, tablet-37, tablet-38)
    'layout.timeline.label': 'The song as a timeline',
    'layout.timeline.bars': 'Bars',
    'layout.timeline.bar': 'Bar {where}',
    'layout.timeline.loop': 'Loop \u00b7 bars {from} to {to}',
    'layout.timeline.loop.start': 'Drag to move where the loop starts',
    'layout.timeline.loop.end': 'Drag to move where the loop ends',
    'layout.timeline.track': '{ch} \u00b7 {side}',
    'layout.timeline.track.virtual': 'Virtual',
    'layout.timeline.mute': 'Mute {ch}',
    'layout.timeline.solo': 'Solo {ch}',
    'layout.timeline.clip': '{name} on {ch}',
    'layout.timeline.clip.edge': 'Pull to repeat {name}',
    'layout.timeline.clip.plays': 'x{n}',
    'layout.timeline.hover.title': 'Block \u00b7 {name}',
    'layout.timeline.hover.body': 'A piece of the song, {bars} bars long. Drag it to move it; pull its edge to repeat it.',
    'layout.timeline.hover.body.touch': 'A piece of the song, {bars} bars long. Hold and drag it to move it; pull its edge to repeat it.',
    'layout.timeline.hover.names': 'Also called a pattern (trackers) or a clip (DAWs).',
    'layout.timeline.hover.edit': 'Edit notes',
    'layout.timeline.hover.hear': 'Hear it',
    'layout.timeline.roll': '{name} \u00b7 {ch} \u00b7 {sound}',
    'layout.timeline.roll.bar': 'bar {bar} of {last}',
    'layout.timeline.roll.lands': 'Virtual note: plays on {ch}',
    'layout.timeline.roll.no-room': 'Virtual note: no room here, not heard',
    'timeline.roll.empty': 'No notes in this block on {track}.',
    'timeline.roll.above': '{n} higher',
    'timeline.roll.above.title': '{n} notes above the rows shown: scroll up',
    'timeline.roll.below': '{n} lower',
    'timeline.roll.below.title': '{n} notes below the rows shown: scroll down',
    'layout.timeline.roll.blocked': 'No room on this row for the virtual channel: {sounding} all sound there.',
    'layout.timeline.room': 'Room \u00b7 3 at once \u00b7 red = full',
    'layout.timeline.room.short': 'Room',
    'layout.timeline.room.note': 'Room: the chip plays 3 sounds at once \u00b7 green = room left \u00b7 red = full',
    'layout.timeline.room.mark': 'Row {row}: {used} of 3 sounding',
    'layout.timeline.where': '{bar}',
    'layout.timeline.speed': 'speed {speed}',
    'layout.timeline.status': 'Timeline layout \u00b7 time runs left to right \u00b7 tracks are the channels of the chip \u00b7 double-click a block to edit its notes',
    'layout.timeline.card.block': 'Block \u00b7 {name}',
    'layout.timeline.card.track': 'Track',
    'layout.timeline.card.starts': 'Starts',
    'layout.timeline.card.starts.value': 'bar {bar}',
    'layout.timeline.card.length': 'Length',
    'layout.timeline.card.length.value': '{bars} bars ({rows} rows)',
    'layout.timeline.card.plays': 'Plays',
    'layout.timeline.card.plays.value': '{n} times in the song',
    'layout.timeline.card.where': 'Where you are',
    'layout.timeline.card.bar-beat': 'Bar and beat',
    'layout.timeline.card.position': 'Position, pattern, row',
    'layout.timeline.card.tempo': 'Tempo',
    'layout.timeline.card.speed': 'Speed',
    'layout.timeline.card.speed.value': '{speed} frames a row',
    'layout.timeline.card.both': 'The same place and the same tempo, shown both ways.',
    'layout.timeline.card.room': 'Room',
    'layout.timeline.card.room.body': 'The chip plays 3 sounds at once. This block is full on {full} of its {rows} rows; a 4th sound there has no room.',
    'order.label': 'Order',
    'order.chip': 'Chip order',
    'order.heard': 'As heard',
    'order.classic': 'Classic keeps chip order.',
    'more.new-pattern': 'New pattern',
    'more.chip': 'Chip: {value}',
    'more.tempo': 'Tempo: {bpm} bpm',
    'more.speed': 'Speed {speed} \u00b7 {rate}Hz',
    'spread': 'Where each channel is heard',
    'spread.ACB': 'Spread ACB \u00b7 A left, C centre, B right',
    'spread.ABC': 'Spread ABC \u00b7 A left, B centre, C right',
    'spread.MONO': 'Mono \u00b7 all three in the centre',
    'grid.column.head': 'An extra column of the channel: the note started last plays over the others',
    'inspector.cut.title': 'Cut by {col}',
    'inspector.cut.body': '{col} sounds on {lost} of the {frames} frames of row {row}, so this note is not heard there and carries on underneath.',
    'inspector.cut.rule': 'Leftmost sounding column wins, frame by frame.',
    'inspector.cut.row': 'row {row}',
    'inspector.cut.strip': '{lost} of {frames} frames taken by {col}',
    'inspector.cut.hear': 'Hear it',
    'inspector.cut.hear-alone': 'Hear {ch} alone',
    'history.step.add-column': 'Add a column to {ch}',
    'history.step.remove-column': 'Remove column {col}',
    'loop.step': 'Step {step}: set the loop here',
    'loop.start-row': { pro: 'Loop starts on this row', simple: 'Loop starts on this step' },
    'loop.end-row': { pro: 'Loop ends after this row', simple: 'Loop ends after this step' },
    'loop.start-position': 'Loop starts here',
    'loop.end-position': 'Loop ends after this',
    'loop.ends-after': 'Loop ends after',
    'loop.song-loops': 'The song loops',
    'loop.end-before-start': 'The loop has to end after it starts. Choose a later place for the end, or an earlier one for the start.',
    'loop.no-such-place': 'There is no such place in the song.',
    'transport.follow': 'Follow playback',
    // The Keys selector (UIX-042): the label, the three choices, and the status bar's words for each.
    'keys.box': 'Keys',
    'keys.try': 'Try out',
    'keys.write': 'Write',
    'keys.record': 'Record',
    // The Keys box's hover card (board desktop-194): stand-in words from the board until the help text has its rows.
    'keys.card.title': 'Keys: what your keys do',
    'keys.card.try': 'keys only sound, nothing is written.',
    'keys.card.write': 'keys write notes at the cursor, then move it on by Step.',
    'keys.card.record': 'play along after a one-bar count-in; notes are written in time.',
    'keys.card.devices': 'Works for the computer keys, the touch keyboard and a MIDI keyboard.',
    'transport.position': 'Position',
    'transport.position.value': '{pos} · P{pattern} · {row}',
    'transport.speed': 'Speed',
    'transport.speed.value': '{speed} · {rate}Hz',
    'transport.speed.rate': ' · {rate}Hz',
    'transport.tempo': 'Tempo',
    'transport.tempo.value': '{bpm} bpm',
    // Help text BO: where a tempo cannot be played exactly; the hover help is the same id's .help.
    'transport.tempo-about': 'About {n} bpm',
    'transport.tempo-about.help': 'This machine cannot play {n} bpm exactly. It plays at {exact} bpm, the closest it can.',
    'transport.octave': 'Octave',
    'transport.step': 'Step',
    'transport.channels': 'Channels · {real}',
    'transport.channels.virtual': 'Channels · {real} + {virtual} virtual',

    // Stage tabs
    'stage.label': 'Workspace',
    'stage.write': 'Write',
    'stage.sound': 'Sound',
    'stage.chords': 'Chords',
    'stage.arrange': 'Arrange',
    'stage.convert': 'Convert',
    'stage.polish': 'Polish',
    'stage.export': 'Export',

    // Project panel
    'project.panel': 'Project browser',
    'project.tab.project': 'Project',
    'project.tab.library': 'Library',
    'project.collapse': 'Collapse panel',
    'project.expand': 'Expand project panel',
    'project.find': 'Find',
    'project.find.field': 'Find sounds, patterns…',
    'project.find.label': 'Search project',
    'project.song-order': 'Song order',
    'project.song-order.item': 'Position {pos}',
    'project.instruments': 'Instruments',
    'project.arpeggios': 'Arpeggios',
    'project.imported': 'Imported files',
    'status.player-time': 'Player time {n}%',
    'status.song-size': 'Song {kb} KB',
    'project.add': 'Add',
    'project.instruments-full': 'A song holds at most {n} instruments.',
    'instrument.type.tone': 'Tone',
    'instrument.type.buzz': 'Tone + env',
    'instrument.type.noise': 'Noise',
    'instrument.type.drum': 'Drum',

    // Display-mode switch and pattern toolbar
    'write.pattern': 'Pattern {pattern}',
    'write.mode.label': 'Display mode',
    'write.mode.tracker': 'Tracker',
    'write.mode.roll': 'Piano roll',
    'write.mode.notation': 'Notation',
    'write.mode.tab': 'Tab',
    'write.mode.split': 'Split',
    'write.cols.label': 'Columns',
    'write.cols.notes': 'Notes',
    'write.cols.volumes': 'Volumes',
    'write.cols.effects': 'Effects',
    'write.pattern.new': 'New',
    'fold.more': 'More',

    // Tracker grid
    'tracker.channel': '{ch}',
    'tracker.channel.part': '{ch} · {part}',
    'tracker.mute': 'Mute {ch}',
    'tracker.solo': 'Solo {ch}',
    'tracker.row': 'Row {row}',
    // The row's own two columns, as headed on the approved board.
    'tracker.head.env-period': 'Env',
    'tracker.head.noise': 'Ns',
    'tracker.head.env-period.label': 'Envelope period',
    'tracker.head.noise.label': 'Noise',
    // The row-wide head's screen-reader name (help text U, 25 November 2026).
    'tracker.head.row-wide': 'Envelope period, noise and event marker for the whole row',
    // The event marker column (boards desktop-29 and desktop-30; the label
    // is the title of the hover help grid.event, help text U).
    'tracker.head.event': 'Ev',
    'tracker.head.event.label': 'Event marker',

    // Inspector
    'inspector.panel': 'Inspector',
    'inspector.collapse': 'Collapse panel',
    'inspector.expand': 'Expand inspector',
    'inspector.cell': 'Row {row} · channel {ch}',
    'inspector.note': 'Note',
    'inspector.instrument': 'Instrument',
    'inspector.volume': 'Volume',
    'inspector.volume.value': '{hex} ({n})',
    'inspector.effect': 'Effect',
    'inspector.effect.none': 'none',
    'inspector.effect-help': 'Effect help',
    'inspector.envelope': 'Envelope',
    'inspector.ornament': 'Ornament',
    // More than one channel sets the envelope or the noise on the row.
    'inspector.row-shared': 'On this row · {kind}',
    'inspector.row-shared.envelope': 'envelope',
    'inspector.row-shared.noise': 'noise',
    // The thirteen effects (help text C.7; 7, 8, C and D by pro-grid.md
    // section 6): the name after the code.
    'fx.1': 'Slide up',
    'fx.2': 'Slide down',
    'fx.3': 'Glide to note',
    'fx.4': 'Sample position',
    'fx.5': 'Ornament position',
    'fx.6': 'On/off',
    'fx.7': 'Vibrato',
    'fx.8': 'Buzz vibrato',
    'fx.9': 'Envelope slide up',
    'fx.A': 'Envelope slide down',
    'fx.B': 'Speed',
    'fx.C': 'Note move',
    'fx.D': 'Buzz move',
    // The short letter beside each box of an effect: the places as help
    // text C.7 writes them.
    'fx.letter.x': 'x',
    'fx.letter.y': 'y',
    'fx.letter.z': 'z',
    'fx.letter.yz': 'yz',
    // Place labels (help text C.7): the name a screen reader gives each box
    // of an effect in the inspector, and the box's hover text.
    'fx.place.x': '{effect}: frames between steps',
    'fx.place.yz-step': '{effect}: size of each step',
    'fx.place.yz-line': '{effect}: line of the instrument to start from',
    'fx.place.yz-orn': '{effect}: step of the ornament to start from',
    'fx.place.y-on': '{effect}: frames on',
    'fx.place.z-off': '{effect}: frames off',
    'fx.place.yz-speed': '{effect}: frames for each row',
    // The moves' places (pro-grid.md section 6) and the move a C or D
    // effect plays, shown in the inspector: stand-ins.
    'fx.place.x-frames': '{effect}: frames per step',
    'fx.place.yz-depth': '{effect}: depth in periods',
    'fx.place.yz-move': '{effect}: the move',
    'fx.move-name': 'Move {nn} · {name}',

    // Mixer dock
    // The name a screen reader gives the whole bottom area; its hover title
    // is mixer.dock (help text C.8).
    'dock.label': 'Bottom panel',
    // The edges of the resizable panels (layout.md section 4)
    'panel.resize': 'Panel edge',
    'panel.resize.help': 'Drag to resize. Double-click for the automatic size.',
    'panel.edge.left': 'Project panel width',
    'panel.edge.right': 'Inspector width',
    'panel.edge.bottom': 'Bottom panel height',
    'panel.edge.keys': 'Keyboard height',
    'panel.edge.drums': 'Drum boxes height',
    'panel.edge.split': 'Lower pane height',
    'mixer.collapse': 'Collapse dock',
    'mixer.expand': 'Expand dock',
    'mixer.tab.mixer': 'Mixer',
    'mixer.tab.keyboard': 'Keyboard',
    'mixer.tab.registers': 'Registers',
    'mixer.noise': 'Noise',
    'mixer.envelope': 'Envelope',
    'mixer.shared': 'Shared by all channels',
    'mixer.tone': 'Tone',
    'mixer.mute': 'Mute {ch}',
    'mixer.solo': 'Solo {ch}',
    // The strips (help text C.8).
    'mixer.strip': '{ch} · {name}',
    'mixer.level': 'vol {n}',
    'mixer.tne': 'T · N · E',
    'mixer.tne.t': 'T',
    'mixer.tne.n': 'N',
    'mixer.tne.e': 'E',
    'mixer.noise.period': 'period {n}',
    'mixer.envelope.shape': 'shape {n}',
    'mixer.mute-noise': 'Mute Noise',
    'mixer.solo-noise': 'Solo Noise',
    'mixer.mute-envelope': 'Mute Envelope',
    'mixer.solo-envelope': 'Solo Envelope',

    // Status bar
    // Help text Q.8: the hint while writing in the Pro grid.
    'status.hint.write-tracker': 'Notes Z–M and Q–I · A note-off · Space plays · Enter plays from here · Ctrl+Z undo',
    // A period typed in the row's own column on a row with no envelope shape.
    'tracker.row.period-no-shape': 'Give a channel an envelope shape on this row first.',
    // Stand-ins for the design side to word (the buzz period as a note).
    'grid.env-note': 'The buzz is {cents} cents off this note.',
    'grid.follow': 'Follows the note: changing the note moves the buzz with it (=).',
    'status.keys.try': 'Keys only sound',
    'status.keys.write': 'Keys write notes',
    'status.keys.record': 'Keys record notes',
    'status.theme': 'Theme: {name}',
    'status.clock': '{chip} {clock} MHz · {rate} Hz',
    'theme.dark': 'Dark',
    'theme.light': 'Light',
    'theme.contrast': 'High contrast',
    'theme.retro': 'Retro',

    // Units (docs/17 section 3): the words the help cards and readouts put
    // round a number. Built by ui/help/units.js.
    'units.frame': '{n} frame',
    'units.frames': '{n} frames',
    'units.ms': '{n} ms',
    'units.millisecond': '{n} millisecond',
    'units.milliseconds': '{n} milliseconds',
    'units.second': '{n} second',
    'units.seconds': '{n} seconds',
    'units.both': '{ms} ({s})',
    'units.a-second': '{n} a second',

    // Status-bar sentences for paste (help text Q.7).
    'paste.cut-short': {
      pro: 'Pasted {n} of {m} rows. The rest would run past the end of the pattern.',
      simple: 'Only part of what you copied fits here. {n} of {m} rows were pasted.'
    },
    'paste.no-instrument': {
      pro: '{n} pasted notes use instruments this song does not have. They are pasted without an instrument.',
      simple: "{n} of the pasted notes use sounds this song doesn't have, so they have no sound set. Choose one for them."
    },
    'paste.not-rows': {
      pro: 'The clipboard does not hold rows from a pattern. Nothing was pasted.',
      simple: "There's nothing copied that can be pasted here."
    },
    // Paste and merge with nothing copied in this window.
    'paste.merge-none': {
      pro: 'Nothing has been copied in this window yet. Copy or paste rows here first, then paste and merge.',
      simple: 'Copy something here first, then you can paste and merge it.'
    },
    'paste.cut-short.channels': {
      pro: 'Pasted {n} of {m} channels. The rest would run past the last channel.',
      simple: 'Only part of what you copied fits here. {n} of {m} parts were pasted.'
    },
    'paste.no-instrument.one': {
      pro: '1 pasted note uses an instrument this song does not have. It is pasted without an instrument.',
      simple: "1 of the pasted notes uses a sound this song doesn't have, so it has no sound set. Choose one for it."
    },
    'paste.no-ornament': {
      pro: '{n} pasted notes use ornaments this song does not have. They are pasted without an ornament.',
      simple: "{n} of the pasted notes use a chord pattern this song doesn't have, so they play as plain notes."
    },
    'paste.no-ornament.one': {
      pro: '1 pasted note uses an ornament this song does not have. It is pasted without an ornament.',
      simple: "1 of the pasted notes uses a chord pattern this song doesn't have, so it plays as a plain note."
    },

    // Between projects (EDT-026): proposed words, for the design side to settle.
    'paste.retuned': {
      pro: 'The pasted rows came from a song with another chip clock, so their periods were retuned to keep their pitch.',
      simple: 'What you pasted came from a song made for another machine, so it was tuned to keep its notes the same.'
    },
    'paste.sounds-left': {
      pro: '{n} sounds from the pasted rows were left out because this song has no room for more. Their notes are pasted without an instrument.',
      simple: "{n} of the sounds that came with what you pasted didn't fit, so those notes have no sound set."
    },

    // Moving and removing in the lists (help text BM: the instruments, arpeggios and moves lists).
    'list.move.up': 'Move up',
    'list.move.down': 'Move down',
    'list.remove.ask.title': 'Remove {name}?',
    'list.remove.ask.body': '{n} notes use it. They will go silent where it played.',
    'list.remove.ask.body.one': '1 note uses it. It will go silent where it played.',
    'list.remove.ask.body.arpeggio': '{n} notes use it. They will play without an arpeggio.',
    'list.remove.ask.body.move': '{n} notes use it. The move will stop there.',
    'list.remove.ask.yes': 'Remove',
    'list.remove.ask.no': 'Keep it',
    'list.last': 'A song needs at least one instrument.',
    'list.unsure': 'Moved. A few notes may sound a little different. Undo puts them back.',

    // When more than one applies: the first, and how many others.
    'paste.more': '{sentence} (+{k} more)',

    // Simple view (help text N.2 and T): the frame's own words. A control
    // both views share keeps its Pro id with a Simple wording.
    'simple.stage.write': 'Write',
    'simple.stage.sounds': 'Sounds',
    'simple.stage.song': 'Song',
    'simple.stage.share': 'Share',
    'simple.stage.soon': 'This stage is not built yet.',
    'simple.show-more': 'Show more',
    'simple.show-less': 'Show less',
    'simple.help': 'Help',
    'about.menu': 'About {app}',
    'touch.more': 'More',
    'stage.arrange.phone': 'Song',
    'touch.step': 'Step {n}',
    'touch.octave-short': 'Oct {n}',
    'touch.step.label': 'Rows the cursor moves after a note',
    'touch.channels': 'Channels',
    'touch.row': 'Row',
    'sound.lane-switch': 'Lane shown',
    'top.where.write': 'Pattern {pattern} \u00b7 row {row}',
    'top.where.sound': 'Instrument {nn}',
    'touch.octave-down': 'Octave down',
    'touch.octave-up': 'Octave up',
    'touch.rest': 'Rest',
    'touch.delete': 'Delete',
    // Settings, Look holds these three (board desktop-208); command search and the phone page read the same words.
    'menu.item.view.note-names': 'Show note names as',
    'menu.item.view.radix': 'Numbers in',
    'menu.item.view.theme': 'Theme',
    'menu.choice.note-names.tracker': 'C-4',
    'menu.choice.note-names.music': 'C4',
    'menu.choice.radix.hex': 'Hex',
    'menu.choice.radix.dec': 'Decimal',
    'touch.hide': 'Hide',
    'touch.inspector': 'Inspector',
    'touch.cell-menu': 'Long-press \u00b7 row {row}, {ch}',
    'touch.cell-copy': 'Copy',
    'touch.cell-paste': 'Paste',
    'touch.cell-instrument': 'Change instrument...',
    'touch.cell-effect': 'Add effect...',
    // The Pro roll's note menu (interaction.md section 2): stand-in words, to be confirmed.
    'proroll.effect': 'Effect...',
    'proroll.sound': 'Sound and ornament...',
    'transport.compact': 'Speed {speed}, Octave {octave}, Step {step}',
    'transport.octave-step': 'Octave {octave}, Step {step}',
    'transport.compact.title': 'Octave and Step',
    'touch.keys-show': 'Keyboard',
    // The keyboard dock (board desktop-215b): stand-in words from the board until the help text gives them rows.
    // No longer shown (the tablet dock's line follows the Keys choice); kept while the help text lists it.
    'keyboard.button': 'Keyboard',
    'keyboard.range': '{from} to {to}',
    'keyboard.size': 'Size',
    'keyboard.size.small': 'Small',
    'keyboard.size.medium': 'Medium',
    'keyboard.size.large': 'Large',
    'keyboard.size.smaller': 'Smaller',
    'keyboard.size.larger': 'Larger',
    'keyboard.line.write': 'keys write notes at the cursor, then move it on by Step',
    'keyboard.line.computer': 'your computer keys play these keys too',
    'keyboard.line.record': 'play along after the one-bar count-in; notes go into Tune',
    'keyboard.line.record-part': 'Notes go into the chosen part',
    'keyboard.line.sound': 'Plays the sound \u00b7 writes nothing',
    'simple.record': 'Record',
    'simple.where': 'Where',
    'simple.where.value': '{block} · bar {n}',
    'simple.tempo': 'Tempo',
    'simple.key': 'Key',
    'simple.key.value': '{key} · {mood}',
    'simple.key.happy': 'Happy',
    'simple.key.sad': 'Sad',
    'simple.key.not-set': 'Not set',                                  // own stand-in: a key never read from the file (ruling of 6 December 2026)
    'simple.scale-lock': 'Scale lock',
    'simple.metronome': 'Metronome',
    'simple.made-for': 'Made for',
    'pro.load-failed': "The Pro view couldn't load: {reason}. Try again, or reload the page.",
    'touch.write-failed': 'The Write stage could not load: {reason}',

    // Simple view: a block with no name, a key's name, the machine's name
    // under Made for, and the status bar's line when nothing is to be told
    // (help text T).
    'simple.block-default': 'Block {n}',
    'simple.key.major': '{note} major',
    'simple.key.minor': '{note} minor',
    'simple.machine.ZX128': 'Spectrum 128K',
    'simple.machine.PENTAGON': 'Pentagon',
    'simple.status-help': 'Hover anything for help',
    // Editing
    'edit.transpose.report': '{n} notes out of range',

    // Stand-ins, to be worded by the design side.
    'transpose.report.one': '1 note out of range',
    'no-instrument': 'none',
    'unnamed-instrument': 'Instrument {nn}',
    'unnamed-arpeggio': 'Arpeggio {nn}',
    'no-arpeggios': 'No arpeggios yet',
    'no-instruments': 'No instruments yet',
    'drop-instrument': 'Channel {ch} is chosen, and the notes you type there use instrument {nn}.',
    // Help text S.2 (22 November 2026): the import singulars and the PT3
    // reader's repairs. The Export dialog's wording loads with it
    // (strings-export-en.js).
    'pt3.import.unset-spacing.one': {
      pro: '1 channel ends a line before the file has set a line spacing. Other players stay silent on such a channel until a later pattern sets one, and {app} does the same.',
      simple: 'Part of this song stays silent in places, the same as in other players. The file left out a setting it needed.'
    },
    'pt3.import.split-pattern.one': {
      pro: '1 pattern plays two ways depending on what came before it, so it is kept as two patterns.',
      simple: '1 block was copied so that the song plays as it was written.'
    },
    // Said when the Export dialog's own files cannot be loaded, so it is
    // needed before them.
    // The help card's files would not load (a stand-in until the design side words it).
    'help.load-failed': 'Help could not be loaded: {reason}',
    'export.load-failed': { pro: 'The export tools could not be loaded: {reason}', simple: 'Something went wrong getting ready to save. Try again.' },
    // Repairs to a damaged or unusual PT3: Pro wording; in Simple view they
    // all give the one line pt3.import.repaired.
    'pt3.import.repaired': 'The file had a few small faults. {app} fixed them so the song plays.',
    'pt3.import.position-count': 'The file says it has {n} positions but lists {list}; the list is used.',
    'pt3.import.loop-past-end': 'The loop position ({n}) is past the end of the song; the song loops to its start.',
    'pt3.import.speed-zero': 'The file gives a speed of 0; 1 is used.',
    'pt3.import.misaligned': '{n} channels of a pattern do not end on the same line as the pattern does; they are cut or filled to fit.',
    'pt3.import.misaligned.one': '1 channel of a pattern does not end on the same line as the pattern does; it is cut or filled to fit.',
    'pt3.import.sample-zero': 'The song uses sample 0, which PT3 does not normally have; sample 1 is used in its place.',
    'pt3.import.ornament-zero': 'Ornament 0 in the file is not empty; {app} always treats ornament 0 as no ornament.',
    'pt3.import.old-glide': 'The file was saved by Pro Tracker 3.{v} and uses glides; older versions start a glide slightly differently.',
    'pt3.import.sample-empty': 'Sample {n} is empty in the file; a silent sample is used.',
    'pt3.import.sample-loop': 'Sample {n} loops to a line it does not have; it loops on its last line.',
    'pt3.import.ornament-empty': 'Ornament {n} is empty in the file; an empty ornament is used.',
    'pt3.import.ornament-loop': 'Ornament {n} loops to a step it does not have; it loops on its last step.',
    'pt3.import.pattern-long': 'Pattern {n} is longer than {max} rows; the rest is left out.',
    'pt3.import.pattern-empty': 'Pattern {n} is empty in the file; one empty row is used.'
  });

  // The Moves list, the inspector's card for a move effect and the project panel's docked form on a tablet
  // (EDT-021, help text BF); the Sound stage's own words are in strings-sound-lanes-en.js.
  ui.addStrings('en', {
    'moves.list': 'Moves',
    'moves.unnamed': 'Move {nn}',
    'moves.none': 'No moves yet',
    'moves.step.new': 'Add a move',
    'moves.held': 'held',
    'inspector.effect.title': 'Effect · {name}',
    'inspector.effect.every': 'Frames per step',
    'inspector.effect.move': 'Move',
    'inspector.effect.depth': 'Depth',
    'inspector.effect.steps': '{n} steps · loop {step}',
    'inspector.effect.buzzMove.how': 'On the buzz period from this row, until another buzz move or D.00',
    'inspector.effect.editMove': 'Edit move',
    'status.effect.move': 'Effect {cell}: buzz move {n}, a step every {x} frames · Enter edits the move',
    'inspector.effect.noteMove.how': 'On the note from this row, until another note move or C.00',
    'inspector.effect.vibrato.how': 'A built-in up and down curve on the note from this row, until 7.00',
    'inspector.effect.buzzVibrato.how': 'A built-in up and down curve on the buzz period from this row, until 8.00',
    'inspector.effect.hear': 'Hear it',
    'inspector.effect.nomove': 'No move {n} in the Moves list',
    'panel.project': 'Project',
    'panel.close': 'Close project browser'
  });

  // The interaction standard's words (help text BM; interaction.md 4).
  ui.addStrings('en', {
    'tool.choose': 'Choose',
    'tool.choose.help': 'On: every tap adds to what is chosen.',
    'view.fit': 'Fit',
    'view.fit.help': 'Shows the whole block. Press again for the whole song. Ctrl+0.',
    'view.zoom-choice': 'Zoom to the choice',
    'view.zoom-in': 'Zoom in',
    'view.zoom-out': 'Zoom out',
    'play.this': 'Play this',
    'play.this.help': 'Plays only this, round and round, until Stop.',
    'play.choice': 'Play the choice',
    'hint.place': 'Click to play from here',
    'hint.zoom': 'Ctrl+wheel to zoom',
    'help.keys': 'Keys',
    // The pointer hints of the status line (interaction.md 1.13; help text BM).
    'hint.move': 'Drag to move',
    'hint.copy': 'Ctrl+drag to copy',
    'hint.resize': 'Drag the end to change its length',
    'hint.free': 'Hold Alt to move freely',
    'hint.menu': 'Right click for more',
    'hint.menu.touch': 'Press and hold for more',
    'hint.add': 'Click to add',
    'hint.box': 'Drag to choose',
    'hint.cancel': 'Esc to cancel',
    // Keys of commands shown in menus, cards and the keys sheet (1.13).
    'menu.key.view.fit': 'Ctrl+0',
    'menu.key.edit.duplicate': 'Ctrl+Shift+D',
    'menu.key.edit.cut': 'Ctrl+X',
    'menu.key.edit.copy': 'Ctrl+C',
    'menu.key.edit.paste': 'Ctrl+V',
    'menu.key.edit.select-all': 'Ctrl+A',
    'menu.key.edit.clear': 'Delete',
    'menu.key.pattern.insert-row': 'Insert',
    'menu.key.pattern.delete-row': 'Backspace',
    'menu.key.edit.interpolate': 'Ctrl+I',
    'ruler.loop-bar': 'Loop this bar',
    'edit.duplicate.help': 'Makes a copy straight after what is chosen. Ctrl+Shift+D.',
    'edit.interpolate.help': 'Fills the cells between the first and last chosen with evenly spaced values.',
    'edit.duplicate': 'Duplicate',
    'edit.select-all': 'Choose all',
    'edit.interpolate': 'Interpolate',
    'edit.insert-row': 'Insert row',
    'edit.delete-row': 'Delete row',
    // Every item's own menu (interaction.md 1.5 and section 2). Cut, Copy and Paste are the Edit
    // menu's own words, here too so that Simple, which has no menu bar, has them.
    'menu.item.edit.cut': 'Cut',
    'menu.item.edit.copy': 'Copy',
    'menu.item.edit.paste': 'Paste',
    'menu.what': 'What is this?',
    'pick.sound': 'Use this sound for new notes',
    'value.reset': 'Back to normal',
    'tool.rubber': 'Rubber',
    'tool.rubber.help': 'Click or drag across things to remove them.',
    'snap.label': 'Snap',
    'fold.zoom': 'Zoom',
    'fold.spread': 'Spread',
    'snap.step': 'Step',
    'snap.beat': 'Beat',
    'snap.bar': 'Bar',
    'snap.off': 'Off',
    'hear.setting': 'Hear things as I place and change them',
    'note.length.shorter': 'Shorter',
    'note.length.longer': 'Longer',
    'drum.loudness.soft': 'Soft',
    'drum.loudness.normal': 'Normal',
    'drum.loudness.accent': 'Accent',
    'drum.clear-row': 'Clear this row',
    'drum.copy-beat': 'Copy this bar\'s beat',
    'drum.paste-beat': 'Paste beat',
    'block.copy-new': 'Copy as a new block',
    'part.clear-here': 'Clear this part in this block',
    'part.sound': 'Sound...',
    'part.mute': 'Mute',
    'part.solo': 'Solo',
    'lane.copy': 'Copy lane',
    'lane.paste': 'Paste lane',
    'cell.transpose': 'Transpose',
    'cell.transpose.up-semitone': 'Up a semitone',
    'cell.transpose.down-semitone': 'Down a semitone',
    'cell.transpose.up-octave': 'Up an octave',
    'cell.transpose.down-octave': 'Down an octave',
    'cell.clear': 'Clear',
    'cell.magic-paste': 'Magic paste',
    'channel.clear-here': 'Clear channel in this pattern',
    'order.separate-copy': 'Make a separate copy',
    'order.remove': 'Remove from the order'
  });
})();
