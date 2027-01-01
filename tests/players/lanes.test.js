// SPDX-License-Identifier: GPL-3.0-or-later
// Lane sounds (SND-027) played by the one complete player (EXP-044,
// mixed-player-spec.md): the game binary and the .xay file, run in the
// test-only Z80 core on the 128K and the Pentagon, play every frame as the
// app over the song and its loop twice more. Each lane alone and together,
// keep, switches, shape and restart, 64 steps. REQ: SND-027, EXP-008,
// EXP-044, NFR-005.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { songWith } = require('../helpers/compact-songs.js');
const { playsGame, playsXay } = require('../helpers/player-runs.js');

const App = load('src/formats/game.js');
load('src/formats/xay.js');
const core = App.core;
const copy = (x) => JSON.parse(JSON.stringify(x));
const vol = (list, slides) => list.map((v, i) => (slides && slides[i] ? { volume: v, slide: slides[i] } : { volume: v }));

function onMachine(song, machine) {
  const s = copy(song);
  s.target.machine = machine;
  s.target.clock = core.CLOCKS[machine];
  return s;
}
// Two patterns of 16 rows looping on the first: notes on all three
// channels, a buzz on A, noise on B, a note off and a sound change mid-note.
function theSong(lanes, o) {
  const opts = o || {};
  const smp = { name: 'lanes', lanes };
  const other = opts.other || { name: 'other', lanes: { volume: { steps: vol([14, 10, 6]), hold: true } } };
  const env = { shape: 8, period: 280 };
  const s = songWith(core, [
    { A: { 0: { note: 48, sample: 1, envelope: env }, 6: { note: 50 }, 11: { note: 'off' }, 12: { note: 52, envelope: env } },
      B: { 0: { note: 60, sample: 1, noise: 5 }, 5: { note: 62 }, 9: { sample: 2 }, 13: { note: 65, sample: 1 } },
      C: { 2: { note: 72, sample: 2 }, 7: { note: 74, sample: 1 }, 14: { note: 76, sample: 1 } } },
    { A: { 0: { note: 47 }, 8: { note: 45, envelope: env } }, B: { 0: { note: 59 }, 10: { note: 57, noise: 9 } }, C: { 3: { note: 71 }, 11: { sample: 2 } } }
  ], { patterns: 2, positions: [0, 1], loop: 0, speed: opts.speed || 3, samples: [smp, other] });
  // o.steady: no sound changed in the middle of a note.
  if (opts.steady) s.patterns.forEach((p) => App.core.positionCells(p).forEach((l) => l.forEach((c, r) => { if (c && c.sample !== undefined && c.note === undefined) l[r] = null; })));
  return onMachine(s, opts.machine || 'ZX128');
}
// Played by the one complete player on both machines: the game binary as a
// game calls it and the .xay file, every frame as the app.
function check(lanes, what, o) {
  for (const machine of ['ZX128', 'PENTAGON']) {
    const song = theSong(lanes, Object.assign({ machine }, o || {}));
    expect(!!song.samples[0].lanes, what).toBe(true);
    playsGame(song, machine);
    playsXay(song, machine);
  }
}

// Each lane alone, long enough that no table holds it with the others (a
// shape lane keeps every sound in lanes: 18.4).
const SHAPE = { steps: [null, null, null, null, null, 12, null], loop: 0 };
const ALONE = {
  volume: { steps: vol([15, 13, 11, 9, 7], [0, -1, 0, 1, 0]), loop: 1 },
  switches: { steps: [{ tone: true }, { tone: true, noise: true }, { noise: true }, { tone: true, buzz: true }, { buzz: true }], loop: 2 },
  pitch: { steps: [0, 3, -3, 300, -2000], loop: 1 },
  noise: { steps: [0, 5, -7, 15, -16], loop: 0 },
  buzz: { steps: [0, 40, -100, 127, -128], loop: 3 },
  shape: { steps: [null, 10, null, 14, 8], loop: 1 }
};

describe('a lane sound played by the one complete player as the app plays it', () => {
  for (const name of core.LANES) {
    it(`the ${name} lane alone, looping`, () => {
      const lanes = { [name]: ALONE[name] };
      if (name !== 'shape') lanes.shape = SHAPE;
      check(lanes, name + ' alone');
    });
  }

  it('every lane together, each its own length, loop and hold', () => {
    check({
      volume: { steps: vol([15, 12, 9], [0, -1, 0]), hold: true },
      switches: { steps: [{ tone: true, buzz: true }, { tone: true, noise: true, buzz: true }, { noise: true }, { tone: true }], loop: 1 },
      pitch: { steps: [0, 7, -7, 2, 5, -1], loop: 2 },
      noise: { steps: [1, -1], hold: true },
      buzz: { steps: [3, -3, 10, -10, 0, 5, 9], loop: 0 },
      shape: { steps: [null, 10, null, null, 14], hold: true }
    }, 'all six');
  });

  it('keep on and off: pitch, noise and buzz totals, looping and held (a held step adds nothing again)', () => {
    const sw = { steps: [{ tone: true, noise: true }, { tone: true, buzz: true }, { tone: true }], loop: 0 };
    check({ switches: sw, pitch: { steps: [5, -2, 9], loop: 1, keep: true }, noise: { steps: [1, 2], loop: 0, keep: true }, buzz: { steps: [-4, 6, 3], loop: 2, keep: true }, shape: SHAPE }, 'keep, looping');
    check({ switches: sw, pitch: { steps: [5, -2, 9], hold: true, keep: true }, noise: { steps: [1, 2], hold: true, keep: true }, buzz: { steps: [-4, 6, 3], hold: true, keep: true }, shape: SHAPE }, 'keep, held');
    check({ switches: sw, pitch: { steps: [5, -2, 9], hold: true }, noise: { steps: [1, 2], hold: true }, buzz: { steps: [-4, 6, 3], hold: true }, shape: SHAPE }, 'no keep, held');
  });

  it('odd and even counts of switches, from one step to 64', () => {
    for (const n of [1, 2, 3, 7, 63, 64]) {
      const steps = [];
      for (let i = 0; i < n; i++) steps.push({ tone: i % 3 !== 1, noise: i % 2 === 1, buzz: i % 4 === 0 });
      check({ switches: { steps, loop: n > 1 ? n - 2 : 0 }, volume: { steps: vol([15, 14, 13, 12, 11]), loop: 0 }, shape: SHAPE }, n + ' switches');
    }
  });

  it('shape and restart steps write the buzz shape, only on a channel whose buzz is on', () => {
    check({
      switches: { steps: [{ tone: true, buzz: true }, { buzz: true, restart: true }, { tone: true }, { buzz: true, restart: true }], loop: 0 },
      shape: { steps: [null, null, 12, null, 10], loop: 2 }
    }, 'shape and restart');
    check({ switches: { steps: [{ buzz: true }, { buzz: true }, { buzz: true, restart: true }], hold: true } }, 'restart held');
  });

  it('lanes of 64 steps, loops at their ends, and the slowest speed of 1', () => {
    const long = [];
    for (let i = 0; i < 64; i++) long.push((i * 37) % 200 - 100);
    check({ pitch: { steps: long, loop: 63 }, buzz: { steps: long.map((v) => v % 128), loop: 0 }, volume: { steps: vol([15]), loop: 0 }, shape: SHAPE }, '64 steps', { speed: 1 });
  });
});
