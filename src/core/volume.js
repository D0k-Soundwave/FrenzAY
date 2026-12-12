// SPDX-License-Identifier: GPL-3.0-or-later
// Volume: the chip's 16 loudness levels and how other scales map onto them
// (OPT-002; docs/03-hardware-reference.md).
//
// The chip's levels are not evenly spaced in loudness: each step is about
// 3 dB, so level 13 is about half the amplitude of level 15, not 13/15 of it.
// Level 0 is silence. Anything that arrives on a straight-line scale (sample
// amplitude, MOD volume, MIDI velocity) must be mapped through this curve or
// it comes out far too quiet. The curve is the chip's own, from its row in
// the chip table (core/chips.js: ay.levels.curve, its top level and its dB
// a step); each function takes the chip's id last, the reference chip's
// curve when it is left out.
//
// Pure: no page, no sound output.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};

  function curveOf(chip) { return core.chips.curve(chip); }

  function need(value, name) {
    if (typeof value !== 'number' || isNaN(value)) throw new RangeError(name + ' must be a number');
    return value;
  }

  // Linear amplitude (0 to 1) to the nearest chip level (0 to 15).
  // Zero or below is silence; above 1 is full volume.
  function amplitudeToLevel(a, chip) {
    if (!(need(a, 'amplitude') > 0)) return 0;
    var c = curveOf(chip);
    var level = Math.round(c.top + 20 * (Math.log(a) / Math.LN10) / c.dbPerStep);
    if (level < 0) return 0;
    if (level > c.top) return c.top;
    return level;
  }

  // Chip level to linear amplitude (0 to 1). Level 0 is silence.
  function levelToAmplitude(level, chip) {
    need(level, 'level');
    if (level <= 0) return 0;
    var c = curveOf(chip);
    if (level > c.top) level = c.top;
    return Math.pow(10, (level - c.top) * c.dbPerStep / 20);
  }

  // MOD-family volume, 0 to 64.
  function modVolumeToLevel(v, chip) { return amplitudeToLevel(need(v, 'volume') / 64, chip); }

  // MIDI velocity, 0 to 127.
  function velocityToLevel(vel, chip) { return amplitudeToLevel(need(vel, 'velocity') / 127, chip); }

  // The reference chip's top level (15).
  core.MAX_LEVEL = curveOf().top;
  core.amplitudeToLevel = amplitudeToLevel;
  core.levelToAmplitude = levelToAmplitude;
  core.modVolumeToLevel = modVolumeToLevel;
  core.velocityToLevel = velocityToLevel;
})();
