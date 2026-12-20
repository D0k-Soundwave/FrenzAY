// SPDX-License-Identifier: GPL-3.0-or-later
// What the notation drawing needs from the score model, apart from the
// page and the drawing library (NOT-004, NOT-005, docs/15-notation-and-tab.md
// sections 1 and 3). Pure: no page. Loaded on first use (the notation
// group), after score.js and before the drawing library.
//
//   App.notation.vexDuration(event) -> 'q', '8d', 'hr', ...: the drawing
//     library's length code for a note or rest (r for a rest, d a dot)
//   App.notation.vexKeys(event, clef) -> ['c/4', 'g/5/X2', ...]: the
//     lines a note or chord sits on (a drum with its head's glyph code);
//     a rest the line it is drawn at
//   App.notation.systemsFor(measures, width, { minWidth, firstExtra }) ->
//     [[measure indexes]]: the measures on each line of the score, as many
//     to a line as fit the width at `minWidth` each (the first line less
//     `firstExtra` for its clef, key and time), never fewer than one
//   App.notation.rowOfSong(song, position, row) -> the step from the song's
//     start; App.notation.placeOfRow(song, step) -> { position, row } or
//     null past the end. The score counts steps through the song order once.
//   App.notation.staffChannel(id) -> the channel a staff stands for (A 0,
//     B 1, C 2, D 3), or null for a part's staff
//   App.notation.staffPart(id) -> 1..6: which part colour a staff takes
//   App.notation.channelSound(song, channel) -> the sound (instrument
//     number) the channel's notes take most often through the song order,
//     the first of them on a tie; null when its notes name none
//   App.notation.measureBlock(song, rowsPerBar, measureIndex) -> the block
//     (pattern number) the measure starts in, or null past the end
//   App.notation.eventAt(staff, measureIndex, rowInBar) -> { voice, index,
//     event } of the note sounding at that row on that staff (its first
//     voice first), or null
'use strict';
(function () {
  var App = window.App = window.App || {};
  var notation = App.notation = App.notation || {};

  var CODES = { whole: 'w', half: 'h', quarter: 'q', eighth: '8', '16th': '16', '32nd': '32' };
  var HEADS = { x: 'X2', 'circle-x': 'X3', diamond: 'D2' };
  // Where a rest sits: the middle line of each clef.
  var REST_LINE = { treble: 'b/4', bass: 'd/3', percussion: 'b/4' };
  var NAMES = ['c', 'd', 'e', 'f', 'g', 'a', 'b'];
  var STEP_INDEX = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 };
  var CHANNELS = { A: 0, B: 1, C: 2, D: 3 };
  // Each staff's colour: the parts as the piano roll colours them, the
  // channels as the tracker does (tracker-basics.js).
  var PART_COLOUR = { tune: 1, chords: 4, bass: 2, drums: 3, A: 1, B: 2, C: 3, D: 5 };

  function vexDuration(e) {
    var code = CODES[e.value];
    if (!code) throw new RangeError('no length code for ' + e.value);
    for (var i = 0; i < (e.dots || 0); i++) code += 'd';
    return e.kind === 'rest' ? code + 'r' : code;
  }

  function vexKeys(e, clef) {
    if (e.kind === 'rest') return [REST_LINE[clef] || REST_LINE.treble];
    return e.notes.map(function (n) {
      var key = NAMES[STEP_INDEX[n.step]] + '/' + n.octave;
      if (n.drum !== undefined && n.head && HEADS[n.head]) key += '/' + HEADS[n.head];
      return key;
    });
  }

  function systemsFor(measures, width, options) {
    var o = options || {};
    var min = o.minWidth > 0 ? o.minWidth : 240;
    var extra = o.firstExtra > 0 ? o.firstExtra : 0;
    var out = [];
    var at = 0;
    while (at < measures) {
      var room = width - (out.length === 0 ? extra : 0);
      var n = Math.max(1, Math.floor(room / min));
      var line = [];
      for (var i = 0; i < n && at < measures; i++) line.push(at++);
      out.push(line);
    }
    return out;
  }

  function rowOfSong(song, position, row) {
    var step = 0;
    for (var i = 0; i < position && i < song.positions.length; i++) step += song.patterns[song.positions[i]].rows;
    return step + row;
  }

  function placeOfRow(song, step) {
    if (step < 0) return null;
    var at = 0;
    for (var i = 0; i < song.positions.length; i++) {
      var rows = song.patterns[song.positions[i]].rows;
      if (step < at + rows) return { position: i, row: step - at };
      at += rows;
    }
    return null;
  }

  function channelSound(song, ch) {
    var count = {};
    var order = [];
    song.positions.forEach(function (pi) {
      var col = App.core.songChips.cellsOfChannel(song.patterns[pi], ch) || [];
      col.forEach(function (c) {
        var named = c && typeof c.note === 'number' ? App.core.cellInstrument(song, c) : undefined;
        if (typeof named !== 'number') return;
        if (!count[named]) { count[named] = 0; order.push(named); }
        count[named] += 1;
      });
    });
    var best = null;
    order.forEach(function (s) { if (best === null || count[s] > count[best]) best = s; });
    return best;
  }

  function measureBlock(song, rowsPerBar, mi) {
    var at = placeOfRow(song, mi * rowsPerBar);
    return at ? song.positions[at.position] : null;
  }

  function staffChannel(id) { return Object.prototype.hasOwnProperty.call(CHANNELS, id) ? CHANNELS[id] : null; }
  function staffPart(id) { return PART_COLOUR[id] || 1; }

  function eventAt(staff, mi, rowInBar) {
    var m = staff && staff.measures[mi];
    if (!m) return null;
    for (var v = 0; v < m.voices.length; v++) {
      var evs = m.voices[v].events;
      for (var i = 0; i < evs.length; i++) {
        var e = evs[i];
        if (e.kind === 'note' && e.row <= rowInBar && rowInBar < e.row + e.rows) return { voice: v, index: i, event: e };
      }
    }
    return null;
  }

  notation.vexDuration = vexDuration;
  notation.vexKeys = vexKeys;
  notation.systemsFor = systemsFor;
  notation.rowOfSong = rowOfSong;
  notation.placeOfRow = placeOfRow;
  notation.channelSound = channelSound;
  notation.measureBlock = measureBlock;
  notation.staffChannel = staffChannel;
  notation.staffPart = staffPart;
  notation.eventAt = eventAt;
})();
