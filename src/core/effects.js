// SPDX-License-Identifier: GPL-3.0-or-later
// Sound effects in the song model (SND-006, VCH-011, roadmap M4.25): a
// short sound of its own on one channel, for a game (a jump, a coin, a
// shot). Kept in the project as song.effects and shared by every song in
// it, as the sounds are (EDT-013); saved in the project file with the rest
// of the song. Pure: no page.
//
//   song.effects: [{ id, name, frames, shape? }]
//     frames: [{ volume 0-15, tone (a tone period 1-4095, absent: no
//       tone), noise (a hiss period 0-31, absent: no hiss) }], one a chip
//       frame
//     shape: the designer's settings the frames were made from
//       (src/core/effect-design.js); absent for an effect with frames only
//
//   App.core.effects.LIMITS
//   App.core.effects.errors(list)        -> the song check's lines for song.effects
//   App.core.effects.registers(effect, channel) -> Uint8Array(14) a frame: the
//     effect played alone on channel 0, 1 or 2 (A, B, C), for hearing it
//
// Figures:
//   effects 256 [C]: the game picks an effect by one byte, as it picks a
//     song of a set by one (docs/specs/compact-player-spec.md 15.9).
//   frames 65,535 [C]: a length in two bytes, the most a Z80 count holds;
//     an effect is a short sound, so the limit is the format's, not taste.
//   tone 1 to 4,095, noise 0 to 31, volume 0 to 15 [P]: the chip's
//     registers (docs/03-hardware-reference.md).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};
  var effects = core.effects = core.effects || {};

  var LIMITS = Object.freeze({ effects: 256, frames: 65535, tone: 4095, noise: 31, volume: 15 });

  var isInt = App.core.small.isInt;
  var isObject = App.core.small.isObject;
  var FRAME_KEYS = { volume: true, tone: true, noise: true };
  var EFFECT_KEYS = { id: true, name: true, frames: true, shape: true };

  function errors(list) {
    if (!Array.isArray(list)) return ['effects: must be a list'];
    if (list.length > LIMITS.effects) return ['effects: a project holds at most ' + LIMITS.effects + ' effects'];
    var out = [];
    var seen = {};
    list.forEach(function (e, n) {
      var at = 'effects[' + n + ']';
      if (!isObject(e)) { out.push(at + ': must be an object'); return; }
      Object.keys(e).forEach(function (k) { if (!EFFECT_KEYS[k]) out.push(at + '.' + k + ': there is no such field'); });
      if (typeof e.id !== 'string' || !e.id) out.push(at + '.id: must name the effect');
      else if (seen[e.id]) out.push(at + '.id: "' + e.id + '" is used twice');
      else seen[e.id] = true;
      if (typeof e.name !== 'string') out.push(at + '.name: must be text');
      if (e.shape !== undefined && !isObject(e.shape)) out.push(at + '.shape: must be an object');
      if (!Array.isArray(e.frames) || !e.frames.length || e.frames.length > LIMITS.frames) {
        out.push(at + '.frames: must list 1 to ' + LIMITS.frames + ' frames');
        return;
      }
      for (var i = 0; i < e.frames.length; i++) {
        var f = e.frames[i];
        var fat = at + '.frames[' + i + ']';
        if (!isObject(f)) { out.push(fat + ': must be an object'); break; }
        var before = out.length;
        Object.keys(f).forEach(function (k) { if (!FRAME_KEYS[k]) out.push(fat + '.' + k + ': there is no such field'); });
        if (!isInt(f.volume, 0, LIMITS.volume)) out.push(fat + '.volume: must be 0 to ' + LIMITS.volume);
        if (f.tone !== undefined && !isInt(f.tone, 1, LIMITS.tone)) out.push(fat + '.tone: must be a tone period 1 to ' + LIMITS.tone);
        if (f.noise !== undefined && !isInt(f.noise, 0, LIMITS.noise)) out.push(fat + '.noise: must be a hiss period 0 to ' + LIMITS.noise);
        // One line for the first bad frame is enough to find it.
        if (out.length > before) break;
      }
    });
    return out;
  }

  // The effect alone on one channel: tone period, hiss period, mixer and
  // volume as a player writes them; the other channels silent.
  function registers(effect, channel) {
    if (!isInt(channel, 0, 2)) throw new RangeError('effects: the channel must be 0, 1 or 2');
    return effect.frames.map(function (f) {
      var r = new Uint8Array(14);
      var mixer = 0x3F;
      if (f.tone !== undefined) {
        r[channel * 2] = f.tone & 0xFF;
        r[channel * 2 + 1] = (f.tone >> 8) & 0x0F;
        mixer &= ~(1 << channel);
      }
      if (f.noise !== undefined) {
        r[6] = f.noise;
        mixer &= ~(8 << channel);
      }
      r[7] = mixer;
      r[8 + channel] = f.volume;
      return r;
    });
  }

  effects.LIMITS = LIMITS;
  effects.errors = errors;
  effects.registers = registers;
})();
