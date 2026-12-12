// SPDX-License-Identifier: CC0-1.0
// The nine "Start from" sounds of the Pro Sound stage (Instrument Studio,
// board desktop-04): Pluck, Buzz bass, Kick, Snare, Hat, Tom, Clap, Flute and Pad, written
// as the lanes the stage draws (the frames of a song's instrument), so each
// can be changed by hand. This sound data is CC0 1.0: it becomes part of
// users' songs (docs/09-licensing.md). Every value is a starting point to be
// tuned by ear [A: nothing here has been heard against a reference yet].
// Loaded on first use, with the Sound stage.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var presets = App.presets = App.presets || {};

  // One line of an instrument. Anything not named is off or zero.
  function frame(volume, o) {
    var f = { tone: true, noise: false, env: false, volume: volume, pitch: 0, noiseOffset: 0, volumeSlide: 0 };
    Object.keys(o || {}).forEach(function (k) { f[k] = o[k]; });
    return f;
  }
  // Volumes written as hex digits, one a frame.
  function levels(text, o) {
    return text.split('').map(function (c) { return frame(parseInt(c, 16), o); });
  }

  var MAKERS = {
    // Sharp start, quick fade.
    pluck: function () {
      return { name: 'Pluck', loop: 15, frames: levels('FEDCBA9876543210') };
    },
    // The growly bass: the tone with the hardware envelope on every line.
    buzzBass: function () {
      var frames = levels('FFFFFFFFFFFFFFFFFFFFFFFF', { env: true });
      frames[0].noise = true; frames[1].noise = true;
      frames[0].noiseOffset = 3; frames[1].noiseOffset = 6;
      return { name: 'Buzz bass', loop: 8, frames: frames, envelope: { shape: 8, followsNote: true } };
    },
    // A fast drop in pitch with a burst of noise.
    kick: function () {
      var frames = levels('FDB97531', { pitch: 16, pitchAccumulates: true });
      frames[0].noise = true; frames[1].noise = true;
      frames[0].noiseOffset = 2; frames[1].noiseOffset = 4;
      return { name: 'Kick', loop: 7, frames: frames };
    },
    // Noise with a short tone under it.
    snare: function () {
      var frames = levels('FDB86420', { tone: false, noise: true, noiseOffset: 2 });
      frames[0].tone = true; frames[1].tone = true;
      return { name: 'Snare', loop: 7, frames: frames };
    },
    // A short, thin burst of noise.
    hat: function () {
      var frames = levels('C8421', { tone: false, noise: true, noiseOffset: 0 });
      frames[0].tone = true;
      return { name: 'Hat', loop: 4, frames: frames };
    },
    // A shorter, higher drop in pitch than the kick, with a little noise.
    tom: function () {
      var frames = levels('FDB9753', { pitch: 8, pitchAccumulates: true });
      frames[0].noise = true; frames[0].noiseOffset = 4;
      return { name: 'Tom', loop: 6, frames: frames };
    },
    // Noise in three bursts, the last one longer.
    clap: function () {
      var frames = levels('FA0FA0F8642', { tone: false, noise: true, noiseOffset: 3 });
      return { name: 'Clap', loop: 10, frames: frames };
    },
    // A soft note with a gentle wobble: four lines of start, then a wobble
    // of eight lines that goes round.
    flute: function () {
      var start = levels('5799');
      var wobble = [0, 1, 2, 1, 0, -1, -2, -1].map(function (p) { return frame(10, { pitch: p }); });
      return { name: 'Flute', loop: 4, frames: start.concat(wobble) };
    },
    // Slow rise, then held.
    pad: function () {
      return { name: 'Pad', loop: 8, frames: levels('234567899999999') };
    }
  };

  presets.instrumentChips = {
    ids: ['pluck', 'buzzBass', 'kick', 'snare', 'hat', 'tom', 'clap', 'flute', 'pad'],
    // The instrument of a chip: a new object each time.
    make: function (id) { return MAKERS[id](); }
  };
})();
