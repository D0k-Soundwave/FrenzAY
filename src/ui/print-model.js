// SPDX-License-Identifier: GPL-3.0-or-later
// What Print and PDF prints (NOT-011, M4.10, docs/15-notation-and-tab.md
// section 6.1), without the page so it can be tested: whether a song has
// anything to print, the staves, the Paper look, the first page's header
// words and the cut of a drawing into whole lines of music. Small and pure;
// the menu asks it before the notation group is loaded.
//
//   App.ui.printModel: FONTS (what to have loaded before drawing), songHasNotes(song), staffIds(score, chosen),
//     paperOptions(options), header(song, t) -> { title, by },
//     slices(drawing) -> [{ y, h }], isLong(score), PAGE_WIDTH
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // The printable width of an A4 page with 15 mm margins [C: 210 - 2 x 15 =
  // 180 mm; 180 / 25.4 x 96 pixels an inch = 680]. The score is drawn this
  // wide and the page then fits it to the width the print window gives.
  var PAGE_WIDTH = Math.round(180 / 25.4 * 96);
  // A guessed chord name's colour on paper [A: a mid grey, plainly lighter
  // than the black names yet readable on a black-and-white printer].
  var PAPER_MUTED = '#666666';
  // A score of more measures than this, over all its staves, is long enough
  // to say "Getting the score ready to print..." while it is drawn [C: half
  // a second / 1.5 ms for one measure of one staff = 340; the 1.5 ms is M:
  // 1 December 2026, the demo song's 21 measures on 4 staves drawn in 124 ms
  // in Chromium on the development machine].
  var LONG_MEASURE_STAVES = 340;
  var PARTS = ['tune', 'chords', 'bass', 'drums'];
  // The fonts the drawing uses: the music font, the staff names and bar
  // numbers, the tab frets. Each is loaded before the sheet is drawn, or the
  // music signs come out as empty boxes and the names are measured in a
  // fallback font.
  var FONTS = ['30px Bravura', '10pt Academico', '13px Inter', 'bold 13px Inter', 'bold 9px Inter', '11px "JetBrains Mono"', '10px "JetBrains Mono"'];

  // Whether any pattern in the song's order holds a note: a note on one of
  // the three channels of cells, or a note or hit of a part. The hidden
  // fourth channel does not count by itself.
  function songHasNotes(song) {
    var seen = {};
    for (var i = 0; i < song.positions.length; i++) {
      var pi = song.positions[i];
      if (seen[pi]) continue;
      seen[pi] = true;
      var p = song.patterns[pi];
      if (!p) continue;
      var parts = p.parts || {};
      for (var k = 0; k < PARTS.length; k++) {
        if ((parts[PARTS[k]] || []).length) return true;
      }
      var chans = App.core.positionCells(p) || [];
      for (var c = 0; c < 3 && c < chans.length; c++) {
        var col = chans[c] || [];
        for (var r = 0; r < col.length; r++) {
          if (col[r] && typeof col[r].note === 'number') return true;
        }
      }
    }
    return false;
  }

  // The ids of the staves to print, in the score's order: the ones a view
  // shows (chosen), or every staff of the score (the whole song's notation:
  // the score holds only staves with notes).
  function staffIds(score, chosen) {
    var all = score.staves.map(function (s) { return s.id; });
    if (!chosen || !chosen.length) return all;
    var out = all.filter(function (id) { return chosen.indexOf(id) !== -1; });
    return out.length ? out : all;
  }

  // The drawing options for paper: the view's own options with the channel
  // colours, the screen's ground and any shrinking taken away, at the
  // printable width.
  function paperOptions(options) {
    var o = {};
    Object.keys(options || {}).forEach(function (k) { o[k] = options[k]; });
    o.width = PAGE_WIDTH;
    o.colour = function () { return null; };
    o.background = '#ffffff';
    // A guessed chord name stays marked on paper: italic, and grey on the white.
    o.guessColour = PAPER_MUTED;
    delete o.help;   // no hover cards on paper
    // Bar numbers only (never pattern or block ids), at each line's start.
    o.measureLabel = function (index) { return String(index + 1); };
    o.lineStartLabels = true;
    delete o.scale;
    return o;
  }

  // The first page's header: the title (or the words for none) and, when the
  // song has an author, the "by" line.
  function header(song, t) {
    var title = String(song.title || '').trim();
    var author = String(song.author || '').trim();
    return {
      title: title || t('print.header.untitled'),
      by: author ? t('print.header.by', { author: author }) : null
    };
  }

  // The drawing cut into one slice for each line of music (a system), so
  // that no line is ever split across two pages. A line's slice runs from
  // where its share of the drawing starts to where the next one's does; the
  // first starts at the top and the last runs to the foot.
  function slices(drawing) {
    var n = Math.max(1, drawing.systems || 1);
    var each = drawing.systemHeight;
    var out = [];
    for (var i = 0; i < n; i++) {
      var y = n === 1 ? 0 : i * each;
      var end = i === n - 1 ? drawing.height : (i + 1) * each;
      out.push({ y: y, h: end - y });
    }
    return out;
  }

  // Whether drawing this score will take long enough to say so.
  function isLong(score) {
    return score.measures * score.staves.length > LONG_MEASURE_STAVES;
  }

  ui.printModel = {
    FONTS: FONTS, PAGE_WIDTH: PAGE_WIDTH, LONG_MEASURE_STAVES: LONG_MEASURE_STAVES,
    songHasNotes: songHasNotes, staffIds: staffIds, paperOptions: paperOptions, header: header, slices: slices, isLong: isLong
  };
})();
