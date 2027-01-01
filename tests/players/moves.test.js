// SPDX-License-Identifier: GPL-3.0-or-later
// Moves (EDT-021) played by the one complete player (EXP-044,
// mixed-player-spec.md): each effect on the note and the buzz, every
// frames-per-step, loop and hold, replacement and stop, two channels with
// buzz moves and the song's loop, the game binary and the .xay file run in
// the test-only Z80 core on the 128K and the Pentagon, every frame as the
// app over the song and its loop twice more; the shared-buzz warning on the
// exports. REQ: EDT-021, EXP-008, EXP-044, NFR-005.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { songWith, sound } = require('../helpers/compact-songs.js');
const { playsGame, playsXay } = require('../helpers/player-runs.js');

const App = load('src/formats/game.js');
load('src/formats/xay.js');
const F = App.formats;
const core = App.core;
const copy = (x) => JSON.parse(JSON.stringify(x));
const fx = (type, frames, n) => ({ type, frames, [type === 'move' || type === 'buzzMove' ? 'move' : 'depth']: n });

function onMachine(song, machine) {
  const s = copy(song);
  s.target.machine = machine;
  s.target.clock = core.CLOCKS[machine];
  return s;
}
// Two patterns of 16 rows looping on the first: notes on all three
// channels, the buzz on A and C, noise on B, a note off; table sounds only.
// add: [pattern, channel, row, effect], each joined to the cell there.
const MOVES = [
  { name: 'rise', steps: [0, 4, 9, 15, 22], loop: 2 },
  { name: 'drop', steps: [3, -6, -20, -45], hold: true },
  { name: 'wide', steps: [600, -600, 1200, -32768, 32767, 0], loop: 0 }
];
function theSong(add, o) {
  const opts = o || {};
  const env = { shape: 8, period: 280 };
  const env2 = { shape: 10, period: 90 };
  const buzz = sound([{ volume: 15, env: true }, { volume: 14, env: true, pitch: 2 }, { volume: 13, env: true }], 1);
  const plain = sound([{ volume: 15 }, { volume: 12 }, { volume: 10, noise: true, noiseOffset: 1 }], 0);
  const s = songWith(core, [
    { A: { 0: { note: 36, sample: 1, envelope: env }, 6: { note: 38 }, 11: { note: 'off' }, 12: { note: 40, envelope: env } },
      B: { 0: { note: 60, sample: 2, noise: 5 }, 5: { note: 62 }, 13: { note: 65 } },
      C: { 2: { note: 48, sample: 1, envelope: env2 }, 7: { note: 50 }, 14: { note: 52 } } },
    { A: { 0: { note: 35 }, 8: { note: 33, envelope: env } }, B: { 0: { note: 59 }, 10: { note: 57, noise: 9 } }, C: { 3: { note: 47 } } }
  ], { patterns: 2, positions: opts.positions || [0, 1], loop: opts.loop || 0, speed: opts.speed || 2, samples: [buzz, plain] });
  s.moves = copy(opts.moves || MOVES);
  for (const [p, ch, row, effect] of add) {
    const list = s.patterns[p].channels['1' + ch];
    const cell = list[row] || {};
    cell.effects = (cell.effects || []).concat([effect]);
    list[row] = cell;
  }
  const check = core.validateSong(s);
  if (!check.ok) throw new Error('test song is not valid: ' + check.errors[0]);
  return onMachine(s, opts.machine || 'ZX128');
}
// Played by the one complete player on both machines: the game binary as a
// game calls it and the .xay file, every frame as the app.
function check(add, what, o) {
  const opts = o || {};
  for (const machine of opts.machines || ['ZX128', 'PENTAGON']) {
    const song = theSong(add, Object.assign({}, opts, { machine }));
    playsGame(song, machine);
    playsXay(song, machine);
  }
}

