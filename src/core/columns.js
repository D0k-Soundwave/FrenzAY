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

  // The place in gridColumns of channel ci's column k (0 its line), or -1.
  function gridIndexOf(song, ci, k) {
    var cols = gridColumns(song);
    for (var i = 0; i < cols.length; i++) if (cols[i].channel === ci && cols[i].column === k) return i;
    return -1;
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

  // ---- notes played over other notes: the edits every view calls (FMT-037;
  // UIX-026, one tool; each a change of the song the caller makes one undo
  // step, store.edit). A note's place is { row, length, note } in a block,
  // as core.channelParts.columnNotes reads a column (a note lasts until the
  // next note or off of its column, or the block's end); a new note also
  // carries `sample` (and `ornament`) with `pick`, or `own` (the cell part of
  // a note moved or copied, columnNotes's), as writeColumn takes it.
  var CP = function () { return core.channelParts; };
  function at(ci, k) { return { channel: ci, column: k }; }
  // The status a fifth over note at once is refused with (a stand-in id; its words are still to come).
  var FIFTH = 'placeholder.over.fifth';
  // The frames on which row `row` of block `pi` starts, at every place the song plays it.
  function rowStarts(seq, pi, row) {
    var out = [];
    seq.rows.forEach(function (x) { if (x.pattern === pi && x.row === row) out.push(x.frame); });
    return out;
  }
  // True where spare column k of channel ci is free over rows [from, end) of
  // block pi: no cell in it on those rows, and no earlier note of it still
  // sounding where the note starts, as the sequencer plays it (at every place
  // the block plays). A column the channel does not have yet is free.
  function spareFree(song, pi, ci, k, from, end, seq) {
    if (k > extraCount(song, ci)) return true;
    var list = columnList(song.patterns[pi], ci, k);
    for (var r = from; list && r < end && r < list.length; r++) if (list[r]) return false;
    if (!seq) seq = core.sequenceSong(song);
    if (!seq.columns) return true;
    return rowStarts(seq, pi, from).every(function (f) {
      var x = seq.columns[f] && seq.columns[f][ci];
      return !(x && x.on[k]);
    });
  }
  // The spare column a note over rows [from, end) of channel ci goes in: the
  // lowest-numbered one free, else a new one where the channel has fewer
  // than four. -> { column, add } (add: the column is new), or null when four
  // are busy.
  function pickSpare(song, pi, ci, from, end) {
    var n = extraCount(song, ci);
    var seq = n ? core.sequenceSong(song) : null;
    for (var k = 1; k <= n; k++) if (spareFree(song, pi, ci, k, from, end, seq)) return { column: k, add: false };
    return n < MOST ? { column: n + 1, add: true } : null;
  }
  // The column (0 the line, 1 to 4 spare) of channel ci holding a note that
  // the place [row, end) is on top of: a note of the channel that starts at
  // or before `row`, lasts at least to `end` and is longer. -> its column, or -1.
  function onTopOf(song, pattern, ci, row, end) {
    for (var k = 0; k <= extraCount(song, ci); k++) {
      var hit = CP().columnNotes(song, pattern, at(ci, k)).some(function (m) {
        return m.row <= row && m.row + m.length >= end && m.length > end - row;
      });
      if (hit) return k;
    }
    return -1;
  }
  // The instrument and ornament the channel's line has in force on `row` of
  // the block (what a new over note takes when it names none, so the first
  // note of a spare column names its sound).
  function lineCarried(song, pattern, ci, row) {
    var out = {};
    var list = S.cellsOfChannel(pattern, ci) || [];
    for (var r = 0; r <= row && r < list.length; r++) {
      var c = list[r];
      if (!c) continue;
      var named = core.cellInstrument(song, c);
      if (named !== undefined) out.sample = named;
      if (c.ornament !== undefined) out.ornament = c.ornament;
    }
    return out;
  }
  // A note as the spare column is given it: its sound named.
  function named(song, pattern, ci, n) {
    var x = Object.assign({}, n);
    delete x.from;
    if (!x.own && x.sample === undefined) {
      var c = lineCarried(song, pattern, ci, n.row);
      if (c.sample !== undefined) { x.sample = c.sample; x.pick = true; }
      if (c.ornament !== undefined && x.ornament === undefined) x.ornament = c.ornament;
    }
    return x;
  }
  // Writes note n into spare column k (made where it is new) beside the
  // column's notes. -> true, or false where a note of it starts on that row.
  function intoSpare(song, pi, ci, k, add, n, delay) {
    var pattern = song.patterns[pi];
    if (add && !addColumn(song, ci)) return false;
    var list = CP().columnNotes(song, pattern, at(ci, k)).concat([named(song, pattern, ci, n)]);
    if (!CP().writeColumn(song, pattern, at(ci, k), list)) return false;
    if (delay !== undefined) core.columnList(pattern, ci, k)[n.row].delay = delay;
    return true;
  }
  // Drop or place: a note put on channel ci of block pi. On top of a longer
  // note of the channel (its line or a spare column) it is an over note and
  // goes into the lowest-numbered free spare column (one added where none is
  // free and the channel has fewer than four); else it goes into the line as
  // any note does. -> { ok: true, column } or { ok: false, why: 'fifth',
  // status } (nothing changed) or { ok: false, why: 'taken' } (a note of
  // that column already starts on the row; nothing changed).
  function drop(song, pi, ci, n) {
    var pattern = song.patterns[pi];
    var end = Math.min(pattern.rows, n.row + Math.max(1, n.length));
    if (onTopOf(song, pattern, ci, n.row, end) === -1) {
      var line = CP().columnNotes(song, pattern, at(ci, 0)).concat([Object.assign({}, n, { from: undefined })]);
      return CP().writeColumn(song, pattern, at(ci, 0), line) ? { ok: true, column: 0 } : { ok: false, why: 'taken' };
    }
    var to = pickSpare(song, pi, ci, n.row, end);
    if (!to) return { ok: false, why: 'fifth', status: FIFTH };
    return intoSpare(song, pi, ci, to.column, to.add, n) ? { ok: true, column: to.column } : { ok: false, why: 'taken' };
  }
  // The note of column k of channel ci starting on `row`, as columnNotes reads it, or null.
  function noteAt(song, pattern, ci, k, row) {
    var list = CP().columnNotes(song, pattern, at(ci, k));
    for (var i = 0; i < list.length; i++) if (list[i].row === row) return { notes: list, i: i, n: list[i] };
    return null;
  }
  // The note moved out of its column: its own cell part, its late start with it.
  function moved(pattern, ci, k, x) {
    var cell = columnList(pattern, ci, k)[x.n.row];
    var n = { row: x.n.row, length: x.n.length, note: x.n.note, own: x.n.own };
    return { n: n, delay: cell && cell.delay !== undefined ? cell.delay : undefined };
  }
  // A note end's fields (FMT-036), as channelParts strips them.
  function endGone(list, row) {
    var c = list && list[row];
    if (!c || !core.isNoteEnd(c.note)) return;
    var out = {};
    Object.keys(c).forEach(function (f) { if (f !== 'note' && f !== 'release' && f !== 'releaseFrames' && f !== 'delay') out[f] = c[f]; });
    list[row] = Object.keys(out).length ? out : null;
  }
  // Takes note i out of column k's notes and writes the column again; a cell
  // left holding only its late start loses it. From a spare column its own
  // end (an off where it ended) goes with it. In the line, the note before
  // it, where the moved note cut it, runs on over its rows (to the moved
  // note's own end), as it plays under the over note.
  function takeOut(song, pattern, ci, k, x) {
    if (k > 0) endGone(columnList(pattern, ci, k), x.n.row + x.n.length);
    var rest = x.notes.slice();
    rest.splice(x.i, 1);
    var prev = k === 0 && x.i > 0 ? rest[x.i - 1] : null;
    if (prev && prev.row + prev.length === x.n.row) rest[x.i - 1] = Object.assign({}, prev, { length: prev.length + x.n.length });
    CP().writeColumn(song, pattern, at(ci, k), rest);
    var list = columnList(pattern, ci, k);
    var c = list && list[x.n.row];
    if (c && c.note === undefined && c.delay !== undefined) {
      delete c.delay;
      if (!Object.keys(c).length) list[x.n.row] = null;
    }
  }
  // Play over: the line note of channel ci starting on `row` goes into the
  // lowest-numbered spare column free over its rows (one added where none is
  // free and fewer than four exist); the line runs on under it. -> { ok:
  // true, column } or { ok: false, why: 'none' | 'fifth', status }.
  function playOver(song, pi, ci, row) {
    var pattern = song.patterns[pi];
    var x = noteAt(song, pattern, ci, 0, row);
    if (!x) return { ok: false, why: 'none' };
    var to = pickSpare(song, pi, ci, row, x.n.row + x.n.length);
    if (!to) return { ok: false, why: 'fifth', status: FIFTH };
    var m = moved(pattern, ci, 0, x);
    takeOut(song, pattern, ci, 0, x);
    intoSpare(song, pi, ci, to.column, to.add, m.n, m.delay);
    return { ok: true, column: to.column };
  }
  // Replace: the note of spare column k of channel ci starting on `row` goes
  // into the line at its row, with its length; a line note on that row is
  // replaced; the line's later notes start when due and end it. An emptied
  // spare column stays (until Remove column). -> { ok: true, column: 0 } or
  // { ok: false, why: 'none' }.
  function replace(song, pi, ci, k, row) {
    var pattern = song.patterns[pi];
    if (!(k >= 1 && k <= extraCount(song, ci))) return { ok: false, why: 'none' };
    var x = noteAt(song, pattern, ci, k, row);
    if (!x) return { ok: false, why: 'none' };
    var m = moved(pattern, ci, k, x);
    takeOut(song, pattern, ci, k, x);
    // an end on the line's row goes (the note is there now); a note there is replaced
    endGone(S.cellsOfChannel(pattern, ci), row);
    var line = CP().columnNotes(song, pattern, at(ci, 0)).filter(function (o) { return o.row !== row; });
    CP().writeColumn(song, pattern, at(ci, 0), line.concat([m.n]));
    var c = S.cellsOfChannel(pattern, ci)[row];
    if (m.delay !== undefined) c.delay = m.delay; else if (c) delete c.delay;
    return { ok: true, column: 0 };
  }
  // An over note's length: the note of spare column k starting on `row` ends
  // `length` rows later, by an off in its column on that row (moved there,
  // or written), `delay` frames into that row where the end is frame-exact
  // (0 or left out: at the row's start). A note runs to the column's next
  // note at most. -> { ok } .
  function setLength(song, pi, ci, k, row, length, delay) {
    var pattern = song.patterns[pi];
    if (!(k >= 1 && k <= extraCount(song, ci))) return { ok: false, why: 'none' };
    var x = noteAt(song, pattern, ci, k, row);
    if (!x) return { ok: false, why: 'none' };
    var notes = x.notes.slice();
    notes[x.i] = Object.assign({}, x.n, { length: Math.max(1, length) });
    CP().writeColumn(song, pattern, at(ci, k), notes);
    var list = columnList(pattern, ci, k);
    var end = row + Math.max(1, length);
    var next = x.i + 1 < x.notes.length ? x.notes[x.i + 1].row : pattern.rows;
    if (end < next && end < pattern.rows && list[end] && core.isNoteEnd(list[end].note)) {
      if (delay > 0) list[end].delay = delay; else delete list[end].delay;
    }
    return { ok: true };
  }
  // The column a note typed on channel ci at `row` goes in (the tracker's
  // switch, an app setting: 'replace', the default, is the line as always;
  // 'over' the lowest-numbered spare column free on that row, added where
  // none is free and fewer than four exist). -> { ok: true, column } (the
  // column made), or { ok: false, why: 'fifth', status }.
  function typedColumn(song, pi, ci, row, mode) {
    if (mode !== 'over') return { ok: true, column: 0 };
    var to = pickSpare(song, pi, ci, row, row + 1);
    if (!to) return { ok: false, why: 'fifth', status: FIFTH };
    if (to.add) addColumn(song, ci);
    return { ok: true, column: to.column };
  }
  core.overNotes = Object.freeze({
    drop: drop, playOver: playOver, replace: replace, setLength: setLength, typedColumn: typedColumn,
    pickSpare: pickSpare, spareFree: spareFree, onTopOf: onTopOf, carried: function (song, pi, ci, row) { return lineCarried(song, song.patterns[pi], ci, row); }, FIFTH: FIFTH
  });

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
  core.gridIndexOf = gridIndexOf;
  core.gridView = gridView;
  core.columnName = columnName;
  core.columnKey = columnKey;
  core.columnMutes = columnMutes;
  core.columnCuts = columnCuts;
  (core.featureFiles = core.featureFiles || {}).columns = true;
})();
