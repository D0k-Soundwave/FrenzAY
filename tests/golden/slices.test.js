// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-024, UIX-029, VCH-010, EDT-020, EDT-023, FMT-038. A song-wide edit
// written in slices (ui.createSlices; one-format.md 5.4) on every guard song
// (tests/helpers/block-fixture.js: shipped songs, starters, Start songs,
// lessons and their steps, golden and Simple songs) held on the 128K and the
// Pentagon, every block of parts written as labelled cells: Tempo (one frame a
// step slower) and Swap channels (the first and the third), one block a slice
// (a redraw of 100 ms or more), the playhead on the song's middle position.
// The song after the last slice equals the whole plan written in the same
// order byte for byte, and the whole plan in block order (core.planEdits'
// everyBlock) with ornaments compared by their steps (the order the blocks are
// written in numbers the ornaments a writing adds); one Undo step gives the
// song before.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const B = require('../helpers/block-fixture.js');
const W = require('../helpers/foundation-guard-wide.js');
const { held } = require('../helpers/song-held.js');
const { canon: canonOf } = require('../helpers/song-canon.js');

const A = W.app();
load('src/ui/store.js');
load('src/ui/slices.js');
const core = A.core;
const clone = (x) => JSON.parse(JSON.stringify(x));
const text = (s) => JSON.stringify(s);

function labelled(P) {
  const L = clone(P);
  for (let pi = 0; pi < L.patterns.length; pi++) if (core.blockKind(L, pi) === 'parts') core.planCells.place(L, pi);
  return L;
}
const EDITS = [
  ['tempo', (s) => [{ speed: s.speed + 1 }]],
  ['swapChannels', () => [0, 2]]
];

describe('a song-wide edit in slices on every guard song, 128K and Pentagon', () => {
  it('ends as the whole plan: in the same order byte for byte, in block order by the ornaments\' steps; Undo gives the song before', () => {
    let songs = 0;
    let edits = 0;
    let sliced = 0;
    B.songs().forEach(([id, song0]) => {
      B.MACHINES.forEach((machine) => {
        const P = held(core, A.ui.exportModel.songFor(song0, machine));
        const L = labelled(P);
        if (!L.patterns.some((p, pi) => core.planEdits.isLabelled(L, pi))) return;
        songs += 1;
        EDITS.forEach(([kind, args]) => {
          const name = id + ' | ' + machine + ' | ' + kind;
          const store = A.ui.createStore({ song: clone(L) });
          const queue = [];
          let t = 0;
          // Every block takes 200 ms by this clock: past 100 ms, so one block a slice.
          const slices = A.ui.createSlices(store, { clock: { now: () => (t += 100), idle: (fn) => { queue.push(fn); return {}; }, cancel: () => {} } });
          const mid = Math.floor(L.positions.length / 2);
          store.set({ start: false, playing: true, playPosition: mid });
          const before = text(store.state.song);
          if (!slices.edit(kind, args(L))) return;
          edits += 1;
          if (queue.length) sliced += 1;
          expect(slices.order()[0], name).toBe(L.positions[mid]);
          while (queue.length) queue.shift()();
          expect(slices.pending(), name).toEqual([]);
          const same = clone(L);
          const job = core.planEdits.jobs[kind].apply(null, [same].concat(args(L)));
          slices.order().forEach((b) => { job.first([b]); job.step(); });
          expect(text(store.state.song), name).toBe(text(same));
          const plain = clone(L);
          core.planEdits.finish(core.planEdits.jobs[kind].apply(null, [plain].concat(args(L))));
          expect(canonOf(core, store.state.song), name).toBe(canonOf(core, plain));
          expect(store.history().undo, name).toBe(1);
          store.undo();
          expect(text(store.state.song), name).toBe(before);
        });
      });
    });
    expect(songs > 100).toBe(true);
    expect(sliced > 50).toBe(true);
    console.log('  slices: ' + songs + ' songs, ' + edits + ' edits, ' + sliced + ' written in slices');
  });
});
