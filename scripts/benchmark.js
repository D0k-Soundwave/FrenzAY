// SPDX-License-Identifier: GPL-3.0-or-later
// The realism benchmark: every version of every sound we have fitted, side
// by side with its real recording (or synthesis reference), on the same
// notes, the same phrase and the same loudness; a score for the attack on
// its own; and the closeness score fitted to the 1 to 5 marks given on the
// listening pages. A dev tool: nothing here is shipped, and the library is
// not changed; it writes a listening page and the tables for judging by ear.
//
//   node scripts/benchmark.js --build --earlier <dir> --page <dir> [<id> ...]
//       gather every version, render, score, and write the page:
//       <page>/index.html, <page>/<sound>-<n>.wav, <page>/benchmark.json
//   node scripts/benchmark.js --fit-marks --earlier <dir> --page <dir>
//       read every mark file found under <earlier> (the exports of the
//       listening pages), fit the score to the marks, re-rank every version
//       by it and rewrite the page with the fitted score
//
// <earlier> is the folder that holds the earlier fits (fit, fit2, fit3), the
// range page (range) and the other listening pages; capture-out holds the
// current fits.
//
// The versions of a sound, by where they came from (VERSION_SOURCES): the
// library as shipped, each earlier fit's proposal, and the current fit.
// Versions with the same recipe are one version under every name.
//
// Same phrase: the current fit's phrase (the notes 0 2 4 5 4 2 0 above the
// root, then the lowest and highest fitted notes), rebuilt by phraseFor and
// played through the planner and the engine for every version. Same
// loudness: every file of a sound, the real one too, is set to TARGET_RMS
// over its sounding stretches (loudnessOf) and then lowered together if any
// peak would pass PEAK_MOST.
//
// The parts of the score (FEATURES, each 0 to 1):
//   loudness, pitch, colour: the Copy a sound comparison over the whole
//     phrase (closenessParts), as the fitting tools use it.
//   rise, startPitch, startColour: the same comparison over the first
//     ATTACK_S of each note only (the loudness rise, the pitch at the start,
//     the colour at the start).
//   hiss: how alike the hiss at the start is, step by step: the flatness of
//     each step's colour from 300 Hz to 8 kHz (0 a pure tone, near 1 hiss),
//     weighed by loudness and by how hissy the louder of the two is.
// The old score is the fitting tools' weighting of the first three
// (OLD_WEIGHT, the instruments'; drums used DRUM_WEIGHT). The fitted score
// weighs all seven by the marks (fitMarks).
//
// A capped drum (the drum fit cuts a long drum and fades it over 4 frames)
// is scored against the recording cut at the same frame and faded the same
// way; its old score against the whole recording is kept beside it as
// `whole`, since against the whole ringing recording the cap is what is
// measured, not the fit.
//
// The fit (fitMarks): mark = a + sum of v_k x feature_k with every v_k 0 or
// more (least squares, our own coordinate descent); the fitted weights are v
// as shares of their sum, so the fitted score is 0 to 100 like the old one.
// It is judged by leaving each sound out in turn: fitted on the others and
// asked for the marks of the one left out. The old score is judged the same
// way, as mark = a + b x old score, b 0 or more.
//
// The anchor (MUSHRA style, ITU-R BS.1534-3 [P, 2015]): one plainly bad
// version among the others: the plain chip sound, ANCHOR, a tone held at
// full level with no shape, on the same notes (a drum's anchor plays it on
// each hit for DRUM_ANCHOR_FRAMES). As MUSHRA has it, the real recording is
// both open, above the versions as the one to compare with ("Real", or
// "Reference" for a synthesis reference; it takes no marks), and hidden
// among the versions. The page keeps the names hidden until asked.
//
// Figures ([A] chosen, [C] computed, [P] published):
//   ATTACK_S 0.15 s [A]: the attack part is the first 150 ms of each note.
//   STEP_S 0.01 s [C]: the Copy a sound comparison reads every 10 ms.
//   HISS_LO 300 Hz, HISS_HI 8,000 Hz [A]: as the Copy a sound hiss reading.
//   HISS_FLOOR 0.05 [A]: a step with no hiss in either still counts this
//     much, so two clean starts agree.
//   ONSET_RISE 0.2, ONSET_LEVEL 0.25, ONSET_GAP 8 steps [A]: where the
//     notes are not known (drums, other pages) a note starts where the
//     loudness as heard rises by 0.2 over the last 3 steps to at least 0.25,
//     80 ms after the last start at the soonest.
//   TARGET_RMS 0.1 (-20 dBFS) [A], PEAK_MOST 0.95 [A], SOUNDING_DB 40 [A].
//   MIN_MARKS 12, MIN_SOUNDS 4 [A]: fewer and a fit is not tried.
//   DRUM_ANCHOR_FRAMES 6 [A], ANCHOR_DRUM_NOTE 57 (A3) [A].
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ATTACK_S = 0.15;
const STEP_S = 0.01;
const ATTACK_STEPS = Math.round(ATTACK_S / STEP_S);
const HISS_LO = 300;
const HISS_HI = 8000;
const HISS_FLOOR = 0.05;
const ONSET_RISE = 0.2;
const ONSET_LEVEL = 0.25;
const ONSET_GAP = 8;
const TARGET_RMS = 0.1;
const PEAK_MOST = 0.95;
const SOUNDING_DB = 40;
const MIN_MARKS = 12;
const MIN_SOUNDS = 4;
const DRUM_ANCHOR_FRAMES = 6;
const ANCHOR_DRUM_NOTE = 57;
const RATE = 44100;
const OLD_WEIGHT = Object.freeze({ loudness: 0.4, pitch: 0.2, colour: 0.4 });
const DRUM_WEIGHT = Object.freeze({ loudness: 0.45, pitch: 0.1, colour: 0.45 });
const FEATURES = ['loudness', 'pitch', 'colour', 'rise', 'startPitch', 'startColour', 'hiss'];
const ANCHOR = Object.freeze({ volume: 'F' });

// ---- versions ---------------------------------------------------------------
// [{ version, sound }] -> [{ version, names, sound }]: one entry a recipe, in
// the order first met, named by the first source with every name kept.
function versionsOf(list) {
  const out = [];
  const key = (s) => JSON.stringify(sorted(s));
  list.forEach((v) => {
    if (!v.sound) return;
    const k = key(v.sound);
    const same = out.filter((o) => o.key === k)[0];
    if (same) same.names.push(v.version);
    else out.push({ key: k, version: v.version, names: [v.version], sound: v.sound });
  });
  return out.map((o) => ({ version: o.version, names: o.names, sound: o.sound }));
}
function sorted(v) {
  if (Array.isArray(v)) return v.map(sorted);
  if (v && typeof v === 'object') {
    const o = {};
    Object.keys(v).sort().forEach((k) => { o[k] = sorted(v[k]); });
    return o;
  }
  return v;
}

