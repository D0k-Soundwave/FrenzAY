// SPDX-License-Identifier: GPL-3.0-or-later
// The wording of Make a sound from these (SND-029) and Save this sound as a WAV (SND-030), in
// English (help text BW.1 to BW.4; ids as BW.9 gives them). Loaded with the soundTools group
// (NFR-008). Six ids (fromnotes.none, .long, .full-ornaments, .made and soundwav.failed,
// .saved) hold a sentence the help text does not give yet; they are proposals named in the build report.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  ui.addStrings('en', {
    // Make a sound from these (BW.1)
    'fromnotes.title': 'Make a sound from these',
    'fromnotes.sub': '{n} notes from the {part}, bar {bar}',
    'fromnotes.sub.many': '{n} notes from the {part}, bars {from} to {to}',
    'fromnotes.sub-pro': '{n} notes · {ch} · rows {from} to {to} · {frames} frames',
    'fromnotes.lane.loud': { simple: 'Loudness', pro: 'Volume' },
    'fromnotes.lane.pitch': 'Pitch',
    'fromnotes.hear': 'Hear',
    'fromnotes.round': 'Playing round and round',
    'fromnotes.how': 'How the new sound plays',
    'fromnotes.same': 'Same on every note',
    'fromnotes.follows': 'Follows the note',
    'fromnotes.follows-note': 'Follows the note plays this little tune from whatever note you write. Same on every note suits drums and effects.',
    'fromnotes.follows-note-pro': 'Follows the note keeps the pitch as steps from the first note, {note} = 0. Same on every note keeps the periods as they are.',
    'fromnotes.name': 'Name',
    'fromnotes.name-value': '{part} run',
    'fromnotes.keep': 'Keep in My sounds',
    'fromnotes.cancel': 'Cancel',
    'fromnotes.make': 'Make',
    'fromnotes.close': 'Close',
    'fromnotes.where': 'Joins the sounds of this project. Your notes stay as they are.',
    'fromnotes.where-pro': 'Becomes instrument {nn}. The notes stay as they are.',
    // Hover help (BW.2)
    'fromnotes.help.title': 'Turns the chosen notes into one new sound that plays them as a little tune, round and round. Your notes stay as they are.',
    'fromnotes.help.lane.loud': { simple: 'How loud the new sound is at each moment, taken from the chosen notes.', pro: 'How loud the new sound is at each moment, taken from the chosen notes.' },
    'fromnotes.help.lane.pitch': 'The pitch of the new sound at each moment, taken from the chosen notes. The line above marks where it loops.',
    'fromnotes.help.hear': 'Plays the new sound round and round, as it will play in a song. Press again to stop.',
    'fromnotes.help.same': 'The sound plays these exact pitches whatever note you write. Suits drums and effects. Pro: the periods are kept as they are.',
    'fromnotes.help.follows': 'The sound plays this little tune starting from whatever note you write, higher or lower. Pro: pitch kept as steps from the first note.',
    'fromnotes.help.name': 'The new sound\'s name, as the sounds list shows it.',
    'fromnotes.help.keep': 'Also keeps the new sound in My sounds, to use in other projects.',
    'fromnotes.help.make': 'Makes the sound and adds it to this project\'s sounds. Pro: as instrument {nn}. Undo takes it away.',
    // Said when the sound cannot be made (not in the help text yet: proposed wording)
    'fromnotes.none': 'Choose some notes first.',
    'fromnotes.long': 'These notes run for more than {n} frames. Choose fewer notes.',
    'fromnotes.full-ornaments': 'A song holds {n} arpeggios.',
    'fromnotes.made': '{sound} made.',

    // Save this sound as a WAV (BW.3)
    'soundwav.title': 'Save this sound as a WAV',
    'soundwav.sound': { simple: '{sound} · the {part}\'s sound', pro: '{nn} {sound}' },
    'soundwav.notes': 'Notes',
    'soundwav.one': 'One note',
    'soundwav.range': 'A range of notes',
    'soundwav.note': 'Note',
    'soundwav.note-hint': 'every change plays',
    'soundwav.from': 'From',
    'soundwav.to': 'to',
    'soundwav.length': 'Length',
    'soundwav.seconds': { simple: '{n} seconds', pro: '{s} s · {frames} fr' },
    'soundwav.seconds.one': '1 second',
    'soundwav.loop-min': 'Looping sounds, at least',
    'soundwav.loop-note': 'A sound that loops never ends by itself: its file is at least this long. A sound that ends sooner is cut at Length.',
    'soundwav.machine': 'Machine',
    'soundwav.zx128': { simple: 'Spectrum 128K', pro: '128K · {clock} MHz' },
    'soundwav.pentagon': { simple: 'Pentagon', pro: 'Pentagon · {clock} MHz' },
    'soundwav.file': 'One file, {name}, about {size} KB',
    'soundwav.files-pro': '{n} files, one a note: {first} to {last} · {rate} Hz · 16-bit · stereo · about {size} MB',
    'soundwav.files-short': '{n} files, one a note · about {size} MB',
    'soundwav.hear': 'Hear',
    'soundwav.cancel': 'Cancel',
    'soundwav.save': 'Save',
    // Hover help (BW.4)
    'soundwav.help.title': 'Saves this sound playing one note, or a range of notes in Pro, as a sound file any music program can open.',
    'soundwav.help.note': 'The note the sound plays in the file. Every change plays it.',
    'soundwav.help.one': 'Saves one file, the sound playing one note.',
    'soundwav.help.range': 'Saves one file for each note from the first to the last, for a sampler.',
    'soundwav.help.length': 'How long each file is. A sound that ends sooner is cut here.',
    'soundwav.help.loop-min': 'A sound that loops never ends by itself, so its file is at least this long.',
    'soundwav.help.machine': 'The machine the sound is played on. A Pentagon\'s chip runs at a slightly different speed, so the same note is a little lower.',
    'soundwav.help.hear': 'Plays the sound as it will be saved: the note, the length and the machine.',
    'soundwav.help.save': 'Saves the file, or one file for each note.',
    // Said when it cannot be saved (not in the help text yet: proposed wording)
    'soundwav.failed': 'The WAV could not be made: {why}',
    'soundwav.saved': 'Saved {n} files.'
  });
})();
