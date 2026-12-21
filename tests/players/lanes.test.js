// SPDX-License-Identifier: GPL-3.0-or-later
// Lane sounds in the compact form (compact-player-spec.md section 18, XAY
// 1.8): the exporter's choice between a table and lanes (18.4), and the
// player trimmed to the song, the game build and the "Any song" build, run
// in the test-only Z80 core on the 128K and the Pentagon, playing every
// frame as the app over the song and its loop twice more (18.5, section
// 10's test). REQ: SND-027, EXP-008, EXP-011, NFR-005.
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
// The data, its player built from what the data uses (how.extra: switches
// added; how.any: the "Any song" build), run in the core.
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
// Played every way: the program build and the game build on the machine.
function check(lanes, what, o) {
  for (const machine of ['ZX128', 'PENTAGON']) {
    const song = theSong(lanes, Object.assign({ machine }, o || {}));
    const r = run(song, machine);
    expect(r.built.report.lanes, what + ': stored as lanes').toBe(true);
    expect(r.switches, what).toContain('ITEM_LANES');
    same(r.built.frames, r.want, `${what}, ${machine}, reference player`);
    same(r.frames, r.want, `${what}, ${machine}, Z80 program build`);
    same(run(song, machine, { game: true }).frames, r.want, `${what}, ${machine}, Z80 game build`);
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

describe('a lane sound played by the Z80 player as the app plays it (18.5)', () => {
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

  it('the "Any song" build plays lane data (15.11)', () => {
    const song = theSong({ volume: ALONE.volume, pitch: ALONE.pitch, shape: SHAPE });
    const r = run(song, 'ZX128', { any: true });
    same(r.frames, r.want, 'Any song build');
  });
});

describe('the exporter stores each lane sound smallest first (18.4)', () => {
  it('a lane sound a table holds, no larger, is written as that table: no lane code in the player', () => {
    const lanes = { volume: { steps: vol([15, 12, 9, 6]), loop: 2 } };
    const song = theSong(lanes, { steady: true });
    const r = run(song, 'ZX128');
    expect(r.built.report.lanes).toBe(false);
    expect(r.switches).not.toContain('ITEM_LANES');
    same(r.frames, r.want, 'as a table');
    const asTable = core.lanesAsTables(song);
    expect(Array.from(F.buildCompact(asTable, { target: 'ZX128' }).data)).toEqual(Array.from(r.built.data));
  });

  it('where a sound is changed in the middle of a note, which a table plays otherwise, the lanes are kept', () => {
    // Eight table lines, where the lanes' positions are at most 3: the
    // sound changed to mid-note goes on from other places.
    const other = { name: 'other', lanes: { volume: { steps: vol([14, 10, 6, 2]), loop: 0 } } };
    const song = theSong({ volume: { steps: vol([15, 12, 9, 6]), loop: 2 }, pitch: { steps: [0, 1, 2], loop: 0 } }, { other });
    expect(core.sequenceSong(core.lanesAsTables(song)).frames.map(String)).not.toEqual(core.sequenceSong(song).frames.map(String));
    expect(core.lanesToTable(song.samples[1].lanes).frames.length).toBe(8);
    const r = run(song, 'ZX128');
    expect(r.built.report.lanes).toBe(true);
    same(r.frames, r.want, 'kept as lanes');
  });

  it('lanes at their defaults are left out of the mask', () => {
    const lanes = { volume: { steps: vol([15, 15]), loop: 0 }, pitch: { steps: [0], loop: 0 }, shape: { steps: [null, 9], hold: true } };
    const b = F.compactInternals.soundBytes({ name: '', lanes });
    expect(b[0]).toBe(0xc0 | 0x20);
    expect(b.slice(1)).toEqual([0x81, 0xff, 9]);
  });

  it('a table sound turned into lanes and stored as lanes plays the same frames as the table (18.5)', () => {
    const table = sound([{ volume: 15, pitch: 4, pitchAccumulates: true }, { volume: 13, volumeSlide: -1, noise: true, noiseOffset: 2, offsetAccumulates: true },
      { volume: 12, env: true, envOffset: -3 }, { volume: 10, tone: false, noise: true, noiseOffset: -1, offsetAccumulates: true }], 1);
    const lanes = Object.assign(core.tableToLanes(table), { shape: SHAPE });
    const withShape = theSong(lanes);
    const r = run(withShape, 'ZX128');
    expect(r.built.report.lanes).toBe(true);
    same(r.frames, r.want, 'table as lanes');
  });

  it('a song with no lane sound keeps the 1.7 data, the .xay mark #15 and a player without lane code', () => {
    const plain = theSong({}, {});
    plain.samples[1] = sound([{ volume: 15 }, { volume: 12 }], 1); global.App.core.storeInstruments(plain);
    plain.samples[2] = sound([{ volume: 14 }, { volume: 10 }, { volume: 6 }], 2); global.App.core.storeInstruments(plain);
    const r = run(plain, 'ZX128');
    expect(r.built.report.lanes).toBe(false);
    expect(r.uses.lanes).toBe(false);
    expect(r.switches).not.toContain('ITEM_LANES');
    expect(F.exportXay(plain, { target: 'ZX128' }).bytes[3]).toBe(0x15);
    const lane = theSong({ shape: SHAPE, volume: ALONE.volume });
    const x = F.exportXay(lane, { target: 'ZX128' });
    expect(x.bytes[3]).toBe(0x18);
    expect(F.readXay(x.bytes).ok).toBe(true);
  });
});

describe('the lane code, its size and its time (18.4)', () => {
  it('the lane code is the bytes the exporter counts, in the whole game build', () => {
    const a = F.buildPlayer('compact', { switches: [], game: true });
    const b = F.buildPlayer('compact', { switches: ['ITEM_LANES'], game: true });
    expect(b.size - a.size).toBe(F.compactInternals.LANES_CODE);
    console.log('NOTE: lane code ' + (b.size - a.size) + ' bytes in the whole game build');
  });

  it('the time model is at or above every frame of the game build on lane sounds; the worst case of six lanes on three channels measured', () => {
    const full = (name) => {
      const steps = [];
      for (let i = 0; i < 64; i++) {
        if (name === 'volume') steps.push({ volume: (i * 7) % 16, slide: [-1, 0, 1][i % 3] });
        else if (name === 'switches') steps.push({ tone: i % 3 !== 0, noise: i % 2 === 0, buzz: true, restart: i % 5 === 0 });
        else if (name === 'shape') steps.push(i % 2 ? null : 8 + (i % 7));
        else steps.push(((i * 37) % 31) - 16);
      }
      const lane = { steps, loop: 63 };
      if (name === 'pitch' || name === 'buzz') lane.keep = true;
      return lane;
    };
    const lanes = {};
    core.LANES.forEach((name) => { lanes[name] = full(name); });
    const env = { shape: 10, period: 200 };
    const cells = { A: {}, B: {}, C: {} };
    for (let r = 0; r < 16; r += 4) {
      cells.A[r] = { note: 40 + r, sample: 1, envelope: env };
      cells.B[r + 1] = { note: 55 + r, sample: 1, noise: r };
      cells.C[r + 2] = { note: 64 + r, sample: 1, envelope: env };
    }
    const worst = songWith(core, cells, { rows: 16, speed: 1, samples: [{ name: 'six', lanes }] });
    let slowest = 0;
    for (const song of [worst, theSong({ volume: ALONE.volume, pitch: ALONE.pitch, buzz: ALONE.buzz, shape: SHAPE })]) {
      const r = run(song, 'ZX128', { game: true });
      same(r.frames, r.want, 'game build');
      const model = F.gameFrameTimes(r.player, r.built.data, r.times.length);
      r.times.forEach((t, i) => { if (t > model[i]) throw new Error(`frame ${i}: measured ${t} T over the model's ${model[i]} T`); });
      slowest = Math.max(slowest, ...r.times);
    }
    console.log('NOTE: slowest lane frame ' + slowest + ' T, ' + (100 * slowest / 70908).toFixed(2) + '% of a 128K frame');
  });
});
