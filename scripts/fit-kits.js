// SPDX-License-Identifier: GPL-3.0-or-later
// The fitting tool's drums, basses and synth sounds (run through
// scripts/fit-instrument.js): every drum of every kit fitted to a one-shot
// recording (VCSL, VSCO 2 CE, Iowa MIS) or, for the electronic kits, to a
// drum made by plain synthesis here; the synth, sci-fi and chip classics
// sounds and the bass guitars (no recording exists under a licence we can
// use) fitted to references made by plain synthesis here. A dev tool:
// nothing here is shipped, the library is not changed, and the references
// are ours, so there is nothing to license.
//
//   node scripts/fit-instrument.js --kits [<kit> ...]       fetch, fit and render the drums
//   node scripts/fit-instrument.js --synth-refs [<id> ...]  write the synthesis references
//   node scripts/fit-instrument.js --refs <synth folder> <id> ...  fit them (the usual fit)
//   node scripts/fit-instrument.js --listen                 listening.json, one table a family
//
// Output (capture-out/instrument-refs/kits and .../synth by default):
//   kits/<kit>-<drum>-fit.json    scores old and new, the search, the reference
//   kits/<kit>-<drum>-real|old|new.wav   the drum's one-bar phrase
//   kits/<kit>-<drum>-long|real-cut.wav  a capped drum uncapped, and the
//                                 reference cut the same way it is scored by
//   kits/kit-<kit>-real|old|new.wav      the kit's two-bar beat
//   kits/proposed-kits.js         window.proposedKits: { kit: { drum: frames } }
//   synth/<id>-<note>.wav, synth/refs.json   the synthesis references
//   listening.json                one table a family and one a kit
//
// Figures ([A] chosen, [C] computed, [P] published):
//   DRUM_WEIGHT loudness 0.45, colour 0.45, pitch 0.1 [A]: a drum is
//     judged by its loudness over time and its hiss colour over pitch
//     (D0k, 1 December 2026, in the words "loudness over time and noise
//     colour over pitch"); the colour is the heard band shares, so the hiss
//     period and its changes are what moves it.
//   DRUM_CAP 2.5 s [A]: as NOTE_CAP; a crash or a gong rings on past it
//     but not in a beat.
//   DRUM_CAP_LONG 50 frames [A] (1 s [C: 50 / 50.02 = 0.9996 s]): the most
//     a proposed crash, ride, gong or concert bass drum lasts; DRUM_CAP_SHORT
//     27 frames [A]: every other proposed drum, the current kits' longest as
//     ruled (2 December 2026; today's Orchestra gong is 32 frames and its
//     cymbal clash 28 [M]); DRUM_FADE 4 frames [A]: a cut drum fades to
//     silence over its last 4 frames, its levels times 4/5, 3/5, 2/5 and
//     1/5 [A], and the uncapped drum is kept beside it as "long".
//   DRUM_BUDGET 400 drums played [A]: a drum is a few frames; about 15 ms
//     a drum [M: 2 December 2026, this machine], so a drum takes seconds.
//   CLEARLY 3 points [A]: as fit-instrument.js; a drum is proposed only
//     where it is this much closer than the kit's own.
//   STEP_FRAMES 6 [A]: a sixteenth at speed 6, 16 steps a bar, 96
//     frames, 1.92 s at 50.02 frames a second [C: 96 / 50.02].
//   ACCENTS X 15, x 13, o 10 [A]: the beats' marks as loudness.
//   OVER 4 [A]: the synthesis runs at four times the output rate and is
//     filtered down, so the saws and the sync do not fold back.
//   A synthesis envelope's decay and a drum's decays are the time to fall
//     60 dB (T60) [A: the usual measure of a ring].
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const W = require('./wave-checks.js');

const DRUM_WEIGHT = Object.freeze({ loudness: 0.45, colour: 0.45, pitch: 0.1 });
const DRUM_CAP = 2.5;
const DRUM_BUDGET = 400;
const DRUM_CAP_LONG = 50;
const DRUM_CAP_SHORT = 27;
const DRUM_FADE = 4;
// The drums that ring longest: every crash and ride, and the Orchestra's
// gong and concert bass drum (the Orchestra's ride slot is its triangle).
const LONG_DRUMS = Object.freeze({ any: ['crash', 'ride'], orchestra: ['metal', 'kick'] });
const CLEARLY = 3;
const STEP_FRAMES = 6;
const ACCENTS = { X: 15, x: 13, o: 10 };
const OVER = 4;
const RATE = 44100;
const SITE_LICENCE = {
  iowa: 'University of Iowa MIS: may be downloaded and used for any projects, without restrictions (https://theremin.music.uiowa.edu/MIS.html)',
  vcsl: 'CC0 1.0 (VCSL LICENSE, https://github.com/sgossner/VCSL)',
  vsco: 'CC0 1.0 (VSCO 2 CE LICENSE, https://github.com/sgossner/VSCO-2-CE)'
};
const REPO = { vcsl: 'sgossner/VCSL', vsco: 'sgossner/VSCO-2-CE' };

