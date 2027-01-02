// SPDX-License-Identifier: GPL-3.0-or-later
// Bar sharing (EXP-008, D0k, 2 December 2026): a song of cells written as
// patterns one bar long, so that a bar played again in blocks that differ
// is stored once in the exported file (PT3 and the compact form). Used by
// the exporters only: the song on screen is never changed, and a split is
// given only where it plays every frame, and fires every event, as the
// song does.
//
//   splitBars(song, mode, options) -> the split song, or null
//     song     a song of cells (no notes in its parts)
//     mode     'all': a cut at every bar line (and at the loop position);
//              'repeats': the song's own block starts kept, and a cut at
//              each bar line beside a bar that is also played elsewhere in
//              the song (not as a copy of the same block)
//     options  { barLines: [row, ...] } the bar lines as rows counted from
//              the song's first row through its positions once (for a song
//              of cells fitted from another song, the lines of that song);
//              by default each block's bar lines from its own first row
//     null where nothing would change, a piece would be longer than a
//     pattern holds, or the split would not play the same
//   splitBarsPlayed(song, mode, options) -> { song (the split), played (the
//     split as the sequencer plays it) }, or null: the same split, with the
//     frames its check played, for a caller that goes on to use them.
//     options.played: the song as the sequencer plays it, where the caller
//     has it already; the check then plays only the split
//   barRows(song) -> rows in a bar (rows a beat times beats a bar)
//
// Pure: no page, no sound output. Loaded on first use.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  var MOST_ROWS = 256;           // the most rows the song model holds in one pattern

  function barRows(song) {
    var beat = song.rowsPerBeat > 0 ? song.rowsPerBeat : 4;
    var beats = song.timeSignature && song.timeSignature.beats > 0 ? song.timeSignature.beats : 4;
    return beat * beats;
  }

  // Every row the positions play once: { p (pattern), r (row) }.
  function flatRows(song) {
    var rows = [];
    song.positions.forEach(function (p) {
      for (var r = 0; r < song.patterns[p].rows; r++) rows.push({ p: p, r: r });
    });
    return rows;
  }

  // The pieces between cuts: [{ from, to }] in flat rows.
  function piecesOf(cuts, total) {
    var list = Object.keys(cuts).map(Number).filter(function (g) { return g >= 0 && g < total; }).sort(function (a, b) { return a - b; });
    if (list[0] !== 0) list.unshift(0);
    return list.map(function (g, i) { return { from: g, to: i + 1 < list.length ? list[i + 1] : total }; });
  }

  // One channel's cells over a piece, as a key.
  function channelKey(song, rows, from, to, a) {
    var cells = [];
    var any = false;
    for (var g = from; g < to; g++) {
      var cell = App.core.songChips.cellsAt(song.patterns[rows[g].p], a)[rows[g].r];
      if (cell) any = true;
      cells.push(cell || null);
    }
    return any ? JSON.stringify(cells) : null;
  }

  function splitBars(song, mode, options) {
    var made = splitBarsPlayed(song, mode, options);
    return made ? made.song : null;
  }
  function splitBarsPlayed(song, mode, options) { return App.core.runSteps(splitBarsPlayedSteps(song, mode, options)); }
  // The same in steps (UIX-023): the two plays and their comparison yield
  // where the paced run's time would be up by the next part (core.pacedDueAhead), so the PT3 fit's bar
  // split does not hold the page for a whole play.
  function* splitBarsPlayedSteps(song, mode, options) {
    var core = App.core;
    var o = options || {};
    if (!song || !song.positions || !song.positions.length) return null;
    if (core.hasPartNotes && song.patterns.some(core.hasPartNotes)) return null;
    if (core.hasColumnNotes && core.hasColumnNotes(song)) return null;
    if (core.hasSoundCells && core.hasSoundCells(song)) return null;
    if (core.hasNoteReleases && core.hasNoteReleases(song)) return null;
    var rows = flatRows(song);
    var total = rows.length;
    var bar = barRows(song);
    var lines = {};
    if (Array.isArray(o.barLines)) o.barLines.forEach(function (g) { lines[g] = true; });
    else rows.forEach(function (x, g) { if (x.r % bar === 0) lines[g] = true; });
    var starts = {};
    var at = 0;
    var loopRow = 0;
    song.positions.forEach(function (p, i) {
      if (i === song.loopPosition) loopRow = at;
      starts[at] = true;
      at += song.patterns[p].rows;
    });
    var cuts = {};
    cuts[0] = true;
    cuts[loopRow] = true;
    if (mode === 'all') {
      Object.keys(lines).forEach(function (g) { cuts[g] = true; });
    } else if (mode === 'repeats') {
      Object.keys(starts).forEach(function (g) { cuts[g] = true; });
      // The bars within blocks, each channel's cells keyed; a bar is shared
      // where a channel's cells are played in another bar that is not the
      // same row of the same block.
      var bars = piecesOf(Object.assign({}, starts, lines), total);
      var seen = {};
      bars.forEach(function (b) {
        b.keys = [];
        App.core.songChips.cellAddresses(song.patterns[rows[b.from].p]).forEach(function (a) {
          var k = channelKey(song, rows, b.from, b.to, a);
          b.keys.push(k);
          if (k === null) return;
          var origin = rows[b.from].p + ',' + rows[b.from].r;
          (seen[k] = seen[k] || {})[origin] = true;
        });
      });
      bars.forEach(function (b) {
        var shared = b.keys.some(function (k) { return k !== null && Object.keys(seen[k]).length > 1; });
        if (shared) { cuts[b.from] = true; cuts[b.to] = true; }
      });
    } else {
      return null;
    }
    var pieces = piecesOf(cuts, total);
    if (pieces.some(function (x) { return x.to - x.from > MOST_ROWS; })) return null;

    // The patterns of the pieces, each stored once; events moved with their
    // rows. Labels are left out: they never reach a machine export.
    var events = song.patterns.map(function (p) {
      var byRow = {};
      (p.events || []).forEach(function (e) { (byRow[e.row] = byRow[e.row] || []).push(e); });
      return byRow;
    });
    var patterns = [];
    var index = {};
    var positions = [];
    var loopPosition = 0;
    pieces.forEach(function (x) {
      var first = song.patterns[rows[x.from].p];
      var pat = {};
      Object.keys(first).forEach(function (k) {
        if (k !== 'rows' && k !== 'channels' && k !== 'events' && k !== 'parts' && k !== 'chords' && k !== 'labels') pat[k] = first[k];
      });
      pat.rows = x.to - x.from;
      pat.channels = {};
      var here = App.core.songChips.cellAddresses(first);
      here.forEach(function (a) { App.core.songChips.setCellsAt(pat, a, []); });
      // the first block's virtual part (v1) goes with it as it is
      var v1 = App.core.songChips.cellsAt(first, App.core.songChips.VIRTUAL);
      if (v1) App.core.songChips.setCellsAt(pat, App.core.songChips.VIRTUAL, v1);
      var ev = [];
      for (var g = x.from; g < x.to; g++) {
        var src = song.patterns[rows[g].p];
        here.forEach(function (a) {
          var from = App.core.songChips.cellsAt(src, a);
          var cell = from ? from[rows[g].r] : null;
          App.core.songChips.cellsAt(pat, a).push(cell ? JSON.parse(JSON.stringify(cell)) : null);
        });
        (events[rows[g].p][rows[g].r] || []).forEach(function (e) { ev.push(core.eventMoved(e, g - x.from)); });
      }
      if (ev.length) pat.events = ev;
      var key = JSON.stringify(pat);
      if (index[key] === undefined) { index[key] = patterns.length; patterns.push(pat); }
      if (x.from === loopRow) loopPosition = positions.length;
      positions.push(index[key]);
    });
    // Nothing cut but at the blocks' own starts: nothing would change.
    if (pieces.length === song.positions.length && pieces.every(function (x) { return starts[x.from]; })) return null;

    var out = {};
    Object.keys(song).forEach(function (k) { if (k !== 'patterns' && k !== 'positions') out[k] = song[k]; });
    out = JSON.parse(JSON.stringify(out));
    out.patterns = patterns;
    out.positions = positions;
    // A song with no loop point keeps none (core.playsOnce).
    if (!App.core.playsOnce(song)) out.loopPosition = loopPosition;
    // The tempo runs stay fitted to the song's own blocks (EDT-020).
    if (!(out.tempoBlocks > 0)) out.tempoBlocks = core.blockLength(song);
    var played = yield* core.sequenceSongSteps(out);
    var own = o.played || (yield* core.sequenceSongSteps(song));
    if (!(yield* samePlaySteps(played, own))) return null;
    return { song: out, played: played };
  }
  function* splitBarsSteps(song, mode, options) {
    var made = yield* splitBarsPlayedSteps(song, mode, options);
    return made ? made.song : null;
  }

  // The same frames on every chip, the same loop and the same events;
  // yields every SAME_PIECE frames where the paced run's time would be up by the next part.
  //   SAME_PIECE 2048 [A]: frames compared between asking the time, well
  //   under a millisecond.
  var SAME_PIECE = 2048;
  function* samePlaySteps(a, b) {
    if (a.frames.length !== b.frames.length || a.loopFrame !== b.loopFrame) return false;
    if (a.loop.carried !== b.loop.carried || a.loop.settles !== b.loop.settles) return false;
    if (a.chips.length !== b.chips.length) return false;
    for (var k = 0; k < a.chips.length; k++) {
      for (var i = 0; i < a.chips[k].length; i++) {
        if (i % SAME_PIECE === SAME_PIECE - 1 && App.core.pacedDueAhead()) yield;
        var x = a.chips[k][i];
        var y = b.chips[k][i];
        if (x.length !== y.length) return false;
        for (var r = 0; r < x.length; r++) if (x[r] !== y[r]) return false;
      }
    }
    if (a.events.length !== b.events.length) return false;
    return a.events.every(function (e, j) { return e.frame === b.events[j].frame && e.value === b.events[j].value; });
  }

  formats.splitBars = splitBars;
  formats.splitBarsPlayed = splitBarsPlayed;
  formats.splitBarsSteps = splitBarsSteps;
  formats.barRows = barRows;
})();
