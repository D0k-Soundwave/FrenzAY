// SPDX-License-Identifier: GPL-3.0-or-later
// The Timeline layout's workings (UIX-026; docs/design/pro-grid.md section
// 9; boards desktop-58, tablet-37, tablet-38): the song read left to right
// in bars and beats, the chip's channels and the virtual channel as
// tracks, the song's blocks as clips. It is the same song model the grid
// edits, never a copy: a clip is a block of the song order (a pattern
// played several times in a row is one clip that repeats), moving a clip
// and pulling its edge use the Song stage's block changes (song-model.js),
// and the loop bar uses the song's own loop (core/loop.js).
//
// Pure: no page. Positions in the whole song are counted in rows from its
// start ("song rows").
//
//   perBar(song)                  rows in a bar (time signature x rows a beat)
//   rowsBefore(song, position)    song row where that position starts
//   totalRows(song)
//   placeAt(song, songRow)        -> { position, row }, held inside the song
//   barBeat(song, position, row)  -> { bar, beat }, from 1
//   barText(song, position, row)  -> "bar.beat"
//   tracks(song, order)           -> [{ channel, letter, grid, virtual }]: the
//       chip's channels in 'chip' or 'heard' order, then the virtual channel
//       (channel -1); grid is the track's column in the grid (cursor channel)
//   trackOfGrid(song, grid)       -> the real channel of a grid column, -1 for D
//   clips(song)                   -> [{ block, pattern, name, start, count,
//       from, rows, notes: [bool a channel], virtual: bool }]
//   clipAtRow(song, songRow)      -> the block under that place (the last past the end)
//   moveClip(song, from, to)      block `from` moved to index `to`
//   repeatClip(song, block, n)    block plays n times in a row (1 at least)
//   loopSpan(song)                -> { from, to } song rows, to exclusive
//   snapToBar(song, songRow)      the nearest bar line
//   setLoopFrom(song, songRow), setLoopTo(song, songRow): snapped to a bar line
//                                 -> core.setLoopStart / setLoopEnd's answer
//   rollNotes(song, patternIndex, channel, room) -> [{ row, length, note,
//       virtual, lands }]: the track's own notes (none for channel -1), then
//       the virtual channel's, each held to the next note or stop, with the
//       letter of the channel it lands on (from core.virtualRoom)
//   roomStrip(song, room)         -> [{ used, full }] a row: how many of the
//       chip's channels sound, full where every one does
//   pitchRange(notes)             -> { low, high } drawn: C2 to C6, two past any note beyond
//   rollView(notes, range, lanes) -> { top }: the highest pitch in view when
//       the roll opens, `lanes` rows tall, on the block's notes
//   outOfView(notes, { top, bottom }, fromRow, rows) -> { above, below }
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var LETTERS = 'ABCDEFGHI';
  // The rows always shown, C2 to C6, as the Pro roll (pro-roll.js).
  var ROLL_LOW = 36, ROLL_HIGH = 84;
  // Semitones of room above and below the highest and lowest note [A].
  var MARGIN = 2;

  function core() { return App.core; }
  // A block as the Timeline draws it: one written in Simple's parts shows its notes on the channels the
  // planner plays them on (channel-model.js).
  function shown(song, patternIndex) {
    return ui.channelModel && ui.channelModel.shownPattern ? ui.channelModel.shownPattern(song, patternIndex) : song.patterns[patternIndex];
  }
  function channelCount(song) { return core().songChips.channelCount(song); }

  // The shared readings of the song's beat and bar (core/small.js).
  function perBar(song) { return App.core.small.stepsPerBar(song); }
  function beatRows(song) { return App.core.small.rowsPerBeat(song); }
  function rowsOf(song, position) { return song.patterns[song.positions[position]].rows; }
  function rowsBefore(song, position) {
    var n = 0;
    for (var p = 0; p < position && p < song.positions.length; p++) n += rowsOf(song, p);
    return n;
  }
  function totalRows(song) { return rowsBefore(song, song.positions.length); }
  function placeAt(song, songRow) {
    var at = Math.max(0, Math.floor(songRow));
    for (var p = 0; p < song.positions.length; p++) {
      var rows = rowsOf(song, p);
      if (at < rows) return { position: p, row: at };
      at -= rows;
    }
    var last = song.positions.length - 1;
    return { position: last, row: rowsOf(song, last) - 1 };
  }
  function barBeat(song, position, row) {
    var step = rowsBefore(song, position) + row;
    var bar = perBar(song);
    return { bar: Math.floor(step / bar) + 1, beat: Math.floor((step % bar) / beatRows(song)) + 1 };
  }

  // ---- tracks
  function gridStarts(song) {
    var cols = core().gridColumns ? core().gridColumns(song) : null;
    var starts = [];
    if (!cols) { for (var c = 0; c < channelCount(song); c++) starts.push(c); return { starts: starts, count: channelCount(song) }; }
    cols.forEach(function (col, i) { if (col.column === 0) starts[col.channel] = i; });
    return { starts: starts, count: cols.length };
  }
  function tracks(song, order) {
    var g = gridStarts(song);
    var list = [];
    for (var c = 0; c < channelCount(song); c++) list.push(c);
    if (order === 'heard' && core().heardOrder) list = core().heardOrder(song);
    var out = list.map(function (c) { return { channel: c, letter: LETTERS.charAt(c), grid: g.starts[c], virtual: false }; });
    out.push({ channel: -1, letter: LETTERS.charAt(channelCount(song)), grid: g.count, virtual: true });
    return out;
  }
  function trackOfGrid(song, grid) {
    var cols = core().gridColumns ? core().gridColumns(song) : null;
    if (!cols) return grid < channelCount(song) ? grid : -1;
    return grid < cols.length ? cols[grid].channel : -1;
  }

  // ---- clips
  function hasNotes(list) {
    return !!list && list.some(function (cell) { return !!cell && typeof cell.note === 'number'; });
  }
  function clips(song) {
    var blocks = ui.songModel.blocks(song);
    return blocks.map(function (b, i) {
      var p = shown(song, b.pattern);
      var notes = [];
      for (var c = 0; c < channelCount(song); c++) {
        var extra = (p.extra && p.extra[c]) || [];
        notes.push(hasNotes(p.channels[c]) || extra.some(hasNotes));
      }
      var rows = 0;
      for (var k = 0; k < b.count; k++) rows += rowsOf(song, b.start + k);
      return {
        block: i, pattern: b.pattern, name: ui.songModel.blockName ? ui.songModel.blockName(song, b) : (p.name || ''),
        start: b.start, count: b.count, from: rowsBefore(song, b.start), rows: rows,
        notes: notes, virtual: hasNotes(core().virtualList ? core().virtualList(p) : p.virtual)
      };
    });
  }
  function clipAtRow(song, songRow) {
    var list = clips(song);
    for (var i = 0; i < list.length; i++) if (songRow < list[i].from + list[i].rows) return i;
    return list.length - 1;
  }
  function moveClip(song, from, to) { return ui.songModel.move(song, from, to); }
  function repeatClip(song, block, count) {
    if (!(count >= 1)) return false;
    return ui.songModel.setPlays(song, block, Math.floor(count));
  }

  // ---- the loop bar
  function loopSpan(song) {
    var L = core().loopOf(song);
    return { from: rowsBefore(song, L.start.position) + L.start.row, to: rowsBefore(song, L.end.position) + L.end.row };
  }
  function snapToBar(song, songRow) {
    var bar = perBar(song);
    return Math.max(0, Math.min(totalRows(song), Math.round(songRow / bar) * bar));
  }
  // Both ends snap to the nearest bar line, as the ruler is in bars.
  function setLoopFrom(song, songRow) {
    var at = placeAt(song, Math.min(snapToBar(song, songRow), totalRows(song) - 1));
    return core().setLoopStart(song, at.position, at.row);
  }
  function setLoopTo(song, songRow) {
    var end = Math.max(1, Math.min(snapToBar(song, songRow), totalRows(song)));
    var at = placeAt(song, end - 1);
    return core().setLoopEnd(song, at.position, at.row + 1);
  }

  // ---- the piano roll and the room strip
  function heldNotes(list, rows, extra) {
    var out = [];
    var held = null;
    function close(at) { if (held && at > held.row) out.push({ row: held.row, length: at - held.row, note: held.note, virtual: extra.virtual, lands: held.lands }); held = null; }
    for (var r = 0; r < rows; r++) {
      var cell = list ? list[r] : null;
      if (!cell || cell.note === undefined || cell.note === null) continue;
      close(r);
      if (typeof cell.note === 'number') held = { row: r, note: cell.note, lands: extra.lands ? extra.lands(r) : null };
    }
    close(rows);
    return out;
  }
  function rollNotes(song, patternIndex, channel, room) {
    var p = shown(song, patternIndex);
    var own = channel >= 0 ? heldNotes(p.channels[channel], p.rows, { virtual: false }) : [];
    var list = core().virtualList ? core().virtualList(p) : p.virtual;
    var virt = heldNotes(list, p.rows, {
      virtual: true,
      lands: function (r) {
        var row = room && room.rows[r];
        return row && row.lands !== null && row.lands !== undefined ? LETTERS.charAt(row.lands) : null;
      }
    });
    return own.concat(virt);
  }
  function roomStrip(song, room) {
    var count = channelCount(song);
    return room.rows.map(function (row) {
      var used = 0;
      for (var c = 0; c < count; c++) if (row.sounding[c] || (row.on === c && row.on !== null)) used++;
      return { used: used, full: used >= count };
    });
  }
  function pitchRange(notes) {
    // The Pro roll's rows: C2 to C6 always, two past any note beyond them.
    var low = ROLL_LOW, high = ROLL_HIGH;
    notes.forEach(function (n) { low = Math.min(low, n.note - MARGIN); high = Math.max(high, n.note + MARGIN); });
    return { low: Math.max(0, low), high: Math.min(127, high) };
  }

  // The pitch rows the roll opens on, `lanes` rows tall: the whole range
  // when it fits; else the block's notes lowest to highest, centred, when
  // they fit; else the first notes (the earliest, centred). -> { top }: the
  // highest pitch in view, held inside the range drawn.
  function rollView(notes, range, lanes) {
    var span = range.high - range.low + 1;
    if (span <= lanes) return { top: range.high };
    // No notes: the middle of the range, C4 centred, where a first note is likeliest.
    if (!notes.length) return { top: Math.max(range.low + lanes - 1, Math.min(range.high, 60 + Math.floor(lanes / 2))) };
    var low = 127, high = 0;
    notes.forEach(function (n) { low = Math.min(low, n.note); high = Math.max(high, n.note); });
    var top;
    if (high - low + 1 <= lanes) top = high + Math.floor((lanes - (high - low + 1)) / 2);
    else {
      var first = notes[0];
      notes.forEach(function (n) { if (n.row < first.row || (n.row === first.row && n.note < first.note)) first = n; });
      top = first.note + Math.floor(lanes / 2);
    }
    return { top: Math.max(range.low + lanes - 1, Math.min(range.high, top)) };
  }
  // The notes sounding in the steps shown [fromRow, fromRow + rows) whose
  // pitch is past the rows in view { top, bottom } (both shown): how many
  // above and how many below, for the marks at those edges.
  function outOfView(notes, view, fromRow, rows) {
    var out = { above: 0, below: 0 };
    notes.forEach(function (n) {
      if (n.row + n.length <= fromRow || n.row >= fromRow + rows) return;
      if (n.note > view.top) out.above++;
      else if (n.note < view.bottom) out.below++;
    });
    return out;
  }

  ui.timelineModel = Object.freeze({
    perBar: perBar, rowsPerBeat: beatRows, rowsBefore: rowsBefore, totalRows: totalRows, placeAt: placeAt,
    barBeat: barBeat, barText: App.core.small.barText, tracks: tracks, trackOfGrid: trackOfGrid,
    clips: clips, clipAtRow: clipAtRow, moveClip: moveClip, repeatClip: repeatClip,
    loopSpan: loopSpan, snapToBar: snapToBar, setLoopFrom: setLoopFrom, setLoopTo: setLoopTo,
    rollNotes: rollNotes, shown: shown, roomStrip: roomStrip, pitchRange: pitchRange, rollView: rollView, outOfView: outOfView
  });
})();
