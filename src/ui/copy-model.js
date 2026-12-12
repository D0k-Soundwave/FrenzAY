// SPDX-License-Identifier: GPL-3.0-or-later
// Copy a sound, the screens' workings (Simple slice 5b, part 2; board
// desktop-28; help text W.2): where a mark sits on the strip, trimming its
// edges, which mark a click lands on, what Follow this note is offered for,
// the outline to draw and the words for a kind of copy. Pure: no page, no
// audio. Loaded on first use, with the Sounds stage, after make-model.js.
//
// Figures:
//   SHORTEST 0.04 s [C]: two chip frames, 2 x 0.02 s (a frame is 1 / 50.02 s,
//     ENG-011); the analysis cannot read the movement of a sound shorter than
//     that, and copySound answers 'short' below it.
//   STEP 0.02 s [C]: one chip frame, 1 / 50.02 = 0.01999 s, rounded; a key
//     press on a trim edge moves it by one frame.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var SHORTEST = 0.04;
  var STEP = 0.02;

  // A mark's place on the strip, in percent of its width.
  function box(mark, seconds) {
    var left = Math.max(0, Math.min(100, mark.start / seconds * 100));
    var right = Math.max(left, Math.min(100, mark.end / seconds * 100));
    return { left: left, width: right - left };
  }

  // The index of the mark holding a time, or -1.
  function markAt(marks, t) {
    for (var i = 0; i < marks.length; i++) if (t >= marks[i].start && t < marks[i].end) return i;
    return -1;
  }

  // The index of the mark starting nearest a time, or -1 for no marks.
  function nearest(marks, t) {
    var best = -1;
    var gap = Infinity;
    marks.forEach(function (mk, i) {
      var d = Math.abs(mk.start - t);
      if (d < gap) { gap = d; best = i; }
    });
    return best;
  }

  // The part {from, to} with one edge moved to a time, kept inside the
  // recording and at least SHORTEST long, the other edge staying put.
  function trim(part, edge, time, seconds) {
    var from = part.from;
    var to = part.to;
    if (edge === 'start') from = Math.max(0, Math.min(to - SHORTEST, time));
    else to = Math.min(seconds, Math.max(from + SHORTEST, time));
    return { from: from, to: to };
  }

  // A hit has no pitch to follow, and nothing chosen has nothing to follow.
  function canFollow(marks, index) {
    return index >= 0 && index < marks.length && marks[index].kind === 'note';
  }

  // The outline as one closed path in a box `width` columns wide and 100
  // high, mirrored about the middle: values 0 to 1, one a column.
  function outline(values, height) {
    if (!values || !values.length) return '';
    var mid = height / 2;
    var top = [];
    var bottom = [];
    for (var i = 0; i < values.length; i++) {
      var v = Math.max(0, Math.min(1, values[i])) * mid;
      top.push(i + ' ' + (mid - v).toFixed(1));
      bottom.push(i + ' ' + (mid + v).toFixed(1));
    }
    return 'M' + top.join('L') + 'L' + bottom.reverse().join('L') + 'Z';
  }

  function kindId(kind) { return 'copy.kind.' + String(kind).replace('+', '-'); }
  function seconds(s) { return (Math.round(s * 10) / 10).toFixed(1); }
  function percent(n) { return Math.max(0, Math.min(100, Math.round(n))); }

  ui.copyModel = Object.freeze({
    SHORTEST: SHORTEST, STEP: STEP, box: box, markAt: markAt, nearest: nearest, trim: trim,
    canFollow: canFollow, outline: outline, kindId: kindId, seconds: seconds, percent: percent
  });
})();
