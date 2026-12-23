// SPDX-License-Identifier: GPL-3.0-or-later
// The song's shape (EXP-015, the song bar on the listening tape's screen,
// board desktop-216c with the way 3 of desktop-216d): from the frames a song
// plays, one height of 1 to 8 for each of a fixed number of equal slices of
// the song, standing for how much louder or quieter that slice is than the
// slices around it. One shared calculation: the tape's bar draws it, and the
// time bar (UIX-030) may draw it later.
//
//   core.songShape(frames) -> heights, an array of SONG_SHAPE.COLUMNS whole
//     numbers from SONG_SHAPE.LOWEST to SONG_SHAPE.HIGHEST
//     frames  the register frames the song plays (core.sequenceSong's
//             frames, at the machine's own frame rate), each 14 values
//   The steps one by one (songShape is the three after frameLoudness):
//   core.frameLoudness(frame) -> the summed channel amplitude of one frame
//   core.shapeSlices(frames) -> each slice's root mean square (step 2)
//   core.shapeDifferences(slices) -> each less its neighbours' mean (step 3)
//   core.shapeHeights(differences) -> the heights (step 4)
//   core.SONG_SHAPE  the rule's numbers, below
//
// The rule, in order (every number is a constant here, so a change of rule
// is made in this one place):
//   1. each frame's loudness: the sum over the three channels of the
//      channel's amplitude, where a channel counts only while its tone or
//      its noise is on (register 7); a level v of 1 to 15 gives
//      2^((v - 15) / 2), 0 gives 0, and a channel on the buzz gives BUZZ;
//   2. the frames split into COLUMNS equal slices (slice i from frame
//      floor(i x n / COLUMNS), at least one frame each, so a song shorter
//      than COLUMNS frames still has every slice), and each slice's root
//      mean square of those loudnesses;
//   3. each slice less the mean of up to NEIGHBOURS slices either side of
//      it, the slice itself not counted (fewer at the two ends);
//   4. those differences scaled so the song's LOW_PERCENTILE maps to 0 and
//      its HIGH_PERCENTILE to 1 (percentiles by straight-line reading
//      between the sorted values), clipped to 0 to 1, raised to POWER, and
//      made heights LOWEST + round(x x (HIGHEST - LOWEST)).
//   A song whose differences are all the same (a silent song, a steady
//   tone) is flat: every height LOWEST.
//
// Pure: no page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};

  var SONG_SHAPE = Object.freeze({
    COLUMNS: 174,          // slices of the song: the bar's columns, x 41 to 214 (board desktop-216c)
    BUZZ: 0.4,             // the amplitude counted for a channel on the buzz (D0k's way 3, board desktop-216d)
    NEIGHBOURS: 8,         // slices either side whose mean is taken away
    LOW_PERCENTILE: 3,     // the difference that maps to the lowest height
    HIGH_PERCENTILE: 97,   // the difference that maps to the highest height
    POWER: 1.2,            // the scaled difference raised to this
    LOWEST: 1,             // heights: pixels above (and below) the centre line
    HIGHEST: 8,
    FLAT: 1e-9             // differences spread less than this: a flat song
  });

  // A level's amplitude: 2^((v - 15) / 2), so 15 is 1 and each step down
  // is about 3 dB quieter; 0 is silent.
  var LEVEL_AMP = [];
  for (var v = 0; v < 16; v++) LEVEL_AMP.push(v ? Math.pow(2, (v - 15) / 2) : 0);

  function frameLoudness(f) {
    var mixer = f[7];
    var sum = 0;
    for (var c = 0; c < 3; c++) {
      var toneOn = !(mixer & (1 << c));
      var noiseOn = !(mixer & (8 << c));
      if (!toneOn && !noiseOn) continue;
      var level = f[8 + c];
      sum += level & 0x10 ? SONG_SHAPE.BUZZ : LEVEL_AMP[level & 15];
    }
    return sum;
  }

  // The value at percentile p of the sorted list, read on the straight
  // line between its two nearest values.
  function percentile(sorted, p) {
    var at = (p / 100) * (sorted.length - 1);
    var i = Math.floor(at);
    if (i >= sorted.length - 1) return sorted[sorted.length - 1];
    return sorted[i] + (sorted[i + 1] - sorted[i]) * (at - i);
  }

  function shapeSlices(frames) {
    var n = frames ? frames.length : 0;
    var C = SONG_SHAPE.COLUMNS;
    var loud = new Float64Array(n);
    for (var k = 0; k < n; k++) loud[k] = frameLoudness(frames[k]);
    var rms = new Array(C).fill(0);
    for (var i = 0; i < C && n; i++) {
      var from = Math.floor(i * n / C);
      var to = Math.max(from + 1, Math.floor((i + 1) * n / C));
      var sq = 0;
      for (var f = from; f < to; f++) sq += loud[f] * loud[f];
      rms[i] = Math.sqrt(sq / (to - from));
    }
    return rms;
  }

  function shapeDifferences(slices) {
    var C = slices.length;
    var out = new Array(C);
    for (var j = 0; j < C; j++) {
      var total = 0;
      var count = 0;
      for (var q = Math.max(0, j - SONG_SHAPE.NEIGHBOURS); q <= Math.min(C - 1, j + SONG_SHAPE.NEIGHBOURS); q++) {
        if (q === j) continue;
        total += slices[q];
        count++;
      }
      out[j] = slices[j] - (count ? total / count : 0);
    }
    return out;
  }

  function shapeHeights(differences) {
    var S = SONG_SHAPE;
    var sorted = differences.slice().sort(function (a, b) { return a - b; });
    var lo = percentile(sorted, S.LOW_PERCENTILE);
    var hi = percentile(sorted, S.HIGH_PERCENTILE);
    return differences.map(function (d) {
      if (!(hi - lo > S.FLAT)) return S.LOWEST;
      var x = Math.min(1, Math.max(0, (d - lo) / (hi - lo)));
      return S.LOWEST + Math.round(Math.pow(x, S.POWER) * (S.HIGHEST - S.LOWEST));
    });
  }

  function songShape(frames) { return shapeHeights(shapeDifferences(shapeSlices(frames))); }

  core.SONG_SHAPE = SONG_SHAPE;
  core.frameLoudness = frameLoudness;
  core.shapeSlices = shapeSlices;
  core.shapeDifferences = shapeDifferences;
  core.shapeHeights = shapeHeights;
  core.songShape = songShape;
})();