// ---- the attack -------------------------------------------------------------
// The bands of the Copy a sound comparison (copy-sound.js EDGES).
const EDGES = (function () {
  const e = [43];
  while (e[e.length - 1] < 10000) e.push(Math.max(e[e.length - 1] + 21.5, e[e.length - 1] * Math.pow(2, 1 / 6)));
  return e;
})();
const HISS_BANDS = EDGES.slice(0, -1).map((lo, b) => b).filter((b) => EDGES[b] >= HISS_LO && EDGES[b + 1] <= HISS_HI);
// The flatness of a step's colour over the hiss bands: 0 for one band, 1
// for every band alike.
function hissOf(shares) {
  let sum = 0;
  HISS_BANDS.forEach((b) => { sum += shares[b]; });
  if (!(sum > 0)) return 0;
  const mean = sum / HISS_BANDS.length;
  const eps = mean * 1e-3;
  let logs = 0;
  HISS_BANDS.forEach((b) => { logs += Math.log(shares[b] + eps); });
  return Math.min(1, Math.exp(logs / HISS_BANDS.length) / (mean + eps));
}
function sliceHeard(h, from, to) {
  const a = Math.max(0, from);
  const b = Math.min(h.loud.length, to);
  const loud = h.loud.slice(a, Math.max(a, b));
  let any = false;
  for (let i = 0; i < loud.length; i++) if (loud[i] > 0) any = true;
  return { loud: loud, hz: h.hz.slice(a, Math.max(a, b)), colour: h.colour.slice(a, Math.max(a, b)), bands: h.bands, silent: !any };
}
// The attack of ours against the real, over the first ATTACK_S of each
// note (onsets: steps of the real's reading). -> { rise, startPitch,
// startColour, hiss, attack } 0 to 1, the mean over the notes.
function attackParts(A, ours, real, onsets) {
  const sum = { rise: 0, startPitch: 0, startColour: 0, hiss: 0 };
  const at = onsets.length ? onsets : [0];
  at.forEach((on) => {
    const a = sliceHeard(ours, on - 2, on + ATTACK_STEPS);
    const b = sliceHeard(real, on - 2, on + ATTACK_STEPS);
    if (a.silent && b.silent) { sum.rise += 1; sum.startPitch += 1; sum.startColour += 1; sum.hiss += 1; return; }
    const p = A.closenessParts(a, b, OLD_WEIGHT);
    sum.rise += p.loudness / 100;
    sum.startPitch += p.pitch / 100;
    sum.startColour += p.colour / 100;
    let w = 0;
    let agree = 0;
    for (let t = 0; t < Math.max(a.loud.length, b.loud.length); t++) {
      const la = a.loud[t] || 0;
      const lb = b.loud[t] || 0;
      if (!(la > 0) && !(lb > 0)) continue;
      const fa = la > 0 ? hissOf(a.colour[t]) : 0;
      const fb = lb > 0 ? hissOf(b.colour[t]) : 0;
      const wt = Math.max(la, lb) * (Math.max(fa, fb) + HISS_FLOOR);
      w += wt;
      agree += wt * (1 - Math.abs(fa - fb));
    }
    sum.hiss += w > 0 ? agree / w : 1;
  });
  const out = {};
  Object.keys(sum).forEach((k) => { out[k] = sum[k] / at.length; });
  out.attack = (out.rise + out.startPitch + out.startColour + out.hiss) / 4;
  return out;
}
// Every part of the score, 0 to 1.
function featuresOf(A, ours, real, onsets, weight) {
  const whole = A.closenessParts(ours, real, weight || OLD_WEIGHT);
  const at = attackParts(A, ours, real, onsets);
  return { loudness: whole.loudness / 100, pitch: whole.pitch / 100, colour: whole.colour / 100, rise: at.rise, startPitch: at.startPitch, startColour: at.startColour, hiss: at.hiss };
}
// A weighting of the parts as a 0 to 100 score.
function scoreOf(f, weights) {
  let s = 0;
  let t = 0;
  Object.keys(weights).forEach((k) => { s += weights[k] * (f[k] || 0); t += weights[k]; });
  return t > 0 ? (100 * s) / t : 0;
}
const oldScore = (f, w) => scoreOf(f, w || OLD_WEIGHT);
const attackScore = (f) => scoreOf(f, { rise: 1, startPitch: 1, startColour: 1, hiss: 1 });
// The starts of the notes in a recording as heard, in steps.
function onsetsOf(h) {
  const out = [];
  let last = -Infinity;
  for (let t = 0; t < h.loud.length; t++) {
    let low = Infinity;
    for (let k = 1; k <= 3; k++) low = Math.min(low, t - k >= 0 ? h.loud[t - k] : 0);
    if (h.loud[t] >= ONSET_LEVEL && h.loud[t] - low >= ONSET_RISE && t - last >= ONSET_GAP) { out.push(t); last = t; }
  }
  return out;
}

// ---- same loudness ------------------------------------------------------------
// The RMS over the sounding 10 ms stretches (within SOUNDING_DB of the
// loudest).
function loudnessOf(x) {
  const hop = Math.round(RATE * STEP_S);
  const p = [];
  let top = 0;
  for (let at = 0; at + hop <= x.length; at += hop) {
    let s = 0;
    for (let i = at; i < at + hop; i++) s += x[i] * x[i];
    p.push(s / hop);
    if (s / hop > top) top = s / hop;
  }
  const line = top * Math.pow(10, -SOUNDING_DB / 10);
  let s = 0;
  let n = 0;
  p.forEach((v) => { if (v >= line && v > 0) { s += v; n++; } });
  return n ? Math.sqrt(s / n) : 0;
}
function gainsFor(list) {
  const g = list.map((x) => { const l = loudnessOf(x); return l > 0 ? TARGET_RMS / l : 0; });
  let peak = 0;
  list.forEach((x, i) => { for (let k = 0; k < x.length; k++) peak = Math.max(peak, Math.abs(x[k] * g[i])); });
  const down = peak > PEAK_MOST ? PEAK_MOST / peak : 1;
  return g.map((v) => v * down);
}
// A mono 16-bit WAV of samples times gain, not rescaled.
function wavAt(samples, gain) {
  const n = samples.length;
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(RATE, 24);
  b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i] * gain)) * 32767), 44 + i * 2);
  return b;
}
// A fixed shuffle of 0 .. n-1 for a sound.
function blindOrder(key, n) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  let seed = (h % 2147483646) + 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const o = [];
  for (let i = 0; i < n; i++) o.push(i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = o[i]; o[i] = o[j]; o[j] = t; }
  return o;
}

