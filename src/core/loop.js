// SPDX-License-Identifier: GPL-3.0-or-later
// The song's loop: a start and an end on whole rows, both set by the user
// (EXP-014, EDT-001; docs/design/import-export.md section 11).
//
// In the song: loopPosition (the position the loop starts on), loopRow
// (the row of that position it starts on; left out for 0) and loopEnd
// ({ position, row }: the loop ends just before that row of that position,
// row null for the block's end; left out or null for the song's end, which
// is where an older project's loop ends). An end at the song's end follows
// the song's end as blocks are added; any other end stays where it was put.
// A song with no loop point (loopPosition left out, and so loopRow and
// loopEnd too) plays to its end once and stops (EXP-014): there is no
// separate play-once setting. Where a number is needed it plays and is
// written from its first position, as a song looping there would be, with
// no loop back.
//
//   core.playsOnce(song)         -> true for a song with no loop point
//   core.setPlaysOnce(song, once) -> once: the loop point is taken away (loopPosition, loopRow, loopEnd);
//                                   else a song with none is given one, the whole song (loopPosition 0)
//
//   core.loopOf(song)            -> { start: { position, row }, end: { position, row }, atSongEnd }
//                                   end.row: the rows of that position played (its block's length at an edge).
//                                   A place that no longer exists reads as the song's end or the block's start.
//   core.setLoopStart(song, position, row)  -> { ok: true } or { ok: false, why }
//   core.setLoopEnd(song, position, row)    -> the same; row null (or the block's length) for the block's end
//                                   Either gives a song with no loop point one (a loop starts at its start).
//                                   why: 'end-before-start' (the end would not come after the start),
//                                   'no-such-place' (not a row of the song). The song is changed only when ok.
//   core.loopPieces(song)        -> null when the loop starts on a block's first row and ends at the
//                                   song's end; else { song, end, origin }: a song whose blocks are split
//                                   at the loop start and the loop end, looping to a whole position, with
//                                   `end` the position (exclusive) where the loop ends and origin[i] the
//                                   song's own { position, pattern, offset } for each position. The song's
//                                   own patterns are shared, not copied: read it only. The sequencer plays it.
//   core.loopCut(song)           -> the song from its start to the loop end, looping back to the loop
//                                   start at its end (the song itself when nothing is cut): what the files
//                                   that loop for ever hold (point 4). It plays every frame the same.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};
  var isInt = core.small.isInt;
  var isObject = core.small.isObject;

  function rowsAt(song, position) {
    var p = song.patterns[song.positions[position]];
    return p ? p.rows : 0;
  }
  // True if place (p, r) comes after place (q, s).
  function after(p, r, q, s) { return p > q || (p === q && r > s); }

  function playsOnce(song) { return song.loopPosition === undefined; }

  function setPlaysOnce(song, once) {
    if (once) {
      delete song.loopPosition;
      delete song.loopRow;
      delete song.loopEnd;
    } else if (playsOnce(song)) {
      song.loopPosition = 0;
    }
  }

  function loopOf(song) {
    var n = song.positions.length;
    var sp = isInt(song.loopPosition, 0, n - 1) ? song.loopPosition : 0;
    var sr = isInt(song.loopRow, 0, rowsAt(song, sp) - 1) ? song.loopRow : 0;
    var ep = n - 1, er = rowsAt(song, n - 1);
    var e = song.loopEnd;
    if (isObject(e) && isInt(e.position, 0, n - 1)) {
      var rows = rowsAt(song, e.position);
      var r = e.row === null ? rows : isInt(e.row, 1, 256) ? Math.min(e.row, rows) : rows;
      if (after(e.position, r, sp, sr)) { ep = e.position; er = r; }
    }
    return { start: { position: sp, row: sr }, end: { position: ep, row: er }, atSongEnd: ep === n - 1 && er === rowsAt(song, n - 1) };
  }

  function setLoopStart(song, position, row) {
    var r = row === undefined || row === null ? 0 : row;
    if (!isInt(position, 0, song.positions.length - 1) || !isInt(r, 0, rowsAt(song, position) - 1)) return { ok: false, why: 'no-such-place' };
    var end = loopOf(song).end;
    if (!after(end.position, end.row, position, r)) return { ok: false, why: 'end-before-start' };
    song.loopPosition = position;
    if (r > 0) song.loopRow = r; else delete song.loopRow;
    return { ok: true };
  }

  function setLoopEnd(song, position, row) {
    if (!isInt(position, 0, song.positions.length - 1)) return { ok: false, why: 'no-such-place' };
    var rows = rowsAt(song, position);
    var r = row === undefined || row === null ? rows : row;
    if (!isInt(r, 1, rows)) return { ok: false, why: 'no-such-place' };
    var start = loopOf(song).start;
    if (!after(position, r, start.position, start.row)) return { ok: false, why: 'end-before-start' };
    // The song's end is kept as "the song's end", so that it follows the song as blocks are added.
    if (position === song.positions.length - 1 && r === rows) delete song.loopEnd;
    else song.loopEnd = { position: position, row: r === rows ? null : r };
    if (playsOnce(song)) song.loopPosition = start.position;
    return { ok: true };
  }

  // Rows a to b (exclusive) of a pattern as a pattern of its own. Event
  // markers and the parts' notes and hits go with their rows; a note across
  // the cut is cut to the rows kept. The chord track (per bar, not heard)
  // and the labels (core/labels.js: they never play) are left out.
  function slicePattern(p, a, b) {
    var q = {};
    Object.keys(p).forEach(function (k) {
      if (k !== 'channels' && k !== 'extra' && k !== 'rows' && k !== 'events' && k !== 'parts' && k !== 'chords' && k !== 'labels') q[k] = JSON.parse(JSON.stringify(p[k]));
    });
    q.rows = b - a;
    q.channels = core.songChips.cellsFrom(core.songChips.cellAddresses(p).map(function (at) { return JSON.parse(JSON.stringify(core.songChips.cellsAt(p, at).slice(a, b))); }));
    // the virtual part (v1) is copied whole, not cut
    var v1 = core.songChips.cellsAt(p, core.songChips.VIRTUAL);
    if (v1) core.songChips.setCellsAt(q, core.songChips.VIRTUAL, JSON.parse(JSON.stringify(v1)));
    // a channel's extra columns are cut the same way (EDT-022)
    if (core.songChips.isMap(p.extra)) {
      q.extra = {};
      Object.keys(p.extra).forEach(function (at) { q.extra[at] = p.extra[at].map(function (ch) { return JSON.parse(JSON.stringify(ch.slice(a, b))); }); });
    }
    if (Array.isArray(p.events)) {
      q.events = p.events.filter(function (e) { return e.row >= a && e.row < b; }).map(function (e) { return { row: e.row - a, value: e.value }; });
    }
    if (isObject(p.parts)) {
      q.parts = {};
      Object.keys(p.parts).forEach(function (name) {
        var list = p.parts[name];
        if (!Array.isArray(list)) { q.parts[name] = list; return; }
        q.parts[name] = [];
        list.forEach(function (n) {
          var from = n.row, to = n.length === undefined ? n.row + 1 : n.row + n.length;
          if (n.length === undefined ? from < a || from >= b : to <= a || from >= b) return;
          var x = JSON.parse(JSON.stringify(n));
          var s = Math.max(from, a);
          x.row = s - a;
          if (n.length !== undefined) x.length = Math.min(to, b) - s;
          q.parts[name].push(x);
        });
      });
    }
    return q;
  }

  function loopPieces(song) {
    if (playsOnce(song)) return null;
    var L = loopOf(song);
    if (L.start.row === 0 && L.atSongEnd) return null;
    var s = {};
    Object.keys(song).forEach(function (k) { s[k] = song[k]; });
    s.patterns = song.patterns.slice();
    var positions = [], origin = [], loopIndex = 0, end = song.positions.length;
    for (var i = 0; i < song.positions.length; i++) {
      var pi = song.positions[i];
      var rows = rowsAt(song, i);
      var cuts = [0, rows];
      if (i === L.start.position && L.start.row > 0) cuts.push(L.start.row);
      if (i === L.end.position && L.end.row < rows) cuts.push(L.end.row);
      cuts.sort(function (x, y) { return x - y; });
      cuts = cuts.filter(function (c, k) { return k === 0 || c !== cuts[k - 1]; });
      for (var k = 0; k + 1 < cuts.length; k++) {
        var a = cuts[k], b = cuts[k + 1];
        var at = pi;
        if (a !== 0 || b !== rows) { at = s.patterns.length; s.patterns.push(slicePattern(song.patterns[pi], a, b)); }
        if (i === L.start.position && a === L.start.row) loopIndex = positions.length;
        positions.push(at);
        origin.push({ position: i, pattern: pi, offset: a });
        if (i === L.end.position && b === L.end.row) end = positions.length;
      }
    }
    s.positions = positions;
    s.loopPosition = loopIndex;
    delete s.loopRow;
    delete s.loopEnd;
    return { song: s, end: end, origin: origin };
  }

  function loopCut(song) {
    var pieces = loopPieces(song);
    if (!pieces) return song;
    var s = JSON.parse(JSON.stringify(pieces.song));
    var kept = s.positions.slice(0, pieces.end);
    // Only the patterns still played, in their own order.
    var used = {};
    kept.forEach(function (p) { used[p] = true; });
    var newOf = {};
    var patterns = [];
    s.patterns.forEach(function (p, i) { if (used[i]) { newOf[i] = patterns.length; patterns.push(p); } });
    s.patterns = patterns;
    s.positions = kept.map(function (p) { return newOf[p]; });
    // The sections (names over positions) are left out: the positions are numbered anew.
    if (Array.isArray(s.sections)) s.sections = [];
    return s;
  }

  core.playsOnce = playsOnce;
  core.setPlaysOnce = setPlaysOnce;
  core.loopOf = loopOf;
  core.setLoopStart = setLoopStart;
  core.setLoopEnd = setLoopEnd;
  core.loopPieces = loopPieces;
  core.loopCut = loopCut;
}());
