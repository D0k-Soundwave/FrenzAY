// SPDX-License-Identifier: GPL-3.0-or-later
// How time is worded and drawn (UIX-030): seconds and bars are always both
// shown; one leads (bigger, first) and the other follows (smaller). Which
// leads is the View menu's "Time is shown as" or, until the user has chosen
// there, the user's own default for the view (Settings): seconds first in
// Simple, bars first in Pro. Also the strip's workings: where the whole
// seconds fall, the lanes' notes as boxes in time, and the background level.
// Every time comes from core.songTimes (the song's real tempo and the
// machine's real frame rate).
//
// Pure: no page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var core = App.core;

  var FIRST = ['seconds', 'bars'];
  var DEFAULTS = Object.freeze({ simple: 'seconds', pro: 'bars' });
  // Background items (faint guides, parts behind the one on screen) are drawn
  // at this share of their full strength unless the user sets another [A: a
  // first reading, 40 of 100; Settings holds the user's own].
  var LEVEL_DEFAULT = 40;
  var LEVEL_MIN = 10;
  var LEVEL_MAX = 100;

  function cleanFirst(x) { return FIRST.indexOf(x) !== -1 ? x : null; }
  function cleanDefaults(x) {
    var a = x && typeof x === 'object' ? x : {};
    return { simple: cleanFirst(a.simple) || DEFAULTS.simple, pro: cleanFirst(a.pro) || DEFAULTS.pro };
  }
  function cleanLevel(x) {
    var n = typeof x === 'number' && isFinite(x) ? Math.round(x) : LEVEL_DEFAULT;
    return Math.max(LEVEL_MIN, Math.min(LEVEL_MAX, n));
  }
  // Which leads on this screen: the View menu's choice once made (one choice
  // for every screen), else the user's default for the view on screen.
  function leads(state) {
    return cleanFirst(state.timeFirst) || cleanDefaults(state.timeDefault)[state.view === 'pro' ? 'pro' : 'simple'];
  }

  // A length in rows as words, both ways. -> { first, second }: for seconds
  // first, "0:12.8" then "8 bars"; for bars first, "8 bars" then "0:12.8".
  function barsWord(song, rows) {
    var n = core.barsOf(song, rows);
    return ui.t(n === 1 ? 'time.bars.one' : 'time.bars', { n: n });
  }
  function lengthWords(song, seconds, rows, lead) {
    var secs = core.formatTime(seconds, 1);
    var bars = barsWord(song, rows);
    return lead === 'bars' ? { first: bars, second: secs } : { first: secs, second: bars };
  }

  // The whole seconds that fall in a stretch of the song, for the strip's
  // ticks: [{ second, at }] with `at` 0 to 1 of the stretch. `from` and `to`
  // are seconds; `every` the gap between marks (1 for the tracker's lines).
  function ticks(from, to, every) {
    var out = [];
    var step = every || 1;
    if (!(to > from)) return out;
    for (var s = Math.ceil(from / step - 1e-9) * step; s < to - 1e-9; s += step) out.push({ second: s, at: (s - from) / (to - from) });
    return out;
  }
  // A gap between marks that leaves them room: whole seconds for a short
  // stretch, then 5, 10, 20, 30, 60 s as the stretch grows, so a mark is
  // never closer than `minGap` px.
  var GAPS = [1, 2, 5, 10, 20, 30, 60, 120, 300];
  function tickGap(seconds, width, minGap) {
    if (!(seconds > 0) || !(width > 0)) return 1;
    for (var i = 0; i < GAPS.length; i++) if (width * GAPS[i] / seconds >= minGap) return GAPS[i];
    return GAPS[GAPS.length - 1];
  }

  // Merge neighbouring boxes on one lane that touch (a held run reads as one
  // box): input [{ a, b }] sorted by a, in any unit; gaps under `gap` join.
  function runs(list, gap) {
    var out = [];
    list.slice().sort(function (x, y) { return x.a - y.a; }).forEach(function (n) {
      var last = out[out.length - 1];
      if (last && n.a <= last.b + (gap || 0)) { if (n.b > last.b) last.b = n.b; } else out.push({ a: n.a, b: n.b });
    });
    return out;
  }

  // ---- the lanes: where every sound plays, in seconds from the song's start
  var PART_LANES = ['tune', 'chords', 'bass', 'drums'];
  var PART_COLOUR = { tune: 'var(--part-1)', chords: 'var(--part-4)', bass: 'var(--part-2)', drums: 'var(--part-3)' };
  var DRUM_STEPS = 1;     // a drum hit is drawn one step long: the box shows where it falls

  // The lanes of one block, in seconds from the song's start, `kind`
  // 'parts' (one lane a part: Simple) or 'channels' (one lane a channel,
  // then noise and buzz: Pro). A Simple block written in parts is read from
  // its parts in either kind; a Pro block's cells give a tone lane a
  // channel (a note lasts to the next note, a note-off or the block's end),
  // the noise lane where a cell or its sound has noise on and the buzz lane
  // where one has the envelope on. -> [{ key, boxes: [{ a, b, row, length }] }]
  function blockLanes(song, times, position, kind) {
    var b = times.blocks[position];
    if (!b) return [];
    var pattern = song.patterns[b.pattern];
    var at = function (row) { return times.blocks[position].start + core.timeInBlock(times, position, row); };
    var fromParts = !!(core.hasPartNotes && core.hasPartNotes(pattern));
    if (kind === 'parts') {
      return PART_LANES.map(function (key) {
        var list = fromParts && pattern.parts && Array.isArray(pattern.parts[key]) ? pattern.parts[key] : [];
        return { key: key, boxes: list.map(function (n) {
          var len = key === 'drums' ? DRUM_STEPS : Math.max(1, n.length || 1);
          var end = Math.min(pattern.rows, n.row + len);
          return { a: at(n.row), b: at(end), row: n.row, length: end - n.row };
        }) };
      });
    }
    var out = [];
    var noise = [], buzz = [];
    // A block written in Simple view's parts plays on the channels the planner gives them (UIX-027): each
    // part's notes on its channel; the Drums' hits also on the noise lane, as the kit's drums use the noise.
    if (fromParts && ui.channelModel && ui.channelModel.forBlock) {
      var chan = ui.channelModel.forBlock(song, b.pattern);
      var made = [0, 1, 2].map(function (c) { return { key: 'channel-' + c, channel: c, boxes: [] }; });
      var hitRows = [];
      PART_LANES.forEach(function (key) {
        var list = pattern.parts && Array.isArray(pattern.parts[key]) ? pattern.parts[key] : [];
        var c = chan.part(key);
        list.forEach(function (n) {
          var len = key === 'drums' ? DRUM_STEPS : Math.max(1, n.length || 1);
          var end = Math.min(pattern.rows, n.row + len);
          var dest = c >= 0 && c < 3 ? c : 0;
          made[dest].boxes.push({ a: at(n.row), b: at(end), row: n.row, length: end - n.row });
          if (key === 'drums') hitRows.push({ a: n.row, b: end });
        });
      });
      var asRuns = function (rs) { return runs(rs, 0).map(function (x) { return { a: at(x.a), b: at(x.b), row: x.a, length: x.b - x.a }; }); };
      return made.concat([{ key: 'noise', boxes: asRuns(hitRows) }, { key: 'buzz', boxes: [] }]);
    }
    var sampleHas = function (idx, field) {
      var smp = App.core.instrumentOf(song, idx);
      var sm = smp && App.core.instrumentForm.tableLines(smp);
      return !!sm && Array.isArray(sm.frames) && sm.frames.some(function (f) { return !!f[field]; });
    };
    var channelCount = Math.min(3, App.core.positionCells(pattern).length);
    for (var c = 0; c < channelCount; c++) {
      var boxes = [];
      var open = null;
      var sample = null;
      var list = fromParts ? [] : App.core.positionCells(pattern)[c];
      var close = function (row) {
        if (open !== null && row > open) boxes.push({ a: at(open), b: at(row), row: open, length: row - open });
        open = null;
      };
      for (var r = 0; r < pattern.rows; r++) {
        var cell = list[r];
        if (cell && App.core.isNoteEnd(cell.note)) close(r);
        else if (cell && typeof cell.note === 'number') { close(r); open = r; if (App.core.cellInstrument(song, cell) !== undefined) sample = App.core.cellInstrument(song, cell); }
        else if (cell && App.core.cellInstrument(song, cell) !== undefined) sample = App.core.cellInstrument(song, cell);
        if (open !== null) {
          var n = cell && cell.noise !== undefined ? cell.noise !== 0 && cell.noise !== 'off' : sample !== null && sampleHas(sample, 'noise');
          var e = cell && cell.envelope !== undefined ? cell.envelope !== 'off' : sample !== null && sampleHas(sample, 'env');
          if (n) noise.push({ a: r, b: r + 1 });
          if (e) buzz.push({ a: r, b: r + 1 });
        }
      }
      close(pattern.rows);
      out.push({ key: 'channel-' + c, channel: c, boxes: boxes });
    }
    var rowBoxes = function (rs) { return runs(rs, 0).map(function (x) { return { a: at(x.a), b: at(x.b), row: x.a, length: x.b - x.a }; }); };
    out.push({ key: 'noise', boxes: rowBoxes(noise) });
    out.push({ key: 'buzz', boxes: rowBoxes(buzz) });
    return out;
  }

  // The whole song's lanes: every block's boxes in one list a lane.
  function songLanes(song, times, kind) {
    var lanes = null;
    times.blocks.forEach(function (b, position) {
      var one = blockLanes(song, times, position, kind);
      if (!lanes) lanes = one.map(function (l) { return { key: l.key, channel: l.channel, boxes: [] }; });
      one.forEach(function (l, i) { lanes[i].boxes = lanes[i].boxes.concat(l.boxes.map(function (x) { x.block = position; return x; })); });
    });
    return lanes || [];
  }

  // The time column and the thin bars of the Pro tracker (UIX-030): for each
  // row of a block the second it plays at, and whether a whole second
  // starts there (the line), then a thin bar a channel, noise and buzz for
  // as long as each sound is heard, in rows.
  function trackerTimes(song, times, position) {
    var b = times.blocks[position];
    if (!b) return { rows: [], lanes: [] };
    var rows = [];
    for (var r = 0; r < b.rows; r++) {
      var t0 = b.start + core.timeInBlock(times, position, r);
      var whole = Math.floor(t0 + 1e-9);
      var prev = r ? rows[r - 1].second : (b.start > 0 ? Math.floor(b.start - 1e-9) : -1);
      // the line falls on the first row that starts at or after a whole second
      rows.push({ row: r, time: t0, second: whole, line: whole > prev || (r === 0 && Math.abs(t0 - Math.round(t0)) < 1e-9) });
    }
    return { rows: rows, lanes: blockLanes(song, times, position, 'channels') };
  }

  ui.timeModel = {
    FIRST: FIRST, DEFAULTS: DEFAULTS, LEVEL_DEFAULT: LEVEL_DEFAULT, LEVEL_MIN: LEVEL_MIN, LEVEL_MAX: LEVEL_MAX,
    cleanFirst: cleanFirst, cleanDefaults: cleanDefaults, cleanLevel: cleanLevel, leads: leads,
    barsWord: barsWord, lengthWords: lengthWords, ticks: ticks, tickGap: tickGap, runs: runs,
    PART_LANES: PART_LANES, PART_COLOUR: PART_COLOUR, blockLanes: blockLanes, songLanes: songLanes, trackerTimes: trackerTimes
  };
})();