// ---- the marks ----------------------------------------------------------------
// One exported mark file -> [{ page, sound, version, mark (1 to 5), file?,
// reference? }]. Keep-or-improve files hold no marks.
function parseMarks(text, fileName) {
  const lines = String(text).replace(/\r/g, '').split('\n').filter((l) => l.length);
  if (!lines.length) return [];
  const head = lines[0].split('\t');
  const base = path.basename(fileName || '').replace(/\.tsv$/i, '');
  const page = /^range-scores/.test(base) ? 'range' : /^sample-lab/.test(base) ? 'sample-lab' : /^benchmark-marks/.test(base) ? 'benchmark' : base;
  const col = (n) => head.indexOf(n);
  const markCol = col('mark') >= 0 ? col('mark') : col('score');
  if (col('sound') < 0 || col('version') < 0 || markCol < 0) return [];
  const out = [];
  lines.slice(1).forEach((l) => {
    const c = l.split('\t');
    const mark = Number(c[markCol]);
    if (!(mark >= 1 && mark <= 5) || Math.round(mark) !== mark || c[col('version')] === 'note') return;
    const r = { page: page, sound: c[col('sound')], version: c[col('version')], mark: mark };
    if (col('file') >= 0) r.file = c[col('file')];
    if (col('reference') >= 0) r.reference = c[col('reference')];
    out.push(r);
  });
  return out;
}
// A listening page's HTML -> { 'sound|version': { file, reference } }: the
// file is the last player before the marks in their row, the reference the
// row's player labelled Real (or the last such for the same sound).
function pageLinks(html) {
  const links = {};
  const realOf = {};
  String(html).split(/<tr[\s>]/i).slice(1).forEach((row) => {
    const re = /<span>([^<]*)<\/span>|<audio[^>]*\ssrc="([^"]+)"|<input[^>]*type="radio"[^>]*name="([^"|]+)\|([^"]+)"/gi;
    let label = '';
    let lastAudio = null;
    let real = null;
    let m;
    while ((m = re.exec(row))) {
      if (m[1] !== undefined) label = m[1];
      else if (m[2] !== undefined) {
        lastAudio = m[2];
        if (/^real/i.test(label) && !real) real = m[2];
      } else {
        const key = m[3] + '|' + m[4];
        if (real) realOf[m[3]] = real;
        if (!links[key]) links[key] = { file: lastAudio, reference: real || realOf[m[3]] || null };
      }
    }
  });
  return links;
}

// The least-squares fit with every weight 0 or more, by coordinate descent
// on the centred features. -> { v, a }
function nonNegative(X, y) {
  const n = y.length;
  const k = X[0].length;
  const xm = new Array(k).fill(0);
  let ym = 0;
  X.forEach((r, i) => { r.forEach((v, j) => { xm[j] += v / n; }); ym += y[i] / n; });
  const Xc = X.map((r) => r.map((v, j) => v - xm[j]));
  const yc = y.map((v) => v - ym);
  const v = new Array(k).fill(0);
  const res = yc.slice();
  const sq = xm.map((_, j) => Xc.reduce((s, r) => s + r[j] * r[j], 0));
  for (let sweep = 0; sweep < 5000; sweep++) {
    let moved = 0;
    for (let j = 0; j < k; j++) {
      if (!(sq[j] > 1e-12)) continue;
      let g = 0;
      for (let i = 0; i < n; i++) g += Xc[i][j] * res[i];
      const nv = Math.max(0, v[j] + g / sq[j]);
      const d = nv - v[j];
      if (d !== 0) {
        for (let i = 0; i < n; i++) res[i] -= d * Xc[i][j];
        v[j] = nv;
        moved = Math.max(moved, Math.abs(d));
      }
    }
    if (moved < 1e-10) break;
  }
  let a = ym;
  v.forEach((w, j) => { a -= w * xm[j]; });
  return { v: v, a: a };
}
function pearson(p, y) {
  const n = y.length;
  const mp = p.reduce((s, v) => s + v, 0) / n;
  const my = y.reduce((s, v) => s + v, 0) / n;
  let sp = 0;
  let sy = 0;
  let c = 0;
  for (let i = 0; i < n; i++) { sp += (p[i] - mp) * (p[i] - mp); sy += (y[i] - my) * (y[i] - my); c += (p[i] - mp) * (y[i] - my); }
  return sp > 0 && sy > 0 ? c / Math.sqrt(sp * sy) : 0;
}
const rmse = (p, y) => Math.sqrt(p.reduce((s, v, i) => s + (v - y[i]) * (v - y[i]), 0) / y.length);
// rows: [{ sound, mark, features, old? }] (old: the old score 0 to 100,
// else read from the features by OLD_WEIGHT) -> the fitted score and how
// well it and the old score predict the marks of sounds left out.
function fitMarks(rows, opts) {
  const o = opts || {};
  const sounds = Array.from(new Set(rows.map((r) => r.sound)));
  if (rows.length < MIN_MARKS || sounds.length < MIN_SOUNDS) {
    return { enough: false, n: rows.length, sounds: sounds.length, needs: 'at least ' + MIN_MARKS + ' marks over ' + MIN_SOUNDS + ' sounds (have ' + rows.length + ' marks over ' + sounds.length + ')' };
  }
  const keys = o.features || FEATURES;
  const xOf = (r) => keys.map((k) => r.features[k] || 0);
  const oldOf = (r) => [(r.old !== undefined ? r.old : oldScore(r.features, o.oldWeight)) / 100];
  const fitOn = (list, x) => nonNegative(list.map(x), list.map((r) => r.mark));
  const predict = (m, xs) => m.a + xs.reduce((s, v, j) => s + v * m.v[j], 0);
  const cvOf = (x) => {
    const p = [];
    const y = [];
    sounds.forEach((s) => {
      const m = fitOn(rows.filter((r) => r.sound !== s), x);
      rows.filter((r) => r.sound === s).forEach((r) => { p.push(predict(m, x(r))); y.push(r.mark); });
    });
    return { r: round3(pearson(p, y)), rmse: round3(rmse(p, y)) };
  };
  const all = fitOn(rows, xOf);
  const sum = all.v.reduce((s, v) => s + v, 0);
  const weights = {};
  keys.forEach((k, j) => { weights[k] = sum > 0 ? all.v[j] / sum : 1 / keys.length; });
  const inP = rows.map((r) => predict(all, xOf(r)));
  return {
    enough: true, n: rows.length, sounds: sounds.length, weights: weights, intercept: all.a, slope: sum,
    inSample: { r: round3(pearson(inP, rows.map((r) => r.mark))), rmse: round3(rmse(inP, rows.map((r) => r.mark))) },
    cv: { fitted: cvOf(xOf), old: cvOf(oldOf) }
  };
}
const round3 = (v) => Math.round(v * 1000) / 1000;

