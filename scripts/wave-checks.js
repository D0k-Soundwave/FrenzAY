// SPDX-License-Identifier: GPL-3.0-or-later
// Waveform checks for the instrument fitting tool (scripts/fit-instrument.js):
// our render of a note against the recording of the real instrument at the
// same note, each check a pass or fail beside the fit's score. A dev tool:
// nothing here is shipped.
//
//   clicks(ours, ref)        at the note's start and end: the largest step
//                            from one sample to the next, the energy above
//                            5 kHz and the offset from zero, each against
//                            the note's own steady part; a click the
//                            original lacks fails
//   extraNoise(ours, ref)    over the steady part: the share of the energy
//                            that lies between the note's harmonics (hiss,
//                            a buzz out of tune with the note); more than
//                            the original has fails
//   cycleShape(ours, ref)    one averaged steady cycle of each, the shape
//                            correlation after aligning the phase (reported)
//   ramps(ours, ref)         the loudness, in chip levels a frame, over the
//                            first 200 ms and the last 100 ms; ours must
//                            follow the original's within one level a frame
//   character(ours, ref)     the colour as the shape of the overtone
//                            spectrum: the weight of each harmonic 1 to 12,
//                            the even harmonics against the odd, the weight
//                            above the 4th (for bowed strings and reeds)
//
// A note is { samples (Float32Array, mono), rate, midi, on, off, release }:
// in seconds, where the note starts (on), where its sound ends (off; the
// end of the recording or the render when left out) and where it is let
// go (release; the release ramp is read from there, or over the last
// 100 ms before `off` when left out).
//
// Figures ([A] chosen, [C] computed):
//   EDGE 5 ms [A]: the window read at a note's start and end (D0k, 1 December 2026).
//   HF_HZ 5,000 [A]: "above 5 kHz" (D0k, 1 December 2026).
//   CLICK_LIMIT: an edge has a click when, against the steady part, its
//     largest step is over 1.5 times, its energy above 5 kHz a second over
//     2 times, or its offset over 0.35 of the steady loudness [A]; ours
//     fails where the original's edge does not reach the same limit and
//     ours is over 1.25 times the original's figure [A], so a click as big
//     as the original's own is not counted against us.
//   NOISE_MORE 0.05 and 2 times [A]: ours fails when its share between the
//     harmonics is more than the original's by both 0.05 and twice over.
//   ATTACK 200 ms, RELEASE 100 ms [A] (D0k, 1 December 2026); a frame is 1/50.02 s
//     [C: the 128K's frame rate]; one level of tolerance (D0k, 1 December 2026), the
//     curves compared as shapes (see compareLevels); levels
//     under 3 at both are not compared (too quiet to read) [A]; RAMP_MISSES
//     2 frames [A]: ours may miss the tolerance on up to this many frames.
//   HARMONICS 12 [A], up to 10 kHz [A].
'use strict';

const EDGE = 0.005;
const HF_HZ = 5000;
const CLICK_LIMIT = Object.freeze({ step: 1.5, hf: 2, offset: 0.35 });
const OVER_ORIGINAL = 1.25;
const NOISE_MORE = Object.freeze({ by: 0.05, times: 2 });
const ATTACK = 0.2;
const RELEASE = 0.1;
const FRAME = 1 / 50.0212;
const QUIET_LEVEL = 3;
const RAMP_MISSES = 2;
const HARMONICS = 12;
const TOP_HZ = 10000;