// ---- plain synthesis ------------------------------------------------------
// A fixed-seed noise: a reference is the same every time it is made.
function noiseSource(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2147483648 - 1; };
}
// A biquad low-pass (the usual cookbook form, Q 0.707), run twice: 24 dB an octave.
function lowPassed(x, rate, hz) {
  const out = Float32Array.from(x);
  const w = (2 * Math.PI * Math.min(hz, rate * 0.45)) / rate;
  const alpha = Math.sin(w) / (2 * Math.SQRT1_2);
  const c = Math.cos(w);
  const a0 = 1 + alpha;
  const b0 = (1 - c) / 2 / a0;
  const b1 = (1 - c) / a0;
  const a1 = (-2 * c) / a0;
  const a2 = (1 - alpha) / a0;
  for (let pass = 0; pass < 2; pass++) {
    let x1 = 0; let x2 = 0; let y1 = 0; let y2 = 0;
    for (let i = 0; i < out.length; i++) {
      const v = out[i];
      const y = b0 * v + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = v; y2 = y1; y1 = y;
      out[i] = y;
    }
  }
  return out;
}
function highPassed(x, rate, hz) {
  const low = lowPassed(x, rate, hz);
  return x.map((v, i) => v - low[i]);
}
function wave(kind, ph, width) {
  switch (kind) {
    case 'square': return ph < 0.5 ? 1 : -1;
    case 'pulse': return ph < (width || 0.25) ? 1 : -1;
    case 'triangle': return ph < 0.5 ? 4 * ph - 1 : 3 - 4 * ph;
    case 'sine': return Math.sin(2 * Math.PI * ph);
    default: return 2 * ph - 1;
  }
}
// The amplitude envelope: a straight rise over a, a fall towards s (the
// part above s falls 60 dB over d), held, then a straight fall to silence
// over r once the note is let go at `held` seconds.
function envAt(env, t, held) {
  const e = env || { a: 0.005, d: 0, s: 1, r: 0.05 };
  const before = (u) => {
    if (u < e.a) return e.a > 0 ? u / e.a : 1;
    const s = e.s === undefined ? 1 : e.s;
    return e.d > 0 ? s + (1 - s) * Math.pow(10, (-3 * (u - e.a)) / e.d) : s;
  };
  if (t < held) return before(t);
  const r = e.r || 0.01;
  return Math.max(0, before(held) * (1 - (t - held) / r));
}
// A plucked string (Karplus and Strong): a burst of fixed noise round a
// delay line one period long, each pass averaged with its neighbour (the
// string's loss), `bright` the burst's brightness (0 to 1), `ring` how
// long it rings (seconds to fall 60 dB).
function pluck(r, hz, n, rate) {
  const out = new Float32Array(n);
  const L = rate / hz - 0.5;
  const size = Math.ceil(L) + 2;
  const line = new Float32Array(size);
  const rnd = noiseSource(Math.round(hz * 100));
  let prev = 0;
  const b = r.bright === undefined ? 0.5 : r.bright;
  for (let i = 0; i < size; i++) { const v = rnd(); prev = b * v + (1 - b) * prev; line[i] = prev; }
  const loss = Math.pow(10, -3 / ((r.ring || 2) * hz));
  const hist = new Float32Array(n + size);
  for (let i = 0; i < size; i++) hist[i] = line[i];
  for (let i = size; i < n + size; i++) {
    const at = i - L;
    const k = Math.floor(at);
    const f = at - k;
    const d = (1 - f) * hist[k] + f * hist[k + 1];
    const d1 = (1 - f) * hist[k - 1] + f * hist[k];
    hist[i] = loss * 0.5 * (d + d1);
  }
  for (let i = 0; i < n; i++) out[i] = hist[i + size];
  return out;
}
// One note of a synthesis recipe at `midi`, `seconds` long, let go at
// `held` seconds. -> Float32Array at `rate`
// A recipe: { osc: saw | square | pulse | triangle | sine | pluck, width,
//   detune (cents, a second oscillator), sync (the slave's ratio to the
//   note, hard-synced), sub (a square an octave down), chord (semitones
//   sounding together), arp { notes, hz }, vibrato { cents, hz, delay },
//   slide { cents, time } (in from that far), sweep { cents, time } (out
//   and back), drift { cents, hz }, reset (the cycle restarts this often a
//   second), partials [{ ratio, amp, decay }] (sines), noise (white
//   noise's share), noiseDecay (s: a breath at the start only), cutoff (a
//   low-pass at that many times the note), q, fenv { amount, decay } (the
//   cutoff starts amount times higher), lfo { hz, depth } (on the cutoff),
//   env { a, d, s, r }, gate { hz, duty }, trem { hz, depth }, echo
//   { time, feedback }, bright, ring (pluck) }
function synthNote(r, midi, seconds, held, rate) {
  const outRate = rate || RATE;
  const n = Math.round(seconds * outRate);
  const hz0 = 440 * Math.pow(2, (midi - 69) / 12);
  if (r.osc === 'pluck') {
    const p = pluck(r, hz0, n, outRate);
    const lp = r.cutoff ? lowPassed(p, outRate, r.cutoff * hz0) : p;
    for (let i = 0; i < n; i++) lp[i] *= envAt(r.env || { a: 0.002, d: 0, s: 1, r: 0.08 }, i / outRate, held);
    return finish(r, lp, outRate);
  }
  const fs2 = outRate * OVER;
  const m = n * OVER;
  const y = new Float32Array(m);
  const rnd = noiseSource(midi * 7919 + 17);
  const voices = (r.chord || [0]).map((st) => ({ st: st, ph: 0, ph2: 0.37, sph: 0, subPh: 0 }));
  let lowS = 0; let bandS = 0;
  let resetPh = 0;
  for (let i = 0; i < m; i++) {
    const t = i / fs2;
    let cents = 0;
    if (r.slide) cents += r.slide.cents * Math.max(0, 1 - t / r.slide.time);
    if (r.sweep) { const u = Math.min(t, held) / r.sweep.time; cents += r.sweep.cents * (u < 1 ? u : Math.max(0, 2 - u)); }
    if (r.vibrato && t >= (r.vibrato.delay || 0)) cents += r.vibrato.cents * Math.sin(2 * Math.PI * r.vibrato.hz * (t - (r.vibrato.delay || 0)));
    if (r.drift) cents += r.drift.cents * Math.sin(2 * Math.PI * r.drift.hz * t);
    let semis = 0;
    if (r.arp) semis = r.arp.notes[Math.floor(t * r.arp.hz) % r.arp.notes.length];
    let v = 0;
    let reset = false;
    if (r.reset) { resetPh += r.reset / fs2; if (resetPh >= 1) { resetPh -= 1; reset = true; } }
    voices.forEach((vo) => {
      const hz = hz0 * Math.pow(2, (vo.st + semis) / 12 + cents / 1200);
      if (r.partials) {
        r.partials.forEach((p, k) => {
          vo['p' + k] = (vo['p' + k] || 0) + (hz * p.ratio) / fs2;
          v += p.amp * Math.sin(2 * Math.PI * vo['p' + k]) * Math.pow(10, (-3 * t) / (p.decay || 1e9));
        });
        return;
      }
      vo.ph += hz / fs2;
      let wrapped = false;
      if (vo.ph >= 1) { vo.ph -= Math.floor(vo.ph); wrapped = true; }
      if (reset) { vo.ph = 0; vo.sph = 0; }
      if (r.sync) {
        vo.sph += (hz * r.sync) / fs2;
        if (wrapped) vo.sph = vo.ph * r.sync;
        vo.sph -= Math.floor(vo.sph);
        v += wave(r.osc, vo.sph, r.width);
      } else v += wave(r.osc, vo.ph, r.width);
      if (r.detune) {
        vo.ph2 += (hz * Math.pow(2, r.detune / 1200)) / fs2;
        vo.ph2 -= Math.floor(vo.ph2);
        v += wave(r.osc, vo.ph2, r.width);
      }
      if (r.sub) { vo.subPh += hz / 2 / fs2; vo.subPh -= Math.floor(vo.subPh); v += r.sub * wave('square', vo.subPh); }
    });
    v /= voices.length * (r.detune ? 2 : 1);
    if (r.noise) v += r.noise * rnd() * (r.noiseDecay ? Math.pow(10, (-3 * t) / r.noiseDecay) : 1);
    if (r.cutoff) {
      let fc = r.cutoff * hz0;
      if (r.fenv) fc *= 1 + r.fenv.amount * Math.pow(10, (-3 * t) / r.fenv.decay);
      if (r.lfo) fc *= 1 + r.lfo.depth * Math.sin(2 * Math.PI * r.lfo.hz * t);
      const f = 2 * Math.sin((Math.PI * Math.min(fc, fs2 / 7)) / fs2);
      const q = 1 / (r.q || 0.9);
      lowS += f * bandS;
      const high = v - lowS - q * bandS;
      bandS += f * high;
      v = lowS;
    }
    let amp = envAt(r.env, t, held);
    if (r.gate) amp *= ((t * r.gate.hz) % 1) < (r.gate.duty || 0.5) ? 1 : 0;
    if (r.trem) amp *= 1 - r.trem.depth * 0.5 * (1 - Math.cos(2 * Math.PI * r.trem.hz * t));
    y[i] = v * amp;
  }
  const lp = lowPassed(y, fs2, outRate * 0.45);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = lp[i * OVER];
  return finish(r, out, outRate);
}
function finish(r, x, rate) {
  if (!r.echo) return x;
  const d = Math.round(r.echo.time * rate);
  for (let i = d; i < x.length; i++) x[i] += r.echo.feedback * x[i - d];
  return x;
}
// A drum by plain synthesis, `seconds` long. -> Float32Array
//   tone { from, to, time (s to glide), decay (T60), wave, level, rise (s: glides up when to > from) }
//   noise { level, decay (T60), hp, lp (Hz), sweep { from, to } (the low-pass moving over the sound), rise (s: grows, then cut) }
//   partials [{ hz, amp, decay }]   clangs and pings
//   gate (s): cut off there, 5 ms fade (a gated snare)
function synthDrum(r, seconds, rate) {
  const outRate = rate || RATE;
  const n = Math.round(seconds * outRate);
  const out = new Float32Array(n);
  if (r.tone) {
    const tn = r.tone;
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / outRate;
      const u = Math.min(1, t / (tn.time || 1e-9));
      const hz = tn.from * Math.pow(tn.to / tn.from, u);
      ph += hz / outRate;
      ph -= Math.floor(ph);
      out[i] += (tn.level || 1) * wave(tn.wave || 'sine', ph) * Math.pow(10, (-3 * t) / (tn.decay || 0.3));
    }
  }
  if (r.noise) {
    const nz = r.noise;
    const rnd = noiseSource(4242);
    let x = new Float32Array(n);
    for (let i = 0; i < n; i++) x[i] = rnd();
    if (nz.sweep) {
      // The low-pass moved over the sound in eight stretches.
      const parts = 8;
      const swept = new Float32Array(n);
      for (let p = 0; p < parts; p++) {
        const hz = nz.sweep.from * Math.pow(nz.sweep.to / nz.sweep.from, p / (parts - 1));
        const lp = lowPassed(x, outRate, hz);
        const a = Math.floor((p * n) / parts);
        const b = Math.floor(((p + 1) * n) / parts);
        for (let i = a; i < b; i++) swept[i] = lp[i];
      }
      x = swept;
    }
    if (nz.lp) x = lowPassed(x, outRate, nz.lp);
    if (nz.hp) x = highPassed(x, outRate, nz.hp);
    for (let i = 0; i < n; i++) {
      const t = i / outRate;
      const amp = nz.rise ? (t < nz.rise ? t / nz.rise : 0) : Math.pow(10, (-3 * t) / (nz.decay || 0.1));
      out[i] += (nz.level || 1) * x[i] * amp;
    }
  }
  (r.partials || []).forEach((p) => {
    for (let i = 0; i < n; i++) { const t = i / outRate; out[i] += p.amp * Math.sin(2 * Math.PI * p.hz * t) * Math.pow(10, (-3 * t) / p.decay); }
  });
  if (r.gate) {
    const g = Math.round(r.gate * outRate);
    const f = Math.round(0.005 * outRate);
    for (let i = g; i < n; i++) out[i] *= Math.max(0, 1 - (i - g) / f);
  }
  return out;
}

