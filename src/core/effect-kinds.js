// SPDX-License-Identifier: GPL-3.0-or-later
// The six starting kinds of sound effect (SND-006, boards desktop-71/72,
// tablet-50/51, phone-48/49): jump, coin, shot, explosion, power-up and hit,
// as settings of the designer (src/core/effect-design.js), our own. A kind
// is a place to start from, not a fixed sound: the screen puts its settings
// into the chosen effect, and every setting can be changed after. Pure: no
// page. Loaded on first use (the effects group).
//
//   App.core.effects.KINDS            -> { jump: shape, coin: shape, ... }
//   App.core.effects.KIND_ORDER       -> ['jump', 'coin', 'shot', 'explosion', 'powerup', 'hit']
//   App.core.effects.fromKind(kind, { clock }) -> { shape, frames } a new copy
//
// Figures [A]: the settings are those of the design boards' generator,
// chosen by ear for the boards and to be judged on the listening page
// (sfx-kinds); the lengths are 6 to 30 frames, 0.12 to 0.6 s at 50.02 a
// second [C: 6 / 50.02 = 0.12; 30 / 50.02 = 0.60].
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};
  var effects = core.effects = core.effects || {};

  var KIND_ORDER = Object.freeze(['jump', 'coin', 'shot', 'explosion', 'powerup', 'hit']);

  var KINDS = Object.freeze({
    jump: Object.freeze({ frames: 12, pitch: 60, slide: 14, wobble: 0, wobbleFrames: 4, tone: true, hiss: false, noise: 0, noiseEnd: 0, attack: 0, volume: 14, end: 4 }),
    coin: Object.freeze({ frames: 10, pitch: 84, slide: 5, wobble: 0, wobbleFrames: 4, tone: true, hiss: false, noise: 0, noiseEnd: 0, attack: 0, volume: 15, end: 2 }),
    shot: Object.freeze({ frames: 8, pitch: 76, slide: -24, wobble: 0, wobbleFrames: 4, tone: true, hiss: true, noise: 2, noiseEnd: 10, attack: 0, volume: 15, end: 0 }),
    explosion: Object.freeze({ frames: 30, pitch: 40, slide: -12, wobble: 0, wobbleFrames: 4, tone: false, hiss: true, noise: 10, noiseEnd: 31, attack: 1, volume: 15, end: 0 }),
    powerup: Object.freeze({ frames: 24, pitch: 60, slide: 24, wobble: 3, wobbleFrames: 4, tone: true, hiss: false, noise: 0, noiseEnd: 0, attack: 2, volume: 13, end: 6 }),
    hit: Object.freeze({ frames: 6, pitch: 48, slide: -10, wobble: 0, wobbleFrames: 4, tone: true, hiss: true, noise: 6, noiseEnd: 14, attack: 0, volume: 15, end: 1 })
  });

  // A new copy of a kind's settings and the frames they make.
  function fromKind(kind, options) {
    if (!Object.prototype.hasOwnProperty.call(KINDS, kind)) throw new RangeError('effects: there is no kind "' + kind + '"');
    var shape = JSON.parse(JSON.stringify(KINDS[kind]));
    return { shape: shape, frames: effects.fromShape(shape, options) };
  }

  effects.KIND_ORDER = KIND_ORDER;
  effects.KINDS = KINDS;
  effects.fromKind = fromKind;
})();
