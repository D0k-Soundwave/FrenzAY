// SPDX-License-Identifier: GPL-3.0-or-later
// Measures what XAY 1.5's data items save (docs/specs/compact-player-spec.md
// 15.2 to 15.4, 15.9.1, 15.9.2): the code each part adds to the player, and
// for every test song the whole size (player and data, the .tap's program
// build) plain, with each item alone and as chosen, and the slowest frame of
// the game build plain and as chosen, run in the test-only Z80 core.
// For the figures register. A measuring tool only.
//
//   node scripts/measure-xay.js
'use strict';

const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
process.chdir(ROOT);
const { load } = require('../tests/helpers/harness.js');
const z80 = require('../tests/helpers/z80-harness.js');

const App = load('src/formats/game.js');
const F = App.formats;

const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];
const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();
const SONGS = FIXTURES.map((n) => [n, JSON.parse(readFileSync(`tests/golden/fixtures/${n}.song.json`, 'utf8'))])
  .concat(PT3.map((f) => [f, F.importPT3(readFileSync('tests/golden/pt3/' + f)).song]));

// The code each part adds, on the whole player.
const whole = F.buildPlayer('compact', { switches: [] }).size;
const parts = ['ITEM_SOUNDN', 'ITEM_ORNN', 'ITEM_CONT', 'ITEM_SHIFT', 'VOLRULE', 'NUMBERED', 'COUNTS'];
console.log('code each part adds to the whole program build (' + whole + ' bytes): ' +
  parts.map((p) => p + ' ' + (F.buildPlayer('compact', { switches: [p] }).size - whole)).join(', '));

const OPTS = { rule: { rule: true }, endings: { endings: true }, shifted: { shifted: true }, numbered: { form: { numbered: true } }, counts: { form: { counts: true } } };
function sizeWith(song, o) {
  const b = F.buildCompact(song, Object.assign({ target: 'ZX128' }, o));
  const u = F.compactUses(b.data, b.report.form);
  const p = F.buildPlayer('compact', { switches: F.compactSwitches(u, { game: false }).concat(F.compactItems(u)) });
  return p.size + b.data.length;
}
function slowest(song, best) {
  const b = best ? F.bestCompact(song, { target: 'ZX128', game: true }) : null;
  const built = best ? b.built : F.buildCompact(song, { target: 'ZX128' });
  const u = F.compactUses(built.data, built.report.form);
  const p = best ? b.player : F.buildPlayer('compact', { game: true, events: u.events, switches: F.compactSwitches(u, { game: true, events: u.events }) });
  const m = z80.createMachine({ model: '128k' });
  m.load(32768, F.buildPlayer('compact', { game: true, events: u.events, switches: p.switches, origin: 32768, work: 0xc000 }).bytes);
  m.load(32768 + p.labels.song, built.data);
  return z80.playFrames(m, { start: 32768, play: 32771, frames: built.frames.length * 2 }).longest;
}
for (const [name, song] of SONGS) {
  const plain = sizeWith(song, {});
  const each = Object.entries(OPTS).map(([k, o]) => k + ' ' + (sizeWith(song, o) - plain));
  const best = F.bestCompact(song, { target: 'ZX128' });
  const t0 = slowest(song, false);
  const t1 = slowest(song, true);
  console.log(`${name}: plain ${plain}; each alone ${each.join(', ')}; chosen ${best.size} (${plain - best.size} smaller, ${best.items.join(' ') || 'none'}); ` +
    `slowest frame ${t0} -> ${t1} T (${(100 * t0 / 70908).toFixed(2)}% -> ${(100 * t1 / 70908).toFixed(2)}%)`);
}
