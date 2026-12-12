// SPDX-License-Identifier: GPL-3.0-or-later
// Tab fret choice (NOT-006, docs/15-notation-and-tab.md section 4). Pure:
// no page. Loaded on first use (the notation group).
//
//   App.notation.TUNINGS: { guitar, bass4 }: each string's open note,
//     highest string first
//   App.notation.assignFrets(midis, tuning, { pinned, maxFret }) ->
//     [{ string, fret } or null]: string 1 is the highest. The first note
//     takes its lowest fret; after that the hand keeps still: each note
//     takes the fret nearest the last one placed (the lower fret when two
//     are as near). pinned: { index: { string, fret } } placed as given,
//     the notes after it following on from it. null for a note no string
//     reaches within maxFret (24 unless given).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var notation = App.notation = App.notation || {};

  // Standard tunings, MIDI notes, highest string first [P: standard
  // guitar tuning E2 A2 D3 G3 B3 E4, standard 4-string bass E1 A1 D2 G2].
  var TUNINGS = Object.freeze({
    guitar: Object.freeze([64, 59, 55, 50, 45, 40]),
    bass4: Object.freeze([43, 38, 33, 28])
  });
  var MAX_FRET = 24;   // [P: a common 24-fret neck; a setting can raise it]

  function assignFrets(midis, tuning, options) {
    var o = options || {};
    var maxFret = o.maxFret > 0 ? o.maxFret : MAX_FRET;
    var pinned = o.pinned || {};
    var last = null;
    return midis.map(function (midi, i) {
      if (pinned[i]) { last = pinned[i].fret; return { string: pinned[i].string, fret: pinned[i].fret }; }
      var best = null;
      tuning.forEach(function (open, s) {
        var fret = midi - open;
        if (fret < 0 || fret > maxFret) return;
        var cost = last === null ? fret : Math.abs(fret - last);
        if (!best || cost < best.cost || (cost === best.cost && fret < best.fret)) best = { string: s + 1, fret: fret, cost: cost };
      });
      if (!best) return null;
      last = best.fret;
      return { string: best.string, fret: best.fret };
    });
  }

  notation.TUNINGS = TUNINGS;
  notation.assignFrets = assignFrets;
})();
