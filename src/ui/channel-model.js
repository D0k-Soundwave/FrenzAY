// SPDX-License-Identifier: GPL-3.0-or-later
// The chip channel each part and each note plays on, for every roll (UIX-027, D0k 7 December 2026; boards
// desktop-66 to 68 and phone-45): the letter and the side of the song's spread ("A · Left"). Pure: no page.
//
// Where it comes from: the whole-song planner's own answer for the block (App.allocator.plan on
// core.blockPlan, the lanes it returns frame by frame), never a fixed table. A part's channel is the one the
// planner plays most of it on in the block; where a block holds none of it, the default layout of
// planner-rules.md 1 (Tune A, Chords B, Bass C, the Drums on the Chords' channel). A note is marked where the
// planner plays most of it on another channel than its part's. The answers are kept by the block's mark
// (core.blockKey), so a block drawn again unchanged asks the planner nothing, and a changed block is asked
// again: the marks follow the song live (UIX-024).
//
//   App.ui.channelModel.forBlock(song, patternIndex) -> { part(name) -> channel, note(part, row, length) -> channel or -1 }
//   App.ui.channelModel.sideOf(song, channel) -> 'left' | 'centre' | 'right'
//   App.ui.channelModel.text(song, channel) -> "A · Left";  .letter(song, channel) -> "A"
//   App.ui.channelModel.spreadText(song) -> "Spread ACB · A left, C centre, B right"
//   App.ui.channelModel.shownPattern(song, patternIndex) -> the block as Pro's tracker, roll and Timeline draw
//     it: a block written in Simple's parts gets each Tune, Bass and Chords note as a cell on the channel the
//     planner plays it on (a chord by its lowest note), with a note off where the note ends before the
//     channel's next; the block's own cells are kept over them. Any other block is given back as it is.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var core = App.core;

  // The default layout (planner-rules.md 1): the channel each part owns when the block says nothing else.
  var DEFAULT = { tune: 0, chords: 1, bass: 2, drums: 1, echo: 2 };
  var KEPT = 24;   // [A: more blocks than are drawn between two edits]
  var kept = new Map();

  function letterOf(channel) { return String.fromCharCode(65 + channel); }
  function sideOf(song, channel) {
    var sides = core.channelSides ? core.channelSides(song) : [];
    return sides[channel] || 'centre';
  }
  function text(song, channel) { return ui.t('channel.part', { letter: letterOf(channel), side: ui.t('channel.side.' + sideOf(song, channel)) }); }
  function hover(song, channel) { return ui.t('channel.part.hover', { letter: letterOf(channel), side: ui.t('channel.side.' + sideOf(song, channel)).toLowerCase() }); }
  function noteText(song, channel, small) { return small ? letterOf(channel) : ui.t('channel.note', { letter: letterOf(channel), side: ui.t('channel.side.' + sideOf(song, channel)) }); }
  function noteHover(song, channel) { return ui.t('channel.note.hover', { letter: letterOf(channel), side: ui.t('channel.side.' + sideOf(song, channel)) }); }

  // "Spread ACB · A left, C centre, B right": the letters in the order the speakers play them.
  function spreadText(song) {
    var name = (song.target && song.target.stereo) || core.DEFAULT_STEREO || 'ACB';
    var by = { left: [], centre: [], right: [] };
    for (var c = 0; c < 3; c++) by[sideOf(song, c)].push(letterOf(c));
    if (by.centre.length === 3) return ui.t('channel.spread.mono', { spread: name });
    return ui.t('channel.spread', { spread: name, a: by.left.join(', '), c: by.centre.join(', '), b: by.right.join(', ') });
  }

  function lanesOf(song, patternIndex) {
    if (!App.allocator || !App.allocator.plan || !core.blockPlan) return null;
    var mark;
    try { mark = core.blockKey(song, patternIndex); } catch { return null; }
    var made = kept.get(mark);
    if (made) { kept.delete(mark); kept.set(mark, made); return made; }
    try {
      var pace = core.songPace(song);
      var starts = core.rowStarts(song, patternIndex, pace);
      var r = App.allocator.plan(core.blockPlan(song, patternIndex, pace));
      made = { starts: starts, lanes: r.lanes };
    } catch { return null; }
    if (kept.size >= KEPT) kept.delete(kept.keys().next().value);
    kept.set(mark, made);
    return made;
  }

  // Frames counted per channel for `part` between frames from and to.
  function counts(lanes, part, from, to) {
    var n = [0, 0, 0];
    for (var f = from; f < to && f < lanes.length; f++) {
      var lane = lanes[f] || [];
      for (var c = 0; c < 3; c++) if (lane[c] && String(lane[c]).split('+').indexOf(part) !== -1) n[c]++;
    }
    return n;
  }
  function best(n, fallback) {
    var at = -1, top = 0;
    for (var c = 0; c < 3; c++) if (n[c] > top) { top = n[c]; at = c; }
    return at < 0 ? fallback : at;
  }

  function forBlock(song, patternIndex) {
    var made = lanesOf(song, patternIndex);
    var home = {};
    ['tune', 'chords', 'bass', 'drums', 'echo'].forEach(function (p) {
      home[p] = made ? best(counts(made.lanes, p, 0, made.lanes.length), DEFAULT[p]) : DEFAULT[p];
    });
    return {
      planned: !!made,
      part: function (name) { return home[name] === undefined ? 0 : home[name]; },
      // The channel the planner plays most of a note on, when that is not its part's; else -1.
      note: function (part, row, length) {
        if (!made || home[part] === undefined) return -1;
        var from = made.starts[Math.min(row, made.starts.length - 1)];
        var to = made.starts[Math.min(row + Math.max(1, length), made.starts.length - 1)];
        var at = best(counts(made.lanes, part, from, to), -1);
        return at >= 0 && at !== home[part] ? at : -1;
      }
    };
  }

  // ---- a block written in parts, as cells (Pro's displays; the demo song is one)
  // Only for drawing: the cells are copies, never written into the song. Kept per block until its parts,
  // its sounds or the planner's switches change, so a display asks for it on every draw at no cost.
  var CELL_PARTS = ['tune', 'bass', 'chords'];   // the drums are hits, not notes: the room bar shows them
  var shownKept = typeof WeakMap === 'function' ? new WeakMap() : null;
  function partCells(song, patternIndex, pattern) {
    var chan = forBlock(song, patternIndex);
    var rows = pattern.rows;
    var lists = [0, 1, 2].map(function () { var l = []; for (var r = 0; r < rows; r++) l.push(null); return l; });
    var ends = [[], [], []];
    var order = song.planner && Array.isArray(song.planner.order) ? song.planner.order : core.PART_ORDER || ['tune', 'bass', 'drums', 'chords'];
    order.filter(function (k) { return CELL_PARTS.indexOf(k) !== -1; }).forEach(function (part) {
      var list = Array.isArray(pattern.parts[part]) ? pattern.parts[part].slice() : [];
      list.sort(function (a, b) { return a.row - b.row || a.note - b.note; });
      list.forEach(function (n) {
        if (typeof n.note !== 'number' || !(n.row >= 0 && n.row < rows)) return;
        var c = chan.note(part, n.row, n.length || 1);
        if (c < 0) c = chan.part(part);
        if (!(c >= 0 && c < 3) || lists[c][n.row]) return;
        lists[c][n.row] = { note: n.note, part: part };
        ends[c].push(Math.min(rows, n.row + Math.max(1, n.length || 1)));
      });
    });
    lists.forEach(function (list, c) {
      ends[c].forEach(function (end) {
        if (end >= rows || list[end]) return;
        for (var r = end - 1; r >= 0; r--) {
          if (!list[r]) continue;
          if (list[r].note === 'off') return;
          break;
        }
        list[end] = { note: 'off', part: 'off' };
      });
    });
    return lists;
  }
  function shownPattern(song, patternIndex) {
    var pattern = song && song.patterns && song.patterns[patternIndex];
    if (!pattern || !core.hasPartNotes || !core.hasPartNotes(pattern)) return pattern;
    var mark;
    try { mark = JSON.stringify([pattern.parts, pattern.rows, song.partSounds || null, song.planner || null, song.target || null, song.speed]); } catch { return pattern; }
    var made = shownKept && shownKept.get(pattern);
    if (!made || made.mark !== mark || made.song !== song) {
      var cells;
      try { cells = partCells(song, patternIndex, pattern); } catch { return pattern; }
      made = { mark: mark, song: song, cells: cells };
      if (shownKept) shownKept.set(pattern, made);
    }
    var view = {};
    Object.keys(pattern).forEach(function (k) { view[k] = pattern[k]; });
    view.channels = (pattern.channels || []).map(function (own, c) {
      var from = made.cells[c];
      if (!from) return own;
      return own.map(function (cell, r) {
        // a cell of its own wins; one with no note (a tempo change) keeps its fields over the part's note
        if (!from[r]) return cell;
        if (!cell) return from[r];
        return cell.note !== undefined ? cell : Object.assign({}, from[r], cell);
      });
    });
    return view;
  }

  ui.channelModel = {
    shownPattern: shownPattern,
    forBlock: forBlock, lanesOf: lanesOf, sideOf: sideOf, letter: letterOf, text: text, hover: hover,
    noteText: noteText, noteHover: noteHover, spreadText: spreadText, DEFAULT: DEFAULT
  };
})();
