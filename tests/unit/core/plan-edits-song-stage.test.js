// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-024, UIX-029, VCH-010, FMT-030, FMT-033, EXP-014, NFR-011.
// The Song stage on labelled blocks (one-format.md 5.2, the Song stage): add,
// take out, copy, paste, move and repeat blocks, the loop's start and end and
// block names, each through ui.songModel's own rule inside
// core.planEdits.songStage, which runs the copy rule again in the same step
// (a position that now fits the block goes back to it, a copy no position
// plays is taken out): only the blocks that now start at a pace their cells
// were not written for are planned again.
// - Each action: the song after it equals the song of parts given the same
//   action and written as labelled cells from scratch, cell for cell and frame
//   for frame; the blocks it does not reach stay byte for byte; one store step,
//   so Undo puts the song back.
// - A block the user copies or pastes (from Song, the order list, a separate
//   copy or a pattern copy) holds record ids of its own and no copy mark, so
//   the copy rule never claims or removes it: after the original is edited,
//   the user's copy keeps its cells.
// - A copy that goes back to its block keeps the row's blocks as they were
//   (two blocks of one pattern side by side stay two).
// - A glide's note keeps the portamento its head cell holds (no `before` is
//   planned): moved to another place, its cells stay as written.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const C = require('../../helpers/cell-cases.js');

const App = C.app();
load('src/ui/song-model.js');
load('src/ui/lane-model.js');
load('src/ui/pattern-ops.js');
const core = App.core;
const sm = App.ui.songModel;
const clone = (x) => JSON.parse(JSON.stringify(x));

const TUNE = (n) => ({ tune: [{ row: 0, length: 8, note: 60 + n, sound: 'plain' }, { row: 8, length: 8, note: 64 + n, sound: 'plain' }] });
const FULL = { tune: [{ row: 0, length: 8, note: 72, sound: 'plain' }, { row: 8, length: 6, note: 76, sound: 'plain' }], bass: [{ row: 0, length: 16, note: 36 }], drums: [{ row: 4, drum: 'snare' }, { row: 12, drum: 'kick', level: 3 }] };
// A note gliding from the column's note before (a portamento on its head cell): at row 0, from the block before's last note.
const GLIDE = { tune: [{ row: 0, length: 8, note: 67, sound: 'plain', portamento: { delay: 1, step: 6 } }, { row: 8, length: 8, note: 71, sound: 'plain' }] };
const tempoCell = (pi, row, frames) => (s) => { core.positionCells(s.patterns[pi])[0][row] = { effects: [{ type: 'speed', frames }] }; };

