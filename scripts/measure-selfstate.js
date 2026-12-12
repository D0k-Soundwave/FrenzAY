// SPDX-License-Identifier: GPL-3.0-or-later
// Measures player state held in its own code (docs/specs/compact-player-spec.md
// 15.6): for each test song, on the 128K, the program build (the .tap) and
// the game build as the exporter makes them, with it allowed and without:
// the player's size, player and data, memory while playing, and the slowest
// frame by the time model. Nothing in the app changes.
//
//   node scripts/measure-selfstate.js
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

for (const game of [false, true]) {
  console.log(game ? 'game build (.asm and binary)' : 'program build (.tap)');
  for (const [name, song] of songs) {
    const a = F.bestCompact(song, { target: 'ZX128', game, selfState: false });
    const b = F.bestCompact(song, { target: 'ZX128', game });
    if (!a.ok) { console.log('  ' + name + ': the compact form cannot hold it'); continue; }
    const used = b.items.includes('selfState');
    console.log(`  ${name}: player ${a.player.size} -> ${b.player.size}, player and data ${a.size} -> ${b.size}, ` +
      `memory ${a.memory} -> ${b.memory}, slowest ${a.slowestT} -> ${b.slowestT} T (model), ${used ? 'used' : 'not used'}` +
      (b.items.includes('loopRegs') !== a.items.includes('loopRegs') ? ', register loop ' + (b.items.includes('loopRegs') ? 'added' : 'dropped') : ''));
  }
}
