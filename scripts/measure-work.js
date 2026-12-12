// SPDX-License-Identifier: GPL-3.0-or-later
// Measures the compact game build's working memory (docs/specs/
// compact-player-spec.md 15.10.3) for each test song on the 128K, as the
// exporter makes it at 32,768 with the working memory where it ends
// lowest: the block, the working memory's size, where the memory used ends,
// and the scratch bytes lent to the game; with the player state in its own
// code where it pays, and for a player kept in read-only memory (without
// it). Nothing in the app changes.
//
//   node scripts/measure-work.js
'use strict';

const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
process.chdir(ROOT);
const { load } = require('../tests/helpers/harness.js');

const App = load('src/formats/game.js');
const F = App.formats;

const songs = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects']
  .map((n) => [n, JSON.parse(readFileSync(`tests/golden/fixtures/${n}.song.json`, 'utf8'))])
  .concat(readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort()
    .map((f) => [f, F.importPT3(readFileSync('tests/golden/pt3/' + f)).song]));

for (const romSafe of [false, true]) {
  console.log(romSafe ? 'player in read-only memory' : 'as exported');
  for (const [name, song] of songs) {
    const g = F.exportGame(song, { target: 'ZX128', form: 'compact', romSafe, t: (id) => id });
    if (!g.ok) { console.log('  ' + name + ': ' + g.id); continue; }
    const r = g.game;
    console.log(`  ${name}: block ${r.bytes}, working memory ${r.workEnd - r.work} (${r.work} to ${r.workEnd - 1}), ` +
      `memory used ends at ${r.workEnd}, scratch ${r.scratch ? r.scratch.size : 'none'}`);
  }
}
