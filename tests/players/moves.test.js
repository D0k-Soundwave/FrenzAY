// SPDX-License-Identifier: GPL-3.0-or-later
// Moves in the compact form (compact-player-spec.md section 19, XAY 1.8):
// each effect on the note and the buzz, every frames-per-step, loop and
// hold, replacement and stop, two channels with buzz moves and the song's
// loop, played by the player trimmed to the song, the game build and the
// "Any song" build in the test-only Z80 core on the 128K and the Pentagon,
// every frame as the app over the song and its loop twice more (19.4,
// section 10's test); where moves are stored (19.1), the move code only
// where a move is used (EXP-011), and its time. REQ: EDT-021, EXP-008,
// EXP-011, NFR-005.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const z80 = require('../helpers/z80-harness.js');
const { songWith, sound } = require('../helpers/compact-songs.js');

const App = load('src/formats/game.js');
load('src/formats/player-build.js');
const F = App.formats;
const core = App.core;
const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };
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
  const check = core.validateSong(s, { firstNotes: false });
  if (!check.ok) throw new Error('test song is not valid: ' + check.errors[0]);
  return onMachine(s, opts.machine || 'ZX128');
}
function appFrames(song) {
  const p = core.sequenceSong(song);
  const again = p.frames.slice(p.loopFrame);
  return p.loop.settles ? p.frames.concat(again, again) : p.frames;
}
function same(actual, expected, what) {
  expect(actual.length, what).toBe(expected.length);
  for (let i = 0; i < expected.length; i++) {
    for (let r = 0; r < 14; r++) {
      if (actual[i][r] !== expected[i][r]) throw new Error(`${what}: frame ${i} reg ${r}: got ${actual[i][r]}, app ${expected[i][r]}`);
    }
  }
}
function run(song, machine, how) {
  const h = how || {};
  const built = F.buildCompact(song, { target: machine });
  if (!built.ok) throw new Error('refused: ' + built.reason);
  const uses = F.compactUses(built.data);
  const game = !!h.game || !!h.any;
  let switches = F.compactSwitches(uses, { game, events: false }).concat(F.compactItems(uses), h.extra || []);
  if (h.any) switches = F.COMPACT_ANY_PARTS.slice();
  const p = F.buildPlayer('compact', { switches, game, events: false, origin: game ? 30000 : undefined, work: game ? (h.work || 0xc000) : undefined });
  const m = z80.createMachine({ model: MODEL[machine] });
  m.load(p.origin, p.bytes);
  let songAt = game ? p.origin + p.labels.song : p.labels.song;
  if (h.any) {
    songAt = 0xa000;
    m.load(p.origin + 15, [songAt & 0xff, songAt >> 8]);
  }
  m.load(songAt, built.data);
  const want = appFrames(song);
  const r = z80.playFrames(m, { start: game ? p.origin : p.labels.start, play: game ? p.origin + 3 : p.labels.play, frames: want.length });
  return { built, uses, switches, player: p, frames: r.frames, longest: r.longest, times: r.calls.map((c) => c.tstates), want };
}
// The program build and the game build on each machine, and the reference player.
function check(add, what, o) {
  const opts = o || {};
  for (const machine of opts.machines || ['ZX128', 'PENTAGON']) {
    const song = theSong(add, Object.assign({}, opts, { machine }));
    const r = run(song, machine, { extra: opts.extra });
    expect(r.built.report.moves, what).toBe(true);
    expect(r.switches, what).toContain('ITEM_MOVES');
    same(r.built.frames, r.want, `${what}, ${machine}, reference player`);
    same(r.frames, r.want, `${what}, ${machine}, Z80 program build`);
    same(run(song, machine, { game: true }).frames, r.want, `${what}, ${machine}, Z80 game build`);
  }
}

