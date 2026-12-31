// SPDX-License-Identifier: GPL-3.0-or-later
// The game build in steps (EXP-002, EXP-008, UIX-023): the build the Pro status bar's Player time
// and Song size come from is work written as steps (a generator, as the PT3 export and the imports
// are), so a paced runner hands the page back between them and the page never waits for the whole
// search. Run straight through, the steps are buildGame: the same bytes. No step holds more than
// one piece of the heavy work: one play of a song by the sequencer, one way of the planner fit, or
// one stretch of the player's model. A run dropped part way (a newer edit came) leaves nothing
// half made behind it. One build runs at a time: asked again for the same song it is the same
// run; asked for another song, the run before is dropped.
// REQ: EXP-002, EXP-008, NFR-011, UIX-023.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { pt3 } = require('../helpers/golden-songs.js');
const simple = require('../helpers/simple-songs.js');

const App = load('src/formats/game.js');
load('src/formats/compact-fit.js');
load('src/presets/sound-library.js');
load('src/analysis/dsp.js');
const F = App.formats;
const core = App.core;

const parts = () => simple.simpleSong(App, Object.assign({}, simple.SONGS['four parts'], { machine: 'ZX128' }));
const SONGS = [['a song of cells', () => pt3('moonlight.pt3')], ['a song with parts', parts]];
const bytesOf = (r) => ({ ok: r.ok, form: r.form, bin: Array.from(r.bin), data: Array.from(r.data), slowestT: r.slowestT, slowest: r.slowest, items: r.items, work: r.work, workEnd: r.workEnd, bytes: r.bytes });
const OPTIONS = { target: 'ZX128', address: 32768 };
// The compact reference, named where a test reads its search (EXP-044).
const COMPACT = Object.assign({ form: 'compact' }, OPTIONS);