// ---- small tools ---------------------------------------------------------------
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k;
        const b = a + len / 2;
        const xr = re[b] * cr - im[b] * ci;
        const xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi;
        re[a] += xr; im[a] += xi;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
}
const pow2 = (n) => { let p = 1; while (p < n) p <<= 1; return p; };
// The power spectrum of x[from .. from + len), Hann-windowed, zero-padded to
// at least `size`. -> { power: Float64Array (bins 0 .. size / 2), binHz }
function spectrum(x, from, len, rate, size) {
  const n = pow2(Math.max(len, size || 0));
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < len; i++) re[i] = (x[from + i] || 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / len));
  fft(re, im);
  const power = new Float64Array(n / 2 + 1);
  for (let k = 0; k <= n / 2; k++) power[k] = re[k] * re[k] + im[k] * im[k];
  return { power: power, binHz: rate / n };
}
function rms(x, from, to) {
  let s = 0;
  const a = Math.max(0, from);
  const b = Math.min(x.length, to);
  for (let i = a; i < b; i++) s += x[i] * x[i];
  return b > a ? Math.sqrt(s / (b - a)) : 0;
}
function mean(x, from, to) {
  let s = 0;
  const a = Math.max(0, from);
  const b = Math.min(x.length, to);
  for (let i = a; i < b; i++) s += x[i];
  return b > a ? s / (b - a) : 0;
}
function largestStep(x, from, to) {
  let m = 0;
  for (let i = Math.max(1, from); i < Math.min(x.length, to); i++) m = Math.max(m, Math.abs(x[i] - x[i - 1]));
  return m;
}
// Energy above HF_HZ a sample, in x[from .. from + len): the samples
// through a high-pass at HF_HZ (two second-order Butterworth sections,
// fourth order), started 10 ms early so it has settled, so a jump at the
// window's very first sample counts in full (a windowed spectrum would
// fade it out).
function hfRate(x, from, len, rate) {
  const w = Math.tan((Math.PI * HF_HZ) / rate);
  const qs = [0.5412, 1.3066];          // the fourth-order Butterworth's two sections
  const sections = qs.map((q) => {
    const k = 1 / (1 + w / q + w * w);
    return { b0: k, b1: -2 * k, b2: k, a1: 2 * (w * w - 1) * k, a2: (1 - w / q + w * w) * k, x1: 0, x2: 0, y1: 0, y2: 0 };
  });
  const start = Math.max(0, from - Math.round(0.01 * rate));
  const end = Math.min(x.length, from + len);
  let e = 0;
  for (let i = start; i < end; i++) {
    let v = x[i];
    for (const f of sections) {
      const y = f.b0 * v + f.b1 * f.x1 + f.b2 * f.x2 - f.a1 * f.y1 - f.a2 * f.y2;
      f.x2 = f.x1; f.x1 = v; f.y2 = f.y1; f.y1 = y;
      v = y;
    }
    if (i >= from) e += v * v;
  }
  return e / Math.max(1, end - Math.max(from, start));
}
const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

// The note's span in samples and its steady part: from a quarter of the
// way in to three quarters (at least 50 ms past the start and before the
// end where the note is long enough).
function spanOf(note) {
  const n = note.samples.length;
  const on = Math.max(0, Math.round((note.on || 0) * note.rate));
  const off = Math.min(n, note.off === undefined || note.off === null ? n : Math.round(note.off * note.rate));
  const len = Math.max(1, off - on);
  const pad = Math.round(0.05 * note.rate);
  let a = on + Math.max(pad, Math.floor(len / 4));
  let b = off - Math.max(pad, Math.floor(len / 4));
  if (b - a < Math.round(0.02 * note.rate)) { a = on + Math.floor(len / 4); b = on + Math.floor((3 * len) / 4); }
  return { on: on, off: off, steadyFrom: a, steadyTo: Math.max(a + 1, b) };
}

