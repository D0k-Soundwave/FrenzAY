// SPDX-License-Identifier: GPL-3.0-or-later
// What is playing here (EDT-025, Pro): its wording, in English. Loaded with
// the Pro grid and joined to the string table (NFR-008). The ids of help text
// BW.5 carry the design's words; the line labels and the small phrases
// beside the values (the "playinghere.line.*" and the rest below them) are
// the build's, for the design to word.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  ui.addStrings('en', {
    // Help text BW.5
    'playinghere.tab': 'Playing here',
    'playinghere.title': 'What is playing here',
    'playinghere.where': 'Row {row} · pattern {pattern} · position {position}',
    'playinghere.which': 'Show',
    'playinghere.this': 'This channel',
    'playinghere.all': 'Every channel',
    'playinghere.shared': 'Whole chip',
    'playinghere.cursor': 'cursor',
    'playinghere.go': 'Set on row {row}. Click to go there.',
    'playinghere.none': 'No lanes, moves or on/off switches in force here',
    'playinghere.carry': 'Play from here starts with all of this.',
    // The build's: what each line is called and the small words under a value
    'playinghere.line.note': 'Note',
    'playinghere.line.sound': 'Sound',
    'playinghere.line.ornament': 'Ornament',
    'playinghere.line.glide': 'Glide',
    'playinghere.line.buzz': 'Buzz',
    'playinghere.line.noise': 'Noise',
    'playinghere.line.volume': 'Volume',
    'playinghere.line.speed': 'Speed',
    'playinghere.line.lanes': 'Lanes',
    'playinghere.line.move': 'Move',
    'playinghere.line.onoff': 'On/off',
    'playinghere.sound.line': 'line {n}',
    'playinghere.silent': 'not sounding',
    'playinghere.ornament.step': 'step {n}',
    'playinghere.ornament.new': ', new note',
    'playinghere.glide.to': 'to {note}, {step} a frame',
    'playinghere.glide.per': '{step} a frame',
    'playinghere.glide.every': '{step} every {n} frames',
    'playinghere.buzz.shape': 'shape {shape}',
    'playinghere.buzz.period': 'period {period}',
    'playinghere.noise.one': 'the chip’s one noise',
    'playinghere.volume.was': 'was {value} from {row}',
    'playinghere.move.note': 'note move, step {step} of {n}',
    'playinghere.move.buzz': 'buzz move, step {step} of {n}',
    'playinghere.onoff.value': 'on {on}, off {off} frames',
    'playinghere.badge.other': '{position}·{row}',
    'playinghere.channel': 'Channel {ch}',
    'playinghere.close': 'Close'
  });
})();
