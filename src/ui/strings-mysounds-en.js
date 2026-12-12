// SPDX-License-Identifier: GPL-3.0-or-later
// My sounds' wording (SND-011, SND-026; docs/design/my-sounds.md; help text
// AX), in English. Loaded with the Sounds stage and joined to the table
// (NFR-007, NFR-008).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var both = function (pro, simple) { return { pro: pro, simple: simple }; };

  ui.addStrings('en', {
    // Help text AX
    'mysounds.title': 'My sounds',
    'mysounds.store.ask': 'Keep your sounds in this browser, so they are here next time?',
    'mysounds.store.yes': 'Keep them here',
    'mysounds.store.no': 'Only for now',
    'mysounds.store.warn': both('A browser can clear what it keeps. Save a copy of your sounds now and then.', 'A browser can sometimes forget things. Save a copy of your sounds now and then.'),
    'mysounds.favourites': 'Favourites',
    'mysounds.favourite': 'Favourite',
    'mysounds.use': 'Use for the {part}',
    'mysounds.rename': 'Rename',
    'mysounds.remove': 'Remove',
    'mysounds.remove.ask': both('Remove "{name}" from My sounds?', 'Remove "{name}" from your sounds?'),
    'mysounds.removed': 'Removed "{name}".',
    // Stand-in words until the help text gives its own: the Undo line after any other change of My sounds (UIX-029).
    'mysounds.changed': 'Changed "{name}".',
    'mysounds.from.made': 'Made',
    'mysounds.from.copied': 'Copied',
    'mysounds.from.imported': 'Imported from {file}',
    'mysounds.search': 'Find a sound',
    'mysounds.empty': both('No sounds kept yet. Keep any sound you like, or import sounds from songs.', 'No sounds kept yet. Tap the heart on a sound you like, or bring in sounds from a song.'),
    'mysounds.import': both('Import sounds…', 'Bring in sounds…'),
    'mysounds.import.title': 'Sounds found',
    'mysounds.import.from': 'From {file}',
    'mysounds.import.used': 'Played {n} times',
    'mysounds.import.all': 'Tick all',
    'mysounds.import.none': 'Tick none',
    'mysounds.import.skip-same': 'Leave out sounds I already have',
    'mysounds.import.keep': 'Keep the ticked sounds',
    'mysounds.import.kept': 'Kept {n} sounds.',
    'mysounds.import.kept.one': 'Kept 1 sound.',
    'mysounds.import.same': '{n} sounds you already have were left out.',
    'mysounds.import.none-found': 'No sounds were found in {file}.',
    'mysounds.save.one': 'Save this sound…',
    'mysounds.save.chosen': 'Save the chosen sounds…',
    'mysounds.save.all': 'Save a copy of all my sounds…',
    'mysounds.save.vortex': 'Save as Vortex Tracker text…',
    'mysounds.choose': 'Choose',
    'mysounds.chosen': '{n} chosen',
    // AX continued: categories
    'mysounds.category': both('Category', 'Kind of sound'),
    'mysounds.category.change': both('Change category', 'Move to…'),
    'mysounds.cat.lead': both('Lead', 'Tunes'),
    'mysounds.cat.bass': both('Bass', 'Basses'),
    'mysounds.cat.pad': both('Pad', 'Pads'),
    'mysounds.cat.chord': both('Chord', 'Chords'),
    'mysounds.cat.pluck': both('Pluck', 'Plucks'),
    'mysounds.cat.kick': both('Kick', 'Kick drums'),
    'mysounds.cat.snare': both('Snare', 'Snares'),
    'mysounds.cat.hat': both('Hat', 'Hi-hats and cymbals'),
    'mysounds.cat.tom': both('Tom', 'Toms'),
    'mysounds.cat.effect': both('Effect', 'Effects'),
    'mysounds.cat.kit': both('Kit', 'Drum kits'),
    'mysounds.cat.other': both('Other', 'Not sorted yet'),
    // AX continued: hear and play
    'mysounds.example': both('Hear an example', 'Hear it in a tune'),
    'mysounds.example.stop': 'Stop',
    'mysounds.play': both('Play it', 'Play it yourself'),
    'mysounds.play.hint': both('Play with the keys, a MIDI keyboard or the keys on screen. Nothing is written into the song.', 'Play with the keys or the keys on screen. Nothing goes into your song.'),
    'mysounds.example.use': 'Put this example in the {part}',

    // AX continued: points from the board drafts
    'mysounds.unnamed': both('Sample {s} + ornament {o}', 'Sound {n}'),
    'mysounds.example.playing': both('Playing an example of {name}', 'Playing {name} in a tune'),
    'mysounds.status': both('Click a sound to hear an example · double-click to use it for the selected part', 'Tap a sound to hear it in a tune · tap Use to put it in your song'),
    'mysounds.range.drum': 'One key',
    // AX continued: the build's stand-ins worded
    'mysounds.part-name': '{part} sound',
    'mysounds.count': '{n} sounds',
    'mysounds.count.one': '1 sound',
    'mysounds.saved': 'Saved {file}.',
    'mysounds.not-read': both('{file} could not be read as songs or sounds.', '{file} could not be opened.'),
    'mysounds.keep-song': 'Keep in My sounds',
    'mysounds.kept': both('Kept "{sound}" in My sounds.', 'Kept "{sound}" in your sounds.'),
    'mysounds.close': 'Close',
    'mysounds.name': 'Name',
    'mysounds.undo': 'Undo',
    'mysounds.cancel': 'Cancel',
    'mysounds.range': 'Range',
    'mysounds.from': 'From',
    'mysounds.built-in': 'Built-in · {family}',
    // Stand-ins (reported with the job)
    'mysounds.uses': 'Uses',
    'mysounds.more': 'More'
  });
})();