// ---- the listening page --------------------------------------------------------
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// data: { made, fitted?, tables: [{ name, sounds: [{ id, name, reference,
// items: [{ version, names?, label, file, scores: { old, attack, fitted } }] }] }] }
function pageHtml(data) {
  const fmt = (v) => (v === null || v === undefined ? '-' : Math.round(v));
  const rows = [];
  data.tables.forEach((t) => {
    rows.push('<h2>' + esc(t.name) + '</h2>');
    t.sounds.forEach((s) => {
      const ref = s.items.filter((i) => i.version === 'real')[0];
      rows.push('<section data-id="' + esc(s.id) + '" data-ref="' + esc(ref ? ref.file : '') + '"><h3>' + esc(s.name) + ' <small>(' + esc(s.reference) + ')</small></h3>' +
        (ref ? '<div class="ref"><b>' + (s.reference === 'synthesis' ? 'Reference' : 'Real') + '</b> <audio controls preload="none" src="' + esc(ref.file) + '"></audio> <small>' +
          (s.reference === 'synthesis' ? 'the synthesis reference' : 'the real recording') + ': compare each version with this</small></div>' : '') +
        '<div class="row">');
      s.items.forEach((it) => {
        const name = s.id + '|' + it.version;
        const marks = [1, 2, 3, 4, 5].map((m) => '<label><input type="radio" name="' + esc(name) + '" value="' + m + '" data-file="' + esc(it.file) + '">' + m + '</label>').join('');
        const who = (it.names || [it.version]).join(', ');
        const sc = it.version === 'real' ? '' : ' old ' + fmt(it.scores.old) + (typeof it.scores.whole === 'number' ? ' against the recording cut the same way, ' + fmt(it.scores.whole) + ' against the whole recording' : '') + ', attack ' + fmt(it.scores.attack) + ', fitted ' + fmt(it.scores.fitted);
        rows.push('<div class="v"><b>' + esc(it.label) + '</b><audio controls preload="none" src="' + esc(it.file) + '"></audio><div class="m">' + marks + '</div><div class="who">' + esc(who) + esc(sc) + '</div></div>');
      });
      rows.push('</div><input type="text" class="note" data-id="' + esc(s.id) + '" placeholder="what you hear"></section>');
    });
  });
  return '<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><title>Realism benchmark</title><style>' +
    'body{font:14px system-ui,sans-serif;margin:16px;background:#fafafa;color:#222}section{background:#fff;border:1px solid #ddd;border-radius:6px;padding:8px 12px;margin:10px 0}' +
    '.row{display:flex;flex-wrap:wrap;gap:12px}.v{border:1px solid #eee;padding:6px;border-radius:4px}.v b{display:block;font-size:16px}audio{width:220px;display:block}' +
    '.ref{margin:4px 0 8px}.ref audio{display:inline-block;vertical-align:middle}.who{display:none;font-size:12px;color:#555;max-width:220px}body.show .who{display:block}.note{width:420px;margin-top:6px}h3 small{color:#777;font-weight:normal}#bar{position:sticky;top:0;background:#fafafa;padding:6px 0}' +
    '</style></head><body><h1>Realism benchmark</h1>' +
    '<p>Made ' + esc(data.made) + '. Each sound has every version we have, the real recording (or synthesis reference) open above them to compare with and hidden among them as well, and one plainly bad version. ' +
    'Mark each 1 to 5: 5 cannot be told from the real one, 1 nothing like it. Marks are kept in this browser; Save writes them to a file.</p>' +
    (data.fitted ? '<p>' + esc(data.fitted) + '</p>' : '') +
    '<div id="bar"><button id="save">Save my marks</button> <button id="show">Show names and scores</button> <span id="count"></span></div>' +
    rows.join('\n') +
    '<script>\n' +
    "var K='benchmark-v1',d={};try{d=JSON.parse(localStorage.getItem(K)||'{}')}catch(e){}\n" +
    "function st(){try{localStorage.setItem(K,JSON.stringify(d))}catch(e){}count()}\n" +
    "function count(){var n=0;Object.keys(d).forEach(function(k){if(k.indexOf('|')>0)n++});document.getElementById('count').textContent=n+' marked'}\n" +
    "document.querySelectorAll('input[type=radio]').forEach(function(r){r.checked=d[r.name]===r.value;r.onchange=function(){d[r.name]=r.value;st()}});\n" +
    "document.querySelectorAll('.note').forEach(function(t){t.value=d['n:'+t.dataset.id]||'';t.oninput=function(){d['n:'+t.dataset.id]=t.value;st()}});\n" +
    "document.querySelectorAll('audio').forEach(function(a){a.addEventListener('play',function(){document.querySelectorAll('audio').forEach(function(b){if(b!==a)b.pause()})})});\n" +
    "document.getElementById('show').onclick=function(){document.body.classList.toggle('show')};\n" +
    "document.getElementById('save').onclick=function(){var o='sound\\tversion\\tmark\\tfile\\treference\\n';" +
    "document.querySelectorAll('section').forEach(function(s){var id=s.dataset.id;s.querySelectorAll('input[type=radio]').forEach(function(r){if(r.checked){var v=r.name.slice(id.length+1);o+=id+'\\t'+v+'\\t'+r.value+'\\t'+r.dataset.file+'\\t'+s.dataset.ref+'\\n'}});" +
    "var n=d['n:'+id];if(n)o+=id+'\\tnote\\t\\t'+n.replace(/[\\t\\n]/g,' ')+'\\t\\n'});" +
    "var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([o],{type:'text/tab-separated-values'}));a.download='benchmark-marks.tsv';document.body.appendChild(a);a.click();a.remove()};\n" +
    'count();\n</script></body></html>\n';
}

// ---- the attack tools ---------------------------------------------------------------
// Each tool changes only the start of every note, on the sound and on each
// of its ranges alike:
//   hiss: hiss on the first 1 to 3 frames, at period 1, 4 or 12 [A].
//   blip: the pitch starts 100, 50 or 25 cents under, or 25 or 50 over, and
//     slides to the note over 1 to 3 frames [A].
//   buzz: a saw buzz (shape 8 or 10) for the first 1 to 3 frames, at the
//     note (ratio 1, so R1 holds), with the sound as its Lite version; only
//     where the sound holds no buzz of its own.
// attackFit plays each, keeps the best where it is ATTACK_GAIN points over
// the sound, then tries the best of each other kind on top of it.
//   ATTACK_GAIN 1 point [A]. The aim, until marks give a fitted score, is
//   the old score and the attack score in equal halves [A]. A tool may add
//   no click at a note's start (a jump or an offset over the click limits
//   of scripts/wave-checks.js) the sound does not already have; the hiss
//   tool adds sound above 5 kHz on purpose, so that measure is not counted.
const ATTACK_GAIN = 1;
const HISS_TOOL = { period: [1, 4, 12], frames: [1, 2, 3] };
const BLIP_TOOL = { cents: [-100, -50, -25, 25, 50], frames: [1, 2, 3] };
const BUZZ_TOOL = { shape: [8, 10], frames: [1, 2, 3] };
const clone = (v) => JSON.parse(JSON.stringify(v));
function withTool(sound, tool) {
  const s = clone(sound);
  const put = (x) => {
    if (tool.kind === 'hiss') x.noise = { period: tool.period, frames: Array.from({ length: tool.frames }, (_, i) => i) };
    else if (tool.kind === 'blip') x.slide = { cents: tool.cents, frames: tool.frames };
    else if (tool.kind === 'buzz' && !x.buzz) {
      const lite = clone(x);
      delete lite.ranges;
      delete lite.lite;
      x.buzz = { shape: tool.shape, tone: true, until: tool.frames };
      x.lite = lite;
    }
  };
  put(s);
  (s.ranges || []).forEach((r) => put(r.sound));
  return s;
}
function attackTools(sound) {
  const tools = [];
  HISS_TOOL.period.forEach((p) => HISS_TOOL.frames.forEach((n) => tools.push({ kind: 'hiss', period: p, frames: n })));
  BLIP_TOOL.cents.forEach((c) => BLIP_TOOL.frames.forEach((n) => tools.push({ kind: 'blip', cents: c, frames: n })));
  if (!sound.buzz) BUZZ_TOOL.shape.forEach((sh) => BUZZ_TOOL.frames.forEach((n) => tools.push({ kind: 'buzz', shape: sh, frames: n })));
  return tools.map((t) => ({ tool: t, sound: withTool(sound, t) })).filter((x) => JSON.stringify(x.sound) !== JSON.stringify(sound));
}
// The clicks at the notes' starts of a phrase render: jumps and offsets.
function startClicks(W, samples, notes, fps) {
  let n = 0;
  notes.forEach((nt) => {
    const e = W.edge({ samples: samples, rate: RATE, midi: nt.note, on: nt.on / fps, off: nt.off / fps }, 'start');
    if (e.step > W.CLICK_LIMIT.step) n++;
    if (e.offset > W.CLICK_LIMIT.offset) n++;
  });
  return n;
}
// The best attack for a sound on a phrase against the real phrase.
// opts: { tools (attackTools of the sound), aim(features) -> score }
// -> { improved, sound, before, after, tools, features }
function attackFit(ctx, sound, notes, real, opts) {
  const o = opts || {};
  const { App, FI, machine } = ctx;
  const A = App.analysis;
  const W = require('./wave-checks.js');
  const fps = App.core.frameRate(machine);
  const hReal = A.heard(A.recording([real], RATE));
  const onsets = notes.map((n) => Math.round(n.on / fps / STEP_S));
  const aim = o.aim || ((f) => (oldScore(f) + attackScore(f)) / 2);
  const play = (s) => {
    const x = toLength(FI.phraseOurs(App, s, notes, machine), real.length);
    const f = featuresOf(A, A.heard(A.recording([x], RATE)), hReal, onsets, OLD_WEIGHT);
    return { sound: s, features: f, value: aim(f), clicks: startClicks(W, x, notes, fps) };
  };
  const start = play(sound);
  const ok = (r) => r.clicks <= start.clicks && !(FI.breaksR1(r.sound) && !FI.breaksR1(sound));
  const tools = o.tools || attackTools(sound);
  const tried = tools.map((t) => Object.assign(play(t.sound), { tools: [t.tool] })).filter(ok);
  tried.sort((a, b) => b.value - a.value);
  let best = tried[0] && tried[0].value >= start.value + ATTACK_GAIN ? tried[0] : null;
  if (best) {
    const kinds = new Set(best.tools.map((t) => t.kind));
    ['hiss', 'blip', 'buzz'].filter((k) => !kinds.has(k)).forEach((k) => {
      const top = tried.filter((r) => r.tools[0].kind === k)[0];
      if (!top) return;
      const both = withTool(best.sound, top.tools[0]);
      if (JSON.stringify(both) === JSON.stringify(best.sound)) return;
      const r = Object.assign(play(both), { tools: best.tools.concat(top.tools) });
      if (ok(r) && r.value >= best.value + ATTACK_GAIN) best = r;
    });
  }
  const end = best || start;
  return { improved: !!best, sound: end.sound, before: start.value, after: end.value, tools: best ? best.tools : [], features: end.features, tried: tried.length };
}

