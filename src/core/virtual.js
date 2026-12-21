// SPDX-License-Identifier: GPL-3.0-or-later
// The virtual channel (UIX-025, docs/design/pro-grid.md section 8): a
// fourth column of cells after the chip's channels, shown by the Classic
// layout. It has no chip channel of its own: each note written there lands
// on a real channel that is silent on the note's row, and is heard there
// under that channel's own columns (the leftmost sounding column wins,
// EDT-022), so it never cuts a note written on the channel. A row where
// every real channel sounds is blocked.
//
// The model (docs/02-architecture.md, "The virtual channel"):
//   the cells at v1 (core.songChips.cellsAt)   optional: one cell or null a row
// A virtual note lasts until the next note or stop in the column, or the
// end of its block. Where it lands, worked out from what the real channels
// actually play (core.sequenceSong without the virtual channel):
//   1. only channels silent on every frame of the note's first row;
//   2. of those, the one silent on most rows of the note's length;
//   3. then the one the column's last note landed on;
//   4. then chip order.
// A cell without an instrument or volume plays the column's last ones.
//
// Each channel's side from the song's spread, and the order the channels
// are heard in (the grid's As heard order), are in features.js (start-up).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};

  // ---- the column
  function emptyList(rows) { var l = []; for (var r = 0; r < rows; r++) l.push(null); return l; }
  function virtualList(pattern) { return pattern ? core.songChips.cellsAt(pattern, core.songChips.VIRTUAL) : null; }
  function ensureVirtualList(pattern) {
    if (!virtualList(pattern)) core.songChips.setCellsAt(pattern, core.songChips.VIRTUAL, emptyList(pattern.rows));
    return virtualList(pattern);
  }
  function listHasNotes(list) { return !!list && list.some(function (c) { return c !== null && c !== undefined; }); }
  // Drops an empty column, so a song never keeps one it does not use.
  function tidyVirtual(pattern) { if (pattern && virtualList(pattern) && !listHasNotes(virtualList(pattern))) core.songChips.setCellsAt(pattern, core.songChips.VIRTUAL, null); }

  function isNote(cell) { return !!cell && typeof cell.note === 'number'; }
  function isEvent(cell) { return !!cell && cell.note !== undefined; }
  // A note end as the virtual channel wrote it: `off`, or a release with its own fade (FMT-036).
  function endOf(cell) {
    var out = { note: cell.note };
    if (cell.release !== undefined) out.release = cell.release;
    if (cell.releaseFrames !== undefined) out.releaseFrames = cell.releaseFrames;
    return out;
  }

  // What the real channels play, without the virtual channel: for each
  // pattern, from its first place in the order, which channel sounds on
  // each row (any frame of the row above level 0) and which column wins.
  function soundingOf(song) {
    var played = core.sequenceSong(song, { virtual: false });
    var count = core.songChips.channelCount(song);
    var per = {};
    var rows = played.rows;
    for (var i = 0; i < rows.length; i++) {
      var at = rows[i];
      if (per[at.pattern] && (per[at.pattern].position !== at.position || per[at.pattern].rows[at.row])) continue;
      if (!per[at.pattern]) per[at.pattern] = { position: at.position, rows: [] };
      var end = i + 1 < rows.length ? rows[i + 1].frame : played.frames.length;
      if (end <= at.frame) end = at.frame + 1;
      var sounding = [], extra = [];
      for (var c = 0; c < count; c++) {
        var frames = played.chips[core.songChips.chipOf(c)];
        var k = core.songChips.placeOf(c);
        var on = false, byExtra = false;
        for (var f = at.frame; f < end && f < frames.length; f++) {
          if ((frames[f][8 + k] & 0x1f) !== 0) {
            on = true;
            var heard = played.columns && played.columns[f] ? played.columns[f][c] : null;
            if (heard && heard.win > 0) byExtra = true;
          }
        }
        sounding.push(on);
        extra.push(byExtra);
      }
      per[at.pattern].rows[at.row] = { sounding: sounding, extra: extra };
    }
    return per;
  }

  // Where each note of a pattern's virtual column lands.
  function landingOf(pattern, rowsSounding, count, last) {
    var list = virtualList(pattern) || [];
    var out = [];
    var at = last === undefined ? null : last;
    var current = null;
    for (var r = 0; r < pattern.rows; r++) {
      var cell = list[r];
      var here = rowsSounding[r] || { sounding: [] };
      var free = [];
      for (var c = 0; c < count; c++) if (!here.sounding[c]) free.push(c);
      var entry = { free: free, lands: null, blocked: false, carries: null };
      if (isNote(cell)) {
        var end = r + 1;
        while (end < pattern.rows && !isEvent(list[end])) end++;
        if (!free.length) { entry.blocked = true; current = null; } else {
          var best = null, bestRows = -1;
          free.forEach(function (ch) {
            var n = 0;
            for (var x = r; x < end; x++) if (!(rowsSounding[x] && rowsSounding[x].sounding[ch])) n++;
            if (n > bestRows || (n === bestRows && ch === at && best !== at)) { best = ch; bestRows = n; }
          });
          entry.lands = best;
          entry.end = end;
          at = best;
          current = best;
        }
      } else if (cell && core.isNoteEnd(cell.note)) {
        entry.stops = current;
        current = null;
      } else {
        entry.carries = current;
      }
      out.push(entry);
    }
    return out;
  }

  // The room of block `patternIndex`: for every row, which real channels
  // sound, which are free, whether the virtual column is open there, and
  // where a note written there lands. { rows, open, blocked, notes }
  function virtualRoom(song, patternIndex, options) {
    var sounding = (options && options.sounding) || soundingOf(inOrder(song, patternIndex));
    var pattern = song.patterns[patternIndex];
    var count = core.songChips.channelCount(song);
    var mine = sounding[patternIndex] || { rows: [] };
    var landing = landingOf(pattern, mine.rows, count);
    var open = 0, blocked = 0, notes = [];
    for (var c = 0; c < count; c++) notes.push(0);
    var rows = landing.map(function (e, r) {
      var s = mine.rows[r] || { sounding: [], extra: [] };
      var row = {
        sounding: s.sounding.slice(), extra: s.extra.slice(),
        free: e.free, open: e.free.length > 0, lands: e.lands, blocked: e.blocked,
        note: isNote((virtualList(pattern) || [])[r]),
        // the channel the column's sound is on at this row (its note's)
        on: e.lands !== null ? e.lands : e.carries
      };
      if (row.open) open++; else blocked++;
      for (var ch = 0; ch < count; ch++) if (s.sounding[ch]) notes[ch]++;
      return row;
    });
    return { rows: rows, open: open, blocked: blocked, notes: notes };
  }
  // The song as it is, or with the pattern played on its own when the
  // order does not hold it.
  function inOrder(song, patternIndex) {
    if (song.positions.indexOf(patternIndex) !== -1) return song;
    var copy = {};
    Object.keys(song).forEach(function (k) { copy[k] = song[k]; });
    copy.positions = [patternIndex];
    // A song with no loop point keeps none (core.playsOnce).
    if (!core.playsOnce(song)) copy.loopPosition = 0;
    delete copy.loopEnd;
    return copy;
  }

  // The song as the chip plays it: every real channel given one more extra
  // column, holding the virtual notes that land on it, with the column's
  // instrument and volume carried and a stop where each one ends. Used by
  // core.sequenceSong, so playback, the WAV and every export agree.
  // options.only: the virtual track soloed (Timeline, playing and the WAV
  // only): every other column emptied, so only the virtual notes sound, at
  // the frames they sound in the whole song.
  function placeVirtual(song, options) {
    var only = !!(options && options.only);
    var sounding = soundingOf(song);
    var count = core.songChips.channelCount(song);
    var placed = JSON.parse(JSON.stringify(song));
    var S = core.songChips;
    var own = [];
    for (var c = 0; c < count; c++) own.push(core.extraCount(song, c));
    // by address, as the song holds them (FMT-030)
    placed.extraColumns = S.mapFor(song, function (a, n) { return own[n] + 1; });
    // The instrument and volume the column carries into each pattern, from
    // its first place in the order.
    var carry = {};
    var inst, vol;
    song.positions.forEach(function (pi) {
      if (!carry[pi]) carry[pi] = { sample: inst, volume: vol };
      (virtualList(song.patterns[pi]) || []).forEach(function (cell) {
        if (cell && core.cellInstrument(song, cell) !== undefined) inst = core.cellInstrument(song, cell);
        if (cell && cell.volume !== undefined) vol = cell.volume;
      });
    });
    placed.patterns.forEach(function (p, pi) {
      var list = virtualList(p);
      if (!p.extra) p.extra = S.mapFor(song, function () { return []; });
      var lists = [];
      for (var c = 0; c < count; c++) {
        var mine = p.extra[S.addressOf(c)] || (p.extra[S.addressOf(c)] = []);
        while (mine.length < own[c]) mine.push(emptyList(p.rows));
        var l = emptyList(p.rows);
        // Nothing carries in from the block before (a note lasts to its block's end).
        l[0] = { note: 'off' };
        mine.push(l);
        lists.push(l);
      }
      var landing = listHasNotes(list) ? landingOf(p, (sounding[pi] || { rows: [] }).rows, count) : null;
      S.setCellsAt(p, S.VIRTUAL, null);
      if (only) {
        for (var oc = 0; oc < count; oc++) {
          if (S.cellsOfChannel(p, oc)) S.setCellsAt(p, S.addressOf(oc), emptyList(p.rows));
          for (var k = 0; k < own[oc]; k++) p.extra[S.addressOf(oc)][k] = emptyList(p.rows);
        }
      }
      if (!landing) return;
      var i = carry[pi] ? carry[pi].sample : undefined;
      var v = carry[pi] ? carry[pi].volume : undefined;
      var on = null;
      var onCell = null;
      for (var r = 0; r < p.rows; r++) {
        var cell = list[r];
        if (cell && core.cellInstrument(song, cell) !== undefined) i = core.cellInstrument(song, cell);
        if (cell && cell.volume !== undefined) v = cell.volume;
        var e = landing[r];
        if (isNote(cell)) {
          // The note left behind ends as a note end there would end it (FMT-036).
          if (on !== null && on !== e.lands) lists[on][r] = { note: core.noteEndFor(onCell, song) };
          if (e.lands !== null) {
            var out = JSON.parse(JSON.stringify(cell));
            if (core.cellInstrument(song, out) === undefined && i !== undefined) core.setCellInstrument(song, out, i);
            if (out.volume === undefined && v !== undefined) out.volume = v;
            lists[e.lands][r] = out;
          }
          on = e.lands;
          onCell = cell;
        } else if (cell && core.isNoteEnd(cell.note)) {
          if (on !== null) lists[on][r] = endOf(cell);
          on = null;
        } else if (cell && on !== null) {
          lists[on][r] = JSON.parse(JSON.stringify(cell));
        }
      }
    });
    return { song: placed };
  }

  core.virtualList = virtualList;
  core.ensureVirtualList = ensureVirtualList;
  core.tidyVirtual = tidyVirtual;
  core.virtualRoom = virtualRoom;
  core.virtualSounding = soundingOf;
  core.placeVirtual = placeVirtual;
  (core.featureFiles = core.featureFiles || {}).virtual = true;
})();
