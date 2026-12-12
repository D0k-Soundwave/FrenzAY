// SPDX-License-Identifier: GPL-3.0-or-later
// Measures the time the game build of the compact player takes on every
// frame of every test song, in the test-only Z80 core, next to what the
// app's own twin of the player does on that frame (the steps it counts
// through playCompact's cost callback). Fits the T-states of each step by
// least squares and prints them with the largest amount the fit falls
// short of a measured frame. src/formats/game.js keeps the figures printed
// here; tests/players/game-time.test.js checks them on every run.
// A measuring tool only.
//
//   node scripts/measure-game-time.js
'use strict';

const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
process.chdir(ROOT);
const { load } = require('../tests/helpers/harness.js');
const z80 = require('../tests/helpers/z80-harness.js');

const App = load('src/formats/pt3.js');
load('src/formats/compact.js');
load('src/players/index.js');
load('src/players/game-bin.js');
const core = App.core;
const players = App.players;

const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];
const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();
const RARE = [0xe1, 0xe2, 0xe3, 0xe4, 0xe5];

function songs() {
  const out = FIXTURES.map((n) => [n, JSON.parse(readFileSync(`tests/golden/fixtures/${n}.song.json`, 'utf8'))]);
  for (const f of PT3) out.push([f, App.formats.importPT3(readFileSync('tests/golden/pt3/' + f)).song]);
  return out;
}

// Every frame of every song the player can hold: { name, machine, t, steps }.
function measure(key) {
  const rows = [];
  for (const [name, song0] of songs()) {
    for (const machine of ['ZX128', 'PENTAGON']) {
      const song = JSON.parse(JSON.stringify(song0));
      song.target.machine = machine;
      song.target.clock = core.CLOCKS[machine];
      const built = App.formats.buildCompact(song, { target: machine });
      if (!built.ok) continue;
      if (key === 'compactLite' && built.report.effects.some((e) => RARE.includes(e))) continue;
      const count = built.frames.length * 2;
      const steps = [];
      let cur = null;
      App.formats.playCompact(built.data, count, null, (n) => {
        if (n === 'frame') { cur = {}; steps.push(cur); }
        if (cur) cur[n] = (cur[n] || 0) + 1;
      });
      const p = players.game[key];
      const origin = 32768;
      const work = Math.ceil((origin + p.size + built.data.length) / 256) * 256;
      const m = z80.createMachine({ model: machine === 'ZX128' ? '128k' : 'pentagon' });
      m.load(origin, players.placeGame(p, origin, work));
      m.load(origin + p.labels.song, built.data);
      const run = z80.playFrames(m, { start: origin, play: origin + 3, frames: count });
      run.calls.forEach((c, i) => rows.push({ name, machine, t: c.tstates, steps: steps[i] }));
    }
  }
  return rows;
}

// Least squares with every coefficient kept at 0 or above (active set).
function fit(rows, names) {
  let active = names.slice();
  for (;;) {
    const n = active.length;
    const A = Array.from({ length: n }, () => new Float64Array(n));
    const b = new Float64Array(n);
    for (const r of rows) {
      const x = active.map((k) => r.steps[k] || 0);
      for (let i = 0; i < n; i++) {
        if (!x[i]) continue;
        b[i] += x[i] * r.t;
        for (let j = 0; j < n; j++) A[i][j] += x[i] * x[j];
      }
    }
    for (let i = 0; i < n; i++) A[i][i] += 1e-6;
    // Gaussian elimination.
    const M = A.map((row, i) => Array.from(row).concat([b[i]]));
    for (let c = 0; c < n; c++) {
      let piv = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
      [M[c], M[piv]] = [M[piv], M[c]];
      for (let r = 0; r < n; r++) {
        if (r === c || !M[c][c]) continue;
        const f = M[r][c] / M[c][c];
        for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
      }
    }
    const coef = {};
    active.forEach((k, i) => { coef[k] = M[i][i] ? M[i][n] / M[i][i] : 0; });
    const negative = active.filter((k) => coef[k] < 0);
    if (!negative.length) return coef;
    active = active.filter((k) => coef[k] >= 0);
  }
}

function report(key) {
  const rows = measure(key);
  const names = [...new Set(rows.flatMap((r) => Object.keys(r.steps)))].sort();
  const raw = fit(rows, names);
  const coef = {};
  for (const k of names) coef[k] = Math.round(raw[k] || 0);
  let short = 0;
  let over = 0;
  let worst = { t: 0 };
  for (const r of rows) {
    const e = names.reduce((n, k) => n + coef[k] * (r.steps[k] || 0), 0);
    short = Math.max(short, r.t - e);
    over = Math.max(over, e - r.t);
    if (r.t > worst.t) worst = r;
  }
  console.log(`${key}: ${rows.length} frames; slowest measured ${worst.t} T (${worst.name}, ${worst.machine}); ` +
    `the fit falls short by at most ${Math.round(short)} T and is over by at most ${Math.round(over)} T`);
  console.log('  ' + JSON.stringify(coef));
  return { coef, short: Math.ceil(short) };
}

if (require.main === module) {
  report('compact');
  report('compactLite');
}
module.exports = { measure, fit, report };
