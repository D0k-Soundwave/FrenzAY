// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026, ARC-001, FMT-030, FMT-034. Edit-time planning, a block at several
// order positions (core.planCells.place; one-format.md 3.3): the block keeps the cells
// its first position needs; each other result is one copy at the next free block
// number, shared by every position that needs it; a position that needs the block's
// own result again plays the block; a copy no position plays is removed; one store
// step, so Undo puts the order and the blocks back. Every placed song passes the song
// check and plays, at every position, the frames of the same song of parts (the
// level-0 allowance of the cell tests alone).
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const C = require('../../helpers/cell-cases.js');

const App = C.app();
const core = App.core;
const M = C.MACHINES;
const clone = (x) => JSON.parse(JSON.stringify(x));

// Block 0: a tune note and a roll of 4 taking turns with it on its step;
// every other block a tune note and, on its last step, a tempo cell giving the
// block after it `speeds[b - 1]` frames a step. A step of fewer frames than the
// roll's hits plays fewer quick hits, so the planner writes block 0 differently there.
function songOf(machine, positions, speeds) {
  const blocks = Math.max.apply(null, positions) + 1;
  const s = C.blank(machine, 8, 4, blocks, positions);
  s.patterns[0].parts = {
    tune: [{ row: 2, length: 6, note: 62, sound: 'plain' }],
    drums: [{ row: 2, drum: 'hat', roll: 4 }]
  };
  for (let b = 1; b < blocks; b++) {
    s.patterns[b].parts = { tune: [{ row: 0, length: 8, note: 60 + b, sound: 'plain' }] };
    core.positionCells(s.patterns[b])[0][7] = { effects: [{ type: 'speed', frames: speeds[b - 1] }] };
  }
  return C.held(s);
}
// The song of parts and the placed song play the same frames, every register.
function samePlay(parts, placed) {
  const want = C.textOf(C.play(clone(parts)));
  const got = C.textOf(C.play(clone(placed)));
  expect(got.length).toBe(want.length);
  const at = want.findIndex((v, i) => v !== got[i]);
  expect(at === -1 ? null : { frame: at, parts: want[at], cells: got[at] }).toBe(null);
}

