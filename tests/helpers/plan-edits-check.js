// SPDX-License-Identifier: GPL-3.0-or-later
// The checks of Pro's edits on a labelled block (core.planEdits; one-format.md
// 5.1 and 5.3), shared by their test files: a block of parts and the same block
// written as labelled cells (core.planCells.place), the same edit made on both
// (core.partCells.edit and core.planEdits.edit), and the edited labelled block
// held to the edited block of parts: the song check passes, the block keeps no
// parts, the other blocks do not change, its rebuilt planner input equals the
// parts block's and it plays the parts block's frames (every register, a
// silent channel's mixer bits and tone period aside).
'use strict';
const { expect } = require('./harness.js');
const C = require('./cell-cases.js');
const { canonInput } = require('./plan-cells-check.js');

const App = C.app();
const core = App.core;
const clone = (x) => JSON.parse(JSON.stringify(x));

// A song of `blocks` blocks of 16 rows, block 0 holding `parts`, the others a
// tune note each; the same song with block 0 written as labelled cells.
// opts.song(s): changes the song before it is held (an instrument added).
function pair(machine, parts, opts) {
  const o = opts || {};
  const blocks = o.blocks || 1;
  const s = C.blank(machine, 16, o.speed || 6, blocks, o.positions || [0]);
  s.patterns[0].parts = clone(parts);
  for (let b = 1; b < blocks; b++) s.patterns[b].parts = { tune: [{ row: 0, length: 16, note: 60 + b, sound: 'plain' }] };
  if (o.thicken) C.ownSounds(s, { tune: { id: 'mine', name: 'mine', sound: C.SOUNDS.plain, thicken: true } }, false);
  if (o.song) o.song(s);
  const p = C.held(s);
  const l = clone(p);
  core.planCells.place(l, 0);
  expect(core.planEdits.isLabelled(l, 0)).toBe(true);
  return { parts: p, labelled: l };
}
// The same edit on both songs.
function both(pr, where, e, opts) {
  const P = clone(pr.parts);
  const rp = core.partCells.edit(P, 0, where, e, opts);
  const L = clone(pr.labelled);
  const rl = core.planEdits.edit(L, 0, where, e, opts);
  return { P, L, rp, rl };
}
const pace = (s) => core.songPace(s);
function sameInput(P, L) {
  const want = canonInput(core.planCells.fromParts(P, 0, pace(P), null).input);
  const got = canonInput(core.planCells.input(L, 0, pace(L), null).input);
  expect(got).toEqual(want);
}
function samePlay(P, L) {
  const want = C.textOf(C.play(clone(P)));
  const got = C.textOf(C.play(clone(L)));
  expect(got.length).toBe(want.length);
  const at = want.findIndex((v, i) => v !== got[i]);
  expect(at === -1 ? null : { frame: at, parts: want[at], cells: got[at] }).toBe(null);
}
// The edited song: the song check passes, the block keeps no parts, the other
// blocks are as they were, and it matches the parts block edited the same way.
function checked(x, before, frames) {
  expect(core.validateSong(x.L).errors).toEqual([]);
  expect(x.L.patterns[0].parts).toBe(undefined);
  for (let b = 1; b < before.patterns.length; b++) expect(JSON.stringify(x.L.patterns[b])).toBe(JSON.stringify(before.patterns[b]));
  sameInput(x.P, x.L);
  if (frames !== false) samePlay(x.P, x.L);
}
// Each record's text (record, chord entry, labelled cells), by id.
function texts(song) {
  const p = song.patterns[0];
  const got = core.planCells.recordsOf(p).records;
  const out = {};
  Object.keys(got).forEach((id) => {
    out[id] = JSON.stringify([got[id].record, (p.labels.chords || []).filter((c) => c.id === id), got[id].cells.map((c) => [c.address, c.row, c.role, c.cell])]);
  });
  return out;
}
// The record id of the head on a channel and row.
function headId(song, channel, row) {
  const lab = core.labels.labelAt(song.patterns[0], { address: core.songChips.addressOf(channel), column: 0, row });
  return lab && lab.role === 'head' ? lab.id : null;
}
// The records the edit did not name are as they were.
function othersKept(before, after, named) {
  const a = texts(before);
  const b = texts(after);
  Object.keys(a).forEach((id) => { if (named.indexOf(id) === -1) expect(b[id]).toBe(a[id]); });
}

module.exports = { App, core, C, clone, pair, both, pace, sameInput, samePlay, checked, texts, headId, othersKept };
