// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-024, UIX-029, VCH-010, EDT-002, EDT-020, EDT-023, FMT-038, NFR-011, PLT-008.
// A song-wide edit written in slices (one-format.md 5.4; docs/02-architecture.md,
// "The open step"; D0k, 23 December 2026: the block under the playhead first,
// playback never waits).
// - The store's open step: in the history at once, amended by each slice, the
//   listeners told only the blocks a slice wrote; cut by an edit, another open,
//   Undo, Redo or another song, its rest kept with the step and handed back when
//   the song comes back to it or carried into the edit made while it was open;
//   finishPending has the work write what is left.
// - The slices (ui.createSlices): the edited block (the one on screen, and while
//   playing the one under the playhead) written in the edit itself; the rest in
//   slices when the whole would pass 100 ms by the running estimate, each slice
//   100 ms less the measured redraw (one block a slice at 100 ms or more of
//   redraw), else in the same edit; the song after the last slice equals the
//   whole plan written in the same order byte for byte, and the whole plan in
//   block order with ornaments compared by their steps and frame for frame;
//   one Undo step, Undo after the last slice gives the song before, Redo the
//   song after; Undo, Redo and a second edit while slices are pending end
//   equal to the whole plan from the new state, one Undo step per edit; save,
//   autosave and export finish the slices first.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const C = require('../../helpers/cell-cases.js');
const { canon: canonOf } = require('../../helpers/song-canon.js');

const App = C.app();
load('src/ui/store.js');
load('src/ui/slices.js');
load('src/ui/keeper.js');
const core = App.core;
const ui = App.ui;
const clone = (x) => JSON.parse(JSON.stringify(x));
const canon = (s) => canonOf(core, s);
const text = (s) => JSON.stringify(Object.assign({}, s, { versions: undefined }));

// A chord in turn (FMT-038) under the Tune and the Bass: each block adds ornaments, so the order they are written in shows.
const CHORD = (k) => ({ tune: [{ row: 0, length: 16, note: 72 + k, sound: 'plain' }], bass: [{ row: 0, length: 16, note: 36 + k }], chords: [60 + k, 64 + k, 67 + k].map((note) => ({ row: 8, length: 8, note })) });
const TUNE = (k) => ({ tune: [{ row: 0, length: 8, note: 60 + k, sound: 'plain' }, { row: 8, length: 8, note: 64 + k, sound: 'plain' }], bass: [{ row: 0, length: 16, note: 40 + k }] });

// A song of `n` labelled blocks of 16 rows, played in order.
function song(n, machine) {
  const blocks = [];
  for (let b = 0; b < n; b++) blocks.push(b % 2 ? TUNE(b) : CHORD(b));
  const positions = blocks.map((x, i) => i);
  const s = C.blank(machine || 'ZX128', 16, 6, n, positions);
  blocks.forEach((parts, b) => { s.patterns[b].parts = clone(parts); });
  const P = C.held(s);
  for (let pi = 0; pi < P.patterns.length; pi++) core.planCells.place(P, pi);
  return P;
}
// A clock the test moves: every reading `step` ms later; idle calls run when the test says.
function fakeClock(step) {
  const queue = [];
  let t = 0;
  return {
    queue,
    now: () => (t += step),
    idle: (fn) => { const id = { fn }; queue.push(id); return id; },
    cancel: (id) => { const i = queue.indexOf(id); if (i >= 0) queue.splice(i, 1); },
    runOne: () => { const id = queue.shift(); if (id) id.fn(); return !!id; },
    runAll: () => { let n = 0; while (queue.length) { queue.shift().fn(); n++; } return n; }
  };
}
function setup(n, step, opts) {
  const o = opts || {};
  const store = ui.createStore({ song: song(n, o.machine) });
  store.set({ start: false });
  const clock = fakeClock(step);
  if (o.layout) clock.layout = () => o.layout(clock);
  const slices = ui.createSlices(store, { clock });
  const heard = [];
  store.subscribe((state, changed, what) => { if (changed.indexOf('song') !== -1) heard.push({ slice: changed.indexOf('slice') !== -1, what }); });
  return { store, clock, slices, heard };
}
// The whole plan of `kind` on a copy of `before`, its blocks written in `order` (block numbers as each was written).
function wholeInOrder(before, kind, args, order) {
  const s = clone(before);
  const job = core.planEdits.jobs[kind].apply(null, [s].concat(args));
  order.forEach((b) => { job.first([b]); job.step(); });
  expect(job.pending()).toEqual([]);
  return s;
}
function whole(before, kind, args) {
  const s = clone(before);
  core.planEdits.finish(core.planEdits.jobs[kind].apply(null, [s].concat(args)));
  return s;
}
function samePlay(a, b) {
  const want = C.textOf(C.play(clone(a)));
  const got = C.textOf(C.play(clone(b)));
  expect(got.length).toBe(want.length);
  const at = want.findIndex((v, i) => v !== got[i]);
  expect(at === -1 ? null : { frame: at }).toBe(null);
}
const slower = (s) => [{ speed: s.speed + 1 }];