// ---- clicks --------------------------------------------------------------------
// One edge of a note, against its steady part. side: 'start' or 'end'.
// -> { step, hf, offset } as multiples of the steady part's own figure
function edge(note, side) {
  const s = spanOf(note);
  const w = Math.max(8, Math.round(EDGE * note.rate));
  const x = note.samples;
  const from = side === 'start' ? s.on : Math.max(0, s.off - w);
  const steadyRms = rms(x, s.steadyFrom, s.steadyTo) || 1e-12;
  const steadyStep = largestStep(x, s.steadyFrom, s.steadyTo) || 1e-12;
  // The steady part's energy above 5 kHz, read in windows of the same size.
  let hfSteady = 0;
  let count = 0;
  for (let a = s.steadyFrom; a + w <= s.steadyTo && count < 16; a += w, count++) hfSteady += hfRate(x, a, w, note.rate);
  hfSteady = count ? hfSteady / count : hfRate(x, s.steadyFrom, Math.max(8, s.steadyTo - s.steadyFrom), note.rate);
  // The start's window begins a millisecond early, so the first jump is
  // inside it; at the end, the window runs on past the end of the sound,
  // where a cut is heard.
  const at = side === 'start' ? Math.max(0, from - Math.round(0.001 * note.rate)) : s.off - Math.round(w / 2);
  return {
    step: largestStep(x, at, at + w + 1) / steadyStep,
    hf: hfRate(x, Math.max(0, at), Math.min(w, x.length - Math.max(0, at)), note.rate) / (hfSteady || 1e-30),
    offset: Math.abs(mean(x, at, at + w)) / steadyRms
  };
}
function edgeHasClick(e) {
  return { step: e.step > CLICK_LIMIT.step, hf: e.hf > CLICK_LIMIT.hf, offset: e.offset > CLICK_LIMIT.offset };
}
// -> { ok, start: { ours, ref, fails: [measure] }, end: {...} }
function clicks(ours, ref) {
  const out = { ok: true };
  ['start', 'end'].forEach((side) => {
    const o = edge(ours, side);
    const r = edge(ref, side);
    const oc = edgeHasClick(o);
    const rc = edgeHasClick(r);
    const fails = Object.keys(oc).filter((k) => oc[k] && !rc[k] && o[k] > r[k] * OVER_ORIGINAL);
    out[side] = { ours: o, ref: r, fails: fails };
    if (fails.length) out.ok = false;
  });
  return out;
}

// ---- extra buzz or hiss --------------------------------------------------------
// The share of the steady part's energy, from half the note up to TOP_HZ,
// that lies away from the note's harmonics (more than an eighth of the
// note's frequency from every one). The note's frequency is read from the
// spectrum near the note asked for, so a recording a little out of tune
// is not counted as noise.
function betweenHarmonics(note) {
  const s = spanOf(note);
  const len = Math.min(s.steadyTo - s.steadyFrom, Math.round(0.5 * note.rate));
  const sp = spectrum(note.samples, s.steadyFrom, Math.max(64, len), note.rate, 8192);
  const f0 = refinedF0(sp, hz(note.midi));
  let near = 0;
  let total = 0;
  for (let k = Math.ceil((0.5 * f0) / sp.binHz); k * sp.binHz <= Math.min(TOP_HZ, note.rate / 2) && k < sp.power.length; k++) {
    const f = k * sp.binHz;
    const h = Math.round(f / f0);
    total += sp.power[k];
    if (h >= 1 && Math.abs(f - h * f0) <= f0 / 8) near += sp.power[k];
  }
  return total > 0 ? 1 - near / total : 0;
}
// The strongest of the first harmonics' peaks within a semitone of where
// they are expected, as the fundamental they imply.
function refinedF0(sp, f) {
  let best = { p: -1, f: f };
  for (let h = 1; h <= 3; h++) {
    const lo = Math.floor((h * f * 0.944) / sp.binHz);
    const hi = Math.ceil((h * f * 1.059) / sp.binHz);
    for (let k = Math.max(1, lo); k <= hi && k < sp.power.length; k++) if (sp.power[k] > best.p) best = { p: sp.power[k], f: (k * sp.binHz) / h };
  }
  return best.f;
}
function extraNoise(ours, ref) {
  const o = betweenHarmonics(ours);
  const r = betweenHarmonics(ref);
  return { ok: !(o > r + NOISE_MORE.by && o > r * NOISE_MORE.times), ours: o, ref: r };
}

