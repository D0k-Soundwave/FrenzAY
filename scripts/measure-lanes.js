// SPDX-License-Identifier: GPL-3.0-or-later
// Measures the time the compact player's lane code takes (compact-player-
// spec.md 18.4), so the time model of src/formats/game.js counts lane
// sounds and never falls below the player, and finds the worst case the
// spec asks for: three channels, each on a sound with all six lanes.
//
// Songs of lane sounds (random lanes, lengths, loops, holds and keeps, and
// the worst case) are exported in the compact form, and the game build
// trimmed to each is run in the test-only Z80 core. Each frame's T-states
// are set beside the time model's for that frame and the lane steps the
// app's twin of the player counts; the T-states of each lane step are
// fitted by least squares, then 'lanes' is raised by the most the model
// still falls short, so it never does. Prints the figures for game.js
// (XAY_COST.items) and the slowest frames.
// A measuring tool only.
//
//   node scripts/measure-lanes.js
'use strict';

const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
process.chdir(ROOT);
const { load } = require('../tests/helpers/harness.js');
const z80 = require('../tests/helpers/z80-harness.js');
const { songWith } = require('../tests/helpers/compact-songs.js');

const App = load('src/formats/game.js');
load('src/formats/player-build.js');
const F = App.formats;
const core = App.core;
const STEPS = ['lanes', 'lane-volume', 'lane-switches', 'lane-pitch', 'lane-noise', 'lane-buzz', 'lane-shape', 'lane-again'];

let seed = 1234;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const pick = (n) => Math.floor(rnd() * n);

function randomLane(name, full) {
  const n = full ? 64 : 1 + pick(12);
  const steps = [];
  for (let i = 0; i < n; i++) {
    if (name === 'volume') steps.push({ volume: pick(16), slide: [-1, 0, 1][pick(3)] });
    else if (name === 'switches') steps.push({ tone: rnd() < 0.7, noise: rnd() < 0.4, buzz: rnd() < 0.5, restart: rnd() < 0.2 });
    else if (name === 'pitch') steps.push(pick(400) - 200);
    else if (name === 'noise') steps.push(pick(32) - 16);
    else if (name === 'buzz') steps.push(pick(256) - 128);
    else steps.push(rnd() < 0.5 ? null : 8 + pick(7));
  }
  const lane = rnd() < 0.3 ? { steps, hold: true } : { steps, loop: pick(n) };
  if (['pitch', 'noise', 'buzz'].indexOf(name) !== -1 && rnd() < 0.5) lane.keep = true;
  return lane;
}
function randomLanes(full) {
  const lanes = {};
  core.LANES.forEach((name) => { if (full || rnd() < 0.6) lanes[name] = randomLane(name, full); });
  lanes.shape = lanes.shape || { steps: [null, 9], loop: 0 };
  return lanes;
}
// Notes on all three channels, the buzz on, a row read on every frame.
function songOf(lanes, speed) {
  const env = { shape: 10, period: 200 };
  const cells = { A: {}, B: {}, C: {} };
  for (let r = 0; r < 32; r += 4) {
    cells.A[r] = { note: 40 + r % 12, sample: 1, envelope: env };
    cells.B[r + 1] = { note: 55 + r % 7, sample: 1, noise: r % 32 };
    cells.C[r + 2] = { note: 64 + r % 5, sample: 1, envelope: env };
  }
  return songWith(core, cells, { rows: 32, speed, samples: [{ name: 'l', lanes }] });
}

function measure(song) {
  const built = F.buildCompact(song, { target: 'ZX128' });
  if (!built.ok || !built.report.lanes) return null;
  const uses = F.compactUses(built.data);
  const switches = F.compactSwitches(uses, { game: true, events: false }).concat(F.compactItems(uses));
  const p = F.buildPlayer('compact', { switches, game: true, events: false, origin: 32768, work: 0xc000 });
  const m = z80.createMachine({ model: '128k' });
  m.load(p.origin, p.bytes);
  m.load(p.origin + p.labels.song, built.data);
  const count = built.frames.length;
  const run = z80.playFrames(m, { start: p.origin, play: p.origin + 3, frames: count });
  const model = F.gameFrameTimes(p, built.data, count);
  const counts = [];
  F.playCompact(built.data, count, null, (step) => {
    if (step === 'frame') counts.push(STEPS.map(() => 0));
    const i = STEPS.indexOf(step);
    if (i >= 0 && counts.length) counts[counts.length - 1][i]++;
  });
  return run.calls.map((c, i) => ({ t: c.tstates, model: model[i], counts: counts[i] }));
}

// Least squares by the normal equations, solved by Gauss-Jordan.
function fit(rows) {
  const k = STEPS.length;
  const a = [];
  for (let i = 0; i < k; i++) a.push(new Array(k + 1).fill(0));
  rows.forEach((r) => {
    for (let i = 0; i < k; i++) {
      for (let j = 0; j < k; j++) a[i][j] += r.counts[i] * r.counts[j];
      a[i][k] += r.counts[i] * (r.t - r.model);
    }
  });
  for (let i = 0; i < k; i++) a[i][i] += 1e-6;
  for (let c = 0; c < k; c++) {
    let p = c;
    for (let r = c + 1; r < k; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    [a[c], a[p]] = [a[p], a[c]];
    for (let r = 0; r < k; r++) {
      if (r === c || !a[c][c]) continue;
      const f = a[r][c] / a[c][c];
      for (let j = c; j <= k; j++) a[r][j] -= f * a[c][j];
    }
  }
  return a.map((row, i) => (row[i] ? Math.max(0, Math.round(row[k] / row[i])) : 0));
}

function main() {
  const rows = [];
  let worst = { t: 0 };
  for (let n = 0; n < 40; n++) {
    const full = n < 4;
    const song = songOf(randomLanes(full), full ? 1 : 1 + pick(4));
    const got = measure(song);
    if (!got) continue;
    got.forEach((r) => { rows.push(r); if (r.t > worst.t) worst = { t: r.t, full, song: n }; });
  }
  const costs = fit(rows.filter((r) => r.counts[0] > 0));
  let short = 0;
  let over = 0;
  rows.forEach((r) => {
    const add = r.counts.reduce((s, c, i) => s + c * costs[i], 0);
    short = Math.max(short, r.t - (r.model + add));
    over = Math.max(over, r.model + add - r.t);
  });
  costs[0] += Math.max(0, Math.ceil(short));
  console.log('frames measured: ' + rows.length);
  console.log('lane steps (T): ' + STEPS.map((s, i) => s + ' ' + costs[i]).join(', '));
  console.log('the fit fell short by at most ' + Math.ceil(short) + ' T (added to lanes); over by at most ' + Math.ceil(over) + ' T');
  console.log('slowest frame: ' + worst.t + ' T (' + (worst.full ? 'three channels of six 64-step lanes' : 'random lanes') + '), ' +
    (100 * worst.t / 70908).toFixed(2) + '% of a 128K frame');
}

if (require.main === module) main();
