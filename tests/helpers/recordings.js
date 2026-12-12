// SPDX-License-Identifier: GPL-3.0-or-later
// Test recordings for the Copy a sound analysis (SND-010, SND-021, SND-022):
// all our own, made here each time. Chip sounds are played by the app's own
// planner and sound engine; the rest are generated (a plucked string as a
// sum of fading harmonics, a drum hit as a burst of noise, a kick as a
// falling sine). No recording from anywhere else is used.
'use strict';

const RATE = 44100;

// Noise that is the same on every run.
function noiseSource(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 0x80000000 - 1;
  };
}

const silence = (seconds, rate) => new Float32Array(Math.round(seconds * (rate || RATE)));

// A plucked note: harmonics 1 to `harmonics`, each 1/h as loud, fading with
// the time constant `fade` (seconds), after a 5 ms rise.
function pluck(hz, seconds, o) {
  const opts = o || {};
  const rate = opts.rate || RATE;
  const out = silence(seconds, rate);
  const harmonics = opts.harmonics || 6;
  const fade = opts.fade || 0.25;
  const gain = opts.gain === undefined ? 0.5 : opts.gain;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    let v = 0;
    for (let h = 1; h <= harmonics; h++) if (h * hz < rate / 2) v += Math.sin(2 * Math.PI * h * hz * t) / h;
    out[i] = gain * v * Math.min(1, t / 0.005) * Math.exp(-t / fade) / 1.6;
  }
  return out;
}

// A held note with a steady level, a 10 ms rise and a 30 ms fall, and
// vibrato if asked: { cents, hz }.
function held(hz, seconds, o) {
  const opts = o || {};
  const rate = opts.rate || RATE;
  const out = silence(seconds, rate);
  const harmonics = opts.harmonics || 4;
  const gain = opts.gain === undefined ? 0.4 : opts.gain;
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    const cents = opts.vibrato ? opts.vibrato.cents * Math.sin(2 * Math.PI * opts.vibrato.hz * t) : 0;
    const slide = opts.slide && t < opts.slide.seconds ? opts.slide.cents * (1 - t / opts.slide.seconds) : 0;
    phase += 2 * Math.PI * hz * Math.pow(2, (cents + slide) / 1200) / rate;
    let v = 0;
    for (let h = 1; h <= harmonics; h++) if (h * hz < rate / 2) v += Math.sin(h * phase) / h;
    out[i] = gain * v * Math.min(1, t / 0.01, (seconds - t) / 0.03) / 1.6;
  }
  return out;
}

// A drum hit with no pitch: a burst of noise fading with `fade` seconds.
function hit(seconds, o) {
  const opts = o || {};
  const rate = opts.rate || RATE;
  const out = silence(seconds, rate);
  const next = noiseSource(opts.seed || 7);
  const fade = opts.fade || 0.04;
  const gain = opts.gain === undefined ? 0.5 : opts.gain;
  for (let i = 0; i < out.length; i++) out[i] = gain * next() * Math.exp(-(i / rate) / fade);
  return out;
}

// A kick: a sine falling from `from` to `to` Hz over `fall` seconds, fading.
function kick(seconds, o) {
  const opts = o || {};
  const rate = opts.rate || RATE;
  const out = silence(seconds, rate);
  const from = opts.from || 220;
  const to = opts.to || 55;
  const fall = opts.fall || 0.06;
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    const hz = t < fall ? from * Math.pow(to / from, t / fall) : to;
    phase += 2 * Math.PI * hz / rate;
    out[i] = 0.6 * Math.sin(phase) * Math.exp(-t / 0.12);
  }
  return out;
}

// Sounds placed in one recording: [[seconds, samples], ...] added together.
function place(seconds, list, rate) {
  const out = silence(seconds, rate);
  for (const [at, samples] of list) {
    const from = Math.round(at * (rate || RATE));
    for (let i = 0; i < samples.length && from + i < out.length; i++) out[from + i] += samples[i];
  }
  return out;
}

