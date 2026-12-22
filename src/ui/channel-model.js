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
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var core = App.core;

  // The default layout (planner-rules.md 1): the channel each part owns when the block says nothing else.
  var DEFAULT = { tune: 0, chords: 1, bass: 2, drums: 1, echo: 2 };
  // The lanes already planned, by block mark (core.blockKey): as many as the song's own size asks
  // for (core.keptBlocks), since the time bar draws every block's lanes after every edit.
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
    if (kept.size >= core.keptBlocks(song)) kept.delete(kept.keys().next().value);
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

  ui.channelModel = {
    forBlock: forBlock, lanesOf: lanesOf, sideOf: sideOf, letter: letterOf, text: text, hover: hover,
    noteText: noteText, noteHover: noteHover, spreadText: spreadText, DEFAULT: DEFAULT
  };
})();
