// SPDX-License-Identifier: GPL-3.0-or-later
// Measures what the player trimmed to the song (EXP-011, roadmap M5.9)
// saves on every test song: the player's size in the .tap and in the game
// build, whole and trimmed, the whole .tap's size, and the slowest frame of
// the game build, whole and trimmed, run in the test-only Z80 core and
// worked out by the time model. For the figures register.
// A measuring tool only.
//
//   node scripts/measure-trimmed.js
'use strict';

const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
process.chdir(ROOT);
const { load } = require('../tests/helpers/harness.js');
const z80 = require('../tests/helpers/z80-harness.js');

const App = load('src/formats/game.js');
const F = App.formats;
const players = App.players;

const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];
const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();
const SONGS = FIXTURES.map((n) => [n, JSON.parse(readFileSync(`tests/golden/fixtures/${n}.song.json`, 'utf8'))])
  .concat(PT3.map((f) => [f, F.importPT3(readFileSync('tests/golden/pt3/' + f)).song]));

function slowest(bytes, data, origin, frames) {
  const m = z80.createMachine({ model: '128k' });
  m.load(origin, bytes);
  m.load(origin + bytes.length, data);
  return z80.playFrames(m, { start: origin, play: origin + 3, frames }).longest;
}

const out = [];
for (const [name, song] of SONGS) {
  const tap = F.buildSpectrum(song, { target: 'ZX128' });
  const whole = players[tap.form === 'compact' ? 'compact' : 'stream'].size;
  const before = players[tap.playerKey].size;
  const row = { name, form: tap.form, tapWhole: whole, tapBefore: before, tapAfter: tap.playerBuild.size };
  // The compact form's game build, whole and trimmed, timed.
  const g = F.buildGame(song, { target: 'ZX128', address: 32768, form: 'compact' });
  if (g.ok) {
    const frames = F.buildCompact(song, { target: 'ZX128' }).frames.length * 2;
    const wholeKey = 'compact' + (g.events ? 'Events' : '');
    const w = players.game[wholeKey];
    const prev = players.game[g.playerKey];
    row.gameWhole = w.size;
    row.gameBefore = prev.size;
    row.gameAfter = g.playerBuild.size;
    row.tWhole = slowest(players.placeGame(w, 32768, 0xc000), g.data, 32768, frames);
    row.tBefore = slowest(players.placeGame(prev, 32768, 0xc000), g.data, 32768, frames);
    row.tAfter = slowest(F.buildPlayer('compact', { game: true, events: g.events, switches: g.playerBuild.switches, origin: 32768, work: 0xc000 }).bytes, g.data, 32768, frames);
    row.model = g.slowestT;
  }
  out.push(row);
}
const pct = (t) => (100 * t / 70908).toFixed(2) + '%';
for (const r of out) {
  let line = `${r.name}: .tap ${r.form} player ${r.tapBefore} -> ${r.tapAfter} bytes (saves ${r.tapBefore - r.tapAfter}; whole ${r.tapWhole})`;
  if (r.gameAfter !== undefined) {
    line += `; game compact ${r.gameBefore} -> ${r.gameAfter} (saves ${r.gameBefore - r.gameAfter}); slowest frame ${r.tBefore} T (${pct(r.tBefore)}) -> ${r.tAfter} T (${pct(r.tAfter)}), model ${r.model} T`;
  }
  console.log(line);
}
