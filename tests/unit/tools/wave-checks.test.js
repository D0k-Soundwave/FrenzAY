// SPDX-License-Identifier: GPL-3.0-or-later
// The waveform checks of the instrument fitting tool (scripts/wave-checks.js):
// a measuring tool only, nothing of it is shipped. Each check is proved on
// made sounds whose answer is known: a click, a burst of hiss, a pop from a
// one-sided start, extra noise between the harmonics, a ramp that is missing,
// a cycle's shape, the overtone profile of a square against a saw.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const W = require('../../../scripts/wave-checks.js');

const RATE = 44100;
const A4 = 69;
const F = 440;
// A note of `seconds` at 440 Hz made by wave(t) (-1 to 1), with a straight
// fade in and out of the given seconds (0: none), in a buffer with 50 ms of
// silence either side. -> { samples, rate, midi, on, off }
function made(wave, opts) {
  const o = Object.assign({ seconds: 1, fadeIn: 0.01, fadeOut: 0.02, amp: 0.5, offset: 0 }, opts);
  const pad = Math.round(0.05 * RATE);
  const n = Math.round(o.seconds * RATE);
  const x = new Float32Array(n + 2 * pad);
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    let g = 1;
    if (o.fadeIn > 0) g = Math.min(g, t / o.fadeIn);
    if (o.fadeOut > 0) g = Math.min(g, (o.seconds - t) / o.fadeOut);
    g = Math.max(0, Math.min(1, g));
    x[pad + i] = o.amp * g * (wave(t) + o.offset);
  }
  return { samples: x, rate: RATE, midi: A4, on: pad / RATE, off: (pad + n) / RATE };
}
const sine = (t) => Math.sin(2 * Math.PI * F * t);
// A band-limited square (odd harmonics) and saw (all harmonics), to 10 kHz.
const square = (t) => { let s = 0; for (let h = 1; h * F < 10000; h += 2) s += Math.sin(2 * Math.PI * h * F * t) / h; return s * 0.8; };
const saw = (t) => { let s = 0; for (let h = 1; h * F < 10000; h++) s += Math.sin(2 * Math.PI * h * F * t) / h; return s * 0.5; };
const rich = (t) => sine(t) + 0.5 * Math.sin(2 * Math.PI * 2 * F * t) + 0.3 * Math.sin(2 * Math.PI * 3 * F * t);
// A fixed noise (the same every run).
function noiseAt(seed) { let s = seed; return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return (s / 0x7fffffff) * 2 - 1; }; }
const level = (a) => (a <= 0.001 ? 0 : Math.max(0, Math.min(15, Math.round(15 + (20 * Math.log10(a)) / 3))));

describe('clicks at a note start and end', () => {
  it('a smooth note against itself has none', () => {
    const r = W.clicks(made(rich), made(rich));
    expect(r.ok).toBe(true);
  });
  it('a note that starts at full level from a one-sided wave pops where the original does not', () => {
    // As the chip's raw output: a square from 0 up, not about zero.
    const ours = made((t) => (sine(t) >= 0 ? 1 : 0), { fadeIn: 0, offset: 0 });
    const r = W.clicks(ours, made(rich));
    expect(r.ok).toBe(false);
    expect(r.start.fails.length > 0).toBe(true);
  });
  it('a burst of hiss in the first 5 ms is a click the original lacks', () => {
    const n = noiseAt(7);
    const ours = made((t) => (t < 0.005 ? n() * 3 : rich(t)));
    const r = W.clicks(ours, made(rich));
    expect(r.ok).toBe(false);
    expect(r.start.fails).toContain('hf');
  });
  it('the same burst in the original is not counted against us', () => {
    const n1 = noiseAt(7);
    const n2 = noiseAt(9);
    const ours = made((t) => (t < 0.005 ? n1() * 3 : rich(t)));
    const ref = made((t) => (t < 0.005 ? n2() * 3 : rich(t)));
    expect(W.clicks(ours, ref).ok).toBe(true);
  });
  it('a note cut off at full level clicks at its end where the original fades', () => {
    const ours = made((t) => rich(t) + 0.8, { fadeOut: 0, amp: 0.4 });
    const r = W.clicks(ours, made(rich));
    expect(r.end.fails.length > 0).toBe(true);
  });
});