describe('moves played by the Z80 player as the app plays them (19.4)', () => {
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
    const r = run(theSong(add), 'ZX128');
    expect(r.built.report.buzzMovesShared > 0).toBe(true);
    expect(run(theSong([[0, 'A', 0, fx('buzzMove', 1, 1)]]), 'ZX128').built.report.buzzMovesShared).toBe(0);
    // The exporter warns (19.3): a note on the .xay, .tap and .asm exports, none where one channel moves the buzz.
    const shared = theSong(add);
    const n = core.sequenceSong(shared).buzzMovesShared;
    expect(n > 0).toBe(true);
    const warned = (r) => r.notes.filter((x) => x.id === 'buzz-moves-shared');
    expect(warned(F.exportXay(shared, { target: 'ZX128' }))).toEqual([{ id: 'buzz-moves-shared', values: { n } }]);
    expect(warned(F.exportTap(shared, { target: 'ZX128' }))).toEqual([{ id: 'buzz-moves-shared', values: { n } }]);
    expect(warned(F.exportGame(shared, { target: 'ZX128', t: (id) => id }))).toEqual([{ id: 'buzz-moves-shared', values: { n } }]);
    expect(warned(F.exportXay(theSong([[0, 'A', 0, fx('buzzMove', 1, 1)]]), { target: 'ZX128' }))).toEqual([]);
  });

  it('the song\'s loop back to its loop position stops every move, at the first or a later position', () => {
    check([[1, 'A', 4, fx('move', 1, 1)], [1, 'C', 5, fx('buzzMove', 1, 3)]], 'moves running at the loop back');
    check([[0, 'B', 3, fx('vibrato', 2, 30)], [1, 'A', 1, fx('buzzVibrato', 1, 9)]], 'loop on the second position', { positions: [0, 1, 1], loop: 1 });
  });

  it('the "Any song" build plays moves (15.11)', () => {
    const song = theSong([[0, 'A', 0, fx('move', 2, 1)], [0, 'C', 3, fx('buzzVibrato', 1, 8)]]);
    const r = run(song, 'ZX128', { any: true });
    same(r.frames, r.want, 'Any song build');
  });
});

describe('where moves are stored (19.1), and the move code only where a move is used (EXP-011)', () => {
  it('after the song\'s sounds, each as a lane sound of one pitch lane (mask #04); a vibrato as its 16-step curve; each curve once; a move no row uses is left out', () => {
    const song = theSong([[0, 'A', 0, fx('move', 1, 3)], [0, 'B', 2, fx('vibrato', 2, 10)], [0, 'C', 3, fx('buzzVibrato', 4, 10)], [1, 'B', 0, fx('move', 2, 3)]]);
    const built = F.buildCompact(song, { target: 'ZX128' });
    expect(built.ok).toBe(true);
    const d = built.data;
    const word = (a) => d[a] | (d[a + 1] << 8);
    const soundTable = word(7);
    const ornamentTable = word(9);
    const entries = [];
    for (let at = soundTable; at < ornamentTable; at += 2) entries.push(word(at));
    // Sounds 1 and 2 (the song never plays sound 0), then move 3 and the
    // vibrato of depth 10 (moves 1 and 2 are not used).
    expect(entries.length).toBe(4);
    const bytesAt = (a, n) => Array.from(d.subarray(a, a + n));
    const wide = MOVES[2];
    const wideBytes = [0xc4, wide.steps.length - 1, 0].concat(...wide.steps.map((v) => [v & 0xff, (v >> 8) & 0xff]));
    expect(bytesAt(entries[2], wideBytes.length)).toEqual(wideBytes);
    const v = core.vibratoCurve(10).steps;
    expect(bytesAt(entries[3], 3 + 32)).toEqual([0xc4, 15, 0].concat(...v.map((x) => [x & 0xff, (x >> 8) & 0xff])));
    // A held move: no loop step.
    const held = F.buildCompact(theSong([[0, 'A', 0, fx('move', 1, 2)]]), { target: 'ZX128' }).data;
    const hw = (a) => held[a] | (held[a + 1] << 8);
    const last = hw(hw(7) + 4);
    expect(Array.from(held.subarray(last, last + 4))).toEqual([0xc4, 0x83, 3, 0]);
    // No lane code for moves alone; the items are #EE and #EF.
    const uses = F.compactUses(d);
    expect(uses.moves).toBe(true);
    expect(uses.lanes).toBe(false);
    expect(built.report.lanes).toBe(false);
    expect(F.compactItems(uses)).toContain('ITEM_MOVES');
    expect(F.compactItems(uses)).not.toContain('ITEM_LANES');
  });

  it('a song with no move keeps its data, the .xay mark #15 and a player without move code; a song with one is marked #18', () => {
    const plain = theSong([]);
    const r = run(plain, 'ZX128');
    expect(r.built.report.moves).toBe(false);
    expect(r.uses.moves).toBe(false);
    expect(r.switches).not.toContain('ITEM_MOVES');
    same(r.frames, r.want, 'no moves');
    const noList = copy(plain);
    delete noList.moves;
    expect(Array.from(F.buildCompact(noList, { target: 'ZX128' }).data)).toEqual(Array.from(r.built.data));
    expect(F.exportXay(plain, { target: 'ZX128' }).bytes[3]).toBe(0x15);
    const moved = F.exportXay(theSong([[0, 'A', 0, fx('vibrato', 1, 4)]]), { target: 'ZX128' });
    expect(moved.bytes[3]).toBe(0x18);
    expect(F.readXay(moved.bytes).ok).toBe(true);
  });

  it('moves with lane sounds: the lane code and the move code side by side', () => {
    const song = theSong([[0, 'A', 0, fx('move', 2, 1)], [0, 'C', 3, fx('buzzMove', 1, 2)]]);
    song.samples[2] = { name: 'lanes', lanes: { volume: { steps: [{ volume: 15 }, { volume: 11 }, { volume: 13 }], loop: 1 }, pitch: { steps: [0, 2, -2, 1, 3], loop: 0 }, shape: { steps: [null, null, 12], loop: 0 } } }; global.App.core.storeInstruments(song);
    for (const machine of ['ZX128', 'PENTAGON']) {
      const s = onMachine(song, machine);
      const r = run(s, machine);
      expect(r.switches).toContain('ITEM_LANES');
      expect(r.switches).toContain('ITEM_MOVES');
      same(r.frames, r.want, 'lanes and moves, program build, ' + machine);
      same(run(s, machine, { game: true }).frames, r.want, 'lanes and moves, game build, ' + machine);
    }
  });
});

