// SPDX-License-Identifier: GPL-3.0-or-later
// A MIDI note spelt as a written note in a key (NOT-004,
// docs/15-notation-and-tab.md section 3). Pure: no page. Loaded on first
// use (the notation group).
//
//   App.notation.spellPitch(midi, fifths, mode) -> { step, alter, octave,
//     name }: the key's own notes as its signature spells them (E sharp in
//     F sharp major, C flat in G flat major); the others with sharps in
//     sharp keys and in C major or A minor, flats in flat keys; in a minor
//     key (mode 'minor') the raised seventh is a sharp (C sharp in D
//     minor). name is tracker-style: C4, C#4, Db4 (60 is C4).
//   App.notation.keyAlters(fifths) -> { C: 0, D: 0, ... }: each step's
//     alteration in the key signature
'use strict';
(function () {
  var App = window.App = window.App || {};
  var notation = App.notation = App.notation || {};

  var STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  var LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  var SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
  var FLAT_ORDER = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];
  var SHARPS = [['C', 0], ['C', 1], ['D', 0], ['D', 1], ['E', 0], ['F', 0], ['F', 1], ['G', 0], ['G', 1], ['A', 0], ['A', 1], ['B', 0]];
  var FLATS = [['C', 0], ['D', -1], ['D', 0], ['E', -1], ['E', 0], ['F', 0], ['G', -1], ['G', 0], ['A', -1], ['A', 0], ['B', -1], ['B', 0]];

  var pc = function (n) { return ((n % 12) + 12) % 12; };
  var clampFifths = function (f) { return Math.max(-7, Math.min(7, Math.round(f || 0))); };

  function keyAlters(fifths) {
    var f = clampFifths(fifths);
    var out = { C: 0, D: 0, E: 0, F: 0, G: 0, A: 0, B: 0 };
    for (var i = 0; i < Math.abs(f); i++) out[f > 0 ? SHARP_ORDER[i] : FLAT_ORDER[i]] = f > 0 ? 1 : -1;
    return out;
  }

  // The key's seven notes: pitch class -> [step, alter].
  function diatonic(fifths) {
    var alters = keyAlters(fifths);
    var out = {};
    LETTERS.forEach(function (l) { out[pc(STEPS[l] + alters[l])] = [l, alters[l]]; });
    return out;
  }

  function spellPitch(midi, fifths, mode) {
    var f = clampFifths(fifths);
    var p = pc(midi);
    var own = diatonic(f);
    var sp = own[p];
    if (!sp && mode === 'minor') {
      // The raised seventh: the letter under the tonic's, raised.
      var tonic = own[pc(7 * f + 9)];
      var letter = LETTERS[(LETTERS.indexOf(tonic[0]) + 6) % 7];
      var alter = p - STEPS[letter];
      if (alter > 6) alter -= 12;
      if (alter < -6) alter += 12;
      if (pc(STEPS[tonic[0]] + tonic[1] - 1) === p && alter >= -1 && alter <= 2) sp = [letter, alter];
    }
    if (!sp) sp = (f < 0 ? FLATS : SHARPS)[p];
    var octave = Math.floor((midi - sp[1] - STEPS[sp[0]]) / 12) - 1;
    var sign = sp[1] > 0 ? new Array(sp[1] + 1).join('#') : new Array(-sp[1] + 1).join('b');
    return { step: sp[0], alter: sp[1], octave: octave, name: sp[0] + sign + octave };
  }

  notation.spellPitch = spellPitch;
  notation.keyAlters = keyAlters;
})();
