// SPDX-License-Identifier: GPL-3.0-or-later
// Measures whether a one-byte distance for short copies would make the
// packed .tap smaller (docs/specs/compact-player-spec.md 15.5; asked for
// on 26 November 2026). The packed form of 15.5 spends two bytes on every
// copy's distance. The form measured here splits the copy tokens:
//   #80 to #BF  copy token - #7D bytes (3 to 66) from 1 to 256 back; the
//               distance minus 1 follows in one byte
//   #C0 to #FE  copy token - #BD bytes (3 to 65) from 1 to 32,768 back; two
//               bytes of distance follow
// Both forms are packed by the same exact shortest-path search, so the
// difference is the format's alone. The block packed is each test song's
// .tap code block (player and song data) as the exporter makes it. Nothing
// in the app changes; the figures are for the figures register, and the
// spec is changed by the design side if it pays.
//
//   node scripts/measure-short-distance.js
'use strict';

const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
process.chdir(ROOT);
const { load } = require('../tests/helpers/harness.js');
const simple = require('../tests/helpers/simple-songs.js');

const App = load('src/formats/game.js');
load('src/presets/sound-library.js');
const F = App.formats;

const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];
const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();
const SONGS = FIXTURES.map((n) => [n, JSON.parse(readFileSync(`tests/golden/fixtures/${n}.song.json`, 'utf8'))])
  .concat(PT3.map((f) => [f, F.importPT3(readFileSync('tests/golden/pt3/' + f)).song]));
for (const [name, o] of Object.entries(simple.SONGS)) SONGS.push(['Simple: ' + name, simple.simpleSong(App, o)]);

// Every earlier match at each place, as the longest within 256 and the
// longest within 32,768, up to `most` bytes.
function matches(d, most) {
  const n = d.length;
  const near = new Int32Array(n);
  const far = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    for (let j = i - 1; j >= 0 && i - j <= 32768; j--) {
      let l = 0;
      while (l < most && i + l < n && d[j + l] === d[i + l]) l++;
      if (l > far[i]) far[i] = l;
      if (i - j <= 256 && l > near[i]) near[i] = l;
    }
  }
  return { near, far };
}
// The fewest bytes for the block: literals as in 15.5 (1 + 1..128), and
// copies of `copies` [{ cost, most, from: 'near'|'far' }].
function packedSize(d, m, copies) {
  const n = d.length;
  const cost = new Float64Array(n + 1);
  for (let i = n - 1; i >= 0; i--) {
    let best = Infinity;
    for (let L = 1; L <= 128 && i + L <= n; L++) best = Math.min(best, 1 + L + cost[i + L]);
    for (const c of copies) {
      const longest = Math.min(c.most, m[c.from][i]);
      for (let C = 3; C <= longest; C++) best = Math.min(best, c.cost + cost[i + C]);
    }
    cost[i] = best;
  }
  return cost[0] + 1;
}

let now = 0;
let split = 0;
console.log('song: block, packed now (15.5), packed with a one-byte distance for short copies, difference');
for (const [name, song] of SONGS) {
  const sp = F.buildSpectrum(song, { target: 'ZX128' });
  if (!sp.ok) { console.log(name + ': not made'); continue; }
  const block = sp.code;
  const m = matches(block, 129);
  const a = packedSize(block, m, [{ cost: 3, most: 129, from: 'far' }]);
  const b = packedSize(block, m, [{ cost: 2, most: 66, from: 'near' }, { cost: 3, most: 65, from: 'far' }]);
  check(block, a);
  now += a;
  split += b;
  console.log(`${name}: ${block.length}, ${a}, ${b}, ${b - a}`);
}
console.log(`all: packed now ${now}, with a one-byte distance ${split}, difference ${split - now} (${(100 * (split - now) / now).toFixed(2)}%)`);

// The search here gives the same size as the app's packer for the 15.5 form.
function check(block, size) {
  const real = F.packBytes(block).length;
  if (real !== size) console.log('  (the app packs this block to ' + real + ' bytes; the measure gives ' + size + ')');
}
