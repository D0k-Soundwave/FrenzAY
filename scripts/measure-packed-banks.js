// SPDX-License-Identifier: GPL-3.0-or-later
// Measures the packed bank blocks of a long stream .tap
// (docs/specs/compact-player-spec.md 15.5: the code blocks "and each bank
// block"). No test song is long enough for the memory banks on its own, so
// each of the six real PT3 songs is played twice through, the second time a
// semitone higher (so the stream cannot repeat the first), with a part set
// so that the stream form is used. For each: the banks used, the .tap with
// nothing packed and as the exporter writes it, and each bank block's size
// before and after packing. Nothing in the app changes.
//
// The 128K and Pentagon figures are equal: each song keeps its PT3 file's
// own note table, whose tone periods are the same on every machine, and the
// frames per row do not depend on the frame rate. Only the rate differs. A
// song in the app's own tuning takes each machine's chip clock, so its
// figures differ (tests/unit/formats/spectrum.test.js).
//
//   node scripts/measure-packed-banks.js
'use strict';

const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
process.chdir(ROOT);
const { load } = require('../tests/helpers/harness.js');

const App = load('src/formats/game.js');
const F = App.formats;

// The song twice through, the second pass a semitone higher, in the stream form.
function twice(song) {
  const s = JSON.parse(JSON.stringify(song));
  const count = s.patterns.length;
  const order = s.positions.slice();
  for (let p = 0; p < count; p++) {
    const c = JSON.parse(JSON.stringify(s.patterns[p]));
    App.core.positionCells(c).forEach((list) => list.forEach((cell) => { if (cell && typeof cell.note === 'number' && cell.note < 95) cell.note += 1; }));
    s.patterns.push(c);
  }
  order.forEach((q) => s.positions.push(q + count));
  s.parts = [{ id: 'p1', name: 'x', priority: 0 }];
  return s;
}

const files = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();
for (const f of files) {
  const song = twice(F.importPT3(readFileSync('tests/golden/pt3/' + f)).song);
  for (const target of ['ZX128', 'PENTAGON']) {
    const r = F.exportTap(song, { target, name: 'x' });
    if (!r.ok) { console.log(f, target, r.id || r.error); continue; }
    const plain = F.exportTap(song, { target, name: 'x', pack: false });
    const banks = r.spectrum.banks;
    const saved = plain.bytes.length - r.bytes.length;
    console.log(`${f} ${target}: ${banks.length} banks, .tap ${plain.bytes.length} -> ${r.bytes.length} (${(100 * saved / plain.bytes.length).toFixed(1)}% smaller), ` +
      `${r.packed ? r.packed.banks : 0} bank blocks packed: ` + banks.map((b) => b.bytes.length + ' -> ' + F.packBytes(b.bytes).length).join(', '));
  }
}