// ---- the synthesis references for sounds with no recording ---------------
// Each recipe says what the sound's name and the design describe; the
// fit then finds the chip recipe closest to it. D0k's ear decides.
const S = (o, say) => Object.assign({ say: say }, o);
const PAD_ENV = { a: 0.4, d: 1, s: 0.8, r: 0.5 };
const LEAD_ENV = { a: 0.01, d: 0.4, s: 0.85, r: 0.08 };
const BASS_ENV = { a: 0.005, d: 0.3, s: 0.8, r: 0.06 };
const SYNTH_RECIPES = {
  // Chip classics: buzz basses
  sawBuzzBass: S({ osc: 'saw', cutoff: 10, env: BASS_ENV }, 'a saw, low-pass at 10 times the note, quick attack, held'),
  roundBuzzBass: S({ osc: 'triangle', cutoff: 8, env: BASS_ENV }, 'a triangle, low-pass at 8 times the note, held'),
  brightBuzzBass: S({ osc: 'saw', env: BASS_ENV }, 'a saw with no filter, held'),
  softBuzzBass: S({ osc: 'triangle', cutoff: 3, env: { a: 0.02, d: 0.3, s: 0.8, r: 0.1 } }, 'a triangle, low-pass at 3 times the note, soft attack'),
  buzzPluckBass: S({ osc: 'saw', cutoff: 2, fenv: { amount: 6, decay: 0.3 }, env: { a: 0.003, d: 0.6, s: 0.3, r: 0.06 } }, 'a saw through a low-pass that opens to 14 times the note and closes over 0.3 s, plucked level'),
  octaveBuzzBass: S({ osc: 'saw', cutoff: 10, arp: { notes: [0, 12], hz: 25 }, env: BASS_ENV }, 'a saw alternating the note and its octave 25 times a second'),
  syncBass: S({ osc: 'saw', sync: 2, cutoff: 12, env: BASS_ENV }, 'a saw hard-synced at twice the note, low-pass at 12 times'),
  // Chip classics: buzz leads
  sawLead: S({ osc: 'saw', detune: 6, cutoff: 14, vibrato: { cents: 15, hz: 6, delay: 0.2 }, env: LEAD_ENV }, 'two saws 6 cents apart, low-pass at 14 times, vibrato 15 cents at 6 Hz after 0.2 s'),
  hollowLead: S({ osc: 'triangle', sub: 0, cutoff: 10, vibrato: { cents: 12, hz: 5, delay: 0.24 }, env: LEAD_ENV }, 'a triangle, vibrato 12 cents at 5 Hz after 0.24 s'),
  syncLead: S({ osc: 'saw', sync: 2, slide: { cents: -100, time: 0.04 }, env: LEAD_ENV }, 'a saw hard-synced at twice the note, in from a semitone below over 40 ms'),
  screamer: S({ osc: 'saw', sync: 3, cutoff: 6, q: 4, vibrato: { cents: 30, hz: 7, delay: 0.12 }, env: LEAD_ENV }, 'a saw hard-synced at three times the note, a resonant low-pass at 6 times, wide vibrato 30 cents at 7 Hz'),
  // Chip classics: square leads
  squareLead: S({ osc: 'square', env: LEAD_ENV }, 'a square, quick attack, held'),
  vibratoLead: S({ osc: 'square', vibrato: { cents: 20, hz: 6, delay: 0.24 }, env: LEAD_ENV }, 'a square, vibrato 20 cents at 6 Hz after 0.24 s'),
  slideLead: S({ osc: 'square', slide: { cents: -200, time: 0.06 }, env: LEAD_ENV }, 'a square in from two semitones below over 60 ms'),
  softLead: S({ osc: 'triangle', cutoff: 4, vibrato: { cents: 10, hz: 5, delay: 0.28 }, env: { a: 0.08, d: 0.4, s: 0.9, r: 0.1 } }, 'a triangle, low-pass at 4 times, 80 ms attack, light vibrato'),
  thinLead: S({ osc: 'pulse', width: 0.125, env: LEAD_ENV }, 'a pulse of 12.5 per cent width, held'),
  bell: S({ partials: [{ ratio: 1, amp: 1, decay: 2 }, { ratio: 4, amp: 0.5, decay: 0.6 }, { ratio: 2.76, amp: 0.25, decay: 0.8 }], env: { a: 0.001, d: 0, s: 1, r: 0.3 } }, 'sines at 1, 2.76 and 4 times the note, each dying away (60 dB over 2, 0.8 and 0.6 s)'),
  staccatoPluck: S({ osc: 'square', cutoff: 4, fenv: { amount: 3, decay: 0.1 }, env: { a: 0.002, d: 0.25, s: 0, r: 0.05 } }, 'a square through a closing low-pass, gone in 0.25 s'),
  ghostWail: S({ osc: 'sine', slide: { cents: -200, time: 0.2 }, vibrato: { cents: 40, hz: 4, delay: 0.2 }, env: { a: 0.15, d: 0.5, s: 0.9, r: 0.3 } }, 'a sine (a theremin) in from two semitones below over 0.2 s, wide slow vibrato 40 cents at 4 Hz'),
  // Chip classics: chord pads
  majorArpeggio: S({ osc: 'square', arp: { notes: [0, 4, 7], hz: 50 }, env: LEAD_ENV }, 'a square stepping the major chord at 50 notes a second'),
  minorArpeggio: S({ osc: 'square', arp: { notes: [0, 3, 7], hz: 50 }, env: LEAD_ENV }, 'a square stepping the minor chord at 50 notes a second'),
  seventhArpeggio: S({ osc: 'square', arp: { notes: [0, 4, 7, 10], hz: 50 }, env: LEAD_ENV }, 'a square stepping the seventh chord at 50 notes a second'),
  powerArpeggio: S({ osc: 'square', arp: { notes: [0, 7, 12], hz: 50 }, env: LEAD_ENV }, 'a square stepping note, fifth and octave at 50 notes a second'),
  slowArpeggioPad: S({ osc: 'saw', chord: [0, 4, 7, 12], cutoff: 4, vibrato: { cents: 8, hz: 4 }, env: PAD_ENV }, 'four saws together (note, third, fifth, octave), low-pass at 4 times, slow attack 0.4 s'),
  chordStab: S({ osc: 'saw', chord: [0, 4, 7], cutoff: 3, fenv: { amount: 4, decay: 0.15 }, env: { a: 0.002, d: 0.35, s: 0, r: 0.05 } }, 'three saws together (a major chord) through a closing low-pass, gone in 0.35 s'),
  // Chip classics: gated
  gatedPad: S({ osc: 'saw', chord: [0, 7], cutoff: 5, gate: { hz: 50.02 / 6, duty: 0.5 }, env: PAD_ENV }, 'two saws (note and fifth), low-pass at 5 times, chopped on and off 8.3 times a second'),
  tremoloOrgan: S({ osc: 'square', chord: [0, 12], trem: { hz: 6, depth: 0.4 }, env: { a: 0.01, d: 0, s: 1, r: 0.05 } }, 'squares at the note and its octave, tremolo 6 Hz, 40 per cent deep'),
  stutterLead: S({ osc: 'square', gate: { hz: 50.02 / 3, duty: 1 / 3 }, env: LEAD_ENV }, 'a square chopped on one frame in three'),
  echoPluck: S({ osc: 'square', cutoff: 5, env: { a: 0.002, d: 0.12, s: 0, r: 0.05 }, echo: { time: 0.12, feedback: 0.45 } }, 'a square pluck gone in 0.12 s, with an echo every 0.12 s at 45 per cent'),
  // Chip classics: moving
  buzzRestart: S({ osc: 'saw', reset: 50.02, cutoff: 12, env: BASS_ENV }, 'a saw whose cycle restarts every frame (50 times a second)'),
  buzzSweep: S({ osc: 'saw', sweep: { cents: -51, time: 1 }, cutoff: 12, env: BASS_ENV }, 'a saw that falls 3 per cent (51 cents) over the first second and back'),
  buzzChorus: S({ osc: 'saw', detune: 4, cutoff: 12, env: BASS_ENV }, 'two saws 4 cents apart (slow beating)'),
  reverseSwell: S({ osc: 'saw', cutoff: 8, env: { a: 2, d: 0, s: 1, r: 0.05 } }, 'a saw rising from silence over 2 s'),
  // Band: bass guitars (no recording in VCSL, VSCO 2 CE or Iowa MIS)
  bassFingered: S({ osc: 'pluck', bright: 0.25, ring: 3, cutoff: 8, env: { a: 0.004, d: 0, s: 1, r: 0.08 } }, 'a plucked string (Karplus-Strong), dark burst (0.25), rings 3 s, low-pass at 8 times: a fingered bass'),
  bassPicked: S({ osc: 'pluck', bright: 0.6, ring: 2.5, cutoff: 14, env: { a: 0.002, d: 0, s: 1, r: 0.08 } }, 'a plucked string (Karplus-Strong), bright burst (0.6), rings 2.5 s: a picked bass'),
  slapBass: S({ osc: 'pluck', bright: 0.95, ring: 1.2, env: { a: 0.001, d: 0, s: 1, r: 0.06 } }, 'a plucked string (Karplus-Strong), very bright burst (0.95), rings 1.2 s: a slapped bass'),
  // Synthwave and darkwave
  neonPad: S({ osc: 'saw', chord: [0, 7, 12], detune: 8, cutoff: 4, vibrato: { cents: 8, hz: 4 }, env: PAD_ENV }, 'saws on note, fifth and octave, each doubled 8 cents up, low-pass at 4 times, 0.4 s attack'),
  chorusPad: S({ osc: 'saw', chord: [0, 4, 7], detune: 12, cutoff: 4, vibrato: { cents: 12, hz: 5 }, env: PAD_ENV }, 'saws on a major chord, each doubled 12 cents up, low-pass at 4 times, 0.4 s attack'),
  pulseBass: S({ osc: 'pulse', width: 0.25, cutoff: 6, env: BASS_ENV }, 'a pulse of 25 per cent, low-pass at 6 times, held'),
  octaveBass: S({ osc: 'saw', cutoff: 6, arp: { notes: [0, 12], hz: 50.02 / 12 }, env: BASS_ENV }, 'a saw, note then octave every 12 frames (eighths at 125 bpm), low-pass at 6 times'),
  outrunLead: S({ osc: 'saw', detune: 10, cutoff: 10, slide: { cents: -100, time: 0.08 }, vibrato: { cents: 20, hz: 6, delay: 0.4 }, env: LEAD_ENV }, 'two saws 10 cents apart, low-pass at 10 times, glide in, vibrato 20 cents at 6 Hz after 0.4 s'),
  arpPluck: S({ osc: 'saw', cutoff: 2, fenv: { amount: 8, decay: 0.15 }, env: { a: 0.002, d: 0.3, s: 0, r: 0.05 } }, 'a saw through a low-pass that snaps shut over 0.15 s, gone in 0.3 s'),
  sunsetBell: S({ partials: [{ ratio: 1, amp: 1, decay: 1.5 }, { ratio: 2, amp: 0.6, decay: 0.5 }, { ratio: 3.5, amp: 0.2, decay: 0.3 }], env: { a: 0.002, d: 0, s: 1, r: 0.4 } }, 'sines at 1, 2 and 3.5 times the note, dying away (60 dB over 1.5, 0.5 and 0.3 s): an FM-style bell'),
  coldPad: S({ osc: 'saw', chord: [0, 3, 7], cutoff: 3, vibrato: { cents: 6, hz: 3 }, env: { a: 0.6, d: 1, s: 0.8, r: 0.6 } }, 'saws on a minor chord, low-pass at 3 times, 0.6 s attack'),
  postPunkBass: S({ osc: 'saw', detune: 15, cutoff: 7, env: BASS_ENV }, 'two saws 15 cents apart (a chorused bass), low-pass at 7 times'),
  cathedralOrgan: S({ osc: 'sine', chord: [0, 12, 19], sub: 0, env: { a: 0.05, d: 0, s: 1, r: 0.2 } }, 'sines at the note, the octave and the twelfth (organ drawbars), 50 ms attack'),
  darkLead: S({ osc: 'triangle', sub: 0.4, slide: { cents: -100, time: 0.08 }, vibrato: { cents: 15, hz: 4.5, delay: 0.32 }, env: LEAD_ENV }, 'a triangle with a square an octave below at 40 per cent, in from a semitone below, vibrato 15 cents at 4.5 Hz'),
  drone: S({ osc: 'triangle', drift: { cents: 8, hz: 0.25 }, cutoff: 6, env: { a: 0.2, d: 0, s: 1, r: 0.3 } }, 'a triangle drifting 8 cents either way 4 seconds a round'),
  metallicHit: S({ partials: [{ ratio: 1, amp: 1, decay: 0.3 }, { ratio: 1.47, amp: 0.6, decay: 0.2 }, { ratio: 2.09, amp: 0.4, decay: 0.15 }], noise: 0.3, noiseDecay: 0.1, env: { a: 0.001, d: 0, s: 1, r: 0.05 } }, 'inharmonic sines at 1, 1.47 and 2.09 times with a hiss burst: a clang'),
  tranceLead: S({ osc: 'saw', detune: 20, cutoff: 12, vibrato: { cents: 15, hz: 5, delay: 0.48 }, env: LEAD_ENV }, 'two saws 20 cents apart (a supersaw pair), low-pass at 12 times, vibrato after 0.48 s'),
  // Sci-fi
  spaceDrone: S({ osc: 'triangle', drift: { cents: 16, hz: 0.2 }, cutoff: 4, lfo: { hz: 0.15, depth: 0.5 }, env: { a: 0.5, d: 0, s: 1, r: 0.5 } }, 'a triangle drifting 16 cents, its low-pass moving slowly, 0.5 s attack'),
  starPad: S({ osc: 'sine', chord: [0, 7, 14], vibrato: { cents: 6, hz: 2 }, env: { a: 0.8, d: 1, s: 0.85, r: 0.8 } }, 'sines on note, fifth and ninth, 0.8 s attack'),
  sweep: S({ osc: 'saw', cutoff: 6, slide: { cents: -1200, time: 0.5 }, env: { a: 0.05, d: 0, s: 1, r: 0.15 } }, 'a saw sliding up an octave into the note over 0.5 s'),
  alarm: S({ osc: 'square', arp: { notes: [0, 6], hz: 50.02 / 8 }, env: { a: 0.005, d: 0, s: 1, r: 0.05 } }, 'a square alternating the note and the tritone every 8 frames'),
  beacon: S({ osc: 'sine', slide: { cents: -100, time: 0.06 }, vibrato: { cents: 25, hz: 6, delay: 0.24 }, env: { a: 0.005, d: 0.3, s: 0.7, r: 0.1 } }, 'a sine in from a semitone below, vibrato 25 cents at 6 Hz'),
  transmission: S({ osc: 'square', noise: 0.6, gate: { hz: 50.02 / 2, duty: 0.5 }, env: { a: 0.005, d: 0, s: 1, r: 0.05 } }, 'a square with hiss, chopped on and off every frame (a radio blip)')
};
const recipeWords = (r) => r.say;

