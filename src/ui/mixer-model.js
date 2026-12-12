// SPDX-License-Identifier: GPL-3.0-or-later
// The mixer dock's workings (EDT-004, help text C.8): mute and solo, what
// each strip reads from the frame being heard, and the scope's trace.
//
// Mute and solo are a setting of the screen, never of the song: they
// become the listening mask the engine hears through (ayumi.js,
// listenFrame), and the song, its frames and every export never see them.
//
// The scope is drawn from the channel's registers, the way the chip makes
// its sound from them: a square wave at the tone's pitch, the noise
// generator, both switched by the mixer, at the channel's volume or the
// hardware envelope's level. This costs a few hundred sums a strip, where
// taking each channel's sound from the audio thread would mean running the
// chip three more times.
//
// Pure: no page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // Room for three chips (release 1.1 has the Next's three); release 1 uses
  // the first three channels.
  var CHANNELS = 9;
  var flags = function () { var a = []; for (var i = 0; i < CHANNELS; i++) a.push(false); return a; };

  var NO_LISTENING = Object.freeze({
    mute: Object.freeze(flags()), solo: Object.freeze(flags()),
    muteNoise: false, soloNoise: false, muteEnvelope: false, soloEnvelope: false
  });

  function anyListening(l) {
    return l.muteNoise || l.soloNoise || l.muteEnvelope || l.soloEnvelope ||
      l.mute.indexOf(true) !== -1 || l.solo.indexOf(true) !== -1;
  }

  // kind: 'mute' or 'solo'. which: a channel number, 'noise' or 'envelope'.
  // Returns a new setting with that one button turned over.
  function toggleListening(l, kind, which) {
    var next = {
      mute: l.mute.slice(), solo: l.solo.slice(),
      muteNoise: l.muteNoise, soloNoise: l.soloNoise, muteEnvelope: l.muteEnvelope, soloEnvelope: l.soloEnvelope
    };
    if (which === 'noise' || which === 'envelope') {
      var key = kind + which.charAt(0).toUpperCase() + which.slice(1);
      next[key] = !next[key];
    } else {
      next[kind][which] = !next[kind][which];
    }
    return next;
  }

  // The mask for player.listen(), or null when nothing is muted or on solo.
  function maskFor(l) {
    if (!anyListening(l)) return null;
    return {
      mute: l.mute.slice(), solo: l.solo.slice(),
      muteNoise: l.muteNoise, soloNoise: l.soloNoise, muteEnvelope: l.muteEnvelope, soloEnvelope: l.soloEnvelope
    };
  }

  // What the strips show for one chip's frame (14 registers), as heard.
  //   channels: [{ volume 0-15, level 0-1, tone, noise, envelope }] for
  //             A, B, C. A light is lit only while the channel makes sound.
  //   noise:    { period, level: the loudest channel using noise }
  //   envelope: { shape (null where the frame does not write it), period,
  //               level: 1 while a channel uses it, else 0 }
  function readings(r) {
    var channels = [];
    var noiseLevel = 0;
    var onEnvelope = false;
    for (var i = 0; i < 3; i++) {
      var v = r[8 + i];
      var envelope = (v & 0x10) !== 0;
      var volume = v & 0x0f;
      var sounding = envelope || volume > 0;
      var c = {
        volume: volume,
        level: !sounding ? 0 : (envelope ? 1 : volume / 15),
        tone: sounding && ((r[7] >> i) & 1) === 0,
        noise: sounding && ((r[7] >> (i + 3)) & 1) === 0,
        envelope: envelope
      };
      if (c.noise && c.level > noiseLevel) noiseLevel = c.level;
      if (envelope) onEnvelope = true;
      channels.push(c);
    }
    return {
      channels: channels,
      noise: { period: r[6] & 0x1f, level: noiseLevel },
      envelope: { shape: r[13] === 0xff ? null : r[13] & 0x0f, period: r[11] | (r[12] << 8), level: onEnvelope ? 1 : 0 }
    };
  }

  // The hardware envelope's level, 0 to 15, at a step from its start
  // (16 steps a ramp; the YM's 32 finer steps draw the same shape).
  //   bit 3 continue, bit 2 attack (first ramp rises), bit 1 alternate,
  //   bit 0 hold. Without continue: one ramp, then 0.
  function envelopeLevel(shape, step) {
    var attack = (shape & 4) !== 0;
    var ramp = Math.floor(step / 16);
    var pos = step % 16;
    var first = attack ? pos : 15 - pos;
    if (ramp === 0) return first;
    if (!(shape & 8)) return 0;
    var alternate = (shape & 2) !== 0;
    if (shape & 1) return (attack !== alternate) ? 15 : 0;
    var up = attack !== (alternate && ramp % 2 === 1);
    return up ? pos : 15 - pos;
  }

  // The envelope strip's picture: two ramps of the shape, 0 to 1.
  function envelopeTrace(shape, options) {
    var points = options.points;
    var out = new Array(points);
    for (var i = 0; i < points; i++) out[i] = envelopeLevel(shape, Math.floor(i * 32 / points)) / 15;
    return out;
  }

  // The noise generator: 17 bits, fed back from bits 0 and 3.
  var running = 1;
  function nextNoise(s) { return (s >>> 1) | ((((s ^ (s >>> 3)) & 1)) << 16); }

  // Scope window: four cycles of the tone, kept between 0.5 ms and 40 ms
  // so very high notes do not turn into a blur and very low ones still
  // show a whole cycle at the 40 ms end; 5 ms where there is no tone.
  var WINDOW_MIN = 0.0005;
  var WINDOW_MAX = 0.04;
  var WINDOW_NO_TONE = 0.005;

  // One channel's trace, 0 to 1, from a frame (14 registers).
  //   options: { clock, points, seed (fixed noise, for reduced motion),
  //              envelopeTime: seconds since the envelope shape was set,
  //              shape: the shape to use when the frame does not write one }
  function scopeTrace(r, channel, options) {
    var o = options;
    var points = o.points;
    var out = new Array(points);
    var v = r[8 + channel];
    var onEnvelope = (v & 0x10) !== 0;
    var volume = v & 0x0f;
    var toneOn = ((r[7] >> channel) & 1) === 0;
    var noiseOn = ((r[7] >> (channel + 3)) & 1) === 0;
    var i;
    if ((!onEnvelope && volume === 0) || (!toneOn && !noiseOn)) {
      for (i = 0; i < points; i++) out[i] = 0;
      return out;
    }
    var tonePeriod = Math.max(1, r[channel * 2] | ((r[channel * 2 + 1] & 0x0f) << 8));
    var half = 8 * tonePeriod / o.clock;
    var span = toneOn ? Math.min(WINDOW_MAX, Math.max(WINDOW_MIN, 8 * half)) : WINDOW_NO_TONE;
    var noiseStep = 16 * Math.max(1, r[6] & 0x1f) / o.clock;
    var envStep = 16 * Math.max(1, r[11] | (r[12] << 8)) / o.clock;
    var shape = r[13] === 0xff ? (o.shape === undefined || o.shape === null ? 14 : o.shape) : r[13] & 0x0f;
    var start = o.envelopeTime || 0;
    var seed = o.seed === undefined ? (running = nextNoise(running) || 1) : o.seed;
    var noise = seed;
    var noiseAt = 0;
    for (i = 0; i < points; i++) {
      var t = i * span / points;
      var gate = 1;
      if (toneOn && Math.floor(t / half) % 2 === 1) gate = 0;
      if (noiseOn) {
        var due = Math.floor(t / noiseStep);
        while (noiseAt < due) { noise = nextNoise(noise); noiseAt += 1; }
        if ((noise & 1) === 0) gate = 0;
      }
      var level = onEnvelope ? envelopeLevel(shape, Math.floor((start + t) / envStep)) / 15 : volume / 15;
      out[i] = gate * level;
    }
    return out;
  }

  ui.mixerModel = Object.freeze({
    CHANNELS: CHANNELS,
    NO_LISTENING: NO_LISTENING,
    anyListening: anyListening,
    toggleListening: toggleListening,
    maskFor: maskFor,
    readings: readings,
    envelopeLevel: envelopeLevel,
    envelopeTrace: envelopeTrace,
    scopeTrace: scopeTrace
  });
})();
