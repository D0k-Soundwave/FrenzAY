// SPDX-License-Identifier: GPL-3.0-or-later
// Measures what each switch of the compact player saves in time (the player
// trimmed to the song, EXP-011, roadmap M5.9), so the time model of
// src/formats/game.js stays close to a trimmed player and never below it.
//
// For every test song, the game build is run in the test-only Z80 core
// whole, with each switch the song allows on its own, with all of them,
// and with random sets of them. Each frame's T-states are set beside the
// whole player's time model for that frame and the steps the app's twin of
// the player counts (playCompact's cost callback). What a switch saves on
// each step is fitted by least squares, kept at 0 or above; the figures
// are printed for game.js (GAME_TRIM_COST), with the most the model then
// falls short of a measured frame and the most it is over.
// A measuring tool only.
//
//   node scripts/measure-trim-time.js [cache.json]   (the measurements kept in
//                                                    the file given, to fit again)
'use strict';

const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
process.chdir(ROOT);
const { load } = require('../tests/helpers/harness.js');
const z80 = require('../tests/helpers/z80-harness.js');

const App = load('src/formats/game.js');
const F = App.formats;

const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];
const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();

function songs() {
  const out = FIXTURES.map((n) => [n, JSON.parse(readFileSync(`tests/golden/fixtures/${n}.song.json`, 'utf8'))]);
  for (const f of PT3) out.push([f, F.importPT3(readFileSync('tests/golden/pt3/' + f)).song]);
  return out;
}

let seed = 77;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

// Each song: { name, steps: the steps counted on each frame, base: the
// whole player's model of each frame, builds: [{ on: switches, t: the
// T-states measured on each frame }] }.
function measure() {
  const out = [];
  for (const [name, song] of songs()) {
    const built = F.buildCompact(song, { target: 'ZX128' });
    if (!built.ok) continue;
    const uses = F.compactUses(built.data);
    const events = uses.events;
    const allowed = F.compactSwitches(uses, { game: true, events });
    const count = built.frames.length * 2;
    const steps = [];
    let cur = null;
    F.playCompact(built.data, count, null, (n) => {
      if (n === 'frame') { cur = {}; steps.push(cur); }
      if (cur) cur[n] = (cur[n] || 0) + 1;
    });
    const base = F.gameFrameTimes('compact' + (events ? 'Events' : ''), built.data, count);
    const sets = [[], allowed.slice()];
    allowed.forEach((x) => sets.push([x]));
    for (let k = 0; k < 6; k++) sets.push(allowed.filter(() => rnd() < 0.5));
    const builds = sets.map((on) => {
      const bd = F.buildPlayer('compact', { game: true, events, switches: on, origin: 32768, work: 0xc000 });
      const m = z80.createMachine({ model: '128k' });
      m.load(32768, bd.bytes);
      m.load(32768 + bd.labels.song, built.data);
      const run = z80.playFrames(m, { start: 32768, play: 32768 + 3, frames: count });
      return { on, t: run.calls.map((c) => c.tstates) };
    });
    out.push({ name, steps, base, builds });
    process.stderr.write(name + ': ' + sets.length + ' builds' + String.fromCharCode(10));
  }
  return out;
}