// ---- drum references -------------------------------------------------------
const MEMB = 'Membranophones/Struck Membranophones/';
const IDIO = 'Idiophones/Struck Idiophones/';
const vcsl = (p) => ({ site: 'vcsl', path: p });
const D = (o, say) => ({ synth: o, say: say });
const ROCK = {
  kick: vcsl(MEMB + 'Bass Drum 3 - Legacy/bdrum_muted_ff_rr1.wav'),
  snare: vcsl(MEMB + 'Snare Drum, Modern 1/Snare2_HitSN_v7_rr1_Mid.wav'),
  hat: vcsl(IDIO + 'Hi-Hat Cymbal/HiHat_HitC_v3_rr1_Mid.wav'),
  clap: vcsl(IDIO + 'Claps/Clap_rr1.wav'),
  crash: vcsl(IDIO + 'Suspended Cymbal 1/susCymb1_hit_stick_f1.wav'),
  openHat: vcsl(IDIO + 'Hi-Hat Cymbal/HiHat_HitO_rr1_Mid.wav'),
  ride: vcsl(IDIO + 'Suspended Cymbal 1/susCymb1_hit_bell_mf1.wav'),
  highTom: vcsl(MEMB + 'Tom 1/Stick/TomH_HitS_v3_rr1_Mid.wav'),
  lowTom: vcsl(MEMB + 'Tom 2/Stick/TomL_HitS_v3_rr1_Mid.wav'),
  rim: vcsl(MEMB + 'Snare Drum, Modern 1/Snare2_stick_v1_rr1_Mid.wav')
};
const ELECTRO_KICK = D({ tone: { from: 180, to: 45, time: 0.1, decay: 0.5 }, noise: { level: 0.25, decay: 0.015, lp: 4000 } }, 'a sine falling from 180 to 45 Hz over 0.1 s, dying over 0.5 s, a 15 ms click of hiss');
const DRUM_REFS = {
  rock: ROCK,
  chip: {
    kick: D({ tone: { from: 220, to: 45, time: 0.08, decay: 0.25, wave: 'square' }, noise: { level: 0.3, decay: 0.02 } }, 'a square falling from 220 to 45 Hz over 80 ms, dying over 0.25 s, a hiss tick'),
    snare: D({ tone: { from: 250, to: 180, time: 0.03, decay: 0.08, wave: 'square', level: 0.6 }, noise: { level: 1, decay: 0.2, lp: 9000 } }, 'a square blip at 250 Hz and hiss dying over 0.2 s'),
    hat: D({ noise: { level: 1, decay: 0.05, hp: 7000 } }, 'high hiss (above 7 kHz) dying over 50 ms'),
    clap: D({ noise: { level: 1, decay: 0.25, hp: 1000, lp: 6000 }, gate: 0.18 }, 'band hiss 1 to 6 kHz cut at 0.18 s'),
    crash: D({ noise: { level: 1, decay: 1.2, hp: 3000 } }, 'hiss above 3 kHz dying over 1.2 s'),
    openHat: D({ noise: { level: 1, decay: 0.3, hp: 6000 } }, 'high hiss (above 6 kHz) dying over 0.3 s'),
    noiseSnare: D({ noise: { level: 1, decay: 0.2, sweep: { from: 9000, to: 2500 } } }, 'hiss whose low-pass falls from 9 to 2.5 kHz, dying over 0.2 s'),
    highTom: D({ tone: { from: 300, to: 180, time: 0.14, decay: 0.3, wave: 'square' }, noise: { level: 0.2, decay: 0.02 } }, 'a square falling from 300 to 180 Hz over 0.14 s'),
    lowTom: D({ tone: { from: 160, to: 90, time: 0.14, decay: 0.35, wave: 'square' }, noise: { level: 0.2, decay: 0.02 } }, 'a square falling from 160 to 90 Hz over 0.14 s'),
    zapTom: D({ tone: { from: 150, to: 600, time: 0.1, decay: 0.25, wave: 'square' } }, 'a square rising from 150 to 600 Hz over 0.1 s')
  },
  synthwave: {
    kick: ELECTRO_KICK,
    snare: D({ tone: { from: 220, to: 180, time: 0.03, decay: 0.1, level: 0.5 }, noise: { level: 1, decay: 2, lp: 8000 }, gate: 0.22 }, 'a sine tick at 220 Hz and hiss held, cut at 0.22 s (a gated snare)'),
    clap: D({ noise: { level: 1, decay: 2, hp: 800, lp: 6000 }, gate: 0.2 }, 'band hiss 0.8 to 6 kHz held, cut at 0.2 s (a gated clap)'),
    hat: D({ noise: { level: 1, decay: 0.03, hp: 8000 } }, 'high hiss (above 8 kHz) gone in 30 ms'),
    openHat: D({ noise: { level: 1, decay: 0.2, hp: 7000 } }, 'high hiss dying over 0.2 s'),
    highTom: D({ tone: { from: 200, to: 100, time: 0.2, decay: 0.5 } }, 'a sine falling an octave from 200 Hz over 0.2 s (a synth tom)'),
    riser: D({ noise: { level: 1, rise: 0.32, sweep: { from: 500, to: 12000 } } }, 'hiss growing over 0.32 s, its low-pass opening from 0.5 to 12 kHz, then cut')
  },
  darkwave: {
    kick: D({ tone: { from: 140, to: 40, time: 0.12, decay: 0.6 }, noise: { level: 0.3, decay: 0.02, lp: 3000 } }, 'a sine falling from 140 to 40 Hz over 0.12 s, dying over 0.6 s'),
    snare: D({ tone: { from: 180, to: 180, decay: 0.05, level: 0.5 }, noise: { level: 1, decay: 1.5, lp: 6000 }, gate: 0.16 }, 'a sine tick at 180 Hz and dark hiss, cut at 0.16 s (a cold gated snare)'),
    ride: ROCK.ride,
    metal: vcsl(IDIO + 'Anvil/Anvil_Hit1_v3_rr1_Mid.wav')
  },
  orchestra: {
    kick: vcsl(MEMB + 'Bass Drum 2/bassdrum_hit_f.wav'),
    snare: vcsl(MEMB + 'Snare Drum, Rope Tension/Hi/RopeSnare_hi_sn_Main_vl3_rr1.wav'),
    hat: vcsl(IDIO + 'Tambourine 1/Tamb1_Hit_v2_rr1_Mid.wav'),
    ride: vcsl(IDIO + 'Triangles/Triangle1_Hit_v2_rr1_Mid.wav'),
    crash: vcsl(IDIO + 'Clash Cymbals 1/cymbal_crash1_ff2.wav'),
    lowTom: vcsl(MEMB + 'Timpani 1/Hit/Timpani1_Hit_v3_rr3_Sum.wav'),
    rim: vcsl(IDIO + 'Woodblock/wood_click_f_rr1.wav'),
    metal: vcsl(IDIO + 'Gong 1/gong_f.wav')
  },
  hand: {
    kick: vcsl(MEMB + 'Frame Drum/HDrumL_Hit_v3_rr1_Sum.wav'),
    snare: { none: 'no recording of spoons in VCSL, VSCO 2 CE or Iowa MIS' },
    hat: vcsl(IDIO + 'Shaker, Small/Mid_ShakerHighFaster_Down_rr1.wav'),
    ride: vcsl(IDIO + 'Tambourine 1/Tamb1_Hit_v2_rr1_Mid.wav'),
    clap: vcsl(IDIO + 'Claves/Claves1_Hit_v3_rr1_Mid.wav'),
    highTom: vcsl(MEMB + 'Conga/Quinto_HitN_v2_rr1_Sum.wav'),
    lowTom: vcsl(MEMB + 'Conga/Tumba_HitN_v2_rr1_Sum.wav'),
    rim: vcsl(MEMB + 'Bongos/BongoH_Hit1_v2_rr1_Mid.wav'),
    metal: vcsl(IDIO + 'Cowbells/Cowbell1_Normal_v3_rr1_Mid.wav'),
    // A stand-in: a cajon's bass stroke is the nearest low thud recorded.
    noiseSnare: vcsl(IDIO + 'Cajon/Cajon_hit1_f_rr1.wav')
  },
  scifi: {
    kick: D({ tone: { from: 200, to: 50, time: 0.1, decay: 0.3, wave: 'square' }, noise: { level: 0.2, decay: 0.015 } }, 'a square falling from 200 to 50 Hz over 0.1 s'),
    snare: D({ tone: { from: 880, to: 110, time: 0.06, decay: 0.15, wave: 'square' }, noise: { level: 0.7, decay: 0.15, lp: 7000 } }, 'a square falling three octaves from 880 Hz over 60 ms (the pew) with hiss'),
    hat: D({ tone: { from: 4000, to: 4000, decay: 0.04, wave: 'square' } }, 'a 4 kHz square blip gone in 40 ms'),
    crash: D({ noise: { level: 1, rise: 0.3, sweep: { from: 12000, to: 800 } }, gate: 0.32 }, 'hiss growing over 0.3 s as its low-pass closes from 12 to 0.8 kHz (an airlock)')
  },
  lofi: {
    kick: vcsl(MEMB + 'Bass Drum 3 - Legacy/bdrum_muted_mf_rr1.wav'),
    snare: vcsl(MEMB + 'Snare Drum, Modern 1/Snare2_HitSN_v5_rr1_Mid.wav')
  }
};
// A drum's reference. -> { file, url, site } | { synth, say } | { none }
function drumRef(kitId, drumId) {
  const k = DRUM_REFS[kitId] || {};
  // The Lo-fi kit's other drums are the Rock kit's.
  const r = k[drumId] || (kitId === 'lofi' ? ROCK[drumId] : null);
  if (!r) return null;
  if (r.site) return Object.assign({ file: 'drums/' + r.path.split('/').pop(), url: 'https://raw.githubusercontent.com/' + REPO[r.site] + '/master/' + r.path.split('/').map(encodeURIComponent).join('/') }, r);
  return r;
}
function drumSources() {
  const seen = {};
  const out = [];
  Object.keys(DRUM_REFS).forEach((kit) => Object.keys(DRUM_REFS[kit]).forEach((id) => {
    const r = drumRef(kit, id);
    if (r && r.url && !seen[r.url]) { seen[r.url] = true; out.push(r); }
  }));
  return out;
}

