// SPDX-License-Identifier: GPL-3.0-or-later
// Repeats reused in Copy a whole song (import-export.md 10.6), measured on
// the theme recordings: each copied as heard (repeats: false) and then with
// its repeats reused, both with the theme's sounds, and for each the
// patterns, the blocks, the PT3 file (where PT3 plays it exactly) and the
// .xay file. Also how many bars repeat one before them exactly, part by
// part, which a pattern of a whole block cannot share. A measuring tool
// only: nothing here is shipped.
//
//   node scripts/measure-repeats.js <folder> [out.json]
//
// The folder holds <theme>-real.wav as scripts/convert-recordings.js reads it.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const tool = require('./convert-recordings.js');

const BAR_ROWS = 16;

function loadAll() {
  const App = tool.loadForTool();
  // The exporters, as the Export dialog loads them, without its page.
  App.files.onDemand.export.filter((rel) => /\.js$/.test(rel) && !/^src\/ui\//.test(rel)).forEach((rel) => {
    (0, eval)(fs.readFileSync(path.join(__dirname, '..', rel), 'utf8') + '\n//# sourceURL=' + rel);
  });
  return App;
}

function sizes(App, song) {
  let pt3;
  try { pt3 = App.formats.exportPT3(song); } catch (e) { pt3 = { ok: false, error: e.message }; }
  let xay;
  try { xay = App.formats.exportXay(song, { target: song.target.machine }); } catch (e) { xay = { ok: false, error: e.message }; }
  return {
    patterns: new Set(song.positions).size,
    blocks: song.positions.length,
    pt3: pt3.ok ? pt3.bytes.length : 'no (' + ((pt3.reasons || []).map((r) => r.id).join(', ') || pt3.error || '') + ')',
    xay: xay.ok ? xay.bytes.length : 'no (' + (xay.id || xay.error || '') + ')'
  };
}

// Bars, part by part, that repeat one before them exactly (notes starting in
// the bar, rows from its start), where the blocks they are in differ.
function barRepeats(song) {
  const out = {};
  ['tune', 'chords', 'bass', 'drums'].forEach((part) => {
    const seen = new Set();
    let bars = 0;
    let repeats = 0;
    song.positions.forEach((pi) => {
      const p = song.patterns[pi];
      for (let at = 0; at < p.rows; at += BAR_ROWS) {
        const notes = (p.parts[part] || []).filter((n) => n.row >= at && n.row < at + BAR_ROWS).map((n) => Object.assign({}, n, { row: n.row - at }));
        if (!notes.length) continue;
        bars++;
        const k = JSON.stringify(notes);
        if (seen.has(k)) repeats++;
        seen.add(k);
      }
    });
    out[part] = repeats + '/' + bars;
  });
  return out;
}

function main(argv) {
  const dir = argv[0];
  if (!dir) { console.log('usage: node scripts/measure-repeats.js <folder> [out.json]'); return; }
  const App = loadAll();
  const C = App.conversion;
  const out = {};
  Object.keys(tool.THEMES).forEach((theme) => {
    const file = path.join(dir, theme + '-real.wav');
    if (!fs.existsSync(file)) { console.log(theme + ': no recording'); return; }
    const { readSound } = require('./fit-instrument.js');
    const real = readSound(fs.readFileSync(file));
    const rec = App.analysis.recording([real.samples], real.rate);
    const r = C.copySong(rec, { machine: 'ZX128', title: theme, repeats: false });
    if (!r.ok) { out[theme] = { ok: false, reason: r.reason }; return; }
    const heard = r.song;
    heard.partSounds = Object.assign({}, heard.partSounds, tool.partSoundsFor(App, theme, {}));
    const reused = C.reuseRepeats(heard);
    out[theme] = {
      before: sizes(App, heard),
      after: sizes(App, reused.song),
      near: reused.near,
      notesChanged: reused.changes.length,
      bars: barRepeats(heard)
    };
    console.log(theme + ': ' + JSON.stringify(out[theme]));
  });
  // A known case beside them: the unit tests' band phrase played twice
  // (tests/helpers/recordings.js), eight bars at 120 a minute, the chip theme's sounds.
  const R = require('../tests/helpers/recordings.js');
  const tune = [];
  const bass = [];
  const beat = [];
  const melody = [69, 72, 76, 74, 72, 71, 69, 71, 72, 76, 79, 77, 76, 74, 72, 69];
  [0, 64].forEach((at) => {
    melody.forEach((n, i) => tune.push([at + i * 4, i % 4 === 3 ? 4 : 2, n]));
    [45, 41, 43, 40].forEach((n, bar) => { bass.push([at + bar * 16, 8, n]); bass.push([at + bar * 16 + 8, 8, n + 7]); });
    for (let s = 0; s < 64; s += 4) { beat.push([at + s, s % 8 === 0 ? 'kick' : 'snare']); beat.push([at + s + 2, 'hat']); }
  });
  const band = R.band({ bpm: 120, steps: 128, tune, bass, beat });
  const r = C.copySong(App.analysis.recording([band.samples], R.RATE), { machine: 'ZX128', bpm: 120, repeats: false });
  r.song.partSounds = Object.assign({}, r.song.partSounds, tool.partSoundsFor(App, 'chip', {}));
  const reused = C.reuseRepeats(r.song);
  out['phrase-twice'] = { before: sizes(App, r.song), after: sizes(App, reused.song), near: reused.near, notesChanged: reused.changes.length, bars: barRepeats(r.song) };
  console.log('phrase-twice: ' + JSON.stringify(out['phrase-twice']));
  if (argv[1]) fs.writeFileSync(argv[1], JSON.stringify(out, null, 1));
}

if (require.main === module) main(process.argv.slice(2));
