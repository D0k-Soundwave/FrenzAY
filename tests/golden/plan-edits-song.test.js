// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-024, VCH-010, EDT-020, EDT-023, FMT-031. Song-wide edits on every
// guard song (one-format.md 5.2): each song of the block fixture
// (tests/helpers/block-fixture.js: shipped songs, starters, Start songs,
// lessons and their steps, golden and Simple songs) held on the 128K and the
// Pentagon, every block of parts written as labelled cells
// (core.planCells.place, block by block). Then Tempo (one frame a step slower,
// a plain speed) and Swap channels (the first and the third) are each made on
// it (core.planEdits.tempo, swapChannels), and the same change is made on the
// song of parts and written as labelled cells from scratch. Every block whose
// planner input rebuilds equal from its cells and labels (J6a's idempotence,
// compared where the input rebuilds equal: 268 of 320 fixture blocks at J6a; the
// others counted) is the same after the edit as from scratch, cell for cell,
// its record ids in their order. A cell's ornament number is set aside: the
// rewrite may reuse another ornament already in the song that plays every
// heard frame the same (FMT-038), which the unit tests (plan-edits-song)
// hold frame for frame. The song check passes after every edit, and the
// ornaments the edit added are no two the same.
'use strict';
const { describe, it, expect } = require('../helpers/harness.js');
const B = require('../helpers/block-fixture.js');
const W = require('../helpers/foundation-guard-wide.js');
const { held } = require('../helpers/song-held.js');
const { canonInput } = require('../helpers/plan-cells-check.js');

const A = W.app();
const core = A.core;
const clone = (x) => JSON.parse(JSON.stringify(x));

function labelled(P) {
  const L = clone(P);
  for (let pi = 0; pi < L.patterns.length; pi++) if (core.blockKind(L, pi) === 'parts') core.planCells.place(L, pi);
  return L;
}
// Each block as text, a cell's ornament number set aside, record ids in their order.
function blockText(song, pi) {
  const p = clone(song.patterns[pi]);
  core.songChips.forEachCells(p, (list) => list.forEach((c) => { if (c && typeof c.ornament === 'number' && c.ornament) c.ornament = 'o'; }));
  return core.planCells.resultKey(p);
}
// The blocks whose planner input rebuilds equal from their cells and labels.
function steady(P, L) {
  const out = new Set();
  L.patterns.forEach((p, pi) => {
    if (!core.planEdits.isLabelled(L, pi) || p.labels.copyOf !== undefined || core.blockKind(P, pi) !== 'parts') return;
    const ctx = core.planCells.contextsOf(L, [pi])[0] || { pace: core.songPace(L), before: null };
    const want = JSON.stringify(canonInput(core.planCells.fromParts(P, pi, ctx.pace, null).input));
    const got = JSON.stringify(canonInput(core.planCells.input(L, pi, ctx.pace, null).input));
    if (want === got) out.add(pi);
  });
  return out;
}
const EDITS = [
  ['Tempo', (s) => core.planEdits.tempo(s, { speed: s.speed + 1 }), (s) => { s.speed += 1; delete s.bpm; }],
  ['Swap channels', (s) => core.planEdits.swapChannels(s, 0, 2), (s) => { core.partCells.swapChannels(s, 0, 2); }]
];

describe('song-wide edits on every guard song: the same as the song of parts given the change and written from scratch', () => {
  it('Tempo and Swap channels, every block that rebuilds equal compared, on the 128K and the Pentagon', () => {
    const tally = { songs: 0, compared: 0, notSteady: 0 };
    B.songs().forEach(([id, song0]) => {
      B.MACHINES.forEach((machine) => {
        const P = held(core, A.ui.exportModel.songFor(song0, machine));
        if (!P.patterns.some((p, pi) => core.blockKind(P, pi) === 'parts')) return;
        const L = labelled(P);
        if (!L.patterns.some((p, pi) => core.planEdits.isLabelled(L, pi))) return;
        tally.songs += 1;
        const ok = steady(P, L);
        EDITS.forEach(([name, edit, change]) => {
          const label = id + ' | ' + machine + ' | ' + name;
          const X = clone(L);
          const listBefore = X.ornaments.length;
          edit(X);
          expect(core.validateSong(X).errors, label).toEqual([]);
          const seen = new Set();
          X.ornaments.forEach((o, i) => {
            const k = JSON.stringify([o.loop, o.steps]);
            if (i >= listBefore) expect(seen.has(k), label + ': ornament ' + i + ' twice').toBe(false);
            seen.add(k);
          });
          const Q = clone(P);
          change(Q);
          const Wn = labelled(Q);
          expect(X.positions.length, label).toBe(Wn.positions.length);
          L.patterns.forEach((p, pi) => {
            if (!core.planEdits.isLabelled(L, pi) || p.labels.copyOf !== undefined) return;
            if (!ok.has(pi)) { tally.notSteady += 1; return; }
            tally.compared += 1;
            expect(blockText(X, pi), label + ' block ' + pi).toBe(blockText(Wn, pi));
          });
        });
      });
    });
    console.log('  song-wide edits: ' + tally.songs + ' songs, ' + tally.compared + ' block edits compared, ' + tally.notSteady + ' not compared (not written again unchanged)');
    // 64 compared, 576 counted [M: 22 December 2026]: the input compared strictly, with no allowance for
    // pieces not heard anywhere (J6a's 268 of 320 leaves them out first); a fall is a block lost.
    expect(tally.compared >= 64, JSON.stringify(tally)).toBe(true);
  });
});