// ---- the drum search --------------------------------------------------------
// A drum as search settings: { levels, tone: null | { start, n, from,
// to, over }, noise: null | { start, n, from, to } }: the tone glides from
// `from` to `to` over `over` frames from its start and sounds n - start
// frames; the hiss moves in a straight line from `from` to `to`.
const cents = (a, b) => 1200 * Math.log2(a / b);
function genomeOfDrum(d) {
  const levels = d.frames.map((f) => f.level);
  const toneAt = d.frames.map((f, i) => (f.hz === null || f.hz === undefined ? -1 : i)).filter((i) => i >= 0);
  const noiseAt = d.frames.map((f, i) => (f.noise === null || f.noise === undefined ? -1 : i)).filter((i) => i >= 0);
  let tone = null;
  if (toneAt.length) {
    const start = toneAt[0];
    const n = toneAt[toneAt.length - 1] + 1;
    const hz = d.frames.slice(start, n).map((f) => f.hz);
    const to = hz[hz.length - 1];
    let over = hz.length - 1;
    while (over > 0 && Math.abs(cents(hz[over - 1], to)) < 1) over--;
    tone = { start: start, n: n, from: hz[0], to: to, over: over };
  }
  let noise = null;
  if (noiseAt.length) {
    const start = noiseAt[0];
    const n = noiseAt[noiseAt.length - 1] + 1;
    noise = { start: start, n: n, from: d.frames[start].noise, to: d.frames[n - 1].noise };
  }
  return { levels: levels, tone: tone, noise: noise };
}
function drumOfGenome(g, base) {
  const frames = g.levels.map((level, i) => {
    let hz = null;
    let noise = null;
    const t = g.tone;
    if (t && i >= t.start && i < t.n) {
      const age = i - t.start;
      hz = t.over > 0 ? t.from * Math.pow(t.to / t.from, Math.min(age, t.over) / t.over) : t.to;
      hz = Math.round(hz * 100) / 100;
    }
    const z = g.noise;
    if (z && i >= z.start && i < z.n) {
      const span = Math.max(1, z.n - 1 - z.start);
      noise = Math.max(0, Math.min(31, z.from + Math.round(((z.to - z.from) * (i - z.start)) / span)));
    }
    return { level: level, hz: hz, noise: noise };
  });
  return { id: base.id, name: base.name, role: base.role, frames: frames };
}
const copyG = (g) => JSON.parse(JSON.stringify(g));
const clampHz = (hz) => Math.max(20, Math.min(15000, hz));
function fitLength(g) {
  const len = g.levels.length;
  if (g.tone) { g.tone.n = Math.min(g.tone.n, len); if (g.tone.start >= g.tone.n) g.tone = null; }
  if (g.noise) { g.noise.n = Math.min(g.noise.n, len); if (g.noise.start >= g.noise.n) g.noise = null; }
  if (g.levels[0] < 1) g.levels[0] = 1;
  return g;
}
// The search settings one step away: each level a step either way, all
// the levels a step, the sound a frame shorter or longer or stretched, the
// tone's start, end and glide, the hiss's pitches and length, either one
// taken away or added.
function drumMoves(g) {
  const out = [];
  const push = (f) => { const c = copyG(g); f(c); out.push(fitLength(c)); };
  g.levels.forEach((l, i) => [-1, 1].forEach((s) => {
    const v = l + s;
    if (v < (i === 0 ? 1 : 0) || v > 15) return;
    push((c) => { c.levels[i] = v; });
  }));
  [-1, 1].forEach((s) => push((c) => { c.levels = c.levels.map((l, i) => Math.max(i === 0 ? 1 : 0, Math.min(15, l + (l > 0 || s > 0 ? s : 0)))); }));
  if (g.levels.length > 1) push((c) => { c.levels.pop(); });
  push((c) => { const last = c.levels[c.levels.length - 1]; c.levels.push(Math.max(1, last - 1)); });
  [0.8, 1.25].forEach((k) => push((c) => {
    const n = Math.max(1, Math.round(c.levels.length * k));
    const old = c.levels;
    c.levels = Array.from({ length: n }, (_, i) => old[Math.min(old.length - 1, Math.round(i / k))]);
    if (c.tone) { c.tone.n = Math.max(c.tone.start + 1, Math.round(c.tone.n * k)); c.tone.over = Math.round(c.tone.over * k); }
    if (c.noise) c.noise.n = Math.max(c.noise.start + 1, Math.round(c.noise.n * k));
  }));
  const len = g.levels.length;
  if (g.tone) {
    push((c) => { c.tone = null; });
    [12, 5, 2, 1].forEach((st) => [-1, 1].forEach((s) => {
      const k = Math.pow(2, (s * st) / 12);
      push((c) => { c.tone.from = clampHz(c.tone.from * k); });
      push((c) => { c.tone.to = clampHz(c.tone.to * k); });
    }));
    [-1, 1].forEach((s) => {
      if (g.tone.over + s >= 0) push((c) => { c.tone.over += s; });
      if (g.tone.n + s > g.tone.start && g.tone.n + s <= len) push((c) => { c.tone.n += s; });
    });
  } else {
    push((c) => { c.tone = { start: 0, n: Math.min(len, 5), from: 180, to: 50, over: 4 }; });
    push((c) => { c.tone = { start: 0, n: Math.min(len, 3), from: 800, to: 800, over: 0 }; });
  }
  if (g.noise) {
    push((c) => { c.noise = null; });
    [1, 3].forEach((st) => [-1, 1].forEach((s) => {
      if (g.noise.from + s * st >= 0 && g.noise.from + s * st <= 31) push((c) => { c.noise.from += s * st; });
      if (g.noise.to + s * st >= 0 && g.noise.to + s * st <= 31) push((c) => { c.noise.to += s * st; });
    }));
    [-1, 1].forEach((s) => { if (g.noise.n + s > g.noise.start && g.noise.n + s <= len) push((c) => { c.noise.n += s; }); });
  } else {
    push((c) => { c.noise = { start: 0, n: len, from: 5, to: 5 }; });
    push((c) => { c.noise = { start: 0, n: 1, from: 10, to: 10 }; });
  }
  return out;
}
// How close a drum is to the reference (read by heard()), played for
// `total` frames. -> { fit, parts }
function scoreDrum(App, drum, want, total, machine) {
  const A = App.analysis;
  const ours = A.playDrum(drum, total, { machine: machine, sampleRate: RATE });
  const parts = A.closenessParts(A.heard(ours), want, DRUM_WEIGHT);
  return { fit: parts.closeness, parts: parts };
}
// Coordinate descent (as fit-instrument.js): from each start, the first
// move that scores higher is kept, until none does or the budget is
// spent; a share of the budget from every start, the rest from the best.
function searchDrum(App, base, want, total, starts, budget, machine) {
  const cache = new Map();
  let played = 0;
  const score = (g) => {
    const key = JSON.stringify(g);
    if (!cache.has(key)) { cache.set(key, scoreDrum(App, drumOfGenome(g, base), want, total, machine)); played++; }
    return cache.get(key);
  };
  const descend = (g0, limit) => {
    let g = g0;
    let s = score(g);
    const stop = played + limit;
    for (;;) {
      let moved = false;
      for (const m of drumMoves(g)) {
        if (played >= stop) return { genome: g, score: s };
        const t = score(m);
        if (t.fit > s.fit) { g = m; s = t; moved = true; break; }
      }
      if (!moved) return { genome: g, score: s, done: true };
    }
  };
  const share = Math.max(10, Math.floor((budget || DRUM_BUDGET) / (starts.length + 1)));
  let best = null;
  starts.forEach((st) => {
    const r = descend(fitLength(genomeOfDrum(st)), share);
    if (!best || r.score.fit > best.score.fit) best = r;
  });
  best = descend(best.genome, Math.max(0, (budget || DRUM_BUDGET) - played));
  return { genome: best.genome, drum: drumOfGenome(best.genome, base), score: best.score, played: played };
}

