// SPDX-License-Identifier: GPL-3.0-or-later
// What the placement tests share: the test songs, the song put on a machine,
// the app's frames, the comparison with the player's frames, and a game
// export played in the test-only Z80 core. Used by placement.test.js and
// placement-export.test.js (split so the two run in parallel).
'use strict';
const { load } = require('./harness.js');
const { readFileSync, readdirSync } = require('node:fs');
const z80 = require('./z80-harness.js');

const App = load('src/formats/game.js');
const F = App.formats;
const core = App.core;
const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };
const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];
const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();
// Held as the app holds a song: every instrument stored (song-held.js).
const fixture = (name) => require('./song-held.js').held(core, JSON.parse(readFileSync(`tests/golden/fixtures/${name}.song.json`, 'utf8')));
const pt3 = (file) => F.importPT3(readFileSync('tests/golden/pt3/' + file)).song;
const SONGS = FIXTURES.map((n) => [n, fixture(n)]).concat(PT3.map((f) => [f, pt3(f)]));

// The song on a machine as the app and every export play it: its tempo
// kept there (core.onMachine, EDT-020). Always a copy.
function onTarget(song, machine) {
  const s = core.onMachine(song, machine);
  return s === song ? JSON.parse(JSON.stringify(song)) : s;
}
function appFrames(song, machine) {
  const p = core.sequenceSong(onTarget(song, machine));
  if (!p.loop.settles) return p.frames;
  const again = p.frames.slice(p.loopFrame);
  return p.frames.concat(again, again);
}
function same(actual, expected, what) {
  if (actual.length !== expected.length) throw new Error(what + ': ' + actual.length + ' frames, the app ' + expected.length);
  for (let i = 0; i < expected.length; i++) {
    for (let r = 0; r < 14; r++) if (actual[i][r] !== expected[i][r]) throw new Error(`${what} frame ${i} reg ${r}: player ${actual[i][r]}, app ${expected[i][r]}`);
  }
}
// A game export's block at its address (and the song where it was put),
// Start then Play once a frame.
function playGame(g, machine, frames, extra) {
  const m = z80.createMachine({ model: MODEL[machine] });
  if (extra && extra.bank !== undefined) m.setPaging(extra.bank);
  m.load(g.game.address, g.bin);
  if (g.song) m.load(g.game.songAddress, g.song);
  if (extra && extra.before) extra.before(m);
  // The stack at the top of memory, clear of every place used here (the
  // core's own stack would lie inside a large song's working memory at 16,384).
  const out = [];
  const calls = [];
  m.call(g.game.address, { stack: 0xfff0 });
  for (let i = 0; i < frames; i++) {
    const c = m.call(g.game.address + 3, { stack: 0xfff0 });
    calls.push(c);
    out.push(z80.snapshot(m.ay.regs, c.writes));
  }
  return { frames: out, calls };
}

module.exports = { App, F, core, MODEL, FIXTURES, PT3, fixture, pt3, SONGS, onTarget, appFrames, same, playGame };
