// SPDX-License-Identifier: GPL-3.0-or-later
// The Simple frame's workings (docs/design/simple-build-plan.md slice 1):
// its four stages, and what the top bar's Where and Key say. Plain words
// come from the string table; this file gives the facts, with numbers from
// 1 and no hex (docs/design/simple-mode.md section 3).
//
// Pure: no page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // Simple shows four stages; Pro keeps its seven (simple-mode.md 2).
  var STAGES = Object.freeze(['write', 'sounds', 'song', 'share']);
  // The Simple stage that covers each Pro one. Convert appears in Simple
  // only after an import, and Polish is a button, so both open Write.
  var COVERS = { write: 'write', sound: 'sounds', chords: 'sounds', arrange: 'song', export: 'share' };

  function stageFor(stage) {
    if (STAGES.indexOf(stage) !== -1) return stage;
    return COVERS[stage] || 'write';
  }

  // The key's home note by the circle of fifths, from 7 flats to 7 sharps.
  var SHARP = '♯', FLAT = '♭';
  var MAJOR = ['C' + FLAT, 'G' + FLAT, 'D' + FLAT, 'A' + FLAT, 'E' + FLAT, 'B' + FLAT, 'F',
    'C', 'G', 'D', 'A', 'E', 'B', 'F' + SHARP, 'C' + SHARP];
  var MINOR = ['A' + FLAT, 'E' + FLAT, 'B' + FLAT, 'F', 'C', 'G', 'D',
    'A', 'E', 'B', 'F' + SHARP, 'C' + SHARP, 'G' + SHARP, 'D' + SHARP, 'A' + SHARP];

  // key: the song's { fifths: -7 to 7, mode: 'major'|'minor' }, or nothing
  // for C major. -> { note, mode }
  function keyName(key) {
    var k = key || { fifths: 0, mode: 'major' };
    var minor = k.mode === 'minor';
    return { note: (minor ? MINOR : MAJOR)[k.fifths + 7], mode: minor ? 'minor' : 'major' };
  }

  // Where the song is: entry `position` of the song order, at `row`.
  // -> { name: the block's name or null, number: the block's number from 1,
  //      bar: from 1 }
  function where(song, position, row) {
    var index = song.positions[position];
    var pattern = song.patterns[index] || {};
    var beats = song.timeSignature ? song.timeSignature.beats : 4;
    var perBar = (song.rowsPerBeat || 4) * beats;
    return { name: pattern.name ? pattern.name : null, number: App.core.blockNumber(song, index), bar: Math.floor(row / perBar) + 1 };
  }

  // A new, empty song for the view it is made in: scale lock on in Simple
  // view, as board desktop-19 shows it, and off in Pro view
  // (simple-build-plan.md 7). Otherwise the song model's new song.
  function newSong(view, options) {
    var song = App.core.createSong(options);
    song.scaleLock = view === 'simple';
    return song;
  }

  ui.newSong = newSong;
  // A stage pressed in the stage tabs or rail: that stage; pressed again while Songs in this project is showing on
  // it, back to the stage with the screen closed (the phone's Songs heading has no Back: boards phone-46 and 47).
  function stagePress(state, name) {
    var out = { stage: name, start: false };
    if (state.songsScreen === true && state.stage === name) out.songsScreen = false;
    return out;
  }

  ui.simpleModel = { STAGES: STAGES, stageFor: stageFor, keyName: keyName, where: where, stagePress: stagePress };
})();