// ---- one averaged cycle ---------------------------------------------------------
const CYCLE_POINTS = 128;
function averagedCycle(note) {
  const s = spanOf(note);
  const len = Math.min(s.steadyTo - s.steadyFrom, Math.round(0.5 * note.rate));
  const f0 = refinedF0(spectrum(note.samples, s.steadyFrom, Math.max(64, len), note.rate, 8192), hz(note.midi));
  const period = note.rate / f0;
  const cycles = Math.max(1, Math.floor(len / period) - 1);
  const out = new Float64Array(CYCLE_POINTS);
  for (let c = 0; c < cycles; c++) {
    for (let j = 0; j < CYCLE_POINTS; j++) {
      const t = s.steadyFrom + (c + j / CYCLE_POINTS) * period;
      const i = Math.floor(t);
      const v = (note.samples[i] || 0) + ((note.samples[i + 1] || 0) - (note.samples[i] || 0)) * (t - i);
      out[j] += v / cycles;
    }
  }
  const m = out.reduce((a, b) => a + b, 0) / CYCLE_POINTS;
  for (let j = 0; j < CYCLE_POINTS; j++) out[j] -= m;
  return out;
}
// -> { correlation (-1 to 1, after the best shift), shift (points) }
function cycleShape(ours, ref) {
  const a = averagedCycle(ours);
  const b = averagedCycle(ref);
  const na = Math.sqrt(a.reduce((s, v) => s + v * v, 0)) || 1e-12;
  const nb = Math.sqrt(b.reduce((s, v) => s + v * v, 0)) || 1e-12;
  let best = { correlation: -2, shift: 0 };
  for (let k = 0; k < CYCLE_POINTS; k++) {
    let s = 0;
    for (let j = 0; j < CYCLE_POINTS; j++) s += a[(j + k) % CYCLE_POINTS] * b[j];
    if (s / (na * nb) > best.correlation) best = { correlation: s / (na * nb), shift: k };
  }
  best.correlation = Math.round(best.correlation * 1000) / 1000;
  return best;
}

// ---- attack and release ramps ----------------------------------------------------
// The level a frame (levelFor(amplitude) -> 0 to 15, amplitude 0 to 1 of
// the note's loudest frame) from `from` for `seconds`.
function levelsAlong(note, from, seconds, levelFor, top) {
  const n = Math.round(seconds / FRAME);
  const w = FRAME * note.rate;
  const out = [];
  for (let f = 0; f < n; f++) {
    const a = Math.round(from + f * w);
    out.push(levelFor(rms(note.samples, a, Math.round(a + w)) / (top || 1e-12)));
  }
  return out;
}
function loudestFrame(note) {
  const s = spanOf(note);
  const w = Math.round(FRAME * note.rate);
  let top = 0;
  for (let a = s.on; a + w <= s.off; a += w) top = Math.max(top, rms(note.samples, a, a + w));
  return top || rms(note.samples, s.on, s.off) || 1e-12;
}
// The two curves are compared as shapes: the attack against each one's
// loudest frame of the window, the release against each one's first
// frame of it, so a note a little louder or softer overall is not a miss.
function compareLevels(o, r, by) {
  const shift = (list) => {
    const at = by === 'first' ? list[0] : Math.max.apply(null, list);
    return list.map((v) => v - at);
  };
  const so = shift(o);
  const sr = shift(r);
  let misses = 0;
  so.forEach((v, i) => { if (Math.abs(v - sr[i]) > 1 && !(o[i] < QUIET_LEVEL && r[i] < QUIET_LEVEL)) misses++; });
  return { ok: misses <= RAMP_MISSES, misses: misses, ours: o, ref: r };
}
// levelFor: amplitude (0 to 1) -> chip level (0 to 15), the app's curve.
// -> { ok, attack: { ok, misses, ours, ref }, release: {...} }
function ramps(ours, ref, levelFor) {
  const so = spanOf(ours);
  const sr = spanOf(ref);
  const to = loudestFrame(ours);
  const tr = loudestFrame(ref);
  const attack = compareLevels(levelsAlong(ours, so.on, ATTACK, levelFor, to), levelsAlong(ref, sr.on, ATTACK, levelFor, tr), 'top');
  const from = (note, s) => (note.release !== undefined && note.release !== null ? Math.round(note.release * note.rate) : Math.max(s.on, s.off - RELEASE * note.rate));
  const release = compareLevels(levelsAlong(ours, from(ours, so), RELEASE, levelFor, to), levelsAlong(ref, from(ref, sr), RELEASE, levelFor, tr), 'first');
  return { ok: attack.ok && release.ok, attack: attack, release: release };
}