// ---- soft, medium and loud ------------------------------------------------------------
// A sound fitted at pp, mf and ff (the Iowa recordings), switched by the
// note's loudness (chip volume 1 to 15): soft up to LOUDNESS_UP_TO[0],
// medium up to [1], loud above. A proposal only: the library has no such
// switch. LOUDNESS_UP_TO 5, 10, 15 [A]: the chip's 15 levels in thirds.
// A level with no fit takes the nearest louder one, then the nearest softer.
const LOUDNESS_UP_TO = [5, 10, 15];
function byLoudness(fits) {
  const order = [fits.soft || null, fits.medium || null, fits.loud || null];
  const pick = (i) => { for (let k = i; k < 3; k++) if (order[k]) return order[k]; for (let k = i - 1; k >= 0; k--) if (order[k]) return order[k]; return null; };
  return { loudness: LOUDNESS_UP_TO.map((u, i) => ({ upTo: u, sound: pick(i) })) };
}
function atLoudness(s, volume) {
  const l = s.loudness.filter((x) => volume <= x.upTo)[0] || s.loudness[s.loudness.length - 1];
  return l.sound;
}

// ---- marks matched to versions -------------------------------------------------------
// The range page marked the library (before) and the range refit (new).
const RANGE_PAGE = { before: 'library', new: 'range refit (1 Dec)' };
// marks (parseMarks) and the benchmark (benchmark.json) -> { rows: [{ page,
// sound, version, mark, features }], unmatched, real: [marks of the hidden
// real recording] }. A sound is found by its id or file name.
function matchMarks(marks, bench, linked) {
  const sounds = {};
  bench.tables.forEach((t) => t.sounds.forEach((s) => { sounds[s.id] = s; sounds[String(s.items[0] && s.items[0].file || '').replace(/-\d+\.wav$/, '')] = s; }));
  const rows = [];
  const unmatched = [];
  const real = [];
  marks.forEach((m) => {
    if (m.page === 'benchmark' || m.page === 'range') {
      const s = sounds[m.sound];
      const want = m.page === 'range' ? RANGE_PAGE[m.version] : m.version;
      const it = s && s.items.filter((i) => i.version === want || (i.names || []).indexOf(want) >= 0)[0];
      if (it && it.version === 'real') { real.push(m.mark); return; }
      if (it && it.features) rows.push({ page: m.page, sound: s.id, version: it.version, mark: m.mark, features: it.features });
      else unmatched.push(m);
      return;
    }
    // Another page: its own files, scored when they were read (linked).
    const f = linked && linked(m);
    if (f) rows.push({ page: m.page, sound: m.page + ':' + m.sound, version: m.version, mark: m.mark, features: f });
    else unmatched.push(m);
  });
  return { rows: rows, unmatched: unmatched, real: real };
}
// Every version's fitted score and rank by it, in place.
function rerank(bench, weights) {
  bench.tables.forEach((t) => t.sounds.forEach((s) => {
    s.items.forEach((i) => { if (i.features) { i.scores = i.scores || {}; i.scores.fitted = scoreOf(i.features, weights); } });
    s.items.filter((i) => i.features).sort((a, b) => b.scores.fitted - a.scores.fitted).forEach((i, k) => { i.rank = k + 1; });
  }));
  return bench;
}