// The steps run to the end: -> { value, steps }.
function runAll(steps, each) {
  let n = 0;
  let r = steps.next();
  while (!r.done) { n++; if (each) each(n); r = steps.next(); }
  return { value: r.value, steps: n };
}
// Counts the calls of an app function while fn runs, told to `seen` as they come.
function counted(owner, name, seen, fn) {
  const real = owner[name];
  owner[name] = function () { seen(name); return real.apply(this, arguments); };
  Object.keys(real).forEach((k) => { owner[name][k] = real[k]; });
  try { return fn(); } finally { owner[name] = real; }
}

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('the game build in steps', () => {
  for (const [name, make] of SONGS) {
    it(name + ': run straight through, the steps give what buildGame gives', () => {
      const song = make();
      F.forgetCompactData();
      const whole = bytesOf(F.buildGame(song, OPTIONS));
      F.forgetCompactData();
      const run = runAll(F.buildGameSteps(JSON.parse(JSON.stringify(song)), OPTIONS));
      expect(bytesOf(run.value)).toEqual(whole);
      // The compact reference's search hands the page back many times in one
      // build: more often than it tries a form (test-only form, EXP-044).
      F.forgetCompactData();
      expect(runAll(F.buildGameSteps(JSON.parse(JSON.stringify(song)), COMPACT)).steps).toBeGreaterThan(20);
    });

    it(name + ': no step plays more than one song', () => {
      const song = make();
      F.forgetCompactData();
      let inStep = 0;
      let most = 0;
      const steps = F.buildGameSteps(song, OPTIONS);
      counted(core, 'sequenceSong', () => { inStep++; if (inStep > most) most = inStep; }, () => {
        let r = steps.next();
        while (!r.done) { inStep = 0; r = steps.next(); }
        expect(r.value.ok).toBe(true);
      });
      expect(most).toBe(1);
    });

    it(name + ': a run dropped part way leaves nothing half made', () => {
      const song = make();
      F.forgetCompactData();
      const fresh = bytesOf(F.buildGame(JSON.parse(JSON.stringify(song)), OPTIONS));
      const total = (() => { F.forgetCompactData(); return runAll(F.buildGameSteps(song, OPTIONS)).steps; })();
      // Dropped after a few steps, at a third, at two thirds and one step from the end.
      for (const at of [3, Math.floor(total / 3), Math.floor(2 * total / 3), total - 1]) {
        F.forgetCompactData();
        const steps = F.buildGameSteps(song, OPTIONS);
        for (let k = 0; k < at; k++) steps.next();
        // The run is let go here. The next build starts from whatever it kept.
        expect(bytesOf(F.buildGame(song, OPTIONS)), name + ' after a run dropped at step ' + at + ' of ' + total).toEqual(fresh);
        expect(bytesOf(runAll(F.buildGameSteps(song, OPTIONS)).value)).toEqual(fresh);
      }
    });
  }

  // The planner fit is the compact reference's (EXP-044): named here.
  it('a song with parts: no step holds more than one way of the planner fit', () => {
    const song = parts();
    F.forgetCompactData();
    load('src/formats/pt3-fit.js');
    const S = F.pt3FitSteps;
    let inStep = 0;
    let most = 0;
    let ways = 0;
    const steps = F.buildGameSteps(song, COMPACT);
    // Each way of the fit lays the song's rows out as lines once (pt3FitSteps.timeline).
    counted(S, 'timeline', () => { ways++; inStep++; if (inStep > most) most = inStep; }, () => {
      let r = steps.next();
      while (!r.done) { inStep = 0; r = steps.next(); }
    });
    expect(ways).toBeGreaterThan(7);
    expect(most).toBe(1);
  });

  it('the refusals come as buildGame gives them', () => {
    const song = pt3('moonlight.pt3');
    for (const o of [{ target: 'ZX128', address: 100 }, { target: 'ZX128', address: 70000 }, { target: 'ZX128', address: 32768, work: 32770 }]) {
      F.forgetCompactData();
      const whole = F.buildGame(song, o);
      F.forgetCompactData();
      const stepped = runAll(F.buildGameSteps(song, o)).value;
      expect(whole.ok).toBe(false);
      expect(JSON.stringify(stepped)).toBe(JSON.stringify(whole));
    }
  });

  it('the bank build in steps is the bank build', () => {
    const song = pt3('summer.pt3');
    const o = { target: 'ZX128', bank: 4 };
    F.forgetCompactData();
    const whole = F.buildGame(song, o);
    F.forgetCompactData();
    const stepped = runAll(F.buildGameSteps(song, o)).value;
    expect(whole.ok).toBe(true);
    expect(Array.from(stepped.bin)).toEqual(Array.from(whole.bin));
    expect(Array.from(stepped.stub.bytes)).toEqual(Array.from(whole.stub.bytes));
    expect(stepped.slowestT).toBe(whole.slowestT);
  });
});