describe('the store\'s open step', () => {
  function bare() {
    const store = ui.createStore({ song: song(3) });
    const calls = [];
    const work = {
      cut: (cause) => { calls.push(['cut', cause]); return [{ rest: cause }]; },
      retake: (rest) => { calls.push(['retake']); return rest; },
      resume: (rest, h, how) => { calls.push(['resume', how, rest[0].rest]); work.handle = h; },
      finish: () => { calls.push(['finish']); if (work.handle) work.handle.close(); }
    };
    store.setWork(work);
    return { store, calls, work };
  }
  it('is in the history at once, amended by each slice and told only the blocks it wrote', () => {
    const { store } = bare();
    const heard = [];
    store.subscribe((state, changed, what) => heard.push([changed.slice(), what]));
    const before = text(store.state.song);
    const h = store.open((s) => { s.title = 'one'; return true; }, null, 'history.step.song');
    // The edit itself is told as the first part of an edit in slices.
    expect(heard[heard.length - 1]).toEqual([['song', 'slice'], null]);
    expect(store.history().undo).toBe(1);
    expect(store.pending()).toBe(true);
    expect(h.amend((s) => { s.patterns[1].name = 'x'; return [1]; })).toBe(true);
    expect(heard[heard.length - 1]).toEqual([['song', 'slice'], { patterns: [1] }]);
    expect(h.close()).toBe(true);
    expect(store.pending()).toBe(false);
    // The close is told as 'settled' alone: what is drawn from the whole song is worked out once now.
    expect(heard[heard.length - 1]).toEqual([['settled'], undefined]);
    expect(h.amend(() => [0])).toBe(false);
    const after = text(store.state.song);
    store.undo();
    expect(text(store.state.song)).toBe(before);
    store.redo();
    expect(text(store.state.song)).toBe(after);
  });
  it('an edit while it is open cuts it; the edit takes the rest on, holds the whole song, and the work goes on from it', () => {
    const { store, calls } = bare();
    const before = text(store.state.song);
    store.open((s) => { s.title = 'one'; return true; }, null);
    store.edit((s) => { s.patterns[0].name = 'cell'; return true; }, { patterns: [0] });
    expect(calls).toEqual([['cut', 'edit'], ['retake'], ['resume', 'carried', 'edit']]);
    expect(store.history().undo).toBe(2);
    store.undo();
    store.undo();
    expect(text(store.state.song)).toBe(before);
  });
  it('Undo while it is open cuts it and keeps the rest with the step; Redo hands it back on the song as it was', () => {
    const { store, calls } = bare();
    store.open((s) => { s.title = 'one'; return true; }, null);
    const cutAt = text(store.state.song);
    store.undo();
    expect(calls).toEqual([['cut', 'undo']]);
    store.redo();
    expect(text(store.state.song)).toBe(cutAt);
    expect(calls).toEqual([['cut', 'undo'], ['resume', 'restored', 'undo']]);
  });
  it('a step the song comes back to is handed its rest: Undo of the edit above it', () => {
    const { store, calls } = bare();
    store.open((s) => { s.title = 'one'; return true; }, null);
    store.edit((s) => { s.title = 'two'; return true; }, null);
    calls.length = 0;
    store.undo();
    expect(calls[calls.length - 1]).toEqual(['resume', 'restored', 'edit']);
  });
  it('an edit that changes nothing gives the open step its work back', () => {
    const { store, calls } = bare();
    store.open((s) => { s.title = 'one'; return true; }, null);
    expect(store.edit(() => false, null)).toBe(false);
    expect(calls).toEqual([['cut', 'edit'], ['resume', 'carried', 'edit']]);
    expect(store.history().undo).toBe(1);
  });
  it('finishPending has the work write what is left; another song cuts it and forgets it', () => {
    const { store, calls, work } = bare();
    work.handle = store.open((s) => { s.title = 'one'; return true; }, null);
    ui.finishPending(store.state.song);
    expect(calls).toEqual([['finish']]);
    expect(store.pending()).toBe(false);
    store.open((s) => { s.title = 'two'; return true; }, null);
    store.setSong(song(2));
    expect(calls[calls.length - 1]).toEqual(['cut', 'song']);
    expect(store.history().undo).toBe(0);
  });
});

