// SPDX-License-Identifier: GPL-3.0-or-later
// Measures the clicks of the shipped songs (the demo and the thirteen
// examples) without and with the machine's output stage (machines.js,
// `output`): the same register frames rendered twice, mono, at 44,100 a
// second. A dev tool: nothing here is shipped.
//
//   node scripts/measure-clicks.js [--out <file.json>]
//
// For each song, both ways:
//   steps     the largest step from one sample to the next, over the song,
//             as a multiple of the song's own loudness (RMS)
//   onset     the mean, over every note start (a channel going from level
//             0 to sounding), of the largest step in the 5 ms after it [A:
//             the edge window of scripts/wave-checks.js], as a multiple of
//             the song's RMS
//   onsetHf   the mean energy above 5 kHz in those 5 ms windows, a sample,
//             as a multiple of the song's mean square
//   hfShare   the share of the whole song's energy above 5 kHz
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { loadApp } = require('./app-loader.js');
const W = require('./wave-checks.js');

const RATE = 44100;

function loadSongs() {
  const App = loadApp(['formats']);
  const run = (rel) => (0, eval)(fs.readFileSync(path.join(__dirname, '..', rel), 'utf8'));
  ['src/ui/simple-model.js', 'src/ui/roll-model.js', 'src/ui/write-tools-model.js', 'src/ui/drum-model.js', 'src/ui/chord-model.js',
    'src/presets/part-sounds.js', 'src/presets/sound-library.js', 'src/ui/sounds-model.js', 'src/presets/beats.js', 'src/presets/chord-sets.js',
    'src/presets/styles.js', 'src/presets/songs.js', 'src/ui/start-model.js'].forEach((f) => { if (!App.files.start.includes(f)) run(f); });
  return App;
}

function totalHfShare(x) {
  const len = 4096;
  let hf = 0;
  let all = 0;
  for (let a = 0; a + len <= x.length; a += len) {
    const s = W.spectrum(x, a, len, RATE, len);
    for (let k = 0; k < s.power.length; k++) { all += s.power[k]; if (k * s.binHz >= W.HF_HZ) hf += s.power[k]; }
  }
  return all > 0 ? hf / all : 0;
}
// The sample of every note start: a channel from level 0 (or no tone and
// no noise) to sounding.
function onsets(frames, rate) {
  const out = [];
  const was = [false, false, false];
  frames.forEach((r, f) => {
    for (let c = 0; c < 3; c++) {
      const level = r[8 + c] & 0x10 ? 15 : r[8 + c] & 15;
      const on = level > 0 && (((r[7] >> c) & 1) === 0 || ((r[7] >> (c + 3)) & 1) === 0);
      if (on && !was[c]) out.push(Math.round((f * RATE) / rate));
      was[c] = on;
    }
  });
  return out;
}
function measureSamples(x, starts) {
  let ss = 0;
  for (let i = 0; i < x.length; i++) ss += x[i] * x[i];
  const ms = ss / x.length;
  const rms = Math.sqrt(ms) || 1e-12;
  let top = 0;
  for (let i = 1; i < x.length; i++) top = Math.max(top, Math.abs(x[i] - x[i - 1]));
  const w = Math.round(W.EDGE * RATE);
  let step = 0;
  let hf = 0;
  let n = 0;
  starts.forEach((onset) => {
    // From a millisecond before the start, so its first jump is inside.
    const at = Math.max(0, onset - Math.round(0.001 * RATE));
    if (at + w >= x.length) return;
    let m = 0;
    for (let i = Math.max(1, at); i < at + w; i++) m = Math.max(m, Math.abs(x[i] - x[i - 1]));
    step += m;
    hf += W.hfRate(x, at, w, RATE);
    n++;
  });
  const r3 = (v) => Math.round(v * 1000) / 1000;
  return { steps: r3(top / rms), onset: r3(n ? step / n / rms : 0), onsetHf: r3(n ? hf / n / ms : 0), hfShare: Math.round(totalHfShare(x) * 100000) / 100000 };
}

function main(argv) {
  const App = loadSongs();
  const core = App.core;
  const defs = [App.presets.songs.demo].concat(App.presets.songs.examples);
  const rows = defs.map((def) => {
    const song = App.ui.startModel.buildSong(def);
    const seq = core.sequenceSong(song);
    const frames = seq.chips[0];
    const o = Object.assign({}, core.soundOf(song), { sampleRate: RATE, stereo: 'MONO' });
    const before = App.engine.renderOffline(frames, Object.assign({}, o, { output: { lowPassHz: 0 } })).left;
    const after = App.engine.renderOffline(frames, o).left;
    const starts = onsets(frames, o.rate);
    const row = { title: def.title, machine: song.target.machine, lowPassHz: App.engine.mixerOptions(o, 1).lowPassHz, noteStarts: starts.length, before: measureSamples(before, starts), after: measureSamples(after, starts) };
    console.log(def.title + ': steps ' + row.before.steps + ' -> ' + row.after.steps + ', onset ' + row.before.onset + ' -> ' + row.after.onset + ', onsetHf ' + row.before.onsetHf + ' -> ' + row.after.onsetHf + ', hfShare ' + row.before.hfShare + ' -> ' + row.after.hfShare);
    return row;
  });
  const i = argv.indexOf('--out');
  if (i >= 0) fs.writeFileSync(argv[i + 1], JSON.stringify({ measured: new Date().toISOString().slice(0, 10), rate: RATE, songs: rows }, null, 2));
  return rows;
}

if (require.main === module) main(process.argv.slice(2));
module.exports = { onsets, measureSamples };
