// SPDX-License-Identifier: GPL-3.0-or-later
// True tempo (EDT-020, EXP-008, EXP-012): what a tempo costs in the real
// exports, with the run of speeds the sequencer picks (fitted to the
// song's blocks, compact-player-spec.md 17.2.1), against the song at the
// nearest whole speed. Measured only; nothing is written.
//
// For each shipped song with a tempo of its own, on the 128K and the
// Pentagon: the speeds, the tempo error, the drift over 3 minutes, the PT3
// bytes and its patterns against positions, the compact form's bytes with
// the speed pattern item #ED (17.1) and with #E6 on each changing row, and
// the .xay file's bytes.
//
//   node scripts/measure-tempo-runs.js
'use strict';
const { load } = require('../tests/helpers/harness.js');
const App = load('src/ui/start-model.js');
load('src/presets/songs.js');
load('src/formats/pt3.js');
load('src/formats/pt3-fit.js');
load('src/formats/compact.js');
load('src/formats/compact-fit.js');
load('src/formats/player-build.js');
const core = App.core;
const F = App.formats;
const model = App.ui.startModel;

// The drift is given over 3 minutes of music [A: a typical song length].
const DRIFT_SECONDS = 180;

const mean = (run) => run.reduce((a, b) => a + b, 0) / run.length;
// Signed: above zero, the song plays slower than asked (beats late).
const error = (run, exact) => mean(run) / exact - 1;
const pct = (e) => (e >= 0 ? '+' : '') + (100 * e).toFixed(3) + '%';
const drift = (e) => (e >= 0 ? '+' : '') + Math.round(DRIFT_SECONDS * e * 1000) + ' ms';

function nearest(song) {
  const s = JSON.parse(JSON.stringify(song));
  s.speed = App.ui.writeTools.nearestTempo(s, s.bpm).speed;
  delete s.bpm;
  return s;
}
function pt3(song) {
  const r = F.exportPT3(song);
  if (!r.ok) return { text: 'not PT3', pats: '' };
  const p = F.parsePT3(r.bytes);
  return { text: String(r.bytes.length), pats: new Set(p.positions).size + ' / ' + p.positions.length };
}
function compact(song, machine, form) {
  const o = { target: machine, lineStarts: true };
  if (form) o.tempoForm = form;
  const r = F.buildCompact(song, o);
  return r.ok ? String(r.data.length) : 'refused';
}
function xay(song, machine) {
  const r = F.exportXay(song, { target: machine });
  return r.ok ? String(r.bytes.length) : 'refused';
}

function line(def, machine, blocks, way, s, speeds, exact) {
  const p = pt3(s);
  const e = error(speeds, exact);
  const shown = speeds.length <= 8 ? speeds.join(' ') : speeds.length + ' speeds (' + Math.min(...speeds) + ' and ' + Math.max(...speeds) + ')';
  const near = way === 'nearest whole speed';
  return `| ${def.id} | ${machine} | ${blocks.join(', ')} | ${way} | ${shown} | ${pct(e)} | ${drift(e)} | ${p.text} | ${p.pats} | ${near ? '-' : compact(s, machine, 'items')} | ${compact(s, machine, near ? null : 'plain')} | ${xay(s, machine)} |`;
}

const notes = [];
const lines = [];
for (const machine of ['ZX128', 'PENTAGON']) {
  for (const def of [App.presets.songs.demo].concat(App.presets.songs.examples)) {
    const song = model.buildSong(def);
    song.target.machine = machine;
    song.target.clock = core.CLOCKS[machine];
    if (typeof song.bpm !== 'number') { notes.push(machine + ' ' + def.id + ': no tempo of its own (plain speeds); not measured'); continue; }
    if (core.usesTempo(Object.assign({}, song, { bpm: undefined }))) { notes.push(machine + ' ' + def.id + ': changes tempo within the song; not measured'); continue; }
    const exact = core.exactFrames(song, song.bpm);
    const run = core.tempoSpeeds(song, song.bpm);
    if (run.length === 1) { notes.push(machine + ' ' + def.id + ': ' + song.bpm + ' bpm is a whole ' + run[0] + ' frames a step; nothing grows'); continue; }
    song.speed = run[0];
    const blocks = [...new Set(song.positions.map((p) => song.patterns[p].rows))];
    const near = nearest(song);
    lines.push(line(def, machine, blocks, 'nearest whole speed', near, [near.speed], exact));
    lines.push(line(def, machine, blocks, 'true, fitted to the blocks', song, run, exact));
  }
}
console.log('| Song | Machine | Blocks (rows) | Way | Speeds | Tempo error | Drift over 3 min | PT3 bytes | PT3 patterns / positions | Compact, #ED | Compact, #E6 | .xay bytes |');
console.log('|---|---|---|---|---|---|---|---|---|---|---|---|');
lines.forEach((l) => console.log(l));
notes.forEach((n) => console.log('- ' + n));