describe('the move code, its size and its time (19.4)', () => {
  it('the move code\'s size in the whole game build', () => {
    const a = F.buildPlayer('compact', { switches: [], game: true });
    const b = F.buildPlayer('compact', { switches: ['ITEM_MOVES'], game: true });
    expect(b.size - a.size > 0).toBe(true);
    console.log('NOTE: move code ' + (b.size - a.size) + ' bytes in the whole game build');
  });

  it('the time model is at or above every frame of the game build on moves; the worst case of two moves on each of three channels measured', () => {
    const env = { shape: 10, period: 200 };
    const worst = [];
    for (const ch of ['A', 'B', 'C']) {
      for (let r = 0; r < 16; r += 2) {
        worst.push([0, ch, r, fx('move', 1, 1 + (r >> 1) % 3)]);
        worst.push([0, ch, r, fx('buzzMove', 1, 1 + ((r >> 1) + 1) % 3)]);
      }
    }
    let slowest = 0;
    const songs = [theSong(worst, { speed: 1 }), theSong([[0, 'A', 0, fx('vibrato', 1, 30)], [0, 'B', 2, fx('buzzMove', 2, 2)], [1, 'C', 1, fx('move', 3, 0)]])];
    for (const song of songs) {
      for (const p of song.patterns) p.channels['1A'][0] = Object.assign(p.channels['1A'][0] || {}, { envelope: env });
      const r = run(song, 'ZX128', { game: true });
      same(r.frames, r.want, 'game build');
      const model = F.gameFrameTimes(r.player, r.built.data, r.times.length);
      r.times.forEach((t, i) => { if (t > model[i]) throw new Error(`frame ${i}: measured ${t} T over the model's ${model[i]} T`); });
      slowest = Math.max(slowest, ...r.times);
    }
    console.log('NOTE: slowest move frame ' + slowest + ' T, ' + (100 * slowest / 70908).toFixed(2) + '% of a 128K frame');
  });
});
