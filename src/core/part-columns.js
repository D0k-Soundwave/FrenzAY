// SPDX-License-Identifier: GPL-3.0-or-later
// Every display edits every song (UIX-026, D0k 15 December 2026;
// docs/design/every-view.md 2.1): the heard notes of a block of parts,
// channel by channel, worked out from the planner's own answer for the
// block (its `sources`: per frame and channel, the written thing heard), so
// a display that shows columns of cells (Pro's tracker, piano roll and
// Timeline) can show a block written in parts. Nothing here is stored or
// changes the song; the answer is kept by the block's mark (core.blockKey),
// as the channel marks are (ui.channelModel).
//
//   App.core.partColumns.heard(song, patternIndex) -> {
//     kind,        'parts' | 'cells' | 'empty' (core.blockKind); only a parts block has pieces
//     starts,      the frame each step starts on, and one past the last (core.rowStarts at the song's pace)
//     length,      the block's frames
//     sources,     per frame [A, B, C]: the written key heard ('tune:3', 'chords:12', ...), or null
//     pieces       the heard pieces, in order of start, then channel
//   }
//
// A heard piece is a run of frames on one channel with one written thing
// heard on it, a new piece wherever that changes or the voice's age goes
// back (a note started again after a drum's turn). A channel carrying two
// at once (hiss on top, the buzz voice) has a piece for each, each naming
// the other in `with`; every other frame heard is in exactly one piece:
//   { channel, from, to (frames, `to` one past the last), row, rowEnd (steps: the step `from` is in,
//     and the first step starting at or after `to`), note (the pitch heard at `from`, null for a drum),
//     key (the written key), source, role, cut, with (written keys also heard on it, hiss on top or the buzz voice) }
// Written keys and sources:
//   'tune:3', 'bass:0', 'counter:1'  { part, index }                      (index in pattern.parts[part])
//   'chords:12'                     { part: 'chords', row, indexes }       (the chord starting on step 12)
//   'drums:7'                       { part: 'drums', index, roll }         (a roll's quick hit names its written hit)
//   'echo:tune:3'                   { part: 'echo', of: <source> }         (the Echo of that note or chord)
//   'thicken:tune:3'                { part: 'thicken', of: <source> }      (Thicken's second layer of it)
// Roles: 'head' (the first piece heard of a Tune, Bass or Chords note:
// where it is edited), 'rest' (any later piece of the same note: after a
// drum's turn, after a hop to another channel), 'echo', 'counter',
// 'thicken', 'drum'; and 'shared' for a chord note the planner leaves out
// because the Tune or the Bass holds it (way 1) or because the chord has it
// twice (way 2): drawn, never heard, so outside every heard frame
// (shared: true, heard: false, by: 'tune' | 'bass' | 'chords').
// `cut`: on the last piece of a written thing, the frames short of its
// written end it is not heard (0 if none); 0 on every other piece.
//
// The block is planned as Pro plays it (the notes as written, without
// Simple's clash fixes), as the channel marks are. Extra columns and the
// virtual channel are cells in every block and are shown as cells.
//
// Pure: no page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};

  // As many blocks as the song's own size asks for (core.keptBlocks), as ui.channelModel keeps.
  var kept = new Map();

  // A planner key ('tune:3', 'thicken:chords:2', ...) as what is written.
  // -> { key, source, part } or null where the key names nothing written.
  function writtenOf(raw, w) {
    var at = raw.indexOf(':');
    if (at < 0) return null;
    var part = raw.slice(0, at);
    var rest = raw.slice(at + 1);
    if (part === 'thicken') {
      var of = writtenOf(rest, w);
      return of ? { key: 'thicken:' + of.key, source: { part: 'thicken', of: of.source }, part: 'thicken' } : null;
    }
    var n = Number(rest);
    var list = w[part];
    if (!list || !(n >= 0 && n < list.length)) return null;
    if (part === 'tune' || part === 'bass' || part === 'counter') return { key: part + ':' + list[n], source: { part: part, index: list[n] }, part: part };
    if (part === 'chords') return { key: 'chords:' + list[n].row, source: { part: 'chords', row: list[n].row, indexes: list[n].indexes.slice() }, part: part };
    if (part === 'drums') return { key: 'drums:' + list[n].index, source: { part: 'drums', index: list[n].index, roll: list[n].roll }, part: part };
    if (part === 'echo') {
      var e = list[n];
      var inner = e.part === 'chords' ? 'chords:' + e.row : e.part + ':' + e.index;
      var src = e.part === 'chords' ? { part: 'chords', row: e.row, indexes: e.indexes.slice() } : { part: e.part, index: e.index };
      return { key: 'echo:' + inner, source: { part: 'echo', of: src }, part: part };
    }
    return null;
  }

  // The frame a written thing of the input ends on, by its planner key.
  function endOf(raw, input) {
    var at = raw.indexOf(':');
    var part = raw.slice(0, at);
    var rest = raw.slice(at + 1);
    if (part === 'thicken') return endOf(rest, input);
    var n = Number(rest);
    var p = input.parts[part];
    if (!p) return 0;
    if (part === 'chords') return p.chords[n].off;
    if (part === 'drums') {
      var h = p.hits[n];
      var d = p.kit[h.drum];
      return h.on + core.soundForm.drumLength(d);
    }
    return p.notes[n].off;
  }

  var ROLE = { echo: 'echo', counter: 'counter', thicken: 'thicken', drums: 'drum' };

  // The step a frame is in, by the block's step starts.
  function stepOf(starts, f) {
    var lo = 0;
    var hi = starts.length - 2;
    while (lo < hi) {
      var mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= f) lo = mid; else hi = mid - 1;
    }
    return lo;
  }
  // The first step starting at or after frame f (the steps when none).
  function stepAtOrAfter(starts, f) {
    for (var r = 0; r < starts.length - 1; r++) if (starts[r] >= f) return r;
    return starts.length - 1;
  }

  // The heard pieces of a plan. r: App.allocator.plan's answer; input and
  // written: core.blockPlanWritten's; starts: the step starts.
  function piecesOf(r, input, written, starts) {
    var len = r.frames.length;
    var names = {};
    var name = function (raw) {
      if (!has(names, raw)) names[raw] = writtenOf(raw, written);
      return names[raw];
    };
    var sources = new Array(len);
    var pieces = [];
    // Each channel's open pieces by planner key: one channel may carry two
    // written things at once (hiss on top, the buzz voice), each its own piece.
    var open = [{}, {}, {}];
    var close = function (c, raw) { pieces.push(open[c][raw]); delete open[c][raw]; };
    for (var f = 0; f < len; f++) {
      var row = r.sources[f] || [null, null, null];
      sources[f] = [null, null, null];
      for (var c = 0; c < 3; c++) {
        var keys = row[c] ? row[c].split('+') : [];
        Object.keys(open[c]).forEach(function (raw) { if (keys.indexOf(raw) === -1) close(c, raw); });
        if (!keys.length) continue;
        var named = keys.map(name);
        sources[f][c] = named.filter(Boolean).map(function (x) { return x.key; }).join('+') || null;
        // The voice heard is the first's (its age: a note started again begins a new piece).
        var v = r.voices[f] ? r.voices[f][c] : null;
        keys.forEach(function (raw, i) {
          var w = named[i];
          var age = i === 0 && v && typeof v.age === 'number' ? v.age : null;
          var others = named.filter(function (x, j) { return x && j !== i; }).map(function (x) { return x.key; });
          var cur = open[c][raw];
          if (cur && !(age !== null && cur.age !== null && age <= cur.age)) {
            cur.to = f + 1;
            cur.age = age;
            others.forEach(function (k) { if (cur.with.indexOf(k) === -1) cur.with.push(k); });
            return;
          }
          if (cur) close(c, raw);
          open[c][raw] = { channel: c, from: f, to: f + 1, raw: raw, age: age,
            note: i === 0 && v && typeof v.note === 'number' && w && w.part !== 'drums' ? v.note : null,
            key: w ? w.key : null, source: w ? w.source : null, part: w ? w.part : null, with: others };
        });
      }
    }
    for (var k = 0; k < 3; k++) Object.keys(open[k]).forEach(function (raw) { close(k, raw); });
    pieces.sort(function (a, b) { return a.from - b.from || a.channel - b.channel; });

    // Roles: the first piece of a Tune, Bass or Chords note is its head.
    var seen = {};
    var last = {};
    pieces.forEach(function (p) {
      if (ROLE[p.part]) p.role = ROLE[p.part];
      else if (p.key !== null && !seen[p.key]) { p.role = 'head'; seen[p.key] = true; } else p.role = 'rest';
      if (!last[p.raw] || p.to >= last[p.raw].to) last[p.raw] = p;
    });
    // The frames short of the written end, on the last piece.
    pieces.forEach(function (p) {
      var end = Math.min(endOf(p.raw, input), len);
      p.cut = last[p.raw] === p ? Math.max(0, end - p.to) : 0;
    });
    var out = pieces.map(function (p) {
      return { channel: p.channel, from: p.from, to: p.to, row: stepOf(starts, p.from), rowEnd: stepAtOrAfter(starts, p.to),
        note: p.note, key: p.key, source: p.source, role: p.role, cut: p.cut, with: p.with, shared: false, heard: true };
    });

    // Chord notes left out: shared with the Tune or the Bass (way 1), or doubled (way 2).
    var chordChannel = function (n, from, to) {
      var count = [0, 0, 0];
      for (var g = from; g < to && g < len; g++) {
        var row = r.sources[g] || [];
        for (var c = 0; c < 3; c++) if (row[c] && row[c].split('+').indexOf('chords:' + n) !== -1) count[c]++;
      }
      var best = count[0] >= count[1] && count[0] >= count[2] ? 0 : count[1] >= count[2] ? 1 : 2;
      return count[best] ? best : null;
    };
    (r.report && r.report.decisions || []).forEach(function (d) {
      if (d.part !== 'chords' || (d.what !== 'shared' && d.what !== 'merged')) return;
      var chord = input.parts.chords.chords[d.chord];
      var from = d.what === 'shared' ? d.frames[0] : chord.on;
      var to = d.what === 'shared' ? d.frames[1] + 1 : Math.min(chord.off, len);
      var w = name('chords:' + d.chord);
      out.push({ channel: chordChannel(d.chord, from, to), from: from, to: to, row: stepOf(starts, from), rowEnd: stepAtOrAfter(starts, to),
        note: d.note, key: w ? w.key : null, source: w ? w.source : null, role: 'shared', cut: 0, with: [], shared: true, heard: false, by: d.with });
    });
    return { pieces: out, sources: sources };
  }

  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  // A block's heard pieces, kept by the block's mark.
  function heard(song, patternIndex) {
    var kind = core.blockKind(song, patternIndex);
    var pace = core.songPace(song);
    var starts = core.rowStarts(song, patternIndex, pace);
    if (kind !== 'parts') return { kind: kind, starts: starts, length: starts[starts.length - 1], sources: null, pieces: [] };
    if (!App.allocator || !App.allocator.plan) throw new Error('the planner is not loaded');
    var mark = core.blockKey(song, patternIndex);
    var made = kept.get(mark);
    if (made) { kept.delete(mark); kept.set(mark, made); return made; }
    var w = core.blockPlanWritten(song, patternIndex, pace);
    var r = App.allocator.plan(w.input);
    var p = piecesOf(r, w.input, w.written, starts);
    made = { kind: kind, starts: starts, length: r.frames.length, sources: p.sources, pieces: p.pieces };
    if (kept.size >= core.keptBlocks(song)) kept.delete(kept.keys().next().value);
    kept.set(mark, made);
    return made;
  }

  core.partColumns = Object.freeze({ heard: heard, piecesOf: piecesOf });
})();
