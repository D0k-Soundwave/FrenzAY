// SPDX-License-Identifier: GPL-3.0-or-later
// The Pattern menu's workings (docs/design/menus.md): a new pattern, a copy,
// a name, the length, double and halve. Each changes the song it is given
// and says whether it did; the menu wraps each in one undoable edit. Pure:
// no page. Loaded with the menus on first use (NFR-008).
//
// Patterns that carry Simple view's parts or chord track keep their length:
// those lists are laid out by step and bar, and cutting or stretching them
// here would leave them wrong.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var MOST_ROWS = 256;     // what a pattern can hold [P: song.js validation, 1 to 256]
  function most() { return App.core.PT3_LIMITS; }
  // Every extra column of a pattern (held by address, FMT-030) made anew by fn.
  function eachExtra(p, fn) {
    Object.keys(p.extra).forEach(function (a) { p.extra[a] = p.extra[a].map(fn); });
  }
  // Each chip channel's rows replaced by fn(rows), by address.
  function eachCells(p, fn) {
    var S = App.core.songChips;
    S.cellAddresses(p).forEach(function (a) { S.setCellsAt(p, a, fn(S.cellsAt(p, a))); });
  }

  function copy(v) { return JSON.parse(JSON.stringify(v)); }
  // The labels on the cells (core/labels.js) moved with the rows, in the
  // same step: row(r, at) -> the row the cell is on now, or null when it
  // went. The virtual part's labels stay unless all is true.
  function labelRows(p, row, all) {
    App.core.labels.move(p, function (at) {
      if (at.address === App.core.songChips.VIRTUAL && !all) return at;
      var r = row(at.row, at);
      return r === null ? null : { address: at.address, column: at.column, row: r };
    });
  }
  function patternAt(song, position) { return song.patterns[song.positions[position]]; }

  // Whether a pattern's length can be changed here.
  function resizable(pattern) {
    var parts = pattern.parts || {};
    var hasParts = Object.keys(parts).some(function (k) { return (parts[k] || []).length > 0; });
    return !hasParts && !(pattern.chords && pattern.chords.length);
  }

  // Puts pattern number `index` into the song order straight after
  // `position`. -> the new position, or -1 when the song is full.
  function place(song, position, index) {
    song.positions.splice(position + 1, 0, index);
    App.core.shiftBlockStarts(song, position, 1);
    if (song.loopPosition > position) song.loopPosition += 1;
    if (song.loopEnd && song.loopEnd.position > position) song.loopEnd.position += 1;
    return position + 1;
  }
  function full(song) { return song.patterns.length >= most().patterns || song.positions.length >= most().positions; }

  // An empty pattern as long as the one at `position`, after it.
  function addPattern(song, position) {
    if (full(song)) return -1;
    var like = patternAt(song, position);
    var made = { rows: like.rows, channels: App.core.songChips.cellsFrom(App.core.positionCells(like).map(function () { var l = []; for (var r = 0; r < like.rows; r++) l.push(null); return l; })) };
    song.patterns.push(made);
    return place(song, position, song.patterns.length - 1);
  }

  // A copy of the pattern at `position`, after it, to change on its own.
  function copyPattern(song, position) {
    if (full(song)) return -1;
    var made = copy(patternAt(song, position));
    delete made.name;
    App.core.labels.ownBlock(song, made);
    song.patterns.push(made);
    return place(song, position, song.patterns.length - 1);
  }

  // Names the pattern at `position`; no name takes the name off.
  function rename(song, position, name) {
    var p = patternAt(song, position);
    var clean = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if ((p.name || '') === clean) return false;
    if (clean) p.name = clean; else delete p.name;
    return true;
  }

  // The pattern given a new row count; rows that no longer fit go.
  function setLength(song, position, rows) {
    var p = patternAt(song, position);
    var n = Math.floor(Number(rows));
    if (!(n >= 1 && n <= MOST_ROWS) || n === p.rows || !resizable(p)) return false;
    // the channels and their extra columns (EDT-022)
    App.core.allLists(p).forEach(function (list) {
      list.length = Math.min(list.length, n);
      while (list.length < n) list.push(null);
      list.forEach(function (cell) { if (cell && cell.placedAt !== undefined && cell.placedAt >= n) delete cell.placedAt; });
    });
    if (p.events) {
      p.events = p.events.filter(function (e) { return e.row < n; });
      if (!p.events.length) delete p.events;
    }
    labelRows(p, function (r) { return r < n ? r : null; }, true);
    p.rows = n;
    return true;
  }

  // Twice as many rows: every row is followed by an empty one. False when
  // the pattern would be too long.
  function double(song, position) {
    var p = patternAt(song, position);
    if (p.rows * 2 > MOST_ROWS || !resizable(p)) return false;
    var twice = function (list) {
      var out = [];
      list.forEach(function (cell) {
        if (cell && cell.placedAt !== undefined) { cell = copy(cell); cell.placedAt *= 2; }
        out.push(cell, null);
      });
      return out;
    };
    eachCells(p, twice);
    if (p.extra) eachExtra(p, twice);
    if (p.events) p.events = p.events.map(function (e) { return { row: e.row * 2, value: e.value }; });
    labelRows(p, function (r) { return r * 2; });
    p.rows *= 2;
    return true;
  }

  // The notes on the rows halving would drop (every odd row): [{ row,
  // channel, note }], note being the cell's note or 'off'.
  function dropped(song, position) {
    var p = patternAt(song, position);
    var out = [];
    for (var r = 1; r < p.rows; r += 2) {
      App.core.positionCells(p).forEach(function (list, c) {
        var cell = list[r];
        if (cell && cell.note !== undefined) out.push({ row: r, channel: c, note: cell.note });
      });
    }
    return out;
  }

  // Half as many rows, keeping every other one. False at one row.
  function halve(song, position) {
    var p = patternAt(song, position);
    if (p.rows < 2 || !resizable(p)) return false;
    var n = Math.ceil(p.rows / 2);
    var half = function (list) {
      var out = [];
      for (var r = 0; r < p.rows; r += 2) {
        var cell = list[r] || null;
        if (cell && cell.placedAt !== undefined) { cell = copy(cell); cell.placedAt = Math.min(n - 1, Math.floor(cell.placedAt / 2)); }
        out.push(cell);
      }
      return out;
    };
    eachCells(p, half);
    if (p.extra) eachExtra(p, half);
    if (p.events) {
      var kept = [];
      p.events.forEach(function (e) { if (e.row % 2 === 0) kept.push({ row: e.row / 2, value: e.value }); });
      if (kept.length) p.events = kept; else delete p.events;
    }
    labelRows(p, function (r) { return r % 2 ? null : r / 2; });
    p.rows = n;
    return true;
  }

  // The notes in the block between two corners ({ row, channel }, either
  // order) moved to the nearest line of a grid g rows apart (never past the
  // last line that fits the pattern). A note whose line is taken is left
  // where it is. The song is changed in place. -> { moved, skipped }
  // amount 'half' moves each note half of the way to its line (rounded), anything else all of the way.
  function tidyRows(song, position, a, b, g, amount) {
    var p = patternAt(song, position);
    var step = Math.max(1, Math.floor(g) || 1);
    var topLine = Math.floor((p.rows - 1) / step) * step;
    var r0 = Math.max(0, Math.min(a.row, b.row)), r1 = Math.min(p.rows - 1, Math.max(a.row, b.row));
    var c0 = Math.max(0, Math.min(a.channel, b.channel)), c1 = Math.min(App.core.positionCells(p).length - 1, Math.max(a.channel, b.channel));
    var moved = 0, skipped = 0;
    var went = {};     // labels: 'address row' -> the row the note went to
    for (var c = c0; c <= c1; c++) {
      var list = App.core.positionCells(p)[c];
      var landed = {};     // rows a note was moved to in this pass: not looked at again
      for (var r = r0; r <= r1; r++) {
        var cell = list[r];
        if (!cell || cell.note === undefined || landed[r]) continue;
        var line = Math.min(topLine, Math.round(r / step) * step);
        if (amount === 'half') line = Math.round(r + (line - r) / 2);
        if (line === r) continue;
        if (list[line]) { skipped += 1; continue; }
        list[line] = cell;
        landed[line] = true;
        list[r] = null;
        delete cell.placedAt;
        went[App.core.songChips.addressOf(c) + ' ' + r] = line;
        moved += 1;
      }
    }
    labelRows(p, function (r, at) { var k = at.address + ' ' + r; return at.column === 0 && went[k] !== undefined ? went[k] : r; });
    return { moved: moved, skipped: skipped };
  }

  ui.patternOps = {
    tidyRows: tidyRows,
    MOST_ROWS: MOST_ROWS, resizable: resizable, full: full, addPattern: addPattern, copyPattern: copyPattern,
    rename: rename, setLength: setLength, double: double, halve: halve, dropped: dropped
  };
})();