// The most frames a proposed drum of a kit may last.
function drumCap(kitId, drum) {
  return LONG_DRUMS.any.indexOf(drum.id) >= 0 || (LONG_DRUMS[kitId] || []).indexOf(drum.id) >= 0 ? DRUM_CAP_LONG : DRUM_CAP_SHORT;
}
// A drum cut at `cap` frames, its last DRUM_FADE frames fading to silence;
// a drum within the cap as it is.
function capDrum(drum, cap) {
  if (drum.frames.length <= cap) return drum;
  const frames = drum.frames.slice(0, cap).map((f) => Object.assign({}, f));
  for (let j = 0; j < DRUM_FADE && j < cap; j++) {
    const f = frames[cap - DRUM_FADE + j];
    if (cap - DRUM_FADE + j > 0) f.level = Math.floor((f.level * (DRUM_FADE - j)) / (DRUM_FADE + 1));
  }
  return Object.assign({}, drum, { frames: frames });
}
// The reference cut as a capped drum is: the recording up to `cap`
// frames, its last DRUM_FADE frames fading to silence, silent after, as
// long as the recording (so the two compare over the same time).
function cutReference(App, refSamples, cap, machine) {
  const fps = App.core.frameRate(machine);
  const at = Math.min(refSamples.length, Math.round((cap / fps) * RATE));
  const out = new Float32Array(refSamples.length);
  out.set(W.fadeEdges(Float32Array.from(refSamples.slice(0, at)), RATE, 0, DRUM_FADE / fps));
  return out;
}
// A capped drum's scores (ruled 2 December 2026): judged against the
// whole ringing recording the cap is what is measured, so `fit` is against
// the recording cut at the same frame and faded the same way
// (cutReference); `whole`, against the whole recording, is kept beside it.
// -> { fit, parts, whole, wholeParts }
function scoreCapped(App, capped, refSamples, cap, total, machine) {
  const A = App.analysis;
  const cut = scoreDrum(App, capped, A.heard(A.recording([cutReference(App, refSamples, cap, machine)], RATE)), total, machine);
  const whole = scoreDrum(App, capped, A.heard(A.recording([refSamples], RATE)), total, machine);
  return { fit: cut.fit, parts: cut.parts, whole: whole.fit, wholeParts: whole.parts };
}
// The click check (scripts/wave-checks.js) at a capped drum's cut: ours
// against the reference cut at the same frame and faded over the same
// DRUM_FADE frames, so a click the reference cut lacks fails.
// -> { at (sample), fails: [measure], ours, ref }
function endClicks(App, capped, refSamples, cap, machine) {
  const fps = App.core.frameRate(machine);
  const at = Math.round((cap / fps) * RATE);
  const ref = cutReference(App, refSamples, cap, machine).slice(0, at);
  const ours = App.analysis.playDrum(capped, cap + 4, { machine: machine, sampleRate: RATE }).samples;
  const c = W.clicks({ samples: ours, rate: RATE, midi: 60, on: 0, off: at / RATE }, { samples: ref, rate: RATE, midi: 60, on: 0, off: at / RATE });
  return { at: at, fails: c.end.fails, ours: c.end.ours, ref: c.end.ref };
}

// ---- phrases and kit beats --------------------------------------------------
const PHRASES = {
  kick: 'X.......X.x.....', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.', openHat: '..x...x...x...x.',
  clap: '....X.......X...', crash: 'X...............', ride: 'x.x.x.x.x.x.x.x.', highTom: 'X...x...X.x.x...',
  lowTom: 'X...x...X.x.x...', rim: '...x..x....x..x.', noiseSnare: '....X.......X...', zapTom: 'X.......X.......',
  riser: 'X...............', metal: 'X.....x.....X...'
};
const ROLE_PHRASE = { kick: 'kick', snare: 'snare', hat: 'hat', cymbal: 'crash', tom: 'highTom' };
const hitsOf = (line, perStep, offset, drum) => line.split('').map((c, i) => (ACCENTS[c] ? { drum: drum, on: offset + i * perStep, loudness: ACCENTS[c] } : null)).filter(Boolean);
// One bar of the drum alone. -> { frames, hits: [{ on, loudness }] }
function drumPhrase(id, role) {
  const line = PHRASES[id] || PHRASES[ROLE_PHRASE[role]] || PHRASES.snare;
  return { frames: 16 * STEP_FRAMES, hits: hitsOf(line, STEP_FRAMES, 0, id) };
}
const KIT_BEATS = { rock: 'rock-1', chip: 'game-1', synthwave: 'synthwave-1', darkwave: 'darkwave-1', orchestra: 'march', hand: 'one-drop', scifi: 'sci-fi-pulse', lofi: 'break-1' };
function resolve(App, kit, id) {
  if (App.core && App.core.resolveDrum) return App.core.resolveDrum(kit, id);
  return kit.drums.some((d) => d.id === id) ? id : kit.drums[0].id;
}
// Two bars: the kit's style beat (its first bar), then a fill that plays
// every drum of the kit once, the kick first. -> { frames, hits: [{ drum, on, loudness }] }
function kitBeat(App, kitId) {
  const kit = App.presets.kits[kitId];
  const bar = 16 * STEP_FRAMES;
  const groups = App.presets.beats.groups;
  const all = groups.reduce((a, g) => a.concat(g.beats), []);
  const beat = all.find((b) => b.id === KIT_BEATS[kitId]) || all[0];
  const per = bar / beat.steps;
  let hits = [];
  Object.keys(beat.lines).forEach((role) => {
    const id = resolve(App, kit, App.presets.beats.ROLES[role]);
    hits = hits.concat(hitsOf(beat.lines[role].slice(0, beat.steps), per, 0, id));
  });
  const first = kit.drums.some((d) => d.id === 'kick') ? 'kick' : kit.drums[0].id;
  const others = kit.drums.map((d) => d.id).filter((id) => id !== first);
  hits.push({ drum: first, on: bar, loudness: 15 });
  others.forEach((id, k) => hits.push({ drum: id, on: bar + Math.round(((k + 1) * 16) / (others.length + 1)) * STEP_FRAMES, loudness: 13 }));
  hits.sort((a, b) => a.on - b.on);
  return { frames: 2 * bar, hits: hits };
}
// Our drums playing hits through the planner and the engine.
function renderHits(App, drums, hits, frames, machine) {
  const kit = {};
  drums.forEach((d) => { kit[d.id] = { role: d.role, frames: d.frames }; });
  const plan = App.allocator.plan({ machine: machine, length: frames + 25, parts: { drums: { kit: kit, hits: hits.map((h) => ({ drum: h.drum, on: h.on, loudness: h.loudness })) } } });
  const core = App.core;
  return App.engine.renderOffline(plan.frames.map((f) => Array.prototype.slice.call(f)), { clock: core.CLOCKS[machine], rate: core.frameRate(machine), sampleRate: RATE, chipType: 'AY', stereo: 'MONO', machine: machine }).left;
}
// The reference playing the same hits: each hit its own sound at its
// loudness (15 the full sound, a chip level 3 dB [C: src/core/volume.js]),
// cut 20 ms after the next hit of the same drum (a real drum is struck
// again), sounds of different drums together.
function renderReference(sounds, hits, frames, fps) {
  const n = Math.round(((frames + 25) / fps) * RATE);
  const out = new Float32Array(n);
  hits.forEach((h, i) => {
    const s = sounds[h.drum];
    if (!s) return;
    const at = Math.round((h.on / fps) * RATE);
    const next = hits.slice(i + 1).find((x) => x.drum === h.drum);
    const end = next ? Math.round((next.on / fps) * RATE) : n;
    const fade = Math.round(0.02 * RATE);
    const gain = Math.pow(10, (-3 * (15 - h.loudness)) / 20);
    for (let k = 0; k < s.length && at + k < n; k++) {
      const left = end - (at + k);
      if (left < -fade) break;
      out[at + k] += gain * s[k] * (left < 0 ? 1 + left / fade : 1);
    }
  });
  return out;
}