// A library-format sound played by the app's planner and engine: one note
// `midi`, held for `heldFrames` of `totalFrames` chip frames on a 128K.
function chip(App, sound, midi, heldFrames, totalFrames, o) {
  const opts = o || {};
  const machine = opts.machine || 'ZX128';
  const plan = App.allocator.plan({ machine, length: totalFrames, parts: { tune: { sound, notes: [{ note: midi, on: 0, off: heldFrames }] } } });
  const frames = plan.frames.map((f) => Array.from(f));
  // The chip's own output, as Copy a sound makes its own renders to match
  // (without the machine's output stage; src/analysis/copy-sound.js, render).
  const r = App.engine.renderOffline(frames, { clock: App.core.CLOCKS[machine], rate: App.core.frameRate(machine), sampleRate: opts.rate || RATE, chipType: 'AY', stereo: 'MONO', output: { lowPassHz: 0 } });
  const out = new Float32Array(r.left.length);
  for (let i = 0; i < out.length; i++) out[i] = (r.left[i] + r.right[i]) / 2;
  return out;
}

const rms = (x, from, to) => {
  let s = 0;
  const a = Math.max(0, from || 0);
  const b = Math.min(x.length, to === undefined ? x.length : to);
  for (let i = a; i < b; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(1, b - a));
};
const db = (ratio) => 20 * Math.log10(ratio);
const midiOf = (hz) => 69 + 12 * Math.log2(hz / 440);
const hzOf = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

// A hi-hat: noise with its low end taken off (each sample less the one
// before, twice), fading fast.
function hat(seconds, o) {
  const opts = o || {};
  const x = hit(seconds, { fade: opts.fade || 0.02, gain: 1, seed: opts.seed || 11, rate: opts.rate });
  const out = silence(seconds, opts.rate);
  for (let i = 2; i < x.length; i++) out[i] = (opts.gain === undefined ? 0.15 : opts.gain) * (x[i] - 2 * x[i - 1] + x[i - 2]);
  return out;
}
// A snare: a burst of noise over a short 180 Hz tone.
function snare(seconds, o) {
  const opts = o || {};
  const rate = opts.rate || RATE;
  const out = hit(seconds, { fade: 0.06, gain: 0.35, seed: opts.seed || 5, rate });
  for (let i = 0; i < out.length; i++) out[i] += 0.2 * Math.sin(2 * Math.PI * 180 * i / rate) * Math.exp(-(i / rate) / 0.03);
  return out;
}

// A band in one recording: a tune of plucked notes over a held bass with
// harmonics and a beat of kick, snare and hi-hat, on sixteenth steps.
// { bpm, steps, tune: [[step, length, note]], bass: [...], chords:
// [[step, length, [notes]]], beat: [[step, 'kick' | 'snare' | 'hat']] }
// -> { samples, stepS, truth: the same lists }
function band(o) {
  const rate = o.rate || RATE;
  const stepS = 60 / o.bpm / 4;
  const seconds = (o.steps + 4) * stepS;
  const list = [];
  (o.tune || []).forEach(([at, len, n]) => list.push([at * stepS, pluck(hzOf(n), len * stepS, { fade: len * stepS / 2, rate, gain: 0.35 })]));
  (o.bass || []).forEach(([at, len, n]) => list.push([at * stepS, held(hzOf(n), len * stepS * 0.95, { harmonics: 6, gain: 0.35, rate })]));
  (o.chords || []).forEach(([at, len, ns]) => ns.forEach((n) => list.push([at * stepS, held(hzOf(n), len * stepS * 0.95, { harmonics: 3, gain: 0.12, rate })])));
  const drum = { kick: () => kick(0.3, { rate }), snare: () => snare(0.2, { rate }), hat: () => hat(0.06, { rate }) };
  (o.beat || []).forEach(([at, d]) => list.push([at * stepS, drum[d]()]));
  return { samples: place(seconds, list, rate), stepS, truth: { tune: o.tune || [], bass: o.bass || [], chords: o.chords || [], beat: o.beat || [] } };
}

module.exports = { RATE, noiseSource, silence, pluck, held, hit, kick, hat, snare, band, place, chip, rms, db, midiOf, hzOf };
