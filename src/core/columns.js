// SPDX-License-Identifier: GPL-3.0-or-later
// Extra columns on a channel (EDT-022, docs/design/pro-grid.md section 7).
// In Pro a channel can be given up to four extra (spare) columns (A2 to
// A5), each with the channel's own fields. A note in one is an over note
// (FMT-037): frame by frame the sounding spare column whose note started
// latest wins the channel, else the channel's own line (the one rule,
// core.sequenceSong).
//
// The model (docs/02-architecture.md, "Extra columns"):
//   song.extraColumns   optional: for each channel by its address (1A, 1B,
//                       1C, 2A ...; FMT-030), how many extra columns it
//                       has, 0 to 4; left out when none
//   pattern.extra       optional: for each channel by its address, a list
//                       of up to that many rows lists (one cell or null a
//                       row); a list not there is an empty column
// A column is named by its channel and its place: column 0 is the
// channel's own cells (pattern.channels), 1 to 4 the extra ones. The
// functions here take a channel by its position (ci), as the grid and the
// sequencer still name it, and turn it into its address by the accessors.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};

  var MOST = 4;

  var S = core.songChips;
  function channelCount(song) { return S.channelCount(song); }

  // How many extra columns a channel has, and whether a song has any, are
  // answered at start-up (features.js).
  var extraCount = function (song, ci) { return core.extraCount(song, ci); };
  var hasExtraColumns = function (song) { return core.hasExtraColumns(song); };

  function emptyList(rows) { var l = []; for (var r = 0; r < rows; r++) l.push(null); return l; }

  // The rows list of a column, or null for an extra column with nothing
  // stored in this pattern.
  function columnList(pattern, ci, k) {
    if (k === 0) return S.cellsOfChannel(pattern, ci);
    var lists = pattern.extra && pattern.extra[S.addressOf(ci)];
    return lists && lists[k - 1] ? lists[k - 1] : null;
  }

  // The rows list of a column, made (empty) if the pattern has none yet.
  function ensureColumnList(song, pattern, ci, k) {
    if (k === 0) return S.cellsOfChannel(pattern, ci);
    if (!pattern.extra) pattern.extra = S.mapFor(song, function () { return []; });
    var lists = pattern.extra[S.addressOf(ci)];
    while (lists.length < k) lists.push(emptyList(pattern.rows));
    return lists[k - 1];
  }

  function addColumn(song, ci) {
    if (!(ci >= 0 && ci < channelCount(song))) return false;
    if (extraCount(song, ci) >= MOST) return false;
    if (!S.isMap(song.extraColumns)) song.extraColumns = S.mapFor(song, function () { return 0; });
    song.extraColumns[S.addressOf(ci)] += 1;
    return true;
  }

  // Takes extra column k (1 to 4) of a channel away, its notes with it, in
  // every pattern; the columns after it move left. The channel's own column
  // (k 0) cannot go.
  function removeColumn(song, ci, k) {
    var n = extraCount(song, ci);
    if (!(k >= 1 && k <= n)) return false;
    var a = S.addressOf(ci);
    // the labels go with the column's cells, and the later columns' move
    // left with theirs (core/labels.js), in the same step
    core.labels.moveSong(song, function (at) {
      if (at.address !== a || at.column < k) return at;
      return at.column === k ? null : { address: a, column: at.column - 1, row: at.row };
    });
    song.patterns.forEach(function (p) {
      if (!p.extra || !p.extra[a]) return;
      if (p.extra[a].length >= k) p.extra[a].splice(k - 1, 1);
      if (Object.keys(p.extra).every(function (x) { return !p.extra[x].length; })) delete p.extra;
    });
    song.extraColumns[a] = n - 1;
    if (!hasExtraColumns(song)) delete song.extraColumns;
    return true;
  }

  // Every rows list of a pattern: the channels', then the extra columns'.
  function allLists(pattern) {
    var out = S.cellAddresses(pattern).map(function (a) { return S.cellsAt(pattern, a); });
    var extra = pattern.extra || {};
    Object.keys(extra).forEach(function (a) { extra[a].forEach(function (l) { out.push(l); }); });
    var v = S.cellsAt(pattern, S.VIRTUAL);
    if (v) out.push(v);
    return out;
  }

  function hasNotes(list) { return !!list && list.some(function (c) { return c !== null && c !== undefined; }); }

  // True when an extra column holds a cell in a pattern the song plays.
  function hasColumnNotes(song) {
    // The virtual channel's notes are played as extra columns (core/virtual.js).
    if (core.hasVirtualNotes && core.hasVirtualNotes(song)) return true;
    if (!hasExtraColumns(song)) return false;
    return song.positions.some(function (pi) { return patternHasColumnNotes(song, song.patterns[pi]); });
  }
  function patternHasColumnNotes(song, pattern) {
    if (!pattern || !pattern.extra || !hasExtraColumns(song)) return false;
    return channelsWithColumnNotes(song, pattern).length > 0;
  }
  // The channels of a pattern whose extra columns hold a cell.
  function channelsWithColumnNotes(song, pattern) {
    var out = [];
    if (!pattern || !pattern.extra) return out;
    Object.keys(pattern.extra).forEach(function (a) {
      var ci = S.indexOfAddress(a);
      if (pattern.extra[a].slice(0, extraCount(song, ci)).some(hasNotes)) out.push(ci);
    });
    return out;
  }

  // The grid's columns, in order: each channel, then its extra columns.
  function gridColumns(song) {
    var out = [];
    var n = song.patterns[0] ? S.cellAddresses(song.patterns[0]).length : channelCount(song);
    for (var ci = 0; ci < n; ci++) {
      for (var k = 0; k <= extraCount(song, ci); k++) out.push({ channel: ci, column: k });
    }
    return out;
  }

  // A pattern as the grid edits it: its channels and extra columns side by
  // side in `channels` (gridColumns order), the rest of the pattern shared.
  // The lists are the song's own, so a cell changed in the view is changed
  // in the song; commit() puts back any list the view replaced (a swap,
  // doubling) and makes the extra lists the song needs.
  // options.virtual: the virtual channel (core/virtual.js) as one more
  // column at the end, { channel: -1, column: 0, virtual: true }.
  function gridView(song, patternIndex, options) {
    var pattern = song.patterns[patternIndex];
    var cols = gridColumns(song);
    var withVirtual = !!(options && options.virtual);
    var view = {};
    Object.keys(pattern).forEach(function (key) { if (key !== 'channels' && key !== 'extra' && key !== 'virtual') view[key] = pattern[key]; });
    view.channels = cols.map(function (c) { return columnList(pattern, c.channel, c.column) || emptyList(pattern.rows); });
    view.columns = cols.slice();
    if (withVirtual) {
      view.channels.push(S.cellsAt(pattern, S.VIRTUAL) || emptyList(pattern.rows));
      view.columns.push({ channel: -1, column: 0, virtual: true });
    }
    view.commit = function () {
      if (withVirtual) {
        var v = view.channels[cols.length];
        S.setCellsAt(pattern, S.VIRTUAL, hasNotes(v) ? v : null);
      }
      cols.forEach(function (c, i) {
        var list = view.channels[i];
        if (c.column === 0) { S.setCellsAt(pattern, S.addressOf(c.channel), list); return; }
        if (!columnList(pattern, c.channel, c.column) && !hasNotes(list)) return;
        ensureColumnList(song, pattern, c.channel, c.column);
        pattern.extra[S.addressOf(c.channel)][c.column - 1] = list;
      });
      Object.keys(view).forEach(function (key) {
        if (key !== 'channels' && key !== 'columns' && key !== 'commit') pattern[key] = view[key];
      });
      Object.keys(pattern).forEach(function (key) {
        if (key !== 'channels' && key !== 'extra' && key !== 'virtual' && !(key in view)) delete pattern[key];
      });
      return pattern;
    };
    return view;
  }

  // The name of a column: "A", "A2", "A3"; on a second chip "D", "D2".
  function columnName(ci, k) {
    var letter = String.fromCharCode(65 + ci);
    return k === 0 ? letter : letter + (k + 1);
  }

  // A column's key, as mute and solo name it: "channel.column".
  function columnKey(ci, k) { return ci + '.' + k; }

  // Mute and solo per column, from listen.columns: -> for a channel, the
  // muted flag of each of its columns, or null when nothing is muted there.
  function columnMutes(listen, ci, n) {
    var c = listen && listen.columns;
    if (!c) return null;
    var mute = c.mute || [];
    var solo = c.solo || [];
    var soloHere = false;
    var out = [];
    for (var k = 0; k <= n; k++) if (solo.indexOf(columnKey(ci, k)) !== -1) soloHere = true;
    var any = false;
    for (k = 0; k <= n; k++) {
      var key = columnKey(ci, k);
      var m = mute.indexOf(key) !== -1 || (soloHere && solo.indexOf(key) === -1);
      out.push(m);
      if (m) any = true;
    }
    return any ? out : null;
  }

  // The frames each cell of a channel with extra columns loses, for the
  // grid's cut cells: { "channel.column": { row: { lost, frames, by } } },
  // a row listed where its column sounds on a frame another column wins
  // (`by`: the column that won the most of them). Played from the song's
  // start, the pattern's first time through.
  function columnCuts(song, patternIndex) {
    var out = {};
    if (!hasExtraColumns(song)) return out;
    var seq = core.sequenceSong(song);
    if (!seq.columns) return out;
    var at = -1;
    for (var i = 0; i < seq.rows.length; i++) if (seq.rows[i].pattern === patternIndex) { at = i; break; }
    gridColumns(song).forEach(function (c) { if (extraCount(song, c.channel) > 0) out[columnKey(c.channel, c.column)] = {}; });
    if (at === -1) return out;
    // each row of the pattern's first place in the order, frame by frame
    for (var r = at; r < seq.rows.length && seq.rows[r].position === seq.rows[at].position; r++) {
      var from = seq.rows[r].frame;
      var to = r + 1 < seq.rows.length ? seq.rows[r + 1].frame : seq.frames.length;
      var row = seq.rows[r].row;
      for (var f = from; f < to && f < seq.columns.length; f++) {
        var per = seq.columns[f];
        per.forEach(function (x, ci) {
          if (!x) return;
          x.on.forEach(function (on, k) {
            if (!on || k === x.win) return;
            var cell = out[columnKey(ci, k)];
            var e = cell[row] || (cell[row] = { lost: 0, frames: to - from, by: x.win, tally: {} });
            e.lost += 1;
            e.tally[x.win] = (e.tally[x.win] || 0) + 1;
          });
        });
      }
    }
    Object.keys(out).forEach(function (key) {
      Object.keys(out[key]).forEach(function (row) {
        var e = out[key][row];
        var best = e.by;
        Object.keys(e.tally).forEach(function (w) { if (e.tally[w] > (e.tally[best] || 0)) best = Number(w); });
        out[key][row] = { lost: e.lost, frames: e.frames, by: best };
      });
    });
    return out;
  }

  // The strip for one row of a channel with extra columns, for the
  // inspector's Cut by card: the frames of the row and of the next row in
  // the pattern (when there is one), each with who won the channel
  // (`win`, a column number, -1 when no column sounded) and which columns
  // sounded (`on`). -> { rows: [{ row, frames }], frames: [{ row, win, on }] }
  // or null. Played from the song's start, the pattern's first time through.
  function columnStrip(song, patternIndex, channel, row) {
    if (!hasExtraColumns(song)) return null;
    var seq = core.sequenceSong(song);
    if (!seq.columns) return null;
    var at = -1;
    for (var i = 0; i < seq.rows.length; i++) if (seq.rows[i].pattern === patternIndex) { at = i; break; }
    if (at === -1) return null;
    var out = { rows: [], frames: [] };
    for (var r = at; r < seq.rows.length && seq.rows[r].position === seq.rows[at].position; r++) {
      if (out.rows.length === 2) break;
      if (out.rows.length === 0 && seq.rows[r].row !== row) continue;
      var from = seq.rows[r].frame;
      var to = r + 1 < seq.rows.length ? seq.rows[r + 1].frame : seq.frames.length;
      out.rows.push({ row: seq.rows[r].row, frames: to - from });
      for (var f = from; f < to && f < seq.columns.length; f++) {
        var x = seq.columns[f][channel];
        var on = x ? x.on.slice() : [];
        out.frames.push({ row: seq.rows[r].row, win: x && x.on[x.win] ? x.win : -1, on: on });
      }
    }
    return out.rows.length ? out : null;
  }

  core.columnStrip = columnStrip;
  core.MOST_EXTRA_COLUMNS = MOST;
  core.columnList = columnList;
  core.ensureColumnList = ensureColumnList;
  core.addColumn = addColumn;
  core.removeColumn = removeColumn;
  core.allLists = allLists;
  core.hasColumnNotes = hasColumnNotes;
  core.patternHasColumnNotes = patternHasColumnNotes;
  core.channelsWithColumnNotes = channelsWithColumnNotes;
  core.gridColumns = gridColumns;
  core.gridView = gridView;
  core.columnName = columnName;
  core.columnKey = columnKey;
  core.columnMutes = columnMutes;
  core.columnCuts = columnCuts;
  (core.featureFiles = core.featureFiles || {}).columns = true;
})();