describe('moves played by the one complete player as the app plays them', () => {
  it('each of the four effects, on the note and on the buzz', () => {
    check([[0, 'A', 0, fx('vibrato', 1, 30)]], 'vibrato on A');
    check([[0, 'B', 1, fx('vibrato', 2, 255)]], 'vibrato on B, depth 255');
    check([[0, 'A', 0, fx('buzzVibrato', 2, 20)]], 'buzz vibrato on A');
    check([[0, 'C', 2, fx('buzzVibrato', 1, 7)]], 'buzz vibrato on C');
    check([[0, 'B', 1, fx('move', 3, 1)]], 'note move on B');
    check([[0, 'C', 4, fx('move', 1, 3)]], 'note move on C, wide steps');
    check([[0, 'A', 2, fx('buzzMove', 1, 2)]], 'buzz move on A');
    check([[1, 'C', 0, fx('buzzMove', 2, 1)]], 'buzz move on C');
  });

  it('every number of frames per step, 1 to 16', () => {
    for (let per = 1; per <= 16; per++) {
      check([[0, 'A', 0, fx('move', per, 1)], [0, 'C', 3, fx('buzzMove', 17 - per, 3)]], per + ' frames per step', { machines: ['ZX128'] });
    }
  });

  it('loop and hold: a move looping to its first, a middle and its last step, and one that holds', () => {
    const moves = [
      { name: 'a', steps: [5, 10, 15], loop: 0 },
      { name: 'b', steps: [5, 10, 15, 20], loop: 2 },
      { name: 'c', steps: [-5, -10, -15], loop: 2 },
      { name: 'd', steps: [7, 0, -7], hold: true },
      { name: 'e', steps: [100], loop: 0 },
      { name: 'f', steps: [-100], hold: true }
    ];
    for (let n = 1; n <= moves.length; n++) check([[0, 'B', 0, fx('move', 1, n)], [0, 'A', 1, fx('buzzMove', 2, n)]], 'move ' + n, { moves });
    const long = { name: 'long', steps: [], loop: 63 };
    for (let i = 0; i < 64; i++) long.steps.push((i * 37) % 200 - 100);
    check([[0, 'A', 0, fx('move', 1, 1)], [0, 'C', 0, fx('buzzMove', 1, 1)]], '64 steps', { moves: [long], speed: 1 });
  });

  it('replacement and stop: another move on the target replaces it from its step 0; .00 stops it; the other target is left alone', () => {
    check([[0, 'A', 0, fx('move', 1, 1)], [0, 'A', 3, fx('vibrato', 1, 12)], [0, 'A', 6, fx('move', 2, 2)], [0, 'A', 9, fx('move', 1, 0)],
      [0, 'A', 1, fx('buzzMove', 1, 1)], [0, 'A', 5, fx('buzzVibrato', 1, 9)], [0, 'A', 8, fx('buzzMove', 3, 0)], [1, 'A', 2, fx('vibrato', 3, 0)]], 'replaced and stopped');
    check([[0, 'B', 0, fx('move', 1, 0)], [0, 'B', 1, fx('buzzMove', 1, 0)]], 'a stop with nothing playing');
  });

  it('two and three channels with buzz moves: the last of A, B and C that has one wins; the exporter counts those frames', () => {
    const add = [[0, 'A', 0, fx('buzzMove', 1, 1)], [0, 'B', 2, fx('buzzMove', 2, 2)], [0, 'C', 4, fx('buzzVibrato', 1, 40)], [0, 'C', 9, fx('buzzMove', 1, 0)], [0, 'B', 12, fx('buzzMove', 1, 0)]];
    check(add, 'shared buzz');
    // The exporter warns (19.3): a note on the .xay, .tap and .asm exports, none where one channel moves the buzz.
    const shared = theSong(add);
    const n = core.sequenceSong(shared).buzzMovesShared;
    expect(n > 0).toBe(true);
    const warned = (r) => r.notes.filter((x) => x.id === 'buzz-moves-shared');
    expect(warned(F.exportTap(shared, { target: 'ZX128' }))).toEqual([{ id: 'buzz-moves-shared', values: { n } }]);
    expect(warned(F.exportGame(shared, { target: 'ZX128', t: (id) => id }))).toEqual([{ id: 'buzz-moves-shared', values: { n } }]);
    expect(warned(F.exportTap(theSong([[0, 'A', 0, fx('buzzMove', 1, 1)]]), { target: 'ZX128' }))).toEqual([]);
  });

  it('the song\'s loop back to its loop position stops every move, at the first or a later position', () => {
    check([[1, 'A', 4, fx('move', 1, 1)], [1, 'C', 5, fx('buzzMove', 1, 3)]], 'moves running at the loop back');
    check([[0, 'B', 3, fx('vibrato', 2, 30)], [1, 'A', 1, fx('buzzVibrato', 1, 9)]], 'loop on the second position', { positions: [0, 1, 1], loop: 1 });
  });

});
