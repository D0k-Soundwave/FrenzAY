// SPDX-License-Identifier: GPL-3.0-or-later
// The starter tunes' listening page: each tune of presets/starter-tunes.js
// rendered to WAV by the app's own export (twice through, so the join of
// the loop is heard), with its key, tempo, chords and sounds, and a page to
// mark it: 1 to 5, a note, and whether it sounds like its style; the marks
// are kept in the browser and exported as a .tsv file. The page opens from
// its folder (data.js is a classic script, no fetch). A dev tool: nothing
// here is shipped.
//
//   node scripts/make-starter-tunes-page.js <folder> [batch] [--only <id>]
//     [--extra <file.js>] [--key <word>]
//
// batch 1 (the default) is the approved list; batches 2, 3 and 4 the tunes
// awaiting marks. Each batch keeps its own marks in the browser. --only
// keeps one tune of the batch; --extra adds tunes that are not in the app's
// data (an earlier version, to hear beside the new one): a file whose
// module.exports is { label, titles: { id: title }, defs: [tune, ...] },
// each placed before the batch's tune it names as `beside`; --key gives
// the page its own marks and marks file under that word.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { loadApp } = require('./app-loader.js');

const LISTS = { 1: 'list', 2: 'awaiting', 3: 'awaiting3', 4: 'awaiting4' };
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf('--' + name); return i < 0 ? null : args.splice(i, 2)[1]; };
const only = opt('only');
const extraFile = opt('extra');
const key = opt('key');
const out = args[0];
const number = Number(args[1] || 1);
if (!out || !LISTS[number] || (key !== null && !/^[a-z][a-z0-9-]*$/.test(key))) {
  console.error('usage: node scripts/make-starter-tunes-page.js <folder> [1, 2, 3 or 4] [--only <id>] [--extra <file.js>] [--key <word>]');
  process.exit(1);
}
const batch = key || number;
const extra = extraFile ? require(path.resolve(extraFile)) : { titles: {}, defs: [] };
const App = loadApp(['start', 'formats', 'export']);
const vm = require('node:vm');
vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'presets', 'starter-tunes.js'), 'utf8'));

const TITLES = { reggaeSka: 'Reggae and ska', metal: 'Metal', gameLoop: 'Game loop', synthwave: 'Synthwave', fourChordPop: 'Four-chord pop song',
  demoTune: 'Demo tune', rockBand: 'Rock band', littleOrchestra: 'Little orchestra', folkTune: 'Folk tune', lullaby: 'Lullaby',
  darkwave: 'Darkwave', sciFi: 'Sci-fi', trance: 'Trance', drumAndBass: 'Drum and bass', italoDisco: 'Italo disco',
  baroque: 'Baroque', spooky: 'Spooky', fanfare: 'Fanfare', funk: 'Funk', blues: 'Blues', lofiBeats: 'Lo-fi beats' };
Object.assign(TITLES, extra.titles || {});
const TIMES = 2;
const lib = App.presets.library;
const model = App.ui.exportModel;
const S = App.ui.startModel;
const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
// A key written with flats spells its chords with flats (Db, not C#).
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const FLAT_KEYS = ['F', 'Bb', 'Eb', 'Ab', 'Db', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm'];

function groupOf(id) {
  for (const f of lib.families) for (const g of (f.groups || [])) if (g.sounds.indexOf(id) !== -1) return f.id + ', ' + g.id;
  return '';
}
const ENDS = { major: '', minor: 'm', seventh: '7', majorSeventh: 'maj7', minorSeventh: 'm7' };
function chordName(c, key) { return (FLAT_KEYS.indexOf(key) !== -1 ? FLAT_NAMES : NAMES)[c.root] + (ENDS[c.quality] || ''); }

fs.mkdirSync(path.join(out, 'wav'), { recursive: true });
const defs = [];
App.presets.starterTunes[LISTS[number]].filter((def) => !only || def.id === only).forEach((def) => {
  (extra.defs || []).filter((x) => x.beside === def.id).forEach((x) => defs.push(x));
  defs.push(def);
});
if (!defs.length) { console.error('no tune ' + only + ' in batch ' + number); process.exit(1); }
const items = defs.map((def) => {
  const song = S.buildStarterTune(def);
  const made = model.makeFiles(song, model.cleanChoice({ target: 'ZX128', files: ['wav', 'xay', 'tap'], own: true, wav: { times: TIMES } }), { untitled: def.id });
  if (made.errors.length) throw new Error(def.id + ': ' + JSON.stringify(made.errors));
  const byExt = {};
  made.files.forEach((f) => { byExt[f.name.split('.').pop().toLowerCase()] = f.bytes; });
  const wav = byExt.wav;
  fs.writeFileSync(path.join(out, 'wav', def.id + '.wav'), Buffer.from(wav));
  const rate = wav[24] | (wav[25] << 8) | (wav[26] << 16);
  const blockAlign = wav[32] | (wav[33] << 8);
  const at = Buffer.from(wav).indexOf('data', 12);
  const size = wav[at + 4] | (wav[at + 5] << 8) | (wav[at + 6] << 16) | (wav[at + 7] * 16777216);
  const speeds = App.core.songPace(song).speeds;
  const sounds = {};
  ['tune', 'chords', 'bass'].forEach((p) => {
    const e = lib.sounds[def.sounds[p]];
    sounds[p] = e.name + ' (' + def.sounds[p] + '; ' + groupOf(def.sounds[p]) + ')';
  });
  sounds.kit = App.presets.kits[def.kit].name + ' (' + def.kit + ')';
  return {
    id: def.id,
    title: TITLES[def.id] || def.id,
    file: 'wav/' + def.id + '.wav',
    seconds: Math.round(size / blockAlign / rate * 10) / 10,
    key: def.key,
    // A tempo with no whole number of frames a step plays a run of them (EDT-020).
    // In 6/8 the tempo counts eighths; a felt beat is three of them.
    tempo: def.tempo + (def.time === '6/8' ? ' eighths a minute, ' + Math.round(def.tempo / 3 * 10) / 10 + ' felt beats' : '') + ' (' + (speeds.every((s) => s === speeds[0]) ? speeds[0] : speeds.join(', ')) + ' frames a step on the 128K)',
    chords: song.patterns.map((p) => p.name + ': ' + p.chords.map((c) => chordName(c, def.key)).join(' ')).join('; '),
    sounds: sounds,
    exports: byExt.xay.length + ' B .xay, ' + byExt.tap.length + ' B .tap (128K)'
  };
});
fs.writeFileSync(path.join(out, 'data.js'), 'window.STARTER_TUNES = ' + JSON.stringify({ built: new Date().toISOString(), batch: batch, label: extra.label, times: TIMES, items: items }, null, 1) + ';\n');
fs.writeFileSync(path.join(out, 'index.html'), fs.readFileSync(path.join(__dirname, 'starter-tunes-page.html'), 'utf8'));
console.log('written: ' + items.map((i) => i.id + ' ' + i.seconds + ' s').join(', '));
