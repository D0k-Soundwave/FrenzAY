// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026, ARC-001, VCH-001, EDT-006, FMT-030, FMT-034, FMT-035, FMT-036. Pro's
// edits on a labelled block, the first third (one-format.md 5.1 and 5.3;
// every-view.md 3.2 and 3.3): type a note (on an empty row, over a head, over a
// chord, over a rest piece), rest or note off, delete (a head, a chord, one chord
// note, a hit with its roll, a note off; a rest piece and a thicken layer write
// nothing). Each edit (core.planEdits.edit) is made on a block of parts written as
// labelled cells (core.planCells.place), and the same edit is made on the same
// block of parts (core.partCells.edit): the edited block's planner input rebuilt
// from its cells and labels equals the edited parts block's, and it plays the
// edited parts block's frames, every register (a silent channel's mixer bits and
// tone period aside), on the 128K and the Pentagon. Each edited song passes the
// song check; the records the edit does not name keep their ids and cells; the
// block keeps no parts; the other blocks do not change; one store step, so Undo
// puts the song back. A newly typed note that would run past its block's end ends
// at the block's end (ruled 19 December 2026, as a block of parts does).
// The rest of the first half: change length, hold a key and drag (a note, then
// its length: two Undo steps), move (onto another channel the record's part
// becomes that channel's home part, its id kept), and the rolls' edits as one
// list (core.planEdits.write: draw, drag, nudge, a block moved; the same list
// on the block of parts through core.partColumns.write). Every edit kind leaves
// no label on an emptied cell and no record without a cell: the song check
// passes after each (FMT-030, one path for every edit).
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const C = require('../../helpers/cell-cases.js');
const { canonInput } = require('../../helpers/plan-cells-check.js');

const App = C.app();
const core = App.core;
const clone = (x) => JSON.parse(JSON.stringify(x));