// ---- gathering and rendering ------------------------------------------------------
// The earlier fits, oldest first. at: 'earlier' (the --earlier folder) or
// 'capture' (capture-out). The library and the current fit are added round
// them.
const VERSION_SOURCES = [
  { name: 'fit 1 (30 Nov)', at: 'earlier', dir: 'fit', files: ['{id}-fit.json'] },
  { name: 'fit 2 (1 Dec)', at: 'earlier', dir: 'fit2', files: ['{id}-fit.json', '{id}-plain.json'] },
  { name: 'fit 3 (1 Dec)', at: 'earlier', dir: 'fit3', files: ['{id}-fit.json', '{id}-plain.json'] },
  { name: 'fit 3, before the buzz rule (1 Dec)', at: 'capture', dir: 'instrument-refs/before-buzz-rule', files: ['{id}-fit.json'] },
  { name: 'before the range refit (1 Dec)', at: 'capture', dir: 'before-range-refit', files: ['before-{id}-fit.json'] },
  { name: 'synth fit (2 Dec)', at: 'capture', dir: 'refit-buzz/before', files: ['{id}-fit.json'] }
];
const readJson = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayOf = (f) => { const d = fs.statSync(f).mtime; return d.getDate() + ' ' + MONTHS[d.getMonth()]; };
function sameFile(a, b) {
  if (!fs.existsSync(a) || !fs.existsSync(b)) return false;
  return Buffer.compare(fs.readFileSync(a), fs.readFileSync(b)) === 0;
}
// The loudness a references folder holds: instrument-refs-pp -> a match
// whose [1] is pp; the ff folders -> null.
const levelOf = (dir) => /^instrument-refs-([a-z]+)$/.exec(path.basename(dir));
// The name of the current fit of a sound, by where it came from.
function currentName(ctx, id, dir, base, fitFile) {
  const level = levelOf(dir);
  if (level) return level[1] + ' fit (' + dayOf(fitFile) + ')';
  if (path.basename(dir) === 'fit3-synth') return fs.existsSync(path.join(ctx.capture, 'refit-buzz', 'before', id + '-fit.json')) ? 'held-buzz refit (2 Dec)' : 'synth fit (2 Dec)';
  if (ctx.earlier && sameFile(path.join(ctx.earlier, 'range', base + '-range-new.wav'), path.join(dir, base + '-range-new.wav'))) return 'range refit (1 Dec)';
  return 'refit (' + dayOf(fitFile) + ')';
}
// The phrase of a fit, rebuilt: the scale (the last note held 40 frames),
// then the lowest and highest fitted notes, RANGE_FRAMES each.
function phraseOfFit(FI, fitted) {
  const midis = fitted.phrase.map((p) => FI.midiOfName(p.note));
  const scale = midis.length - 2;
  let on = 0;
  return midis.map((m, i) => {
    const len = i >= scale ? FI.RANGE_FRAMES : i === scale - 1 ? FI.PHRASE.frames[FI.PHRASE.frames.length - 1] : FI.PHRASE.frames[0];
    const n = { note: m, on: on, off: on + len };
    on += len;
    return n;
  });
}
const toLength = (x, n) => { if (x.length === n) return x; const y = new Float32Array(n); y.set(x.subarray(0, Math.min(n, x.length))); return y; };
// A pitched sound: every version on the current fit's phrase.
function pitchedSound(ctx, id, dir, extra) {
  const { App, FI, machine } = ctx;
  const A = App.analysis;
  const file = path.join(dir, id + '-fit.json');
  const cur = readJson(file);
  if (!cur || !cur.phrase) return null;
  const base = FI.baseOf(cur.name);
  const realFile = path.join(dir, base + '-real.wav');
  if (!fs.existsSync(realFile)) return null;
  const rec = FI.readSound(fs.readFileSync(realFile));
  if (rec.rate !== RATE) throw new Error(realFile + ': not ' + RATE + ' Hz');
  const notes = phraseOfFit(FI, cur);
  const fps = App.core.frameRate(machine);
  const length = rec.samples.length;
  const list = [{ version: 'library', sound: cur.old.sound }];
  VERSION_SOURCES.forEach((s) => {
    const root = s.at === 'earlier' ? ctx.earlier : ctx.capture;
    if (!root) return;
    s.files.forEach((f) => {
      const j = readJson(path.join(root, s.dir, f.replace('{id}', id)));
      if (j && j.proposed && j.proposed.sound) list.push({ version: s.name, sound: j.proposed.sound });
    });
  });
  // At pp or mf, the ff fit of today is a version too.
  const level = levelOf(dir);
  const ff = level && readJson(path.join(ctx.capture, 'instrument-refs', id + '-fit.json'));
  if (ff) list.push({ version: 'ff fit (current)', sound: ff.proposed.sound });
  list.push({ version: currentName(ctx, id, dir, base, file), sound: cur.proposed.sound });
  (extra || []).forEach((e) => list.push(e));
  const versions = versionsOf(list);
  const onsets = notes.map((n) => Math.round(n.on / fps / STEP_S));
  const hReal = A.heard(A.recording([rec.samples], RATE));
  const items = [{ version: 'real', names: ['real'], samples: rec.samples }];
  versions.forEach((v) => items.push({ version: v.version, names: v.names, sound: v.sound, samples: toLength(FI.phraseOurs(App, v.sound, notes, machine), length) }));
  items.push({ version: 'anchor', names: ['anchor: the plain chip sound'], sound: ANCHOR, samples: toLength(FI.phraseOurs(App, ANCHOR, notes, machine), length) });
  items.forEach((it) => {
    if (it.version === 'real') return;
    it.features = featuresOf(A, A.heard(A.recording([it.samples], RATE)), hReal, onsets, OLD_WEIGHT);
  });
  const tag = level ? '-' + level[1] : '';
  return { id: id + tag, name: cur.name + (level ? ' (' + level[1] + ')' : ''), base: base + tag, level: level ? level[1] : 'ff', reference: path.basename(dir) === 'fit3-synth' ? 'synthesis' : 'recording', weight: OLD_WEIGHT, notes: notes, onsets: onsets, items: items };
}
// A drum: the files the drum fit wrote (the same beat for every version).
function drumSound(ctx, file) {
  const { App, FI, machine } = ctx;
  const A = App.analysis;
  const j = readJson(file);
  const dir = path.dirname(file);
  if (!j || !j.files || !j.files.real) return null;
  const read = (f) => (f && fs.existsSync(path.join(dir, f)) ? FI.readSound(fs.readFileSync(path.join(dir, f))).samples : null);
  const real = read(j.files.real);
  if (!real) return null;
  const length = real.length;
  const list = [{ version: 'library', samples: read(j.files.old) }];
  const long = read(j.files.long);
  if (long) list.push({ version: 'drum fit, uncapped (2 Dec)', samples: long });
  // A capped drum is scored against the recording cut at the same frame
  // and faded the same way (the file the drum fit wrote beside it), its
  // score against the whole recording kept beside that.
  const realCut = j.cap && j.files.realCut ? read(j.files.realCut) : null;
  list.push({ version: long ? 'drum fit, capped (2 Dec)' : 'drum fit (2 Dec)', samples: read(j.files.new), cut: !!(long && realCut) });
  const hReal = A.heard(A.recording([real], RATE));
  const hCut = realCut ? A.heard(A.recording([toLength(realCut, length)], RATE)) : null;
  const onsets = onsetsOf(hReal);
  const fps = App.core.frameRate(machine);
  const hits = onsets.map((t) => Math.round(t * STEP_S * fps));
  const notes = hits.map((f, i) => ({ note: ANCHOR_DRUM_NOTE, on: f, off: Math.min(f + DRUM_ANCHOR_FRAMES, i + 1 < hits.length ? hits[i + 1] : Infinity) }));
  const items = [{ version: 'real', names: ['real'], samples: real }];
  list.filter((v) => v.samples).forEach((v) => items.push(Object.assign({ version: v.version, names: [v.version], samples: toLength(v.samples, length) }, v.cut ? { cut: true } : {})));
  if (notes.length) items.push({ version: 'anchor', names: ['anchor: the plain chip sound'], sound: ANCHOR, samples: toLength(FI.phraseOurs(App, ANCHOR, notes, machine), length) });
  items.forEach((it) => {
    if (it.version === 'real') return;
    const ours = A.heard(A.recording([it.samples], RATE));
    if (it.cut) {
      it.features = featuresOf(A, ours, hCut, onsets, DRUM_WEIGHT);
      it.featuresWhole = featuresOf(A, ours, hReal, onsets, DRUM_WEIGHT);
    } else it.features = featuresOf(A, ours, hReal, onsets, DRUM_WEIGHT);
  });
  return { id: j.kit + '-' + j.id, name: j.name, base: j.kit + '-' + j.id, kit: j.kit, reference: j.reference, weight: DRUM_WEIGHT, onsets: onsets, items: items };
}
// Scores of a version: old (the tool's own weighting), attack, fitted;
// for a capped drum, whole: the old weighting against the whole recording
// (the others are against the recording cut the same way).
function scoresOf(it, weight, fitted) {
  if (!it.features) return {};
  return { old: oldScore(it.features, weight), whole: it.featuresWhole ? oldScore(it.featuresWhole, weight) : null, attack: attackScore(it.features), fitted: fitted ? scoreOf(it.features, fitted) : null };
}
// For each version, the sounds where it scores highest by `by` (old,
// attack or fitted), the real recording and the anchor left out; a merged
// version counts under its first name. Most first.
// -> [{ version, sounds }]
function topsByVersion(bench, by) {
  const count = {};
  const order = [];
  bench.tables.forEach((t) => t.sounds.forEach((s) => {
    const top = s.items.filter((i) => i.version !== 'real' && i.version !== 'anchor' && i.scores && typeof i.scores[by] === 'number')
      .reduce((a, i) => (!a || i.scores[by] > a.scores[by] ? i : a), null);
    if (!top) return;
    if (!(top.version in count)) { count[top.version] = 0; order.push(top.version); }
    count[top.version]++;
  }));
  return order.map((v) => ({ version: v, sounds: count[v] })).sort((a, b) => b.sounds - a.sounds);
}
// The page folder: the WAVs (each sound's files at the same loudness, in
// its blind order), index.html, benchmark.json and versions.tsv.
function writePage(pageDir, tables, made, fitted, fittedLine) {
  fs.mkdirSync(pageDir, { recursive: true });
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const out = { made: made, fitted: fittedLine || null, weights: { old: OLD_WEIGHT, drums: DRUM_WEIGHT, fitted: fitted || null }, tables: [] };
  const r1 = (v) => (v === null || v === undefined ? '' : (Math.round(v * 10) / 10).toString());
  const tsv = ['table\tsound\tversion\tnames\told\twhole\tattack\tfitted\trank\tfile\t' + FEATURES.join('\t')];
  tables.forEach((t) => {
    const ot = { name: t.name, sounds: [] };
    t.sounds.forEach((s) => {
      const gains = gainsFor(s.items.map((it) => it.samples));
      const order = blindOrder(s.id, s.items.length);
      const placed = order.map((k, pos) => {
        const it = s.items[k];
        const f = s.base + '-' + (pos + 1) + '.wav';
        if (it.samples) fs.writeFileSync(path.join(pageDir, f), wavAt(it.samples, gains[k]));
        return { version: it.version, names: it.names, label: letters[pos], file: f, sound: it.sound || null, features: it.features || null, featuresWhole: it.featuresWhole || null, scores: scoresOf(it, s.weight, fitted) };
      });
      const by = fitted ? 'fitted' : 'old';
      placed.filter((p) => p.features).sort((a, b) => b.scores[by] - a.scores[by]).forEach((p, i) => { p.rank = i + 1; });
      ot.sounds.push({ id: s.id, name: s.name, reference: s.reference, onsets: s.onsets, items: placed });
      placed.forEach((p) => {
        tsv.push([t.name, s.name, p.version, p.names.join('; '), r1(p.scores.old), r1(p.scores.whole), r1(p.scores.attack), r1(p.scores.fitted), p.rank || '', p.file].concat(FEATURES.map((k) => (p.features ? r1(p.features[k] * 100) : ''))).join('\t'));
      });
    });
    out.tables.push(ot);
  });
  fs.writeFileSync(path.join(pageDir, 'benchmark.json'), JSON.stringify(out, null, 1));
  fs.writeFileSync(path.join(pageDir, 'versions.tsv'), tsv.join('\n') + '\n');
  fs.writeFileSync(path.join(pageDir, 'index.html'), pageHtml(out));
  return out;
}
// The tables, named as the listening data names them.
const TABLE_NAMES = {
  chip: 'Chip classics', band: 'Band', orchestra: 'Orchestra', folk: 'Folk', keys: 'Keys', synth: 'Synthwave and darkwave', scifi: 'Sci-fi',
  'kit:rock': 'Rock kit', 'kit:chip': 'Chip kit', 'kit:synthwave': 'Synthwave kit', 'kit:darkwave': 'Darkwave kit', 'kit:orchestra': 'Orchestra percussion',
  'kit:hand': 'Hand percussion', 'kit:scifi': 'Sci-fi kit', 'kit:lofi': 'Lo-fi kit'
};
// Every sound with a reference, grouped as the library groups them.
function buildAll(ctx, ids, log) {
  const lib = ctx.App.presets.library;
  const familyOf = (id) => lib.families.filter((f) => f.sounds.indexOf(id) >= 0)[0];
  const groups = {};
  const add = (name, s) => { (groups[name] = groups[name] || []).push(s); };
  const soft = ['pp', 'mf'].map((l) => path.join(ctx.capture, 'instrument-refs-' + l)).filter((d) => fs.existsSync(d));
  [path.join(ctx.capture, 'instrument-refs'), path.join(ctx.capture, 'fit3-synth')].concat(soft).forEach((dir) => {
    fs.readdirSync(dir).filter((f) => /-fit\.json$/.test(f)).sort().forEach((f) => {
      const id = f.replace(/-fit\.json$/, '');
      if (ids.length && ids.indexOf(id) < 0) return;
      const t0 = Date.now();
      const s = pitchedSound(ctx, id, dir, ctx.extra && ctx.extra[id]);
      if (!s) return;
      const fam = familyOf(id);
      add(s.level !== 'ff' ? 'Played softer (' + s.level + ')' : fam ? TABLE_NAMES[fam.id] || fam.id : 'Other', s);
      log(id + ': ' + (s.items.length - 2) + ' versions, ' + Math.round((Date.now() - t0) / 1000) + ' s');
    });
  });
  const kits = path.join(ctx.capture, 'instrument-refs', 'kits');
  if (fs.existsSync(kits)) {
    fs.readdirSync(kits).filter((f) => /-fit\.json$/.test(f)).sort().forEach((f) => {
      const id = f.replace(/-fit\.json$/, '');
      if (ids.length && ids.indexOf(id) < 0 && ids.indexOf('kits') < 0) return;
      const s = drumSound(ctx, path.join(kits, f));
      if (!s) return;
      add(TABLE_NAMES['kit:' + s.kit] || s.kit + ' kit', s);
      log(s.id + ': ' + (s.items.length - 2) + ' versions');
    });
  }
  return Object.keys(groups).map((name) => ({ name: name, sounds: groups[name] }));
}
function contextOf(args) {
  const { loadApp, ROOT } = require('./app-loader.js');
  const FI = require('./fit-instrument.js');
  const App = loadApp(['analysis']);
  (0, eval)(fs.readFileSync(path.join(ROOT, 'src/presets/sound-library.js'), 'utf8') + '\n//# sourceURL=src/presets/sound-library.js');
  const opt = (n) => { const at = args.indexOf(n); return at >= 0 ? path.resolve(args[at + 1]) : null; };
  return { App: App, FI: FI, machine: App.core.machines.listed()[0].id, capture: opt('--capture') || path.join(ROOT, 'capture-out'), earlier: opt('--earlier'), page: opt('--page') };
}
const VALUED = ['--capture', '--earlier', '--page', '--marks'];
// The names the listening pages export to (a browser adds " (1)" and so on
// to a second copy).
const MARK_FILE = /^(range-scores|sample-lab-choices|benchmark-marks)( \(\d+\))?\.tsv$/;
// The pages with their own files: where their HTML is under --earlier.
const OTHER_PAGES = { 'sample-lab': 'sample-lab/listen.html' };
const linkCache = {};
// A mark of another page: its file against the real one in its row, the
// notes found by onsetsOf. -> features or null
function linkedFeatures(ctx, m) {
  const rel = OTHER_PAGES[m.page];
  if (!rel || !ctx.earlier) return null;
  const html = path.join(ctx.earlier, rel);
  if (!fs.existsSync(html)) return null;
  if (!linkCache[html]) linkCache[html] = pageLinks(fs.readFileSync(html, 'utf8'));
  const l = linkCache[html][m.sound + '|' + m.version];
  if (!l || !l.file || !l.reference) return null;
  const dir = path.dirname(html);
  const read = (f) => ctx.FI.readSound(fs.readFileSync(path.join(dir, f)));
  const A = ctx.App.analysis;
  const ours = read(l.file);
  const real = read(l.reference);
  const hReal = A.heard(A.recording([real.samples], real.rate));
  return featuresOf(A, A.heard(A.recording([ours.samples], ours.rate)), hReal, onsetsOf(hReal), OLD_WEIGHT);
}
function main(argv) {
  const args = argv.slice();
  const ctx = contextOf(args);
  const ids = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && VALUED.indexOf(args[i - 1]) >= 0));
  const log = (s) => console.log(s);
  const fittedFile = ctx.page && path.join(ctx.page, 'fitted-score.json');
  const fitted = fittedFile && readJson(fittedFile);
  const attackDir = path.join(ctx.capture, 'attack-fit');
  if (args.indexOf('--attack') >= 0) {
    fs.mkdirSync(attackDir, { recursive: true });
    const aim = fitted && fitted.enough ? (f) => scoreOf(f, fitted.weights) : null;
    [path.join(ctx.capture, 'instrument-refs'), path.join(ctx.capture, 'fit3-synth')].forEach((dir) => {
      fs.readdirSync(dir).filter((f) => /-fit\.json$/.test(f)).sort().forEach((f) => {
        const id = f.replace(/-fit\.json$/, '');
        if (ids.length && ids.indexOf(id) < 0) return;
        const cur = readJson(path.join(dir, f));
        const realFile = path.join(dir, ctx.FI.baseOf(cur.name) + '-real.wav');
        if (!cur.phrase || !fs.existsSync(realFile)) return;
        const t0 = Date.now();
        const real = ctx.FI.readSound(fs.readFileSync(realFile)).samples;
        const r = attackFit(ctx, cur.proposed.sound, phraseOfFit(ctx.FI, cur), real, { aim: aim });
        const from = currentName(ctx, id, dir, ctx.FI.baseOf(cur.name), path.join(dir, f));
        fs.writeFileSync(path.join(attackDir, id + '-attack.json'), JSON.stringify({ id: id, name: cur.name, from: from, aim: aim ? 'fitted score' : 'old and attack scores, half each', improved: r.improved, before: r.before, after: r.after, tools: r.tools, tried: r.tried, sound: r.sound, features: r.features }, null, 1));
        log(id + ': ' + (r.improved ? r.before.toFixed(1) + ' -> ' + r.after.toFixed(1) + ' ' + r.tools.map((t) => t.kind).join('+') : 'unchanged ' + r.before.toFixed(1)) + ', ' + Math.round((Date.now() - t0) / 1000) + ' s');
      });
    });
  }
  if (args.indexOf('--fit-marks') >= 0) {
    if (!ctx.page) throw new Error('--page <folder> is needed');
    const bench = readJson(path.join(ctx.page, 'benchmark.json'));
    const at = args.indexOf('--marks');
    const roots = [ctx.earlier, ctx.page, at >= 0 ? path.resolve(args[at + 1]) : null].filter(Boolean);
    const files = [];
    const walk = (d, depth) => {
      if (depth > 3 || !fs.existsSync(d)) return;
      fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
        const p = path.join(d, e.name);
        if (e.isDirectory()) walk(p, depth + 1);
        else if (MARK_FILE.test(e.name) && files.indexOf(p) < 0) files.push(p);
      });
    };
    roots.forEach((r) => walk(r, 0));
    const marks = [];
    files.forEach((f) => { const m = parseMarks(fs.readFileSync(f, 'utf8'), path.basename(f).replace(/ \(\d+\)/, '')); log(f + ': ' + m.length + ' marks'); m.forEach((x) => marks.push(x)); });
    const linked = (m) => linkedFeatures(ctx, m);
    const matched = matchMarks(marks, bench, linked);
    const result = fitMarks(matched.rows);
    result.files = files;
    result.marks = marks.length;
    result.unmatched = matched.unmatched;
    result.realMarks = matched.real;
    result.made = new Date().toISOString();
    fs.writeFileSync(fittedFile, JSON.stringify(result, null, 1));
    if (!result.enough) { log('not fitted: ' + result.needs + '. Mark files looked for: ' + MARK_FILE + ' under ' + roots.join(', ')); return; }
    rerank(bench, result.weights);
    bench.weights.fitted = result.weights;
    bench.fitted = 'Fitted to ' + result.n + ' marks over ' + result.sounds + ' sounds: on sounds left out it follows the marks with r ' + result.cv.fitted.r + ' (old weights ' + result.cv.old.r + ').';
    fs.writeFileSync(path.join(ctx.page, 'benchmark.json'), JSON.stringify(bench, null, 1));
    fs.writeFileSync(path.join(ctx.page, 'index.html'), pageHtml(bench));
    log(bench.fitted);
    log('weights: ' + JSON.stringify(result.weights));
  }
  if (args.indexOf('--build') >= 0) {
    if (!ctx.page) throw new Error('--page <folder> is needed');
    ctx.extra = {};
    if (fs.existsSync(attackDir)) {
      fs.readdirSync(attackDir).filter((f) => /-attack\.json$/.test(f)).forEach((f) => {
        const j = readJson(path.join(attackDir, f));
        if (j.improved) ctx.extra[j.id] = [{ version: 'attack fit (2 Dec)', sound: j.sound }];
      });
    }
    const tables = buildAll(ctx, ids, log);
    const out = writePage(ctx.page, tables, new Date().toISOString().slice(0, 10), null);
    log(out.tables.map((t) => t.name + ': ' + t.sounds.length).join(', '));
    ['old', 'attack'].forEach((by) => log('top ' + by + ' score by version: ' + topsByVersion(out, by).map((x) => x.version + ' ' + x.sounds).join(', ')));
  }
}
if (require.main === module) main(process.argv.slice(2));

module.exports = {
  VERSION_SOURCES, phraseOfFit, pitchedSound, drumSound, scoresOf, topsByVersion, writePage, buildAll, contextOf,
  byLoudness, atLoudness, LOUDNESS_UP_TO, levelOf,
  attackTools, withTool, attackFit, startClicks, matchMarks, rerank, RANGE_PAGE, MARK_FILE, linkedFeatures,
  ATTACK_S, OLD_WEIGHT, DRUM_WEIGHT, FEATURES, ANCHOR, PEAK_MOST, TARGET_RMS, MIN_MARKS, MIN_SOUNDS,
  versionsOf, hissOf, attackParts, featuresOf, scoreOf, oldScore, attackScore, onsetsOf, loudnessOf, gainsFor, wavAt, blindOrder,
  parseMarks, pageLinks, fitMarks, pageHtml
};
