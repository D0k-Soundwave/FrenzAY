// SPDX-License-Identifier: GPL-3.0-or-later
// Bar sharing (EXP-008): the PT3 and .xay bytes of each shipped song on
// the 128K and the Pentagon, and of the Copy a whole song theme songs
// where their recordings are given, with each block written whole
// (bars: false) and with repeated bars stored once (the exporters'
// default); the way kept, and that the song itself is unchanged. Measured
// only; nothing is written.
//
//   node scripts/measure-bar-sharing.js [recordings folder]
//
// The folder holds <theme>-real.wav as scripts/convert-recordings.js reads it.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const n = (r) => (r && r.ok ? String(r.bytes.length) : 'no');
const way = (r, kept) => (r && r.ok && kept ? kept : '-');

function row(App, name, machine, song) {
  const F = App.formats;
  const before = JSON.stringify(song);
  const tryIt = (f) => { try { return f(); } catch (e) { return { ok: false, error: e.message }; } };
  const p0 = tryIt(() => F.exportPT3(song, { bars: false }));
  const p1 = tryIt(() => F.exportPT3(song));
  const x0 = tryIt(() => F.exportXay(song, { target: machine, bars: false }));
  const x1 = tryIt(() => F.exportXay(song, { target: machine }));
  const kept = x1.ok && x1.items.indexOf('bars') !== -1 ? x1.built.report.bars : null;
  const same = JSON.stringify(song) === before ? 'unchanged' : 'CHANGED';
  return `| ${name} | ${machine} | ${n(p0)} | ${n(p1)} | ${way(p1, p1.ok && p1.report && p1.report.bars)} | ${n(x0)} | ${n(x1)} | ${way(x1, kept)} | ${same} |`;
}

function main(argv) {
  const tool = require('./convert-recordings.js');
  const App = tool.loadForTool();
  App.files.onDemand.export.filter((rel) => /\.js$/.test(rel) && !/^src\/ui\//.test(rel)).forEach((rel) => {
    (0, eval)(fs.readFileSync(path.join(__dirname, '..', rel), 'utf8') + '\n//# sourceURL=' + rel);
  });
  // The shipped songs and the Start stage's song maker, as its group loads them.
  ['src/presets/beats.js', 'src/presets/chord-sets.js', 'src/presets/styles.js', 'src/presets/songs.js', 'src/ui/sounds-model.js', 'src/ui/start-model.js'].forEach((rel) => {
    (0, eval)(fs.readFileSync(path.join(__dirname, '..', rel), 'utf8') + '\n//# sourceURL=' + rel);
  });
  const core = App.core;
  console.log('| Song | Machine | PT3, whole blocks | PT3, bars shared | Way | .xay, whole blocks | .xay, bars shared | Way | Song |');
  console.log('|---|---|---|---|---|---|---|---|---|');
  for (const machine of ['ZX128', 'PENTAGON']) {
    for (const def of [App.presets.songs.demo].concat(App.presets.songs.examples)) {
      const song = App.ui.startModel.buildSong(def);
      song.target.machine = machine;
      song.target.clock = core.CLOCKS[machine];
      console.log(row(App, def.id, machine, song));
    }
  }
  const dir = argv[0];
  if (!dir) return;
  const { readSound } = require('./fit-instrument.js');
  Object.keys(tool.THEMES).forEach((theme) => {
    const file = path.join(dir, theme + '-real.wav');
    if (!fs.existsSync(file)) { console.log('- ' + theme + ': no recording'); return; }
    const real = readSound(fs.readFileSync(file));
    const rec = App.analysis.recording([real.samples], real.rate);
    const r = App.conversion.copySong(rec, { machine: 'ZX128', title: theme });
    if (!r.ok) { console.log('- ' + theme + ': not copied (' + r.reason + ')'); return; }
    r.song.partSounds = Object.assign({}, r.song.partSounds, tool.partSoundsFor(App, theme, {}));
    console.log(row(App, 'copied ' + theme, 'ZX128', r.song));
  });
}

if (require.main === module) main(process.argv.slice(2));