// Non-negative least squares over the (switch, step) pairs that occur,
// from the normal equations summed song by song (the steps of a frame are
// the same in every build of a song), by coordinate descent.
function fit(data) {
  const ids = new Map();
  const id = (sw, k) => { const key = sw + '|' + k; if (!ids.has(key)) ids.set(key, ids.size); return ids.get(key); };
  const entries = [];
  for (const song of data) {
    const names = [...new Set(song.steps.flatMap((f) => Object.keys(f)))];
    const M = names.map(() => new Float64Array(names.length));
    for (const f of song.steps) {
      const c = names.map((k) => f[k] || 0);
      for (let i = 0; i < c.length; i++) if (c[i]) for (let j = 0; j < c.length; j++) M[i][j] += c[i] * c[j];
    }
    for (const b of song.builds) {
      if (!b.on.length) continue;
      const v = new Float64Array(names.length);
      song.steps.forEach((f, fi) => { const y = song.base[fi] - b.t[fi]; names.forEach((k, i) => { if (f[k]) v[i] += f[k] * y; }); });
      entries.push({ names, M, v, on: b.on, ids: b.on.map((sw) => names.map((k) => id(sw, k))) });
    }
  }
  const n = ids.size;
  const A = Array.from({ length: n }, () => new Float64Array(n));
  const rhs = new Float64Array(n);
  for (const e of entries) {
    for (let a = 0; a < e.on.length; a++) {
      for (let i = 0; i < e.names.length; i++) {
        const r = e.ids[a][i];
        rhs[r] += e.v[i];
        for (let c = 0; c < e.on.length; c++) for (let j = 0; j < e.names.length; j++) A[r][e.ids[c][j]] += e.M[i][j];
      }
    }
  }
  const x = new Float64Array(n);
  const g = Float64Array.from(rhs);           // rhs - A x
  for (let sweep = 0; sweep < 3000; sweep++) {
    let moved = 0;
    for (let i = 0; i < n; i++) {
      if (!A[i][i]) continue;
      const nx = Math.max(0, x[i] + g[i] / A[i][i]);
      const d = nx - x[i];
      if (!d) continue;
      x[i] = nx;
      moved = Math.max(moved, Math.abs(d));
      const col = A[i];
      for (let j = 0; j < n; j++) g[j] -= d * col[j];
    }
    if (moved < 1e-4) break;
  }
  const coef = {};
  for (const [key, i] of ids) coef[key] = x[i];
  return coef;
}

function main() {
  const cache = process.argv[2];
  let data;
  if (cache && require('node:fs').existsSync(cache)) data = JSON.parse(readFileSync(cache, 'utf8'));
  else {
    data = measure();
    if (cache) require('node:fs').writeFileSync(cache, JSON.stringify(data));
  }
  const fitted = fit(data);
  // The savings do not add up exactly where switches leave out the same
  // code, so they are scaled down by the largest share that keeps the model
  // within SHORT T-states of every measured frame [the base model itself
  // falls short by at most 65 T; game.js's margin is 150].
  const SHORT = 100;
  const shortAt = (scale) => {
    let worst = 0;
    for (const song of data) {
      for (const b of song.builds) {
        song.steps.forEach((f, fi) => {
          let e = song.base[fi];
          for (const sw of b.on) for (const [k, c] of Object.entries(f)) e -= c * Math.floor(scale * (fitted[sw + '|' + k] || 0));
          worst = Math.max(worst, b.t[fi] - e);
        });
      }
    }
    return worst;
  };
  let scale = 1;
  while (scale > 0 && shortAt(scale) > SHORT) scale = Math.round((scale - 0.02) * 100) / 100;
  console.log('savings scaled by ' + scale);
  const raw = {};
  for (const [key, v] of Object.entries(fitted)) raw[key] = scale * v;
  // Rounded down: a saving taken as smaller keeps the model above the player.
  const table = {};
  for (const [key, v] of Object.entries(raw)) {
    const [sw, k] = key.split('|');
    const t = Math.floor(v);
    if (t <= 0) continue;
    (table[sw] = table[sw] || {})[k] = t;
  }
  let short = 0;
  let over = 0;
  let worst = '';
  let frames = 0;
  for (const song of data) {
    for (const b of song.builds) {
      song.steps.forEach((f, fi) => {
        let e = song.base[fi];
        for (const sw of b.on) for (const [k, c] of Object.entries(f)) e -= c * ((table[sw] && table[sw][k]) || 0);
        const t = b.t[fi];
        frames++;
        if (t - e > short) { short = t - e; worst = song.name + ', ' + (b.on.join(' ') || 'whole'); }
        over = Math.max(over, e - t);
      });
    }
  }
  console.log(frames + ' frames; the model falls short of a measured frame by at most ' + Math.round(short) + ' T (' + worst +
    ') and is over by at most ' + Math.round(over) + ' T');
  const sorted = {};
  Object.keys(table).sort().forEach((sw) => { sorted[sw] = {}; Object.keys(table[sw]).sort().forEach((k) => { sorted[sw][k] = table[sw][k]; }); });
  console.log(JSON.stringify(sorted));
}

if (require.main === module) main();
module.exports = { measure, fit };