// ---- the listening data -----------------------------------------------------
const FAMILY_NAMES = { chip: 'Chip classics', band: 'Band', orchestra: 'Orchestra', folk: 'Folk', keys: 'Keys & mallets', synth: 'Synthwave and darkwave', scifi: 'Sci-fi' };
// fits: [{ id, family | kit, name, reference, old, new, files, recipe }]
// beats: [{ kit, files }]. -> { tables: [{ id, name, rows, beat? }] }
function listeningData(App, fits, beats) {
  const tables = [];
  App.presets.library.families.filter((f) => !f.kits).forEach((f) => {
    const rows = fits.filter((x) => x.family === f.id);
    if (rows.length) tables.push({ id: f.id, name: FAMILY_NAMES[f.id] || f.id, rows: rows.map(rowOf) });
  });
  (App.presets.EARLIER_KITS || App.presets.KITS).forEach((k) => {
    const rows = fits.filter((x) => x.kit === k);
    if (!rows.length) return;
    const beat = (beats || []).find((b) => b.kit === k) || null;
    tables.push({ id: 'kit-' + k, name: App.presets.kits[k].name, rows: rows.map(rowOf), beat: beat });
  });
  return { tables: tables };
}
function rowOf(x) {
  // A proposal may score under the current sound where it passes the
  // waveform checks the current one fails: the fit says which it proposes.
  const proposed = x.proposed !== undefined ? !!x.proposed : x.new !== null && x.new !== undefined && x.new > x.old;
  const lower = proposed && x.new !== null && x.new !== undefined && x.old !== null && x.old !== undefined && x.new < x.old;
  return { id: x.id, name: x.name, reference: x.reference, score: { old: x.old, new: x.new }, files: x.files, recipe: x.recipe || null,
    proposed: proposed, note: lower ? 'lower score: judge by ear' : null };
}