// A song of `blocks` blocks of 16 rows, block 0 holding `parts`, the others a
// tune note each; the same song with block 0 written as labelled cells.
function pair(machine, parts, opts) {
  const o = opts || {};
  const blocks = o.blocks || 1;
  const s = C.blank(machine, 16, o.speed || 6, blocks, o.positions || [0]);
  s.patterns[0].parts = clone(parts);
  for (let b = 1; b < blocks; b++) s.patterns[b].parts = { tune: [{ row: 0, length: 16, note: 60 + b, sound: 'plain' }] };
  if (o.thicken) C.ownSounds(s, { tune: { id: 'mine', name: 'mine', sound: C.SOUNDS.plain, thicken: true } }, false);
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

const TUNE = { tune: [{ row: 0, length: 8, note: 60, sound: 'plain' }, { row: 8, length: 6, note: 64, sound: 'plain' }] };

for (const m of C.MACHINES) {
  const on = ' (' + C.NAME[m] + ')';
  describe('Pro\'s edits on a labelled block: type a note' + on, () => {
    it('on an empty row: a new record of the channel\'s home part, the note sounding there cut to end there' + on, () => {
      const pr = pair(m, TUNE);
      const first = headId(pr.labelled, 0, 0);
      const second = headId(pr.labelled, 0, 8);
      const x = both(pr, { channel: 0, row: 4 }, { kind: 'note', note: 67 });
      checked(x, pr.labelled);
      expect(x.rl.kind).toBe('labels');
      expect(x.rl.added.length).toBe(1);
      expect(x.rl.removed).toEqual([]);
      expect(x.rl.changed).toEqual([first]);
      expect(x.rl.landed).toEqual({ part: 'tune', id: x.rl.added[0], row: 4, channel: 0, typed: 0 });
      expect(x.L.patterns[0].labels.notes[x.rl.added[0]].part).toBe('tune');
      othersKept(pr.labelled, x.L, [first]);
      expect(headId(x.L, 0, 8)).toBe(second);
    });
    it('over a head: the record takes the new pitch and keeps its id, step and length' + on, () => {
      const pr = pair(m, TUNE);
      const first = headId(pr.labelled, 0, 0);
      const x = both(pr, { channel: 0, row: 0 }, { kind: 'note', note: 62 });
      checked(x, pr.labelled);
      expect(x.rl.added).toEqual([]);
      expect(x.rl.changed).toEqual([first]);
      expect(core.songChips.cellsOfChannel(x.L.patterns[0], 0)[0].note).toBe(62);
      othersKept(pr.labelled, x.L, [first]);
    });
    it('over a chord: the chord list entry moves whole, its lowest note the typed one' + on, () => {
      const pr = pair(m, { chords: [{ row: 0, length: 8, note: 60 }, { row: 0, length: 8, note: 64 }, { row: 0, length: 8, note: 67 }] });
      const ch = core.songChips.indexOfAddress(core.planCells.recordsOf(pr.labelled.patterns[0]).records[pr.labelled.patterns[0].labels.chords[0].id].cells[0].address);
      const x = both(pr, { channel: ch, row: 0 }, { kind: 'note', note: 62 });
      // A chord turned on one channel is not said by its cells yet (with D0k): the input is.
      checked(x, pr.labelled, false);
      expect(x.L.patterns[0].labels.chords).toEqual([{ row: 0, length: 8, notes: [62, 66, 69], id: pr.labelled.patterns[0].labels.chords[0].id }]);
      expect(x.rl.added).toEqual([]);
    });
    it('a note that would run past the block\'s end ends at the block\'s end' + on, () => {
      const pr = pair(m, { tune: [{ row: 0, length: 6, note: 60, sound: 'plain' }] });
      const x = both(pr, { channel: 0, row: 12 }, { kind: 'note', note: 65 });
      checked(x, pr.labelled);
      const n = core.planCells.intent(x.L, 0).parts.tune.filter((t) => t.row === 12)[0];
      expect(n.length).toBe(4);
    });
    it('over a rest piece (a note going on after a drum\'s turn): a new note of that channel\'s home part' + on, () => {
      const pr = pair(m, { chords: [{ row: 0, length: 16, note: 55 }], drums: [{ row: 4, drum: 'snare' }] });
      const H = core.partColumns.heard(pr.parts, 0);
      const rest = H.pieces.filter((p) => p.heard && p.role === 'rest' && p.source && p.source.part === 'chords')[0];
      expect(!!rest).toBe(true);
      const x = both(pr, { channel: rest.channel, row: rest.row + 1 }, { kind: 'note', note: 57 });
      checked(x, pr.labelled);
      expect(x.rl.added.length).toBe(1);
    });
    it('with the instrument column naming a kit drum: a hit of that drum' + on, () => {
      const pr = pair(m, TUNE);
      const x = both(pr, { channel: 0, row: 2 }, { kind: 'note', note: 60 }, { drum: 'hat' });
      checked(x, pr.labelled);
      expect(x.rl.landed.part).toBe('drums');
    });
  });

  describe('Pro\'s edits on a labelled block: rest or note off, delete' + on, () => {
    it('rest or note off: the sounding record ends there, written as its end' + on, () => {
      const pr = pair(m, TUNE);
      const first = headId(pr.labelled, 0, 0);
      const x = both(pr, { channel: 0, row: 4 }, { kind: 'off' });
      checked(x, pr.labelled);
      expect(x.rl.changed).toEqual([first]);
      const end = core.songChips.cellsOfChannel(x.L.patterns[0], 0)[4];
      expect(core.isNoteEnd(end.note)).toBe(true);
      othersKept(pr.labelled, x.L, [first]);
    });
    it('rest with nothing sounding: nothing written, the status line says so' + on, () => {
      const pr = pair(m, { tune: [{ row: 0, length: 4, note: 60, sound: 'plain' }] });
      const L = clone(pr.labelled);
      const r = core.planEdits.edit(L, 0, { channel: 0, row: 10 }, { kind: 'off' });
      expect(r.notice).toBe('nothing-sounding');
      expect(JSON.stringify(L)).toBe(JSON.stringify(pr.labelled));
    });
    it('delete a head: the record and its cells go' + on, () => {
      const pr = pair(m, TUNE);
      const first = headId(pr.labelled, 0, 0);
      const x = both(pr, { channel: 0, row: 0 }, { kind: 'delete' });
      checked(x, pr.labelled);
      expect(x.rl.removed).toEqual([first]);
      expect(x.L.patterns[0].labels.notes[first]).toBe(undefined);
      othersKept(pr.labelled, x.L, [first]);
    });
    it('delete the last note: the block keeps no labels and no parts' + on, () => {
      const pr = pair(m, { tune: [{ row: 0, length: 4, note: 60, sound: 'plain' }] });
      const x = both(pr, { channel: 0, row: 0 }, { kind: 'delete' });
      expect(core.validateSong(x.L).errors).toEqual([]);
      expect(x.L.patterns[0].labels).toBe(undefined);
      expect(x.L.patterns[0].parts).toBe(undefined);
      samePlay(x.P, x.L);
    });
    it('delete a chord: the whole chord; with Shift, one chord note' + on, () => {
      const chord = { chords: [{ row: 0, length: 8, note: 60 }, { row: 0, length: 8, note: 64 }], tune: [{ row: 0, length: 16, note: 72, sound: 'plain' }] };
      const pr = pair(m, chord);
      const id = pr.labelled.patterns[0].labels.chords[0].id;
      const ch = core.songChips.indexOfAddress(core.planCells.recordsOf(pr.labelled.patterns[0]).records[id].cells[0].address);
      const x = both(pr, { channel: ch, row: 0 }, { kind: 'delete' });
      checked(x, pr.labelled);
      expect(x.L.patterns[0].labels.chords).toBe(undefined);
      expect(x.rl.removed).toEqual([id]);
      const y = both(pr, { channel: ch, row: 0 }, { kind: 'delete', note: 64 });
      checked(y, pr.labelled);
      // The one note left an octave under the Tune's is shared out to it, so no cell holds the chord.
      expect(y.L.patterns[0].labels.chords.map((c) => [c.row, c.length, c.notes])).toEqual([[0, 8, [60]]]);
    });
    it('delete a hit: the hit and its roll' + on, () => {
      const pr = pair(m, { tune: [{ row: 0, length: 16, note: 60, sound: 'plain' }], drums: [{ row: 4, drum: 'snare', roll: 3 }, { row: 10, drum: 'hat' }] });
      const H = core.partColumns.heard(pr.parts, 0);
      const hit = H.pieces.filter((p) => p.heard && p.role === 'drum' && p.row === 4)[0];
      const x = both(pr, { channel: hit.channel, row: 4 }, { kind: 'delete' });
      checked(x, pr.labelled);
      const hits = core.planCells.intent(x.L, 0).parts.drums;
      expect(hits).toEqual([{ row: 10, drum: 'hat' }]);
    });
    it('delete a note off: the note runs on to its part\'s next note' + on, () => {
      const pr = pair(m, { tune: [{ row: 0, length: 4, note: 60, sound: 'plain' }, { row: 10, length: 6, note: 64, sound: 'plain' }] });
      const first = headId(pr.labelled, 0, 0);
      expect(core.isNoteEnd(core.songChips.cellsOfChannel(pr.labelled.patterns[0], 0)[4].note)).toBe(true);
      const x = both(pr, { channel: 0, row: 4 }, { kind: 'delete' });
      checked(x, pr.labelled);
      expect(x.rl.changed).toEqual([first]);
      expect(core.planCells.intent(x.L, 0).parts.tune[0].length).toBe(10);
    });
    it('delete a rest piece: nothing written, the status line names it' + on, () => {
      const pr = pair(m, { chords: [{ row: 0, length: 16, note: 55 }], drums: [{ row: 4, drum: 'snare' }] });
      const H = core.partColumns.heard(pr.parts, 0);
      const rest = H.pieces.filter((p) => p.heard && p.role === 'rest' && p.source && p.source.part === 'chords')[0];
      const L = clone(pr.labelled);
      const r = core.planEdits.edit(L, 0, { channel: rest.channel, row: rest.row + 1 }, { kind: 'delete' });
      expect(r.notice).toBe('delete-rest');
      expect(JSON.stringify(L)).toBe(JSON.stringify(pr.labelled));
    });
    it('delete a thicken layer: nothing written, the status line names it' + on, () => {
      const pr = pair(m, { tune: [{ row: 0, length: 16, note: 60, sound: 'plain' }] }, { thicken: true });
      const H = core.partColumns.heard(pr.parts, 0);
      const layer = H.pieces.filter((p) => p.heard && p.role === 'thicken')[0];
      expect(!!layer).toBe(true);
      const L = clone(pr.labelled);
      const r = core.planEdits.edit(L, 0, { channel: layer.channel, row: layer.row }, { kind: 'delete' });
      expect(r.notice).toBe('delete-thicken');
      expect(JSON.stringify(L)).toBe(JSON.stringify(pr.labelled));
    });
  });

  describe('Pro\'s edits on a labelled block: change length, hold a key and drag' + on, () => {
    it('change length: the record\'s length, its id kept, its end written' + on, () => {
      const pr = pair(m, TUNE);
      const first = headId(pr.labelled, 0, 0);
      const x = both(pr, { channel: 0, row: 0 }, { kind: 'length', rows: 3 });
      checked(x, pr.labelled);
      expect(x.rl.changed).toEqual([first]);
      expect(x.rl.landed).toEqual({ part: 'tune', id: first, row: 0, channel: 0, typed: 0 });
      expect(core.planCells.intent(x.L, 0).parts.tune[0].length).toBe(3);
      expect(core.isNoteEnd(core.songChips.cellsOfChannel(x.L.patterns[0], 0)[3].note)).toBe(true);
      othersKept(pr.labelled, x.L, [first]);
    });
    it('a length past the block\'s end ends at the block\'s end' + on, () => {
      const pr = pair(m, TUNE);
      const second = headId(pr.labelled, 0, 8);
      const x = both(pr, { channel: 0, row: 8 }, { kind: 'length', rows: 40 });
      checked(x, pr.labelled);
      expect(core.planCells.intent(x.L, 0).parts.tune[1].length).toBe(8);
      expect(headId(x.L, 0, 8)).toBe(second);
    });
    it('a length past the next note of its part: that note plays on, no end written over it' + on, () => {
      const pr = pair(m, TUNE);
      const first = headId(pr.labelled, 0, 0);
      const x = both(pr, { channel: 0, row: 0 }, { kind: 'length', rows: 11 });
      checked(x, pr.labelled);
      expect(x.L.patterns[0].labels.notes[first].length).toBe(11);
      expect(core.songChips.cellsOfChannel(x.L.patterns[0], 0)[11]).toBe(null);
    });
    it('a chord\'s length: the chord list entry, the whole chord' + on, () => {
      const pr = pair(m, { chords: [{ row: 0, length: 8, note: 60 }, { row: 0, length: 8, note: 64 }, { row: 0, length: 8, note: 67 }] });
      const id = pr.labelled.patterns[0].labels.chords[0].id;
      const ch = core.songChips.indexOfAddress(core.planCells.recordsOf(pr.labelled.patterns[0]).records[id].cells[0].address);
      const x = both(pr, { channel: ch, row: 0 }, { kind: 'length', rows: 5 });
      // A chord turned on one channel is not said by its cells yet (with D0k): the input is.
      checked(x, pr.labelled, false);
      expect(x.L.patterns[0].labels.chords).toEqual([{ row: 0, length: 5, notes: [60, 64, 67], id }]);
    });
    it('a hit has no length: nothing written, the status line says so' + on, () => {
      const pr = pair(m, { tune: [{ row: 0, length: 16, note: 60, sound: 'plain' }], drums: [{ row: 4, drum: 'snare' }] });
      const hit = core.partColumns.heard(pr.parts, 0).pieces.filter((p) => p.heard && p.role === 'drum' && p.row === 4)[0];
      const L = clone(pr.labelled);
      const r = core.planEdits.edit(L, 0, { channel: hit.channel, row: 4 }, { kind: 'length', rows: 3 });
      expect(r.notice).toBe('hit-length');
      expect(JSON.stringify(L)).toBe(JSON.stringify(pr.labelled));
    });
    it('hold a key and drag: the note, then its length, two Undo steps' + on, () => {
      const pr = pair(m, TUNE);
      const store = App.ui.createStore({ song: clone(pr.labelled) });
      const before = JSON.stringify(store.state.song);
      expect(store.edit((song) => { core.planEdits.edit(song, 0, { channel: 0, row: 4 }, { kind: 'note', note: 67 }); return true; }, null)).toBe(true);
      const typed = JSON.stringify(store.state.song);
      expect(store.edit((song) => { core.planEdits.edit(song, 0, { channel: 0, row: 4 }, { kind: 'length', rows: 2 }); return true; }, null)).toBe(true);
      const P = clone(pr.parts);
      core.partCells.edit(P, 0, { channel: 0, row: 4 }, { kind: 'note', note: 67 });
      core.partCells.edit(P, 0, { channel: 0, row: 4 }, { kind: 'length', rows: 2 });
      const L = store.state.song;
      expect(core.validateSong(L).errors).toEqual([]);
      sameInput(P, L);
      samePlay(P, L);
      expect(core.planCells.intent(L, 0).parts.tune.filter((t) => t.row === 4)[0].length).toBe(2);
      expect(store.undo()).toBe(true);
      expect(JSON.stringify(store.state.song)).toBe(typed);
      expect(store.undo()).toBe(true);
      expect(JSON.stringify(store.state.song)).toBe(before);
    });
  });

  describe('Pro\'s edits on a labelled block: move' + on, () => {
    it('later on its channel, a new pitch: the record keeps its id; the cell it left loses its label' + on, () => {
      const pr = pair(m, TUNE);
      const first = headId(pr.labelled, 0, 0);
      const x = both(pr, { channel: 0, row: 0 }, { kind: 'move', row: 2, channel: 0, note: 62 });
      checked(x, pr.labelled);
      expect(x.rl.changed).toEqual([first]);
      expect(x.rl.added).toEqual([]);
      expect(x.rl.removed).toEqual([]);
      expect(headId(x.L, 0, 2)).toBe(first);
      expect(core.songChips.cellsOfChannel(x.L.patterns[0], 0)[2].note).toBe(62);
      expect(core.labels.labelAt(x.L.patterns[0], { address: core.songChips.addressOf(0), column: 0, row: 0 })).toBe(null);
      expect(x.rl.becomes).toBe(null);
    });
    it('onto another channel: the record\'s part becomes that channel\'s home part, its id kept' + on, () => {
      const pr = pair(m, TUNE);
      const first = headId(pr.labelled, 0, 0);
      const home = core.partCells.homePart(pr.parts, 0, 2);
      expect(home).toBe('bass');
      const x = both(pr, { channel: 0, row: 0 }, { kind: 'move', row: 0, channel: 2, note: 48 });
      checked(x, pr.labelled);
      expect(x.rl.becomes).toBe('bass');
      expect(x.rp.becomes).toBe('bass');
      expect(x.L.patterns[0].labels.notes[first].part).toBe('bass');
      expect(x.rl.landed.id).toBe(first);
      expect(x.rl.landed.channel).toBe(x.rp.landed.channel);
      expect(core.planCells.intent(x.L, 0).parts.tune.length).toBe(1);
    });
    it('a chord moves whole, by its lowest note' + on, () => {
      const pr = pair(m, { chords: [{ row: 0, length: 8, note: 60 }, { row: 0, length: 8, note: 64 }, { row: 0, length: 8, note: 67 }] });
      const id = pr.labelled.patterns[0].labels.chords[0].id;
      const ch = core.songChips.indexOfAddress(core.planCells.recordsOf(pr.labelled.patterns[0]).records[id].cells[0].address);
      const x = both(pr, { channel: ch, row: 0 }, { kind: 'move', row: 4, channel: ch, note: 62 });
      checked(x, pr.labelled, false);
      expect(x.L.patterns[0].labels.chords).toEqual([{ row: 4, length: 8, notes: [62, 66, 69], id }]);
    });
    it('a hit moves with its roll' + on, () => {
      const pr = pair(m, { tune: [{ row: 0, length: 16, note: 60, sound: 'plain' }], drums: [{ row: 4, drum: 'snare', roll: 3 }, { row: 10, drum: 'hat' }] });
      const hit = core.partColumns.heard(pr.parts, 0).pieces.filter((p) => p.heard && p.role === 'drum' && p.row === 4)[0];
      const x = both(pr, { channel: hit.channel, row: 4 }, { kind: 'move', row: 6, channel: hit.channel });
      checked(x, pr.labelled);
      expect(core.planCells.intent(x.L, 0).parts.drums).toEqual([{ row: 6, drum: 'snare', roll: 3 }, { row: 10, drum: 'hat' }]);
    });
    it('not on a head (a rest piece): nothing written, the status line says so' + on, () => {
      const pr = pair(m, { chords: [{ row: 0, length: 16, note: 55 }], drums: [{ row: 4, drum: 'snare' }] });
      const rest = core.partColumns.heard(pr.parts, 0).pieces.filter((p) => p.heard && p.role === 'rest' && p.source && p.source.part === 'chords')[0];
      const L = clone(pr.labelled);
      const r = core.planEdits.edit(L, 0, { channel: rest.channel, row: rest.row + 1 }, { kind: 'move', row: 12, channel: rest.channel });
      expect(r.notice).toBe('move-not-head');
      expect(JSON.stringify(L)).toBe(JSON.stringify(pr.labelled));
    });
  });

  // The rolls' list on both songs: the labelled block in one call, the block of
  // parts op by op as the roll writes it (a move with a length: its length after).
  function bothWrite(pr, ops, opts) {
    const P = clone(pr.parts);
    ops.forEach((op) => {
      const r = core.partColumns.write(P, 0, op, opts);
      if (op.kind === 'move' && op.length) core.partColumns.write(P, 0, { kind: 'length', channel: r.landed && r.landed.channel !== null ? r.landed.channel : op.to.channel, row: op.to.row, length: op.length }, opts);
    });
    const L = clone(pr.labelled);
    const rl = core.planEdits.write(L, 0, ops, opts);
    return { P, L, rl };
  }
  describe('Pro\'s edits on a labelled block: the rolls\' edits, one list' + on, () => {
    it('a note drawn with its length' + on, () => {
      const pr = pair(m, TUNE);
      const x = bothWrite(pr, [{ kind: 'add', channel: 0, row: 14, length: 1, note: 67 }]);
      checked(x, pr.labelled);
      expect(x.rl.added.length).toBe(1);
      expect(core.planCells.intent(x.L, 0).parts.tune.filter((t) => t.row === 14)[0].length).toBe(1);
    });
    it('a drag that moves and changes length' + on, () => {
      const pr = pair(m, TUNE);
      const first = headId(pr.labelled, 0, 0);
      const x = bothWrite(pr, [{ kind: 'move', channel: 0, row: 0, to: { channel: 0, row: 1, note: 63 }, length: 4 }]);
      checked(x, pr.labelled);
      expect(headId(x.L, 0, 1)).toBe(first);
      expect(core.planCells.intent(x.L, 0).parts.tune[0]).toEqual(Object.assign({}, core.planCells.intent(x.L, 0).parts.tune[0], { row: 1, length: 4, note: 63 }));
    });
    it('a nudge (every chosen note a step later) is one call, one Undo step' + on, () => {
      const pr = pair(m, TUNE);
      const ids = [headId(pr.labelled, 0, 0), headId(pr.labelled, 0, 8)];
      const ops = [{ kind: 'move', channel: 0, row: 8, to: { channel: 0, row: 9, note: 64 } }, { kind: 'move', channel: 0, row: 0, to: { channel: 0, row: 1, note: 60 } }];
      const x = bothWrite(pr, ops);
      checked(x, pr.labelled);
      expect([headId(x.L, 0, 1), headId(x.L, 0, 9)]).toEqual(ids);
      const store = App.ui.createStore({ song: clone(pr.labelled) });
      const before = JSON.stringify(store.state.song);
      expect(store.edit((song) => { core.planEdits.write(song, 0, ops); return true; }, null)).toBe(true);
      expect(JSON.stringify(store.state.song)).toBe(JSON.stringify(x.L));
      expect(store.undo()).toBe(true);
      expect(JSON.stringify(store.state.song)).toBe(before);
    });
    it('a block of notes moved onto another channel: each to that channel\'s home part' + on, () => {
      const pr = pair(m, TUNE);
      const ops = [{ kind: 'move', channel: 0, row: 0, to: { channel: 2, row: 0, note: 48 } }, { kind: 'move', channel: 0, row: 8, to: { channel: 2, row: 8, note: 52 } }];
      const x = bothWrite(pr, ops);
      checked(x, pr.labelled);
      expect(x.rl.becomes).toBe('bass');
      const recs = x.L.patterns[0].labels.notes;
      expect(Object.keys(recs).map((id) => recs[id].part)).toEqual(['bass', 'bass']);
    });
    it('a note taken out' + on, () => {
      const pr = pair(m, TUNE);
      const second = headId(pr.labelled, 0, 8);
      const x = bothWrite(pr, [{ kind: 'delete', channel: 0, row: 8 }]);
      checked(x, pr.labelled);
      expect(x.rl.removed).toEqual([second]);
    });
  });

  describe('Pro\'s edits on a labelled block: an emptied cell loses its label, an orphaned record goes (FMT-030)' + on, () => {
    // One case per edit kind, each emptying a labelled cell where it can. The
    // song check refuses a label on an empty cell, a label naming no record
    // and a record no label names (core.labels.problems).
    const S = { tune: [{ row: 0, length: 4, note: 60, sound: 'plain' }, { row: 8, length: 6, note: 64, sound: 'plain' }], drums: [{ row: 4, drum: 'snare', roll: 2 }] };
    const cases = [
      ['type a note', (L) => core.planEdits.edit(L, 0, { channel: 0, row: 0 }, { kind: 'note', note: 62 })],
      ['rest or note off', (L) => core.planEdits.edit(L, 0, { channel: 0, row: 10 }, { kind: 'off' })],
      ['delete a head', (L) => core.planEdits.edit(L, 0, { channel: 0, row: 8 }, { kind: 'delete' })],
      ['delete a note off', (L) => core.planEdits.edit(L, 0, { channel: 0, row: 4 }, { kind: 'delete' })],
      ['change length', (L) => core.planEdits.edit(L, 0, { channel: 0, row: 8 }, { kind: 'length', rows: 2 })],
      ['move', (L) => core.planEdits.edit(L, 0, { channel: 0, row: 8 }, { kind: 'move', row: 12, channel: 0, note: 64 })],
      ['move onto another channel', (L) => core.planEdits.edit(L, 0, { channel: 0, row: 0 }, { kind: 'move', row: 0, channel: 2, note: 48 })],
      ['the rolls\' list', (L) => core.planEdits.write(L, 0, [{ kind: 'delete', channel: 0, row: 0 }, { kind: 'move', channel: 0, row: 8, to: { channel: 0, row: 10, note: 65 }, length: 2 }, { kind: 'add', channel: 0, row: 14, length: 2, note: 67 }])]
    ];
    for (const [name, run] of cases) {
      it(name + ': the song check passes, every label on a written cell' + on, () => {
        const pr = pair(m, S);
        const L = clone(pr.labelled);
        const r = run(L);
        expect(r.notice === null || r.notice === 'landed').toBe(true);
        expect(JSON.stringify(L)).not.toBe(JSON.stringify(pr.labelled));
        expect(core.validateSong(L).errors).toEqual([]);
        const p = L.patterns[0];
        const recs = p.labels ? core.planCells.recordsOf(p).records : {};
        Object.keys(p.labels ? p.labels.cells : {}).forEach((key) => {
          const at = /^(.+)\.(\d+)\.(\d+)$/.exec(key);
          expect(at[2]).toBe('0');
          const cell = core.songChips.cellsOfChannel(p, core.songChips.indexOfAddress(at[1]))[Number(at[3])];
          expect(!!cell && Object.keys(cell).length > 0).toBe(true);
        });
        r.removed.forEach((id) => expect(recs[id]).toBe(undefined));
      });
    }
  });

  describe('Pro\'s edits on a labelled block: the block at every position, one Undo step' + on, () => {
    it('a block at two positions is written once for both; the order stays' + on, () => {
      const pr = pair(m, TUNE, { blocks: 2, positions: [0, 1, 0] });
      const x = both(pr, { channel: 0, row: 4 }, { kind: 'note', note: 67 });
      checked(x, pr.labelled);
      expect(x.L.positions).toEqual([0, 1, 0]);
      expect(x.rl.copies).toEqual([]);
      expect(x.rl.status).toBe(null);
    });
    it('one store step: Undo puts the song back' + on, () => {
      const pr = pair(m, TUNE);
      const store = App.ui.createStore({ song: clone(pr.labelled) });
      const before = JSON.stringify(store.state.song);
      expect(store.edit((song) => { core.planEdits.edit(song, 0, { channel: 0, row: 4 }, { kind: 'note', note: 67 }); return true; }, null)).toBe(true);
      expect(JSON.stringify(store.state.song)).not.toBe(before);
      expect(store.undo()).toBe(true);
      expect(JSON.stringify(store.state.song)).toBe(before);
    });
    it('the intent written again with no edit gives the same cells and ids' + on, () => {
      const pr = pair(m, { tune: TUNE.tune, chords: [{ row: 0, length: 8, note: 55 }], drums: [{ row: 4, drum: 'snare', roll: 2 }, { row: 12, drum: 'kick', level: 3 }] });
      const L = pr.labelled;
      const again = core.planCells.writtenAt(L, 0, { pace: pace(L), before: null }, core.planCells.intent(L, 0));
      expect(JSON.stringify(again)).toBe(JSON.stringify(L.patterns[0]));
    });
    it('only a labelled block takes these edits' + on, () => {
      const pr = pair(m, TUNE);
      expect(core.planEdits.isLabelled(pr.parts, 0)).toBe(false);
      expect(() => core.planEdits.edit(clone(pr.parts), 0, { channel: 0, row: 4 }, { kind: 'note', note: 67 })).toThrow();
      // The sound edit is part 4a's, not built here.
      expect(() => core.planEdits.edit(clone(pr.labelled), 0, { channel: 0, row: 4 }, { kind: 'sound', drum: 'hat' })).toThrow();
      expect(() => core.planEdits.write(clone(pr.labelled), 0, [{ kind: 'paste' }])).toThrow();
      expect(() => core.planEdits.write(clone(pr.parts), 0, [{ kind: 'delete', channel: 0, row: 0 }])).toThrow();
    });
  });
}