describe('extra buzz or hiss over the steady part', () => {
  it('a clean note against itself passes', () => {
    const r = W.extraNoise(made(rich), made(rich));
    expect(r.ok).toBe(true);
    expect(r.ours < 0.05).toBe(true);
  });
  it('hiss under the note fails', () => {
    const n = noiseAt(3);
    const r = W.extraNoise(made((t) => rich(t) + 0.8 * n()), made(rich));
    expect(r.ok).toBe(false);
  });
  it('a second tone out of tune with the note fails', () => {
    const r = W.extraNoise(made((t) => rich(t) + 0.6 * Math.sin(2 * Math.PI * F * 1.37 * t)), made(rich));
    expect(r.ok).toBe(false);
  });
  it('hiss the original has too passes', () => {
    const n1 = noiseAt(3);
    const n2 = noiseAt(4);
    expect(W.extraNoise(made((t) => rich(t) + 0.4 * n1()), made((t) => rich(t) + 0.4 * n2())).ok).toBe(true);
  });
});

describe('one averaged steady cycle', () => {
  it('the same wave shifted in time correlates fully', () => {
    const r = W.cycleShape(made(saw), made((t) => saw(t + 0.37 / F)));
    expect(r.correlation > 0.97).toBe(true);
  });
  it('a square against a saw correlates less than a saw against a saw', () => {
    const same = W.cycleShape(made(saw), made(saw)).correlation;
    const other = W.cycleShape(made(square), made(saw)).correlation;
    expect(other < same - 0.05).toBe(true);
  });
});

describe('attack and release ramps', () => {
  it('the same ramps pass', () => {
    const r = W.ramps(made(rich, { fadeIn: 0.15 }), made(rich, { fadeIn: 0.15 }), level);
    expect(r.ok).toBe(true);
  });
  it('a note at full level at once fails against one that swells over 150 ms', () => {
    const r = W.ramps(made(rich, { fadeIn: 0.005 }), made(rich, { fadeIn: 0.15 }), level);
    expect(r.attack.ok).toBe(false);
    expect(r.attack.misses > W.RAMP_MISSES).toBe(true);
  });
  it('a release cut short fails against one that fades over 100 ms', () => {
    const r = W.ramps(made(rich, { fadeOut: 0.005 }), made(rich, { fadeOut: 0.1 }), level);
    expect(r.release.ok).toBe(false);
  });
});

describe('character: the shape of the overtone spectrum', () => {
  it('a square has almost no even harmonics; a saw has them', () => {
    const c = W.character(made(square), made(saw));
    expect(c.ours.even < 0.02).toBe(true);
    expect(c.ref.even > 0.15).toBe(true);
  });
  it('a saw is closer to a saw than a square is', () => {
    const same = W.character(made(saw), made(saw)).closeness;
    const other = W.character(made(square), made(saw)).closeness;
    expect(same > 95).toBe(true);
    expect(other < same - 10).toBe(true);
  });
});

describe('all checks for one note, and the clean cut of a recorded note', () => {
  it('checkNote passes a note against itself and reports every part', () => {
    const r = W.checkNote(made(rich), made(rich), level);
    expect(r.ok).toBe(true);
    for (const k of ['clicks', 'noise', 'cycle', 'ramps', 'character']) expect(r[k] !== undefined, k).toBe(true);
  });
  it('fadeEdges fades in over 5 ms and out over 20 ms from and to silence', () => {
    const x = new Float32Array(RATE).fill(1);
    W.fadeEdges(x, RATE, 0.005, 0.02);
    expect(x[0]).toBe(0);
    expect(x[x.length - 1]).toBe(0);
    expect(Math.abs(x[Math.round(0.0025 * RATE)] - 0.5) < 0.01).toBe(true);
    expect(Math.abs(x[x.length - 1 - Math.round(0.01 * RATE)] - 0.5) < 0.01).toBe(true);
    expect(x[Math.round(0.5 * RATE)]).toBe(1);
  });
});