// ---- the runs ---------------------------------------------------------------
// A recording read at RATE by straight lines between its samples.
function atRate(rec) {
  if (rec.rate === RATE) return Float32Array.from(rec.samples);
  const n = Math.floor((rec.samples.length * RATE) / rec.rate);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const at = (i * rec.rate) / RATE;
    const k = Math.floor(at);
    const f = at - k;
    out[i] = (1 - f) * rec.samples[k] + f * (rec.samples[Math.min(k + 1, rec.samples.length - 1)] || 0);
  }
  return out;
}
// The hit: from 10 ms before it rises to where it last falls 40 dB under
// its loudest (fit-instrument.js loudStretches), at most DRUM_CAP, the
// loudest at 0.89. -> Float32Array at RATE
function hitOf(H, samples) {
  const st = H.loudStretches({ rate: RATE, samples: samples });
  const from = st.length ? Math.max(0, st[0].from - 0.01) : 0;
  const to = st.length ? Math.min(st[st.length - 1].to, from + DRUM_CAP) : samples.length / RATE;
  const out = samples.slice(Math.round(from * RATE), Math.round(to * RATE));
  let top = 0;
  out.forEach((v) => { if (Math.abs(v) > top) top = Math.abs(v); });
  return top > 0 ? out.map((v) => (v * 0.89) / top) : out;
}
// One recording row a file in the benchmark's sources.tsv.
function noteSource(benchDir, ref) {
  const tsv = path.join(benchDir, 'sources.tsv');
  const head = 'url\tlicence\tgives\tfile\n';
  const had = fs.existsSync(tsv) ? fs.readFileSync(tsv, 'utf8') : head;
  if (had.indexOf(ref.url + '\t') >= 0) return;
  fs.writeFileSync(tsv, had + [ref.url, SITE_LICENCE[ref.site], 'one drum hit, a reference for fitting the kits', ref.file].join('\t') + '\n');
}
const baseName = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// Fits every drum of the kits named: the reference, the search from the
// kit's own drum and from Copy a sound's, the phrase as real, old and new
// WAVs, -fit.json; then each kit's beat, old and new, and the
// references' where every drum of the beat has one.
async function runKits(App, H, kitIds, outDir, benchDir, log, machine) {
  const A = App.analysis;
  const fps = App.core.frameRate(machine);
  fs.mkdirSync(outDir, { recursive: true });
  const done = {};
  const results = {};
  for (const kitId of kitIds) {
    const kit = App.presets.kits[kitId];
    results[kitId] = {};
    const refSounds = {};
    for (const d of kit.drums) {
      const ref = drumRef(kitId, d.id);
      const shared = kitId === 'lofi' && !DRUM_REFS.lofi[d.id];
      if (shared && done['rock:' + d.id]) { results[kitId][d.id] = done['rock:' + d.id]; refSounds[d.id] = done['rock:' + d.id].sound; continue; }
      const t0 = Date.now();
      let samples = null;
      let reference = 'none';
      if (ref && ref.url) {
        const file = path.join(benchDir, ref.file);
        await H.download(ref.url, file);
        noteSource(benchDir, ref);
        samples = hitOf(H, atRate(H.readSound(fs.readFileSync(file))));
        reference = 'recording';
      } else if (ref && ref.synth) {
        samples = hitOf(H, synthDrum(ref.synth, DRUM_CAP, RATE));
        reference = 'synthesis';
      }
      const slug = kitId + '-' + d.id;
      if (!samples) {
        const r = { kit: kitId, id: d.id, name: d.name, reference: 'none', why: ref && ref.none, old: null, new: null, files: {} };
        fs.writeFileSync(path.join(outDir, slug + '-fit.json'), JSON.stringify(r, null, 1));
        results[kitId][d.id] = r;
        log(slug + ': no reference (' + r.why + ')');
        continue;
      }
      refSounds[d.id] = samples;
      const rec = A.recording([samples], RATE);
      const want = A.heard(rec);
      const total = Math.ceil((samples.length / RATE) * fps) + 2;
      const old = scoreDrum(App, d, want, total, machine);
      const copy = A.copySound(rec, { part: 'drums', machine: machine });
      const starts = [d].concat(copy.ok && copy.drum ? [Object.assign({}, copy.drum, { id: d.id, name: d.name, role: d.role })] : []);
      const copyScore = starts[1] ? scoreDrum(App, starts[1], want, total, machine).fit : null;
      const found = searchDrum(App, d, want, total, starts, DRUM_BUDGET, machine);
      const changed = found.score.fit >= old.fit + CLEARLY;
      // A proposed drum is capped (drumCap), the uncapped one kept as long.
      const cap = drumCap(kitId, d);
      const cut = capDrum(found.drum, cap);
      const capped = changed && cut.frames.length < found.drum.frames.length;
      // A capped drum scored against the recording cut the same way; the
      // score against the whole recording kept beside it as scoreWhole.
      const cutScore = capped ? scoreCapped(App, cut, samples, cap, total, machine) : found.score;
      const cutClicks = capped ? endClicks(App, cut, samples, cap, machine) : null;
      const proposed = changed ? cut : d;
      // The phrase: one bar of the drum alone.
      const ph = drumPhrase(d.id, d.role);
      const files = { real: slug + '-real.wav', realCut: capped ? slug + '-real-cut.wav' : null, old: slug + '-old.wav', new: changed ? slug + '-new.wav' : null, long: capped ? slug + '-long.wav' : null };
      fs.writeFileSync(path.join(outDir, files.real), H.wavOf(renderReference({ [d.id]: samples }, ph.hits, ph.frames, fps), RATE));
      fs.writeFileSync(path.join(outDir, files.old), H.wavOf(renderHits(App, [d], ph.hits, ph.frames, machine), RATE));
      if (changed) fs.writeFileSync(path.join(outDir, files.new), H.wavOf(renderHits(App, [proposed], ph.hits, ph.frames, machine), RATE));
      if (capped) {
        fs.writeFileSync(path.join(outDir, files.long), H.wavOf(renderHits(App, [found.drum], ph.hits, ph.frames, machine), RATE));
        fs.writeFileSync(path.join(outDir, files.realCut), H.wavOf(renderReference({ [d.id]: cutReference(App, samples, cap, machine) }, ph.hits, ph.frames, fps), RATE));
      } else {
        ['-long.wav', '-real-cut.wav'].forEach((e) => { if (fs.existsSync(path.join(outDir, slug + e))) fs.unlinkSync(path.join(outDir, slug + e)); });
      }
      const r = {
        kit: kitId, id: d.id, name: d.name, role: d.role, reference: reference, source: ref.url || null, licence: ref.site ? SITE_LICENCE[ref.site] : null,
        recipe: ref.say || null, weight: DRUM_WEIGHT, frames: total, old: old.fit, oldParts: old.parts, copy: copyScore,
        new: cutScore.fit, newParts: cutScore.parts, scoreWhole: capped ? cutScore.whole : null, wholeParts: capped ? cutScore.wholeParts : null, proposedChanged: changed, played: found.played,
        cap: capped ? { frames: cap, fade: DRUM_FADE, long: found.drum.frames.length, longScore: found.score.fit, longParts: found.score.parts, clicks: cutClicks } : null,
        oldFrames: d.frames, proposed: changed ? proposed.frames : null, long: capped ? found.drum.frames : null, files: files, sound: samples
      };
      const saved = Object.assign({}, r);
      delete saved.sound;
      fs.writeFileSync(path.join(outDir, slug + '-fit.json'), JSON.stringify(saved, null, 1));
      results[kitId][d.id] = r;
      if (kitId === 'rock') done['rock:' + d.id] = r;
      log(slug + ' (' + reference + '): old ' + old.fit + ', Copy a sound ' + copyScore + ', search ' + found.score.fit + (changed ? ' proposed' : ' (kept)') + (capped ? ', capped at ' + cap + ' frames from ' + found.drum.frames.length + ': ' + cutScore.fit + ' against the cut recording, ' + cutScore.whole + ' against the whole' + (cutClicks.fails.length ? ', click at the cut (' + cutClicks.fails.join(', ') + ')' : ', no click at the cut') : '') + ', ' + found.played + ' played, ' + Math.round((Date.now() - t0) / 1000) + ' s');
    }
    // The kit's beat, old and new, and the references' where every drum has one.
    const beat = kitBeat(App, kitId);
    const newKit = kit.drums.map((d) => {
      const r = results[kitId][d.id];
      return r && r.proposed ? Object.assign({}, d, { frames: r.proposed }) : d;
    });
    const longKit = kit.drums.map((d) => {
      const r = results[kitId][d.id];
      return r && r.long ? Object.assign({}, d, { frames: r.long }) : r && r.proposed ? Object.assign({}, d, { frames: r.proposed }) : d;
    });
    const anyLong = kit.drums.some((d) => results[kitId][d.id] && results[kitId][d.id].long);
    const files = { real: null, old: 'kit-' + kitId + '-old.wav', new: 'kit-' + kitId + '-new.wav', long: anyLong ? 'kit-' + kitId + '-long.wav' : null };
    if (anyLong) fs.writeFileSync(path.join(outDir, files.long), H.wavOf(renderHits(App, longKit, beat.hits, beat.frames, machine), RATE));
    fs.writeFileSync(path.join(outDir, files.old), H.wavOf(renderHits(App, kit.drums, beat.hits, beat.frames, machine), RATE));
    fs.writeFileSync(path.join(outDir, files.new), H.wavOf(renderHits(App, newKit, beat.hits, beat.frames, machine), RATE));
    if (beat.hits.every((h) => refSounds[h.drum])) {
      files.real = 'kit-' + kitId + '-real.wav';
      fs.writeFileSync(path.join(outDir, files.real), H.wavOf(renderReference(refSounds, beat.hits, beat.frames, fps), RATE));
    }
    fs.writeFileSync(path.join(outDir, 'kit-' + kitId + '.json'), JSON.stringify({ kit: kitId, beat: KIT_BEATS[kitId], hits: beat.hits, files: files }, null, 1));
    log('kit ' + kitId + ': beat ' + KIT_BEATS[kitId] + ' and a fill; ' + Object.keys(results[kitId]).filter((id) => results[kitId][id].proposed).length + ' of ' + kit.drums.length + ' drums proposed');
  }
  writeProposedKits(outDir);
  return results;
}
// proposed-kits.js from every -fit.json: window.proposedKits[kit][drum].
function writeProposedKits(outDir) {
  const out = {};
  fs.readdirSync(outDir).filter((f) => /-fit\.json$/.test(f)).forEach((f) => {
    const r = JSON.parse(fs.readFileSync(path.join(outDir, f), 'utf8'));
    if (!r.proposed) return;
    (out[r.kit] = out[r.kit] || {})[r.id] = { name: r.name, role: r.role, frames: r.proposed, long: r.long || null, score: { old: r.old, new: r.new, long: r.cap ? r.cap.longScore : null }, reference: r.reference, source: r.source, recipe: r.recipe };
  });
  fs.writeFileSync(path.join(outDir, 'proposed-kits.js'), '// Proposed kit drums: frames of { level, hz, noise }. The library is unchanged.\nwindow.proposedKits = ' + JSON.stringify(out, null, 1) + ';\n');
  return out;
}
// The synthesis references: for each sound, its fit notes, the phrase's
// notes, its range's ends and every REF_EVERY semitones between, each a
// REF_SECONDS file held REF_HELD [A: 2.2 s held 1.8 s, about a recorded
// note's fitted part], and refs.json as --fetch writes it.
const REF_EVERY = 6;
const REF_SECONDS = 2.2;
const REF_HELD = 1.8;
function writeSynthRefs(App, H, ids, outDir, log) {
  fs.mkdirSync(path.join(outDir, 'synth'), { recursive: true });
  const listFile = path.join(outDir, 'refs.json');
  const refs = fs.existsSync(listFile) ? JSON.parse(fs.readFileSync(listFile, 'utf8')) : {};
  ids.forEach((id) => {
    const e = App.presets.library.sounds[id];
    const r = SYNTH_RECIPES[id];
    if (!e || !r) throw new Error('no synthesis recipe for ' + id);
    if (!e.range) { log(id + ': a fixed-pitch sound, not fitted by note (its drum twin is fitted with the kits)'); return; }
    const avail = [];
    for (let m = e.range[0]; m <= e.range[1]; m++) avail.push({ midi: m });
    const pick = H.pickNotes(avail, e.range);
    const want = new Set(pick.fit.map((a) => a.midi).concat(pick.phrase.map((a) => a.midi), [e.range[0], e.range[1], pick.root.midi]));
    for (let m = e.range[0]; m <= e.range[1]; m += REF_EVERY) want.add(m);
    const files = Array.from(want).sort((a, b) => a - b).map((m) => {
      const name = H.nameOfMidi(m);
      const file = 'synth/' + id + '-' + name.replace('#', 's') + '.wav';
      fs.writeFileSync(path.join(outDir, file), H.wavOf(synthNote(r, m, REF_SECONDS, REF_HELD, RATE), RATE, 0.5));
      return { file: file, first: name, count: 1, synth: true };
    });
    refs[id] = { fit: pick.fit.map((a) => H.nameOfMidi(a.midi)), root: H.nameOfMidi(pick.root.midi), files: files, recipe: r.say, synthesis: r };
    log(id + ': ' + files.length + ' notes; fit ' + refs[id].fit.join(' ') + '; ' + r.say);
  });
  fs.writeFileSync(listFile, JSON.stringify(refs, null, 1));
  return refs;
}
// listening.json from the fit folders: the synthesis fits (<id>-fit.json
// in dirs.synth), the recorded fits named in dirs.fitted (dirs.refs), and
// the kits (dirs.kits). Paths are relative to the listening file.
function writeListening(App, dirs, outFile) {
  const rows = [];
  const fileIf = (dir, f) => (f && fs.existsSync(path.join(dir, f)) ? path.relative(path.dirname(outFile), path.join(dir, f)).split(path.sep).join('/') : null);
  const instrumentRow = (dir, f, reference) => {
    const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    const e = App.presets.library.sounds[j.id];
    const b = baseName(j.name || e.name);
    const changed = !!(j.proposed && j.old && JSON.stringify(j.proposed.sound) !== JSON.stringify(j.old.sound));
    const recipe = reference === 'synthesis' && SYNTH_RECIPES[j.id] ? SYNTH_RECIPES[j.id].say : null;
    rows.push({ id: j.id, family: e.family, name: e.name, reference: reference, old: j.old ? Math.round(j.old.score.fit) : null,
      new: j.proposed ? Math.round(j.proposed.score.fit) : null, recipe: recipe, proposed: changed,
      files: { real: fileIf(dir, b + '-real.wav'), old: fileIf(dir, b + '-old.wav'), new: changed ? fileIf(dir, b + '-new.wav') : null, layered: fileIf(dir, b + '-layered.wav') } });
  };
  if (dirs.synth && fs.existsSync(dirs.synth)) fs.readdirSync(dirs.synth).filter((f) => /-fit\.json$/.test(f)).forEach((f) => instrumentRow(dirs.synth, f, 'synthesis'));
  (dirs.fitted || []).forEach((id) => { const f = id + '-fit.json'; if (fs.existsSync(path.join(dirs.refs, f))) instrumentRow(dirs.refs, f, 'recording'); });
  const beats = [];
  if (dirs.kits && fs.existsSync(dirs.kits)) {
    fs.readdirSync(dirs.kits).filter((f) => /-fit\.json$/.test(f)).forEach((f) => {
      const j = JSON.parse(fs.readFileSync(path.join(dirs.kits, f), 'utf8'));
      rows.push({ kit: j.kit, id: j.id, name: j.name, reference: j.reference, old: j.old, new: j.proposed ? j.new : j.old, recipe: j.recipe || j.why || null, proposed: !!j.proposed,
        files: { real: fileIf(dirs.kits, j.files.real), old: fileIf(dirs.kits, j.files.old), new: fileIf(dirs.kits, j.files.new), long: fileIf(dirs.kits, j.files.long) } });
    });
    fs.readdirSync(dirs.kits).filter((f) => /^kit-[a-z]+\.json$/.test(f)).forEach((f) => {
      const j = JSON.parse(fs.readFileSync(path.join(dirs.kits, f), 'utf8'));
      beats.push({ kit: j.kit, beat: j.beat, files: { real: fileIf(dirs.kits, j.files.real), old: fileIf(dirs.kits, j.files.old), new: fileIf(dirs.kits, j.files.new), long: fileIf(dirs.kits, j.files.long) } });
    });
  }
  const data = listeningData(App, rows.sort((a, b) => (a.id < b.id ? -1 : 1)), beats);
  fs.writeFileSync(outFile, JSON.stringify(data, null, 1));
  return data;
}

module.exports = {
  DRUM_WEIGHT, DRUM_CAP, DRUM_BUDGET, DRUM_CAP_LONG, DRUM_CAP_SHORT, DRUM_FADE, drumCap, capDrum, cutReference, scoreCapped, endClicks, CLEARLY, STEP_FRAMES, SITE_LICENCE, SYNTH_RECIPES, DRUM_REFS, KIT_BEATS, FAMILY_NAMES, RATE,
  synthNote, synthDrum, lowPassed, highPassed, recipeWords, drumRef, drumSources,
  genomeOfDrum, drumOfGenome, drumMoves, scoreDrum, searchDrum, drumPhrase, kitBeat, renderHits, renderReference, listeningData,
  runKits, writeProposedKits, writeSynthRefs, writeListening
};