// A song of blocks of 16 rows, block b holding blocks[b] (parts), played in `positions`.
function partsSong(machine, blocks, positions, opts) {
  const o = opts || {};
  const s = C.blank(machine, 16, o.speed || 6, blocks.length, positions);
  blocks.forEach((parts, b) => { s.patterns[b].parts = clone(parts); });
  if (o.song) o.song(s);
  C.held(s);
  const copies = core.withCopies(s);
  if (copies) core.setPartSounds(s, copies);
  return s;
}
// The same song with every block of parts written as labelled cells, in block order; a block the song's first play
// never starts (no position, or after the loop's end) at the song's pace, as an edit writes it.
function labelled(P) {
  const L = clone(P);
  L.patterns.forEach((p, pi) => {
    if (core.blockKind(L, pi) !== 'parts') return;
    if (core.planCells.contextsOf(L, [pi]).length) { core.planCells.place(L, pi); return; }
    const w = core.planCells.writtenAt(L, pi, { pace: core.songPace(L), before: null });
    if (p.name !== undefined) w.name = p.name;
    L.patterns[pi] = w;
  });
  return L;
}
function canon(song) {
  const s = clone(song);
  const blocks = s.patterns.map((p) => {
    core.songChips.forEachCells(p, (list) => list.forEach((c) => {
      if (c && typeof c.ornament === 'number') c.ornament = c.ornament ? JSON.stringify([song.ornaments[c.ornament].loop, song.ornaments[c.ornament].steps]) : 0;
    }));
    return [p.labels ? p.labels.copyOf : undefined, core.planCells.resultKey(p)];
  });
  delete s.ornaments;
  delete s.patterns;
  return JSON.stringify([s, blocks]);
}
function samePlay(a, b) {
  const want = C.textOf(C.play(clone(a)));
  const got = C.textOf(C.play(clone(b)));
  expect(got.length).toBe(want.length);
  const at = want.findIndex((v, i) => v !== got[i]);
  expect(at === -1 ? null : { frame: at }).toBe(null);
}
// Block 1 sets 4 frames a step from its row 8, so the block after it starts at another pace than the song's.
const TEMPO = { song: tempoCell(1, 8, 4) };
// The action on the labelled song (core.planEdits.songStage) and on the song of parts, that one then written from
// scratch: the two the same, cell for cell and frame for frame. `reached`: the blocks (by their index after the
// action) planned again; every other labelled block byte for byte as it was, its record ids kept.
function sameAsParts(P, action, reached, prepare) {
  const L = labelled(P);
  if (prepare) prepare(L);
  const X = clone(L);
  const r = core.planEdits.songStage(X, action);
  expect(r.kind).toBe('labels');
  expect(r.changed).not.toBe(false);
  expect(core.validateSong(X).errors).toEqual([]);
  const Q = clone(P);
  expect(action(Q)).not.toBe(false);
  const want = labelled(Q);
  expect(canon(X)).toBe(canon(want));
  samePlay(want, X);
  expect(r.blocks.map((b) => b.block).sort()).toEqual(reached.slice().sort());
  return { L, X, r };
}
for (const m of C.MACHINES) {
  const on = ' (' + C.NAME[m] + ')';
  describe('the Song stage on labelled blocks' + on, () => {
    it('a block moved: the blocks that now start at another pace planned again, as the song of parts moved and written from scratch; the others byte for byte' + on, () => {
      const P = partsSong(m, [FULL, TUNE(3), TUNE(5)], [0, 1, 2], TEMPO);
      // Block 1 to the end: block 2 now starts at the song's pace, not block 1's 4 frames.
      const { L, X } = sameAsParts(P, (s) => sm.move(s, 1, 2), [2]);
      expect(X.positions).toEqual([0, 2, 1]);
      expect(JSON.stringify(X.patterns[0])).toBe(JSON.stringify(L.patterns[0]));
      expect(JSON.stringify(X.patterns[1])).toBe(JSON.stringify(L.patterns[1]));
    });
    it('a move that changes no block\'s pace writes no block: every block byte for byte' + on, () => {
      const P = partsSong(m, [FULL, TUNE(3), TUNE(5)], [0, 1, 2]);
      const { L, X, r } = sameAsParts(P, (s) => sm.move(s, 2, 0), []);
      expect(r.blocks).toEqual([]);
      L.patterns.forEach((p, i) => expect(JSON.stringify(X.patterns[i]), 'block ' + i).toBe(JSON.stringify(p)));
    });
    it('a block taken out, and one played again: the blocks whose pace changed planned again' + on, () => {
      const P = partsSong(m, [FULL, TUNE(3), TUNE(5)], [0, 1, 2], TEMPO);
      sameAsParts(P, (s) => sm.remove(s, 1), [1]);
      // Block 1 played twice: its second time starts at its own 4 frames, so it is planned again at both paces.
      const { r } = sameAsParts(P, (s) => sm.setPlays(s, 1, 2), [1]);
      expect(r.blocks[0].copies).toEqual([]);
      // Fewer times again: no pace changes, nothing written.
      const P2 = partsSong(m, [FULL, TUNE(3), TUNE(5)], [0, 1, 1, 2]);
      sameAsParts(P2, (s) => sm.setPlays(s, 1, 1), []);
    });
    it('a block added (empty, no labels) and a block copied, pasted or made a separate copy: the new one is the user\'s, ids of its own, no copy mark' + on, () => {
      const P = partsSong(m, [FULL, TUNE(3), TUNE(5)], [0, 1, 2]);
      sameAsParts(P, (s) => sm.add(s) >= 0, []);
      const { X } = sameAsParts(P, (s) => sm.copy(s, 0, 'Again') >= 0, []);
      expect(X.positions).toEqual([0, 3, 1, 2]);
      expect(X.patterns[3].name).toBe('Again');
      const ids = (p) => Object.keys(p.labels.notes);
      expect(ids(X.patterns[3]).some((id) => ids(X.patterns[0]).indexOf(id) !== -1)).toBe(false);
      const clip = sm.clipOfBlocks(labelled(P), [1], () => null);
      sameAsParts(P, (s) => sm.pasteBlocks(s, 3, clip.blocks) >= 0, []);
      sameAsParts(P, (s) => sm.pastePositions(s, 1, clip.blocks) !== null, []);
      sameAsParts(P, (s) => sm.separatePosition(s, 2, null), []);
      sameAsParts(partsSong(m, [FULL, TUNE(3)], [0, 1, 0]), (s) => App.ui.laneModel.makeUnique(s, 2), []);
      sameAsParts(P, (s) => App.ui.patternOps.copyPattern(s, 1) >= 0, []);
    });
    it('the loop\'s start and end set on a block\'s edge, and a block named: no block written' + on, () => {
      const P = partsSong(m, [FULL, TUNE(3), TUNE(5)], [0, 1, 2], { song: (s) => { tempoCell(1, 8, 4)(s); core.setPlaysOnce(s, false); s.loopPosition = 0; } });
      sameAsParts(P, (s) => sm.setRepeatsFrom(s, 1), []);
      sameAsParts(P, (s) => sm.setLoopEndsAfter(s, 1), []);
      sameAsParts(P, (s) => { s.patterns[2].name = 'Chorus'; return true; }, []);
    });
    it('a copy the planner made goes when a position again fits the block: back to it, the row\'s blocks kept, the blocks after renumbered' + on, () => {
      const P = partsSong(m, [FULL, TUNE(3), TUNE(5)], [0, 1, 0, 2], TEMPO);
      // A copy of block 0 (block 2) for position 2, where block 0 starts at block 1's 4 frames.
      const withCopy = (L) => {
        const copy = clone(L.patterns[0]);
        core.labels.ownIds(L, copy);
        copy.labels.copyOf = 0;
        L.patterns.splice(2, 0, copy);
        L.positions = [0, 1, 2, 3];
      };
      // Block 1 to the end: the copy now starts at the song's pace, as block 0 does.
      const { X, r } = sameAsParts(P, (s) => sm.move(s, 1, 3), [0, 2], withCopy);
      expect(X.patterns.length).toBe(3);
      expect(X.positions).toEqual([0, 0, 2, 1]);
      // Two blocks of block 0 side by side stay two blocks.
      expect(X.blockStarts).toEqual([1]);
      expect(sm.blocks(X).length).toBe(4);
      expect(r.blocks.find((b) => b.block === 0).copies).toEqual([]);
    });
    for (const [name, edit] of [['a tempo change', (s) => core.planEdits.tempo(s, { speed: 5 })], ['a kit change', (s) => core.planEdits.kit(s, 'synthwaveKit')]]) {
      it(name + ' runs the copy rule again in its own step: the planner\'s copy goes back to its block, one Undo step' + on, () => {
        const P = partsSong(m, [FULL, TUNE(3), TUNE(5)], [0, 1, 0, 2], TEMPO);
        const L = labelled(P);
        const copy = clone(L.patterns[0]);
        core.labels.ownIds(L, copy);
        copy.labels.copyOf = 0;
        L.patterns.splice(2, 0, copy);
        L.positions = [0, 1, 2, 3];
        const store = App.ui.createStore({ song: L });
        const before = JSON.stringify(store.state.song);
        expect(store.edit((song) => { edit(song); return true; }, null)).toBe(true);
        expect(store.state.song.patterns.length).toBe(3);
        expect(store.state.song.positions).toEqual([0, 1, 0, 2]);
        expect(core.validateSong(store.state.song).errors).toEqual([]);
        expect(store.undo()).toBe(true);
        expect(JSON.stringify(store.state.song)).toBe(before);
      });
    }
    it('a copy of a planner\'s copy is the user\'s: after the original is edited the user\'s copy keeps its cells and its place' + on, () => {
      const P = partsSong(m, [FULL, TUNE(3)], [0, 1, 0], TEMPO);
      const L = labelled(P);
      const copy = clone(L.patterns[0]);
      core.labels.ownIds(L, copy);
      copy.labels.copyOf = 0;
      L.patterns.push(copy);
      L.positions = [0, 1, 2];
      expect(core.validateSong(L).errors).toEqual([]);
      const X = clone(L);
      // The user copies block 2 (the planner's copy) to a block of its own at the end. The copy rule runs again: the
      // writer gives block 0 one result at both its positions, so the planner's copy goes back to it and is taken out.
      core.planEdits.songStage(X, (s) => sm.copy(s, 2, 'Mine') >= 0);
      const at = () => X.patterns.findIndex((p) => p.name === 'Mine');
      expect(X.positions).toEqual([0, 1, 0, at()]);
      const mine = X.patterns[at()];
      expect(mine.labels.copyOf).toBe(undefined);
      expect(core.validateSong(X).errors).toEqual([]);
      const kept = JSON.stringify(mine);
      // The original edited (a note typed on its row 2): the user's copy keeps its cells and its place.
      const res = core.planEdits.edit(X, 0, { channel: 0, row: 2 }, { kind: 'note', note: 79 });
      expect(res.kind).toBe('labels');
      expect(res.changed.length + res.added.length).toBeGreaterThan(0);
      expect(JSON.stringify(X.patterns[at()])).toBe(kept);
      expect(X.positions).toEqual([0, 1, 0, at()]);
      expect(core.validateSong(X).errors).toEqual([]);
    });
    it('a glide\'s note moved to another place keeps the portamento its head cell holds; no `before` is planned' + on, () => {
      const P = partsSong(m, [FULL, GLIDE, TUNE(5)], [0, 1, 2]);
      const L = labelled(P);
      const cells = JSON.stringify(L.patterns[1].channels);
      expect(cells).toContain('portamento');
      const { X } = sameAsParts(P, (s) => sm.move(s, 1, 0), []);
      expect(JSON.stringify(X.patterns[1].channels)).toBe(cells);
      core.planCells.contextsOf(X, [1]).forEach((ctx) => expect(ctx.before).toBe(null));
    });
    it('one store step: Undo puts the song back, the copy rule\'s changes included' + on, () => {
      const P = partsSong(m, [FULL, TUNE(3), TUNE(5)], [0, 1, 2], TEMPO);
      const store = App.ui.createStore({ song: labelled(P) });
      const before = JSON.stringify(store.state.song);
      expect(store.edit((song) => core.planEdits.songStage(song, (s) => sm.move(s, 1, 2)).changed !== false, null)).toBe(true);
      expect(JSON.stringify(store.state.song)).not.toBe(before);
      expect(store.undo()).toBe(true);
      expect(JSON.stringify(store.state.song)).toBe(before);
    });
    it('an action that changes nothing writes nothing' + on, () => {
      const P = partsSong(m, [FULL, TUNE(3)], [0, 1]);
      const L = labelled(P);
      const X = clone(L);
      const r = core.planEdits.songStage(X, (s) => sm.move(s, 0, 0));
      expect(r.changed).toBe(false);
      expect(r.blocks).toEqual([]);
      expect(JSON.stringify(X)).toBe(JSON.stringify(L));
    });
  });
}

