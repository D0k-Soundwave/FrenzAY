// SPDX-License-Identifier: GPL-3.0-or-later
// Small helpers that several files need, kept once. Loaded right after the
// core's index, before any file that uses them.
//   core.small.isInt(v, lo, hi)  a whole number from lo to hi
//   core.small.isObject(v)       a plain object (not null, not an array)
//   core.small.rowsPerBeat(song) rows a beat, four where the song has none
//   core.small.stepsPerBar(song) rows in a bar
//   core.small.barText(song, position, row) the place as "bar.beat", counted from the song's start
//   core.small.hex2(n)           two capital hex digits
//   core.small.toBytes(input)    a Uint8Array from bytes or an array-like, else null
//   core.small.reportGroup(id)   which of the import report's three groups a note belongs to:
//                                'in' (what came in), 'changed' (what was changed) or 'left-out'
//   core.small.rollView(notes, range, lanes, centre) -> { top }: the highest pitch in view when a
//                                piano roll `lanes` rows tall opens on a block (every roll, Pro, Timeline)
//   core.small.copyData(v)       a copy of data (a song, a block) exactly as JSON.parse(JSON.stringify(v))
//                                makes it, in about 40% of its time on a whole song [M: 24 December
//                                2026, Chromium, the 85-block test song: 6.6 ms against 16 ms]
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};

  function isInt(v, lo, hi) { return typeof v === 'number' && Math.floor(v) === v && v >= lo && v <= hi; }
  function isObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function rowsPerBeat(song) { return song.rowsPerBeat > 0 ? song.rowsPerBeat : 4; }
  function stepsPerBar(song) { return (song.rowsPerBeat || 4) * (song.timeSignature ? song.timeSignature.beats : 4); }
  function barText(song, position, row) {
    var step = row;
    for (var p = 0; p < position && p < song.positions.length; p++) step += song.patterns[song.positions[p]].rows;
    var bar = stepsPerBar(song);
    return (Math.floor(step / bar) + 1) + '.' + (Math.floor((step % bar) / rowsPerBeat(song)) + 1);
  }
  function hex2(n) { var s = Number(n).toString(16).toUpperCase(); return s.length < 2 ? '0' + s : s; }
  function toBytes(input) {
    if (input instanceof Uint8Array) return input;
    if (input && typeof input.length === 'number' && typeof input !== 'string' && typeof input !== 'function') return new Uint8Array(input);
    return null;
  }

  // A copy of data as a JSON round trip makes it: a non-finite number and
  // -0 become null and 0, a field holding undefined or a function is left
  // out and an array's such entry is null, the fields in the same order.
  // Anything but a plain object or array (a toJSON, a typed array, a boxed
  // value) is copied by the round trip itself, so the result is always the same.
  var plainProto = Object.prototype;
  function copyData(v) {
    if (v === null) return null;
    var t = typeof v;
    if (t === 'number') return isFinite(v) ? (v === 0 ? 0 : v) : null;
    if (t !== 'object') return v;
    var i, e, out;
    if (Array.isArray(v)) {
      var n = v.length;
      out = new Array(n);
      for (i = 0; i < n; i++) {
        e = v[i];
        out[i] = e === undefined || typeof e === 'function' || typeof e === 'symbol' ? null : copyData(e);
      }
      return out;
    }
    var proto = Object.getPrototypeOf(v);
    if ((proto !== plainProto && proto !== null) || typeof v.toJSON === 'function') return JSON.parse(JSON.stringify(v));
    out = {};
    var keys = Object.keys(v);
    for (i = 0; i < keys.length; i++) {
      e = v[keys[i]];
      if (e === undefined || typeof e === 'function' || typeof e === 'symbol') continue;
      if (keys[i] === '__proto__') Object.defineProperty(out, '__proto__', { value: copyData(e), enumerable: true, writable: true, configurable: true });
      else out[keys[i]] = copyData(e);
    }
    return out;
  }

  // The import report's notes (every reader's { id, values }) each belong to one of three groups. A
  // reader writes the group on the note; this is where the ids are sorted. An id not listed is a change.
  var REPORT_IN = { tempo: 1, 'tempo-changes': 1, 'mod-mapped': 1 };
  var REPORT_LEFT_OUT = {
    'chord-notes': 1, 'drums-left-out': 1, together: 1, 'meter-changes': 1, 'tempo-left-out': 1, 'mod-dropped': 1,
    'cells-as-rests': 1, repeats: 1, grace: 1, cue: 1
  };
  function reportGroup(id) { return REPORT_IN[id] ? 'in' : REPORT_LEFT_OUT[id] ? 'left-out' : 'changed'; }

  // The pitch rows a roll opens on, `lanes` rows tall: the whole range when it fits; else the block's
  // sounding notes lowest to highest, centred, when they fit; else the first notes (the earliest,
  // centred); a block with no notes centres `centre` (the octave in use; C4 when not given). -> { top }:
  // the highest pitch in view, held inside the range drawn.
  function rollView(notes, range, lanes, centre) {
    var span = range.high - range.low + 1;
    if (span <= lanes) return { top: range.high };
    var held = function (top) { return { top: Math.max(range.low + lanes - 1, Math.min(range.high, top)) }; };
    if (!notes.length) return held((typeof centre === 'number' ? centre : 60) + Math.floor(lanes / 2));
    var low = 127, high = 0;
    notes.forEach(function (n) { low = Math.min(low, n.note); high = Math.max(high, n.note); });
    if (high - low + 1 <= lanes) return held(high + Math.floor((lanes - (high - low + 1)) / 2));
    var first = notes[0];
    notes.forEach(function (n) { if (n.row < first.row || (n.row === first.row && n.note < first.note)) first = n; });
    return held(first.note + Math.floor(lanes / 2));
  }

  core.small = Object.freeze({
    rollView: rollView, copyData: copyData,
    isInt: isInt, isObject: isObject, rowsPerBeat: rowsPerBeat, stepsPerBar: stepsPerBar, barText: barText, hex2: hex2, toBytes: toBytes, reportGroup: reportGroup
  });
})();
