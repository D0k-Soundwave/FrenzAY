// SPDX-License-Identifier: GPL-3.0-or-later
// True tempo (EDT-020): for each song shipped (the demo and the example
// songs), how far its beat drifts from the tempo asked for over 30 seconds,
// played at the nearest whole speed (as before) and played true, and the
// size of its PT3 export each way, on the 128K and the Pentagon.
//
//   node scripts/measure-true-tempo.js
'use strict';
const { load } = require('../tests/helpers/harness.js');
const App = load('src/ui/start-model.js');
load('src/presets/songs.js');
load('src/formats/pt3.js');
load('src/formats/pt3-fit.js');
const core = App.core;
const model = App.ui.startModel;
const SECONDS = 30;

// The drift at the last step starting within 30 s: when it starts, less
// when the tempo asked for would start it, in ms.
function drift(song, bpm) {
  const r = core.sequenceSong(song);
  const rate = core.rateOf(song);
  const step = 60 / (bpm * (song.rowsPerBeat || 4));
  let last = null;
  r.rows.forEach((row, i) => { if (row.frame / rate <= SECONDS) last = { i, t: row.frame / rate }; });
  return Math.round((last.t - last.i * step) * 1000);
}
function before(song) {
  const s = JSON.parse(JSON.stringify(song));
  if (typeof s.bpm === 'number') { s.speed = App.ui.writeTools.nearestTempo(s, s.bpm).speed; delete s.bpm; }
  return s;
}
const defs = [App.presets.songs.demo].concat(App.presets.songs.examples);
console.log('| Song | Machine | Tempo | Speeds | Drift at 30 s, before | after | PT3 bytes, before | after |');
console.log('|---|---|---|---|---|---|---|---|');
for (const def of defs) {
  for (const machine of ['ZX128', 'PENTAGON']) {
    const song = model.buildSong(def);
    song.target.machine = machine;
    song.target.clock = core.CLOCKS[machine];
    if (typeof song.bpm === 'number') { song.speed = core.tempoSpeeds(song, song.bpm)[0]; }
    const bpm = typeof song.bpm === 'number' ? song.bpm : def.tempo;
    const old = before(song);
    const pa = core.formatsLoaded !== false ? App.formats.exportPT3(old) : null;
    const pb = App.formats.exportPT3(song);
    const size = (p) => (p && p.ok ? p.bytes.length : 'no (' + (p && (p.issues && p.issues[0] || p.error || '')).toString().slice(0, 40) + ')');
    const speeds = typeof song.bpm === 'number' ? core.tempoSpeeds(song, song.bpm).join(' ') : 'its own';
    console.log(`| ${def.id} | ${machine} | ${bpm} | ${speeds} | ${drift(old, bpm)} | ${drift(song, bpm)} | ${size(pa)} | ${size(pb)} |`);
  }
}