describe('a copy made by the user never joins the planner\'s copies (one core rule, NFR-011)', () => {
  it('core.labels.ownBlock: record ids of its own, the copy mark gone, the chord list renamed with its records', () => {
    const s = core.createSong({ rows: 16 });
    const p = { rows: 16, channels: s.patterns[0].channels, labels: { cells: {}, notes: { a: { part: 'tune' } }, chords: [{ row: 0, length: 4, notes: [60], id: 'a' }], copyOf: 0 } };
    p.labels.cells['1A.0.0'] = { id: 'a', role: 'head' };
    s.patterns[0].labels = { cells: {}, notes: { a: { part: 'tune' } } };
    const made = core.labels.ownBlock(s, clone(p));
    expect(made.labels.copyOf).toBe(undefined);
    const id = Object.keys(made.labels.notes)[0];
    expect(id).not.toBe('a');
    expect(made.labels.cells['1A.0.0'].id).toBe(id);
    expect(made.labels.chords[0].id).toBe(id);
  });
  it('every place that copies a block for the user goes through it', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const root = path.resolve(__dirname, '..', '..', '..');
    for (const f of ['src/ui/song-model.js', 'src/ui/lane-model.js', 'src/ui/pattern-ops.js']) {
      const text = fs.readFileSync(path.join(root, f), 'utf8');
      expect(/labels\.ownIds\(/.test(text), f).toBe(false);
      expect(/labels\.ownBlock\(/.test(text), f).toBe(true);
    }
  });
});
