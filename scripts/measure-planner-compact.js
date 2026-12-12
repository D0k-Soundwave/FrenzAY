// SPDX-License-Identifier: GPL-3.0-or-later
// Measures the songs with parts in both Spectrum forms (EXP-008, ADR-0023):
// for every Simple test song and every listening piece, on the 128K and
// the Pentagon, the compact form's size (player and data, with the XAY 1.5
// items the search keeps), the stream form's size (player and stream), the
// form kept, the whole .tap file and the .xay file. A listening piece is
// register frames alone, so it is measured as the song of cells the
// compact fitter writes for it, which plays the same frames.
// For the figures register. A measuring tool only.
//
//   node scripts/measure-planner-compact.js [--pieces] [--songs]
'use strict';

const path = require('node:path');
const Module = require('node:module');
const fs = require('node:fs');
const ROOT = path.resolve(__dirname, '..');
process.chdir(ROOT);
const { load } = require('../tests/helpers/harness.js');
const songs = require('../tests/helpers/simple-songs.js');

// game.js too, as the app's export loads it: the register loop is tried
// only with its time model (formats.gameFrameTimes).
const App = load('src/formats/game.js');
if (fs.existsSync(path.join(ROOT, 'src/formats/compact-fit.js'))) load('src/formats/compact-fit.js');
load('src/presets/sound-library.js');
const F = App.formats;

const args = process.argv.slice(2);
const wantPieces = !args.length || args.includes('--pieces');
const wantSongs = !args.length || args.includes('--songs');

// The listening pieces, made for a machine (they are made for the 128K).
function piecesOn(machine) {
  const file = path.join(ROOT, 'scripts/make-four-parts-pieces.js');
  const source = fs.readFileSync(file, 'utf8').replace("const MACHINE = 'ZX128';", `const MACHINE = '${machine}';`);
  const m = new Module(file, module);
  m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file));
  m._compile(source, file);
  return m.exports;
}

function line(name, song, machine) {
  const sp = F.buildSpectrum(song, { target: machine });
  const tap = F.exportTap(song, { target: machine, name: 'x' });
  const xay = F.exportXay ? F.exportXay(song, { target: machine }) : null;
  const compact = sp.sizes.compact === null ? 'none (' + sp.compactReasonId + ')' : sp.sizes.compact;
  return `${name}: compact ${compact}, stream ${sp.sizes.stream}, kept ${sp.form}, .tap ${tap.bytes.length}, .xay ${xay && xay.ok ? xay.bytes.length : 'none'}`;
}

for (const machine of ['ZX128', 'PENTAGON']) {
  if (wantSongs) {
    for (const [name, opts] of Object.entries(songs.SONGS)) {
      console.log(machine + ' song ' + line(name, songs.simpleSong(App, Object.assign({}, opts, { machine })), machine));
    }
  }
  if (wantPieces && F.fitCompactFrames) {
    const made = piecesOn(machine);
    for (const p of made.buildPieces()) {
      const fit = F.fitCompactFrames(p.chips[0], { rowFrames: made.STEP, rowsPerPattern: 64, machine });
      if (!fit.ok) { console.log(`${machine} piece ${p.id}: not fitted (${fit.reasonId}: ${fit.reason})`); continue; }
      console.log(machine + ' piece ' + line(p.id, fit.song, machine));
    }
  }
}