describe('a block at several positions: one copy for each other result', () => {
  for (const m of M) {
    const on = ' (' + C.NAME[m] + ')';
    it('a block at two positions after different blocks: a copy at the next free number plays where it is needed' + on, () => {
      const parts = songOf(m, [0, 1, 0], [1]);
      const s = clone(parts);
      const r = core.planCells.place(s, 0);
      expect(r.copies).toEqual([2]);
      expect(r.status).toEqual({ id: 'every-view.copied', block: 2, n: 3, m: 1 });
      expect(App.ui.t(r.status.id, r.status)).toBe('Made block 3, a copy of block 1, for the places it plays differently.');
      expect(s.positions).toEqual([0, 1, 2]);
      expect(s.patterns[2].labels.copyOf).toBe(0);
      expect(s.patterns[0].parts).toBe(undefined);
      expect(core.validateSong(s).errors).toEqual([]);
      samePlay(parts, s);
    });
    it('three positions, two of them sharing one result: one copy' + on, () => {
      const parts = songOf(m, [0, 1, 0, 2, 0], [1, 12]);
      const s = clone(parts);
      const r = core.planCells.place(s, 0);
      expect(r.copies).toEqual([3]);
      expect(s.positions).toEqual([0, 1, 3, 2, 0]);
      expect(core.validateSong(s).errors).toEqual([]);
      samePlay(parts, s);
    });
    it('the block needed again at a position: it plays there, and the copy no position plays is removed' + on, () => {
      const parts = songOf(m, [0, 1, 0], [1]);
      const s = clone(parts);
      core.planCells.place(s, 0);
      expect(s.positions).toEqual([0, 1, 2]);
      // Block 1's tempo cell now gives the block after it 7 frames a step: the roll fits again.
      core.positionCells(s.patterns[1])[0][7] = { effects: [{ type: 'speed', frames: 7 }] };
      const r = core.planCells.place(s, 0);
      expect(r.removed).toEqual([2]);
      expect(r.copies).toEqual([]);
      expect(r.status).toBe(null);
      expect(s.positions).toEqual([0, 1, 0]);
      expect(s.patterns.length).toBe(2);
      expect(core.validateSong(s).errors).toEqual([]);
      const back = songOf(m, [0, 1, 0], [7]);
      samePlay(back, s);
    });
    it('a copy no position plays is removed, and the numbers after it move down' + on, () => {
      const parts = songOf(m, [0, 1, 0, 2], [1, 3]);
      const s = clone(parts);
      core.planCells.place(s, 0);
      expect(s.positions).toEqual([0, 1, 3, 2]);
      // The copy's position now plays block 0's result: the copy goes, block 2 keeps its number.
      core.positionCells(s.patterns[1])[0][7] = { effects: [{ type: 'speed', frames: 9 }] };
      core.planCells.place(s, 0);
      expect(s.positions).toEqual([0, 1, 0, 2]);
      expect(s.patterns.length).toBe(3);
      expect(core.validateSong(s).errors).toEqual([]);
    });
    it('placed again with nothing changed, nothing changes' + on, () => {
      const s = songOf(m, [0, 1, 0, 2, 0], [1, 12]);
      core.planCells.place(s, 0);
      const was = JSON.stringify(s);
      const r = core.planCells.place(s, 0);
      expect(JSON.stringify(s)).toBe(was);
      expect(r.copies).toEqual([]);
      expect(r.removed).toEqual([]);
    });
    it('a block whose first note glides, at the song\'s start and after another block: one set of cells plays both, no copy' + on, () => {
      // At the song's start the glide has no note before and plays the note's own pitch; after block 1
      // it glides from block 1's last note. The cell's portamento does both (the column's note before).
      const parts = C.blank(m, 8, 4, 2, [0, 1, 0]);
      parts.patterns[0].parts = { tune: [{ row: 0, length: 4, note: 69, sound: 'plain', portamento: { delay: 1, step: 6 } }, { row: 4, length: 4, note: 64, sound: 'plain' }] };
      parts.patterns[1].parts = { tune: [{ row: 0, length: 8, note: 57, sound: 'plain' }] };
      C.held(parts);
      const s = clone(parts);
      const r = core.planCells.place(s, 0);
      expect(r.copies).toEqual([]);
      expect(s.positions).toEqual([0, 1, 0]);
      expect(core.positionCells(s.patterns[0]).some((col) => col[0] && col[0].effects && col[0].effects[0].type === 'portamento')).toBe(true);
      expect(core.validateSong(s).errors).toEqual([]);
      samePlay(parts, s);
    });
    it('one store step: Undo puts the order and the blocks back' + on, () => {
      const parts = songOf(m, [0, 1, 0], [1]);
      const store = App.ui.createStore({ song: clone(parts) });
      const before = JSON.stringify(store.state.song);
      expect(store.edit((song) => { core.planCells.place(song, 0); return true; }, null)).toBe(true);
      expect(store.state.song.positions).toEqual([0, 1, 2]);
      expect(store.undo()).toBe(true);
      expect(JSON.stringify(store.state.song)).toBe(before);
    });
  }
  it('every block of the cell cases that follows a different block at different positions needs one set of cells at all its positions, and plays the same', () => {
    for (const m of M) {
      for (const c of C.cases.filter((x) => x.key.startsWith('block '))) {
        const parts = c.songs(m).parts;
        const block = +c.key.split(' ')[1];
        const s = clone(C.held(clone(parts)));
        const r = core.planCells.place(s, block);
        expect(r.copies, c.key).toEqual([]);
        expect(core.validateSong(s).errors, c.key).toEqual([]);
        expect(s.positions).toEqual(parts.positions);
        samePlay(parts, s);
      }
    }
  });
  it('the song check refuses a copy mark that names no block, the block itself or a copy', () => {
    const s = songOf(M[0], [0, 1, 0], [1]);
    core.planCells.place(s, 0);
    const bad = (v) => { const x = clone(s); x.patterns[2].labels.copyOf = v; return core.validateSong(x).errors.join(' '); };
    expect(bad(9)).toContain('copyOf');
    expect(bad(2)).toContain('copyOf');
    expect(bad(0.5)).toContain('copyOf');
    const x = clone(s);
    x.patterns.push(clone(x.patterns[2]));
    x.patterns[3].labels.copyOf = 2;
    expect(core.validateSong(x).errors.join(' ')).toContain('names a copy');
  });
});