// The one complete player's builds in steps (EXP-044, UIX-023): the game
// build, the bank build, the .tap's build and a set hand the page back
// after every way is packed and after it is played by the model, so no
// step holds more than one way's packing or one way's play. Before, the
// game build was two steps, its middle one every way at once (up to 281 ms
// for enchanted_woods.pt3 in Node on the reference PC, 31 December 2026).
// The limit for one step is the slices' (ui.SLICE_LIMIT_MS, 100 ms: the
// time a user feels as at once).
load('src/ui/slices.js');
describe('the one complete player in steps', () => {
  const { performance } = require('node:perf_hooks');
  // -> { value, steps, longest (ms) }
  const timedRun = (steps) => {
    let n = 0;
    let longest = 0;
    let t = performance.now();
    let r = steps.next();
    for (;;) {
      longest = Math.max(longest, performance.now() - t);
      if (r.done) return { value: r.value, steps: n, longest };
      n++;
      t = performance.now();
      r = steps.next();
    }
  };
  const ways = (song, o) => F.buildMixed(F.songOnMachine(song, o.target), o).tries.length;

  it('the game build and the bank build: two steps a way at least, the same bytes as run whole, no step past the slices\' limit', () => {
    const song = pt3('moonlight.pt3');
    for (const o of [OPTIONS, { target: 'ZX128', bank: 4 }]) {
      const whole = F.buildGame(JSON.parse(JSON.stringify(song)), o);
      const run = timedRun(F.buildGameSteps(JSON.parse(JSON.stringify(song)), o));
      expect(Array.from(run.value.bin)).toEqual(Array.from(whole.bin));
      expect(run.steps).toBeGreaterThanOrEqual(2 * ways(song, { target: 'ZX128', events: true, effects: false }));
      expect(run.longest, JSON.stringify(o)).toBeLessThan(App.ui.SLICE_LIMIT_MS);
    }
  });

  it('the .tap\'s build: two steps a way at least, the same as buildSpectrum', () => {
    const song = pt3('moonlight.pt3');
    const whole = F.buildSpectrum(JSON.parse(JSON.stringify(song)), { target: 'ZX128' });
    const run = timedRun(F.buildSpectrumSteps(JSON.parse(JSON.stringify(song)), { target: 'ZX128' }));
    expect(run.value.ok).toBe(true);
    expect(Array.from(run.value.bytes || run.value.player.bytes)).toEqual(Array.from(whole.bytes || whole.player.bytes));
    expect(run.steps).toBeGreaterThanOrEqual(2 * ways(song, { target: 'ZX128', prog: true }));
    expect(run.longest).toBeLessThan(App.ui.SLICE_LIMIT_MS);
  });

  it('a set: two steps a way of each song at least, the same as buildGameSet', () => {
    const two = ['moonlight.pt3', 'summer.pt3'].map((f) => pt3(f));
    const whole = F.buildGameSet(JSON.parse(JSON.stringify(two)), { target: 'ZX128' });
    const run = timedRun(F.buildGameSetSteps(JSON.parse(JSON.stringify(two)), { target: 'ZX128' }));
    expect(whole.ok).toBe(true);
    expect(Array.from(run.value.bin)).toEqual(Array.from(whole.bin));
    expect(run.steps).toBeGreaterThanOrEqual(2 * (ways(two[0], { target: 'ZX128', events: true }) + ways(two[1], { target: 'ZX128', events: true })));
    expect(run.longest).toBeLessThan(App.ui.SLICE_LIMIT_MS);
  });
});

describe('the model of the player in steps', () => {
  it('playCompact in steps gives the frames playCompact gives, and hands back within a stretch of frames', () => {
    const song = pt3('moonlight.pt3');
    const built = F.buildCompact(song, { target: 'ZX128' });
    const count = built.frames.length;
    const whole = F.playCompact(built.data, count);
    const run = runAll(F.playCompactSteps(built.data, count));
    expect(run.value.map((f) => Array.from(f))).toEqual(whole.map((f) => Array.from(f)));
    expect(run.steps).toBe(Math.floor((count - 1) / F.COMPACT.STRETCH));
    expect(F.COMPACT.STRETCH > 0 && F.COMPACT.STRETCH === Math.floor(F.COMPACT.STRETCH)).toBe(true);
  });
  it('the time model in steps gives the times the time model gives', () => {
    const song = pt3('moonlight.pt3');
    const best = F.bestCompact(song, { target: 'ZX128', game: true });
    const whole = F.gameFrameTimes(best.player, best.built.data, best.built.frames.length * 2);
    const run = runAll(F.gameFrameTimesSteps(best.player, best.built.data, best.built.frames.length * 2));
    expect(run.value).toEqual(whole);
    expect(run.steps).toBeGreaterThan(0);
  });
});

