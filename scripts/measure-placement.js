// SPDX-License-Identifier: GPL-3.0-or-later
// Measures step 4 of XAY 1.5 (docs/specs/compact-player-spec.md 15.6 and
// 15.10): what the register loop saves and costs, the working memory of each
// build, what the song address adds, and which test songs take the loop.
// For the figures register. A measuring tool only.
//
//   node scripts/measure-placement.js
'use strict';

const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
process.chdir(ROOT);
const { load } = require('../tests/helpers/harness.js');

const App = load('src/formats/game.js');
const F = App.formats;
const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];
const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();
const SONGS = FIXTURES.map((n) => [n, JSON.parse(readFileSync(`tests/golden/fixtures/${n}.song.json`, 'utf8'))])
  .concat(PT3.map((f) => [f, F.importPT3(readFileSync('tests/golden/pt3/' + f)).song]));

const g = (name, sw) => F.buildPlayer(name, { game: true, switches: sw });
console.log('register loop: compact game build ' + g('compact', []).size + ' -> ' + g('compact', ['LOOPREGS']).size + ' bytes');
console.log('song address: compact game build +' + (g('compact', ['SONG_ADDR']).size - g('compact', []).size) + ' bytes, stream game build +' +
  (g('stream', ['SONG_ADDR']).size - g('stream', []).size) + ' bytes; working memory +' + (g('stream', ['SONG_ADDR']).workSize - g('stream', []).workSize) + ' (stream)');
console.log('working memory: whole ' + g('compact', []).workSize + ', no channel volumes ' + g('compact', ['NO_CHVOL']).workSize +
  ', and no ornaments ' + g('compact', ['NO_CHVOL', 'NO_ORN']).workSize + ', rows by rule ' + g('compact', ['VOLRULE']).workSize + ' (was 768)');
const rows = [];
for (const [name, song] of SONGS) {
  const tap = F.bestCompact(song, { target: 'ZX128' });
  const game = F.bestCompact(song, { target: 'ZX128', game: true });
  rows.push(name + ': .tap ' + (tap.items.includes('loopRegs') ? 'loop' : 'unrolled') + ' (slowest ' + tap.slowestT + ' T), game ' +
    (game.items.includes('loopRegs') ? 'loop' : 'unrolled') + ' (' + game.slowestT + ' T), working memory ' + game.player.workSize);
}
console.log(rows.join('\n'));
