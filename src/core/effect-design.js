// SPDX-License-Identifier: GPL-3.0-or-later
// The sound effects designer's workings (SND-006, roadmap M4.25): an
// effect made from a few settings, Randomise (a new effect from a seed)
// and Mutate (an effect changed a little). Our own design; the same seed
// always gives the same effect, so a result can be made again. The
// screens wait for their board. Pure: no page. Loaded on first use (the
// effects group).
//
//   App.core.effects.SHAPE                   -> each setting's range
//   App.core.effects.fromShape(shape, { clock }) -> frames (src/core/effects.js)
//   App.core.effects.randomise(seed, { clock })  -> { shape, frames }
//   App.core.effects.mutate(effect, seed, { amount, clock }) -> { shape?, frames }
//
// The settings (shape), one chip frame a step:
//   frames      how long, 1 to 250 frames
//   pitch       the note it starts on (MIDI numbers, 24 to 108)
//   slide       semitones it moves over its length (-48 to 48)
//   wobble      semitones of wobble either side (0 to 12), every
//               wobbleFrames frames (2 to 32)
//   tone, hiss  whether it makes tone and hiss (one at least)
//   noise, noiseEnd  the hiss period at the start and the end (0 to 31)
//   attack      frames it takes to rise to its volume (0 to its length)
//   volume, end the volume after the rise, and on the last frame (1 to 15,
//               0 to 15), in a straight line between
//
// Mutate moves the length and the rise by up to twice the amount of the
// length (a short effect stays short), the rest by the amount of their range.
// Figures [A unless marked]: Randomise's ranges are chosen to give a game's
// short sounds: 4 to 39 frames (0.08 to 0.78 s at 50.02 a second [C]),
// starting between C3 and D#6, sliding up to 3 octaves either way, half
// tone only, a quarter hiss only, a quarter both; volume 10 to 15, falling
// to 0 to 3. Mutate's amount is the share of each setting's range it may
// move (0.1 if not given); an effect with frames only moves its pitch by
// up to the amount in octaves and each volume by up to one level. 250
// frames: five seconds at 50.02 a second [C], longer than a game's
// effects; the model itself holds 65,535 (src/core/effects.js).
// The clock: the 128K's 1,773,400 Hz unless given [P: core.CLOCKS].
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};
  var effects = core.effects = core.effects || {};

  var SHAPE = Object.freeze({
    frames: [1, 250], pitch: [24, 108], slide: [-48, 48], wobble: [0, 12], wobbleFrames: [2, 32],
    noise: [0, 31], noiseEnd: [0, 31], attack: [0, 250], volume: [1, 15], end: [0, 15]
  });
  var AMOUNT = 0.1;

  function clockOf(o) {
    if (o && typeof o.clock === 'number' && o.clock > 0) return o.clock;
    // The reference machine's (ENG-010), from the machine table.
    return core.machines.listed()[0].chipClock;
  }

  // xorshift32: the same numbers for the same seed on every run.
  function random(seed) {
    var s = (seed >>> 0) || 0x9E3779B9;
    return function () {
      s ^= s << 13; s >>>= 0;
      s ^= s >>> 17;
      s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  }

  var clamp = function (v, r) { return Math.max(r[0], Math.min(r[1], v)); };

  function fromShape(shape, options) {
    var clock = clockOf(options);
    var n = clamp(Math.round(shape.frames), SHAPE.frames);
    var out = [];
    for (var f = 0; f < n; f++) {
      var along = n > 1 ? f / (n - 1) : 0;
      var frame = {};
      var level;
      if (shape.attack > 0 && f < shape.attack) level = shape.volume * (f + 1) / (shape.attack + 1);
      else {
        var rest = n - 1 - Math.min(shape.attack, n - 1);
        var into = f - Math.min(shape.attack, n - 1);
        level = rest > 0 ? shape.volume + (shape.end - shape.volume) * into / rest : shape.volume;
      }
      frame.volume = clamp(Math.round(level), [0, 15]);
      if (shape.tone) {
        var note = shape.pitch + shape.slide * along;
        if (shape.wobble) note += shape.wobble * Math.sin(2 * Math.PI * f / shape.wobbleFrames);
        var hz = 440 * Math.pow(2, (note - 69) / 12);
        frame.tone = clamp(Math.round(clock / (16 * hz)), [1, 4095]);
      }
      if (shape.hiss) frame.noise = clamp(Math.round(shape.noise + (shape.noiseEnd - shape.noise) * along), SHAPE.noise);
      out.push(frame);
    }
    return out;
  }

  function randomise(seed, options) {
    var r = random(seed);
    var frames = 4 + Math.floor(r() * 36);
    var kind = r();
    var shape = {
      frames: frames,
      pitch: 48 + Math.floor(r() * 40),
      slide: Math.round((r() * 2 - 1) * 36),
      wobble: r() < 0.3 ? 1 + Math.floor(r() * 6) : 0,
      wobbleFrames: 2 + Math.floor(r() * 10),
      // Tone only, hiss only, or both.
      tone: kind < 0.5 || kind >= 0.75,
      hiss: kind >= 0.5,
      noise: Math.floor(r() * 32),
      noiseEnd: Math.floor(r() * 32),
      attack: r() < 0.7 ? 0 : Math.floor(r() * frames / 3),
      volume: 10 + Math.floor(r() * 6),
      end: Math.floor(r() * 4)
    };
    return { shape: shape, frames: fromShape(shape, options) };
  }

  var copy = function (v) { return JSON.parse(JSON.stringify(v)); };

  // The length and the loudness of each frame: what the loudness lane shows.
  function loudnessOf(frames) { return (frames || []).map(function (f) { return f.volume; }).join(','); }

  function changeShape(s, r, amount) {
    Object.keys(SHAPE).forEach(function (k) {
      if (typeof s[k] !== 'number') return;
      var range = k === 'attack' ? [0, s.frames] : SHAPE[k];
      // The length moves by its own share (a short effect stays short).
      var span = k === 'frames' || k === 'attack' ? 2 * Math.max(1, s.frames) : range[1] - range[0];
      s[k] = clamp(Math.round(s[k] + (r() * 2 - 1) * amount * span), range);
    });
    s.attack = Math.min(s.attack, s.frames);
    // Now and then tone or hiss is switched, never both off.
    if (r() < amount / 2) {
      if (s.tone && s.hiss) s[r() < 0.5 ? 'tone' : 'hiss'] = false;
      else if (s.tone) s.hiss = true;
      else s.tone = true;
    }
  }

  function mutate(effect, seed, options) {
    var o = options || {};
    var amount = typeof o.amount === 'number' ? Math.max(0, Math.min(1, o.amount)) : AMOUNT;
    var out = copy(effect);
    if (amount === 0) return out;
    var r = random(seed);
    if (out.shape) {
      // Each setting moves by a rounded step, so now and then the length and every loudness come out as they
      // were and only the pitch or hiss moved: the loudness lane would look untouched. The same numbers then
      // draw again (the same seed still gives the same result), and as a last resort the loudness moves by one.
      var before = loudnessOf(effect.frames);
      var s = null;
      for (var tries = 0; tries < 16; tries++) {
        s = copy(effect.shape);
        changeShape(s, r, amount);
        out.frames = fromShape(s, o);
        if (loudnessOf(out.frames) !== before) break;
      }
      if (loudnessOf(out.frames) === before) {
        s.volume = s.volume < SHAPE.volume[1] ? s.volume + 1 : s.volume - 1;
        out.frames = fromShape(s, o);
      }
      out.shape = s;
      return out;
    }
    var shift = Math.pow(2, (r() * 2 - 1) * amount);
    var by = Math.min(1, amount * 5);
    out.frames = out.frames.map(function (f) {
      var g = { volume: clamp(Math.round(f.volume + (r() * 2 - 1) * by), [0, 15]) };
      if (f.tone !== undefined) g.tone = clamp(Math.round(f.tone * shift), [1, 4095]);
      if (f.noise !== undefined) g.noise = clamp(Math.round(f.noise + (r() * 2 - 1) * amount * 8), SHAPE.noise);
      return g;
    });
    return out;
  }

  effects.SHAPE = SHAPE;
  effects.fromShape = fromShape;
  effects.randomise = randomise;
  effects.mutate = mutate;
})();