describe('one game build at a time, paced', () => {
  // A paced runner that the test turns by hand: each turn runs one step.
  function handRunner() {
    const runs = [];
    const real = App.analysis.runPaced;
    App.analysis.runPaced = (steps, o) => new Promise((resolve) => { runs.push({ steps, o, resolve, done: false }); });
    const turn = (run, most) => {
      for (let k = 0; k < (most || Infinity) && !run.done; k++) {
        if (run.o && run.o.stop && run.o.stop()) { run.done = true; run.resolve(App.analysis.STOPPED); return; }
        const r = run.steps.next();
        if (r.done) { run.done = true; run.resolve(r.value); }
      }
    };
    return { runs, turn, restore: () => { App.analysis.runPaced = real; } };
  }

  it('gives buildGame\'s result', async () => {
    const song = pt3('moonlight.pt3');
    F.forgetCompactData();
    const whole = bytesOf(F.buildGame(song, OPTIONS));
    F.forgetCompactData();
    const got = await F.buildGamePaced(song, OPTIONS);
    expect(bytesOf(got)).toEqual(whole);
  });

  it('asked again for the same song while it runs, it is the same run', async () => {
    const hand = handRunner();
    try {
      const song = pt3('moonlight.pt3');
      F.forgetCompactData();
      const a = F.buildGamePaced(song, OPTIONS);
      hand.turn(hand.runs[0], 5);
      const b = F.buildGamePaced(song, OPTIONS);
      expect(hand.runs.length).toBe(1);
      hand.turn(hand.runs[0]);
      const [ra, rb] = await Promise.all([a, b]);
      expect(ra.ok).toBe(true);
      expect(rb).toBe(ra);
    } finally { hand.restore(); }
  });

  it('asked for another song, the run before is dropped and gives null; only one runs', async () => {
    const hand = handRunner();
    try {
      const first = pt3('moonlight.pt3');
      const second = pt3('summer.pt3');
      F.forgetCompactData();
      const a = F.buildGamePaced(first, OPTIONS);
      // One turn: the complete player's build takes two steps, so it is still running.
      hand.turn(hand.runs[0], 1);
      const b = F.buildGamePaced(second, OPTIONS);
      expect(hand.runs.length).toBe(2);
      // The first run stops at its next turn: it takes no further step.
      let stepped = 0;
      const steps0 = hand.runs[0].steps;
      const next0 = steps0.next.bind(steps0);
      steps0.next = function () { stepped++; return next0(); };
      hand.turn(hand.runs[0]);
      expect(stepped).toBe(0);
      expect(await a).toBe(null);
      hand.turn(hand.runs[1]);
      const rb = await b;
      F.forgetCompactData();
      expect(bytesOf(rb)).toEqual(bytesOf(F.buildGame(second, OPTIONS)));
    } finally { hand.restore(); }
  });

  it('the same song changed in place is another song: the run before is dropped', async () => {
    const hand = handRunner();
    try {
      const song = pt3('moonlight.pt3');
      F.forgetCompactData();
      const a = F.buildGamePaced(song, OPTIONS);
      hand.turn(hand.runs[0], 1);
      song.speed = (song.speed || 3) + 1;
      const b = F.buildGamePaced(song, OPTIONS);
      expect(hand.runs.length).toBe(2);
      hand.turn(hand.runs[0]);
      expect(await a).toBe(null);
      hand.turn(hand.runs[1]);
      const rb = await b;
      F.forgetCompactData();
      expect(bytesOf(rb)).toEqual(bytesOf(F.buildGame(JSON.parse(JSON.stringify(song)), OPTIONS)));
    } finally { hand.restore(); }
  });

  it('a caller\'s own stop drops the run', async () => {
    const hand = handRunner();
    try {
      const song = pt3('summer.pt3');
      F.forgetCompactData();
      let stale = false;
      const a = F.buildGamePaced(song, OPTIONS, { stop: () => stale });
      hand.turn(hand.runs[0], 1);
      stale = true;
      hand.turn(hand.runs[0]);
      expect(await a).toBe(null);
      // Nothing is left running: the next ask starts a run of its own.
      const b = F.buildGamePaced(song, OPTIONS);
      expect(hand.runs.length).toBe(2);
      hand.turn(hand.runs[1]);
      expect((await b).ok).toBe(true);
    } finally { hand.restore(); }
  });
});