// ---- character: the shape of the overtone spectrum ---------------------------------
// The weight of each of the first HARMONICS harmonics (summed power within a
// quarter of the note of each), as shares of their total.
function harmonicWeights(note) {
  const s = spanOf(note);
  const len = Math.min(s.steadyTo - s.steadyFrom, Math.round(0.5 * note.rate));
  const sp = spectrum(note.samples, s.steadyFrom, Math.max(64, len), note.rate, 8192);
  const f0 = refinedF0(sp, hz(note.midi));
  const w = new Array(HARMONICS).fill(0);
  for (let h = 1; h <= HARMONICS; h++) {
    const f = h * f0;
    if (f > Math.min(TOP_HZ, note.rate / 2)) break;
    for (let k = Math.max(1, Math.floor((f - f0 / 4) / sp.binHz)); k <= Math.ceil((f + f0 / 4) / sp.binHz) && k < sp.power.length; k++) w[h - 1] += sp.power[k];
  }
  const total = w.reduce((a, b) => a + b, 0) || 1e-30;
  return w.map((v) => v / total);
}
// -> { closeness (0 to 100), ours: { even, upper }, ref: { even, upper } }
//   closeness: 100 less the distance between the two harmonic profiles, in
//   dB a harmonic (each share floored at -40 dB), scaled so 20 dB is 0 [A].
//   even: the share of the even harmonics; upper: the share above the 4th.
function character(ours, ref) {
  const a = harmonicWeights(ours);
  const b = harmonicWeights(ref);
  const db = (v) => 10 * Math.log10(Math.max(v, 1e-4));
  let d = 0;
  for (let i = 0; i < HARMONICS; i++) d += Math.abs(db(a[i]) - db(b[i]));
  d /= HARMONICS;
  const traits = (w) => ({
    even: Math.round(w.filter((_, i) => (i + 1) % 2 === 0).reduce((s, v) => s + v, 0) * 1000) / 1000,
    upper: Math.round(w.slice(4).reduce((s, v) => s + v, 0) * 1000) / 1000
  });
  return { closeness: Math.max(0, Math.round((100 - d * 5) * 10) / 10), ours: traits(a), ref: traits(b) };
}

// All four checks and the character, for one note. -> { ok, clicks, noise, cycle, ramps, character }
function checkNote(ours, ref, levelFor) {
  const c = clicks(ours, ref);
  const n = extraNoise(ours, ref);
  const r = ramps(ours, ref, levelFor);
  return { ok: c.ok && n.ok && r.ok, clicks: c, noise: n, cycle: cycleShape(ours, ref), ramps: r, character: character(ours, ref) };
}

// Fades a stretch of samples in place: `fadeIn` seconds up from silence at
// its start and `fadeOut` seconds down to silence at its end, as straight
// lines (the clean cut of a recorded note).
function fadeEdges(x, rate, fadeIn, fadeOut) {
  const a = Math.min(x.length, Math.round(fadeIn * rate));
  const b = Math.min(x.length, Math.round(fadeOut * rate));
  for (let i = 0; i < a; i++) x[i] *= i / a;
  for (let i = 0; i < b; i++) x[x.length - 1 - i] *= i / b;
  return x;
}

module.exports = {
  hfRate, EDGE, HF_HZ, CLICK_LIMIT, NOISE_MORE, ATTACK, RELEASE, RAMP_MISSES, HARMONICS,
  fft, spectrum, edge, clicks, betweenHarmonics, extraNoise, averagedCycle, cycleShape, ramps, harmonicWeights, character, checkNote, fadeEdges, spanOf
};