describe('a song-wide edit in slices', () => {
  it('the block on screen is written in the edit itself; the rest in slices, each telling the store only its blocks', () => {
    const { store, clock, slices, heard } = setup(8, 30);
    store.set({ position: 3 });
    const before = clone(store.state.song);
    expect(slices.edit('tempo', slower(before))).toBe(true);
    const shown = before.positions[3];
    expect(slices.order()[0]).toBe(shown);
    expect(slices.pending().length > 0).toBe(true);
    expect(store.history().undo).toBe(1);
    heard.length = 0;
    const slicesRun = clock.runAll();
    expect(slicesRun > 1).toBe(true);
    expect(slices.pending()).toEqual([]);
    expect(store.pending()).toBe(false);
    expect(store.history().undo).toBe(1);
    const told = [];
    heard.forEach((x) => { expect(x.slice).toBe(true); expect(Array.isArray(x.what.patterns)).toBe(true); told.push(...x.what.patterns); });
    expect(told.slice().sort((a, b) => a - b)).toEqual(slices.order().slice(1).sort((a, b) => a - b));
    // The rest in the order the blocks play from the block on screen.
    expect(slices.order()).toEqual([3, 4, 5, 6, 7, 0, 1, 2].map((p) => before.positions[p]));
  });
  it('the song after the last slice is the whole plan: byte for byte in the same order, and in block order by its steps and frame for frame', () => {
    ['ZX128', 'PENTAGON'].forEach((machine) => {
      const { store, clock, slices } = setup(8, 30, { machine });
      store.set({ position: 5 });
      const before = clone(store.state.song);
      slices.edit('tempo', slower(before));
      clock.runAll();
      expect(text(store.state.song)).toBe(text(wholeInOrder(before, 'tempo', slower(before), slices.order())));
      const plain = whole(before, 'tempo', slower(before));
      expect(canon(store.state.song)).toBe(canon(plain));
      samePlay(store.state.song, plain);
    });
  });
  it('Swap channels and a part\'s sound in slices end as their whole plans', () => {
    const { store, clock, slices } = setup(6, 30);
    let before = clone(store.state.song);
    slices.edit('swapChannels', [0, 2]);
    clock.runAll();
    expect(canon(store.state.song)).toBe(canon(whole(before, 'swapChannels', [0, 2])));
    before = clone(store.state.song);
    const id = core.partSoundEntry(before, 'tune').id;
    const louder = (s) => { const e = core.listEntryOf(s, id); e.name = (e.name || '') + ' 2'; e.sound.volume = Math.max(1, (e.sound.volume || 15) - 3); };
    slices.edit('sound', [id, louder]);
    clock.runAll();
    expect(canon(store.state.song)).toBe(canon(whole(before, 'sound', [id, louder])));
  });
  it('one Undo step: Undo after the last slice gives the song before, Redo the song after', () => {
    const { store, clock, slices } = setup(8, 30);
    const before = text(store.state.song);
    slices.edit('tempo', slower(store.state.song));
    clock.runAll();
    const after = text(store.state.song);
    expect(store.history().undo).toBe(1);
    store.undo();
    expect(text(store.state.song)).toBe(before);
    store.redo();
    expect(text(store.state.song)).toBe(after);
    expect(clock.queue.length).toBe(0);
  });
  it('Undo while slices are pending gives the song before; Redo writes the rest on and ends at the whole plan', () => {
    const { store, clock, slices } = setup(8, 30);
    const start = clone(store.state.song);
    slices.edit('tempo', slower(start));
    clock.runOne();
    expect(slices.pending().length > 0).toBe(true);
    store.undo();
    expect(text(store.state.song)).toBe(text(start));
    expect(clock.queue.length).toBe(0);
    store.redo();
    expect(slices.pending().length > 0).toBe(true);
    clock.runAll();
    expect(canon(store.state.song)).toBe(canon(whole(start, 'tempo', slower(start))));
    // Undo and Redo again meet the same songs.
    const after = canon(store.state.song);
    store.undo();
    expect(text(store.state.song)).toBe(text(start));
    store.redo();
    clock.runAll();
    expect(canon(store.state.song)).toBe(after);
  });
  it('a second edit while slices are pending ends at the whole plan from the new state, one Undo step for each edit', () => {
    const { store, clock, slices } = setup(8, 30);
    const start = clone(store.state.song);
    slices.edit('tempo', slower(start));
    clock.runOne();
    const pendingThen = slices.pending().length;
    expect(pendingThen > 0).toBe(true);
    slices.edit('swapChannels', [0, 2]);
    clock.runAll();
    expect(store.history().undo).toBe(2);
    const first = whole(start, 'tempo', slower(start));
    const both = whole(first, 'swapChannels', [0, 2]);
    expect(canon(store.state.song)).toBe(canon(both));
    samePlay(store.state.song, both);
    // Undo of the second: the first's rest is written on, to its whole plan.
    store.undo();
    clock.runAll();
    expect(canon(store.state.song)).toBe(canon(first));
    store.undo();
    expect(text(store.state.song)).toBe(text(start));
  });
  it('a plain edit while slices are pending takes the rest on: the song ends planned whole', () => {
    const { store, clock, slices } = setup(8, 30);
    const start = clone(store.state.song);
    slices.edit('tempo', slower(start));
    clock.runOne();
    store.edit((s) => { s.title = 'Renamed'; return true; }, null);
    expect(slices.pending().length > 0).toBe(true);
    clock.runAll();
    const want = whole(start, 'tempo', slower(start));
    want.title = 'Renamed';
    expect(canon(store.state.song)).toBe(canon(want));
    expect(store.history().undo).toBe(2);
  });
  it('while playing, the block under the playhead is written first, then the blocks in the order they play from it', () => {
    const { store, clock, slices } = setup(8, 30);
    store.set({ position: 1, playing: true, playPosition: 5 });
    const before = clone(store.state.song);
    slices.edit('tempo', slower(before));
    expect(slices.order().slice(0, 2)).toEqual([before.positions[5], before.positions[1]]);
    // The playhead moves on to a block not yet written: it is the next written.
    const left = slices.pending();
    const next = left[left.length - 1];
    store.set({ playPosition: before.positions.indexOf(next) });
    clock.runOne();
    expect(slices.order()[2]).toBe(next);
    clock.runAll();
    expect(text(store.state.song)).toBe(text(wholeInOrder(before, 'tempo', slower(before), slices.order())));
  });
  it('slices are sized as 100 ms less the measured redraw; at 100 ms or more of redraw, one block a slice', () => {
    // A block takes 20 ms to write (each clock reading 20 ms on): with next to no redraw a slice holds more than one.
    const a = setup(12, 20);
    a.slices.edit('tempo', slower(a.store.state.song));
    const sizes = [];
    let was = a.slices.order().length;
    while (a.clock.runOne()) { sizes.push(a.slices.order().length - was); was = a.slices.order().length; }
    expect(Math.max.apply(null, sizes) > 1).toBe(true);
    // A redraw of 100 ms or more: one block a slice.
    const b = setup(6, 5);
    b.store.subscribe(() => { const until = Date.now() + 105; while (Date.now() < until) { /* a slow redraw */ } });
    b.slices.edit('tempo', slower(b.store.state.song));
    expect(b.store.drawTime() >= 100).toBe(true);
    expect(b.slices.estimate().slice).toBe(0);
    let n = b.slices.order().length;
    while (b.clock.runOne()) { expect(b.slices.order().length - n).toBe(1); n = b.slices.order().length; }
  });
  it('an edit whose whole fits in 100 ms by the estimate is written in the edit itself, the step closed', () => {
    const { store, clock, slices } = setup(4, 0.5);
    // The song's first song-wide edit measures its blocks (no estimate before it: the rest in slices).
    slices.edit('tempo', slower(store.state.song));
    clock.runAll();
    const before = clone(store.state.song);
    slices.edit('tempo', slower(before));
    expect(slices.pending()).toEqual([]);
    expect(store.pending()).toBe(false);
    expect(clock.queue.length).toBe(0);
    expect(canon(store.state.song)).toBe(canon(whole(before, 'tempo', slower(before))));
  });
  it('the estimate: no earlier block of the song measured, the rest in slices; then the mean a block, the redraw, the layout and the close', () => {
    const { store, clock, slices } = setup(4, 0.5);
    // The blocks written in the edit are the edited ones, not a sample of the rest: no estimate from them.
    slices.edit('tempo', slower(store.state.song));
    expect(slices.estimate().mean).toBe(null);
    expect(slices.pending().length).toBe(3);
    clock.runAll();
    expect(slices.estimate().mean).toBe(0.5);
    // Another song: nothing of it measured.
    store.setSong(song(4));
    slices.edit('tempo', slower(store.state.song));
    expect(slices.estimate().mean).toBe(null);
    expect(slices.pending().length).toBe(3);
    clock.runAll();
    // A layout of 40 ms after each redraw counts in the estimate and the slice: 3 blocks x 0.5 plus 40 fits, plus 99 does not.
    let lay = 40;
    const b = setup(4, 0.5, { layout: (clk) => { for (let i = 0; i < lay / 0.5 - 1; i++) clk.now(); } });
    const c = b.slices;
    c.edit('tempo', slower(b.store.state.song));
    b.clock.runAll();
    expect(c.estimate().layout).toBe(lay);
    expect(c.estimate().slice).toBe(100 - b.store.drawTime() - lay);
    c.edit('tempo', slower(b.store.state.song));
    expect(c.pending()).toEqual([]);
    lay = 99;
    c.edit('tempo', slower(b.store.state.song));
    b.clock.runAll();
    c.edit('tempo', slower(b.store.state.song));
    expect(c.pending().length > 0).toBe(true);
    b.clock.runAll();
    expect(c.estimate().close >= 0.5).toBe(true);
  });
  it('save, autosave and export finish the slices first: the song they read is planned whole', () => {
    const { store, clock, slices } = setup(8, 30);
    const before = clone(store.state.song);
    slices.edit('tempo', slower(before));
    expect(slices.pending().length > 0).toBe(true);
    // The autosave (the keeper's write; a save flushes it first).
    let kept = null;
    const keeper = ui.createKeeper(store, {
      io: () => Promise.resolve({ autosaveSong: (id, s) => { kept = JSON.stringify(s); return Promise.resolve({ ok: true, kept: true, time: 1 }); } }),
      clock: { now: () => 0, setTimeout: () => 1, clearTimeout: () => {} },
      persistent: true
    });
    store.edit((s) => { s.title = 'Kept'; return true; }, null);
    expect(slices.pending().length > 0).toBe(true);
    return keeper.flush().then(() => {
      expect(slices.pending()).toEqual([]);
      const want = whole(before, 'tempo', slower(before));
      want.title = 'Kept';
      expect(canon(JSON.parse(kept))).toBe(canon(want));
      expect(clock.queue.length).toBe(0);
      // An export (ui.finishPending, which the export model and the link call first).
      slices.edit('swapChannels', [0, 2]);
      expect(slices.pending().length > 0).toBe(true);
      ui.finishPending(store.state.song);
      expect(slices.pending()).toEqual([]);
      expect(store.pending()).toBe(false);
    });
  });
});
