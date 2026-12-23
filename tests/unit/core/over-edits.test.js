// SPDX-License-Identifier: GPL-3.0-or-later
// Notes played over other notes, the edits (FMT-037, EDT-022, UIX-026; the
// design note's section 4): one tool every view calls (core.overNotes). A
// note dropped or placed on top of a longer note of the same channel goes
// into the lowest-numbered spare column free over its rows (no cell there on
// them, and no earlier note of it still sounding at its start, as the
// sequencer plays it), a spare column added where none is free and fewer
// than four exist; a fifth at once is refused with a status id and nothing
// changes. Play over moves a line note into a spare column and the line runs
// on under it; Replace moves an over note into the line at its row,
// replacing a line cell there. An over note's length is an off in its
// column (with `delay` where the end is frame-exact). The tracker's typed-
// note switch is an app setting, Replace by default. Each edit is one undo
// step. The planner never moves an over note and writes none. Imported songs
// carry no spare columns. Chip channels only.
// REQ: FMT-037, EDT-022, UIX-026.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const C = require('../../helpers/cell-cases.js');

const App = C.app();
load('src/ui/tracker.js');
const core = App.core;
const O = core.overNotes;
const clone = (x) => JSON.parse(JSON.stringify(x));

const level = (v) => ({ tone: true, noise: false, env: false, volume: v, pitch: 0, noiseOffset: 0, volumeSlide: 0 });
const HOLD = { name: 'hold', loop: 0, frames: [level(12)] };
const LEAD = { name: 'lead', loop: 0, frames: [level(15)] };
const PLUCK = { name: 'pluck', loop: 5, frames: [15, 12, 9, 6, 3, 0].map(level) };
const C4 = 48;
const E4 = 52;
const G4 = 55;
const B4 = 59;

// A song of cells on channel A: 32 rows, speed 2; line { row: cell }, cols
// [{ row: cell }] its spare columns (as many as listed, or `columns`).
function song(o) {
  const s = core.createSong({ rows: 32, speed: 2 });
  const ids = { HOLD: s.samples.push(clone(HOLD)) - 1, LEAD: s.samples.push(clone(LEAD)) - 1, PLUCK: s.samples.push(clone(PLUCK)) - 1 };
  const cell = (c) => { const x = clone(c); if (typeof x.sample === 'string') x.sample = ids[x.sample]; return x; };
  const pat = s.patterns[0];
  Object.entries(o.line || {}).forEach(([r, c]) => { pat.channels['1A'][Number(r)] = cell(c); });
  const cols = o.cols || [];
  const n = o.columns !== undefined ? o.columns : cols.length;
  for (let j = 0; j < n; j++) core.addColumn(s, 0);
  cols.forEach((cells, j) => {
    if (!Object.keys(cells).length) return;
    const list = core.ensureColumnList(s, pat, 0, j + 1);
    Object.entries(cells).forEach(([r, c]) => { list[Number(r)] = cell(c); });
  });
  C.held(s);
  s.ids = ids;
  return s;
}
const ok = (s) => { const v = core.validateSong(C.held(clone(s))); expect(v.errors).toEqual([]); };
const lineOf = (s) => s.patterns[0].channels['1A'];
const spare = (s, k) => core.columnList(s.patterns[0], 0, k);
// The non-empty cells of a rows list, by row.
const cellsBy = (list) => { const out = {}; (list || []).forEach((c, r) => { if (c) out[r] = c; }); return out; };
// Who is heard on channel A at the first frame of `row` (0 the line, k a spare column, -1 none).
function heardAt(s, row) {
  const seq = core.sequenceSong(C.held(clone(s)));
  const f = seq.rows.find((x) => x.pattern === 0 && x.row === row).frame;
  const x = seq.columns && seq.columns[f] && seq.columns[f][0];
  if (!x) return (seq.frames[f][8] & 0x1f) ? 0 : -1;
  return x.on[x.win] ? x.win : -1;
}
// A long line note C4 rows 0 to 16 (cut by G4 at 16).
const LONG = { line: { 0: { note: C4, sample: 'HOLD' }, 16: { note: G4 } } };
const dropped = (s, row, length) => ({ row, length, note: E4, sample: s.ids.LEAD, pick: true });

describe('drop or place a note: on top of a longer note it is an over note in a free spare column', () => {
  it('inside the line note, ending before it ends: spare column 1 is added and holds it with its off; the line is unchanged', () => {
    const s = song(LONG);
    const line = clone(lineOf(s));
    const r = O.drop(s, 0, 0, dropped(s, 4, 4));
    expect(r).toEqual({ ok: true, column: 1 });
    expect(core.extraCount(s, 0)).toBe(1);
    expect(cellsBy(spare(s, 1))).toEqual({ 4: { note: E4, sample: s.ids.LEAD }, 8: { note: 'off' } });
    expect(lineOf(s)).toEqual(line);
    ok(s);
    expect(heardAt(s, 4)).toBe(1);
    // its end on row 8 hands back over 3 frames (rows 8 and 9 at speed 2); from row 10 the line
    expect(heardAt(s, 10)).toBe(0);
  });
  it('starting on the line note\'s own row: both stored, the over note in its spare column', () => {
    const s = song(LONG);
    expect(O.drop(s, 0, 0, dropped(s, 0, 6))).toEqual({ ok: true, column: 1 });
    expect(lineOf(s)[0].note).toBe(C4);
    expect(spare(s, 1)[0].note).toBe(E4);
    expect(spare(s, 1)[6]).toEqual({ note: 'off' });
    ok(s);
  });
  it('ending where the line note ends: an over note, its off on the line note\'s end row', () => {
    const s = song(LONG);
    expect(O.drop(s, 0, 0, dropped(s, 8, 8))).toEqual({ ok: true, column: 1 });
    expect(cellsBy(spare(s, 1))).toEqual({ 8: { note: E4, sample: s.ids.LEAD }, 16: { note: 'off' } });
    ok(s);
  });
  it('ending after the line note ends, starting before it, the same length, or over silence: into the line as any note', () => {
    // past its end: the line note is cut where the new one starts, as before
    let s = song(LONG);
    expect(O.drop(s, 0, 0, dropped(s, 8, 12))).toEqual({ ok: true, column: 0 });
    expect(core.extraCount(s, 0)).toBe(0);
    expect(lineOf(s)[8].note).toBe(E4);
    ok(s);
    // starting before the line note
    s = song({ line: { 4: { note: C4, sample: 'HOLD' }, 20: { note: 'off' } } });
    expect(O.drop(s, 0, 0, dropped(s, 2, 4))).toEqual({ ok: true, column: 0 });
    expect(lineOf(s)[2].note).toBe(E4);
    // the line note's own place, no longer than it: a note already starts on that row
    s = song(LONG);
    const before = JSON.stringify(s);
    expect(O.drop(s, 0, 0, dropped(s, 0, 16))).toEqual({ ok: false, why: 'taken' });
    expect(JSON.stringify(s)).toBe(before);
    // over silence
    s = song({ line: { 0: { note: C4, sample: 'HOLD' }, 4: { note: 'off' } } });
    expect(O.drop(s, 0, 0, dropped(s, 8, 4))).toEqual({ ok: true, column: 0 });
    expect(cellsBy(lineOf(s))[12]).toEqual({ note: 'off' });
    expect(core.extraCount(s, 0)).toBe(0);
  });
  it('busy spare columns: one with a cell on the rows is passed over, one whose earlier note has ended is taken', () => {
    // A2 holds a note over rows 6 to 10: a drop on rows 4 to 8 goes to A3
    let s = song(Object.assign({ cols: [{ 6: { note: B4, sample: 'LEAD' }, 10: { note: 'off' } }] }, LONG));
    expect(O.drop(s, 0, 0, dropped(s, 4, 4))).toEqual({ ok: true, column: 2 });
    expect(core.extraCount(s, 0)).toBe(2);
    ok(s);
    // A2's note ended at row 3 (an off): a drop at row 4 takes A2
    s = song(Object.assign({ cols: [{ 1: { note: B4, sample: 'LEAD' }, 3: { note: 'off' } }] }, LONG));
    expect(O.drop(s, 0, 0, dropped(s, 4, 4))).toEqual({ ok: true, column: 1 });
    expect(cellsBy(spare(s, 1))).toEqual({ 1: { note: B4, sample: s.ids.LEAD }, 3: { note: 'off' }, 4: { note: E4, sample: s.ids.LEAD }, 8: { note: 'off' } });
    ok(s);
  });
  it('as the sequencer plays it: an earlier note still sounding at the start is busy; one whose sound has died is not', () => {
    // A2's held note from row 1 has no end: still sounding at row 4
    let s = song(Object.assign({ cols: [{ 1: { note: B4, sample: 'LEAD' } }] }, LONG));
    expect(O.drop(s, 0, 0, dropped(s, 4, 4))).toEqual({ ok: true, column: 2 });
    // A2's pluck from row 1 is silent by its sixth frame (speed 2: row 4 is frame 6)
    s = song(Object.assign({ cols: [{ 1: { note: B4, sample: 'PLUCK' } }] }, LONG));
    expect(O.drop(s, 0, 0, dropped(s, 4, 4))).toEqual({ ok: true, column: 1 });
    ok(s);
  });
  it('on top of an over note longer than it: stacked in the next spare column, the newest heard', () => {
    // the line holds C4 the whole block; each drop sits inside the one before
    const s = song({ line: { 0: { note: C4, sample: 'HOLD' } } });
    expect(O.drop(s, 0, 0, dropped(s, 2, 28))).toEqual({ ok: true, column: 1 });
    expect(O.drop(s, 0, 0, Object.assign(dropped(s, 4, 20), { note: B4 }))).toEqual({ ok: true, column: 2 });
    expect(O.drop(s, 0, 0, Object.assign(dropped(s, 6, 12), { note: G4 }))).toEqual({ ok: true, column: 3 });
    expect(O.drop(s, 0, 0, Object.assign(dropped(s, 8, 4), { note: C4 + 1 }))).toEqual({ ok: true, column: 4 });
    ok(s);
    // each end hands back over 3 frames (two rows at speed 2): read after them
    expect([1, 3, 5, 7, 10, 14, 20, 26].map((r) => heardAt(s, r))).toEqual([0, 1, 2, 3, 4, 3, 2, 1]);
  });
  it('a fifth over note at once is refused with the status id, and nothing changes', () => {
    const busy = { note: B4, sample: 'LEAD' };
    const s = song(Object.assign({ cols: [{ 2: busy }, { 2: busy }, { 2: busy }, { 2: busy }] }, LONG));
    const before = JSON.stringify(s);
    const r = O.drop(s, 0, 0, dropped(s, 4, 4));
    expect(r).toEqual({ ok: false, why: 'fifth', status: 'placeholder.over.fifth' });
    expect(JSON.stringify(s)).toBe(before);
    expect(O.playOver(s, 0, 0, 0)).toEqual({ ok: false, why: 'fifth', status: 'placeholder.over.fifth' });
    expect(JSON.stringify(s)).toBe(before);
    expect(O.typedColumn(s, 0, 0, 4, 'over')).toEqual({ ok: false, why: 'fifth', status: 'placeholder.over.fifth' });
    expect(JSON.stringify(s)).toBe(before);
  });
  it('a drop running past the block\'s end is held to it: the over note reaches the block\'s last row, no off written in the block', () => {
    const s = song({ line: { 0: { note: C4, sample: 'HOLD' } } });
    expect(O.drop(s, 0, 0, dropped(s, 28, 8))).toEqual({ ok: true, column: 1 });
    expect(cellsBy(spare(s, 1))).toEqual({ 28: { note: E4, sample: s.ids.LEAD } });
    ok(s);
    expect(heardAt(s, 31)).toBe(1);
  });
  it('a new over note naming no sound takes the one the line has in force there, so the column\'s first note names its sound', () => {
    const s = song(LONG);
    expect(O.drop(s, 0, 0, { row: 4, length: 2, note: E4 }).ok).toBe(true);
    expect(spare(s, 1)[4]).toEqual({ note: E4, sample: s.ids.HOLD });
    ok(s);
  });
});

describe('Play over and Replace', () => {
  // C4 held from 0, cut by E4 (its own sound) at 4, an off at 8, G4 at 12 carrying E4's sound
  const CUT = { line: { 0: { note: C4, sample: 'HOLD' }, 4: { note: E4, sample: 'LEAD', volume: 11 }, 8: { note: 'off' }, 12: { note: G4 } } };
  it('Play over: the line note goes into a spare column with its sound and length; the line runs on under it; later notes keep their sound', () => {
    const s = song(CUT);
    expect(O.playOver(s, 0, 0, 4)).toEqual({ ok: true, column: 1 });
    expect(cellsBy(spare(s, 1))).toEqual({ 4: { note: E4, sample: s.ids.LEAD, volume: 11 }, 8: { note: 'off' } });
    const line = cellsBy(lineOf(s));
    expect(line[0]).toEqual({ note: C4, sample: s.ids.HOLD });
    expect(line[4]).toBe(undefined);
    expect(line[8]).toEqual({ note: 'off' });
    expect(line[12].note).toBe(G4);
    expect(line[12].sample).toBe(s.ids.LEAD);
    expect(line[12].volume).toBe(11);
    ok(s);
    // the line's C4 sounds under the over note (A heard over it), then the off
    const seq = core.sequenceSong(C.held(clone(s)));
    const f6 = seq.rows.find((x) => x.row === 6).frame;
    expect(seq.columns[f6][0].on[0]).toBe(true);
    expect(seq.columns[f6][0].win).toBe(1);
    // its end on row 8 fades out over 3 frames (the line is silent from its off on row 8)
    expect(heardAt(s, 10)).toBe(-1);
    expect(heardAt(s, 12)).toBe(0);
  });
  it('Play over keeps a late start with the note', () => {
    const s = song({ line: { 0: { note: C4, sample: 'HOLD' }, 4: { note: E4, sample: 'LEAD', delay: 1 }, 8: { note: 'off' } } });
    expect(O.playOver(s, 0, 0, 4).ok).toBe(true);
    expect(spare(s, 1)[4]).toEqual({ note: E4, sample: s.ids.LEAD, delay: 1 });
    expect(lineOf(s)[4]).toBe(null);
    ok(s);
  });
  it('Play over on a row with no line note does nothing', () => {
    const s = song(CUT);
    const before = JSON.stringify(s);
    expect(O.playOver(s, 0, 0, 5)).toEqual({ ok: false, why: 'none' });
    expect(JSON.stringify(s)).toBe(before);
  });
  it('Replace with no line cell on its row: the note goes into the line with its length; its spare column is left empty and stays', () => {
    const s = song(Object.assign({ cols: [{ 4: { note: E4, sample: 'LEAD' }, 8: { note: 'off' } }] }, LONG));
    expect(O.replace(s, 0, 0, 1, 4)).toEqual({ ok: true, column: 0 });
    // G4 keeps the sound it played (HOLD, carried before), now named
    expect(cellsBy(lineOf(s))).toEqual({ 0: { note: C4, sample: s.ids.HOLD }, 4: { note: E4, sample: s.ids.LEAD }, 8: { note: 'off' }, 16: { note: G4, sample: s.ids.HOLD } });
    expect(cellsBy(spare(s, 1))).toEqual({});
    expect(core.extraCount(s, 0)).toBe(1);
    ok(s);
    expect(heardAt(s, 4)).toBe(0);
    expect(heardAt(s, 8)).toBe(-1);
  });
  it('Replace with a line note on its row replaces it; with an off there, the off goes', () => {
    let s = song({ line: { 0: { note: C4, sample: 'HOLD' }, 4: { note: G4 }, 16: { note: 'off' } }, cols: [{ 4: { note: E4, sample: 'LEAD' }, 8: { note: 'off' } }] });
    expect(O.replace(s, 0, 0, 1, 4).ok).toBe(true);
    let line = cellsBy(lineOf(s));
    expect(line[4]).toEqual({ note: E4, sample: s.ids.LEAD });
    expect(line[8].note).toBe('off');
    expect(line[16]).toBe(undefined);
    ok(s);
    s = song({ line: { 0: { note: C4, sample: 'HOLD' }, 4: { note: 'off' } }, cols: [{ 4: { note: E4, sample: 'LEAD' }, 8: { note: 'off' } }] });
    expect(O.replace(s, 0, 0, 1, 4).ok).toBe(true);
    line = cellsBy(lineOf(s));
    expect(line[4]).toEqual({ note: E4, sample: s.ids.LEAD });
    expect(line[8]).toEqual({ note: 'off' });
    ok(s);
  });
  it('Play over then Replace plays as before, frame for frame (G4 now names the sound it carried)', () => {
    const s = song(CUT);
    const before = C.textOf(C.play(clone(s)));
    O.playOver(s, 0, 0, 4);
    O.replace(s, 0, 0, 1, 4);
    expect(C.textOf(C.play(clone(s)))).toEqual(before);
    expect(cellsBy(spare(s, 1))).toEqual({});
    expect(cellsBy(lineOf(s))[12]).toEqual({ note: G4, sample: s.ids.LEAD, volume: 11 });
  });
});

describe('an over note\'s length: an off in its column, with `delay` for a frame-exact end', () => {
  it('shorter, longer, and frame-exact', () => {
    const s = song(Object.assign({ cols: [{ 4: { note: E4, sample: 'LEAD' }, 8: { note: 'off' } }] }, LONG));
    expect(O.setLength(s, 0, 0, 1, 4, 2).ok).toBe(true);
    expect(cellsBy(spare(s, 1))).toEqual({ 4: { note: E4, sample: s.ids.LEAD }, 6: { note: 'off' } });
    expect(O.setLength(s, 0, 0, 1, 4, 10).ok).toBe(true);
    expect(cellsBy(spare(s, 1))).toEqual({ 4: { note: E4, sample: s.ids.LEAD }, 14: { note: 'off' } });
    expect(O.setLength(s, 0, 0, 1, 4, 3, 1).ok).toBe(true);
    expect(cellsBy(spare(s, 1))).toEqual({ 4: { note: E4, sample: s.ids.LEAD }, 7: { note: 'off', delay: 1 } });
    ok(s);
    // speed 2: the over note is held at 15 on the first frame of row 7, and its hand-back starts on the
    // second, the off's frame (15 x 3 / 4, rounded up, 12)
    const seq = core.sequenceSong(C.held(clone(s)));
    const f7 = seq.rows.find((x) => x.row === 7).frame;
    expect(seq.columns[f7][0].win).toBe(1);
    expect(seq.frames[f7][8]).toBe(15);
    expect(seq.frames[f7 + 1][8]).toBe(12);
    expect(seq.frames[f7 - 1][8]).toBe(15);
  });
});

describe('the typed-note switch (an app setting, Replace by default)', () => {
  it('Replace types into the line; Play over into the lowest free spare column, one added where none is free', () => {
    const s = song(LONG);
    expect(O.typedColumn(s, 0, 0, 4, 'replace')).toEqual({ ok: true, column: 0 });
    expect(O.typedColumn(s, 0, 0, 4, undefined)).toEqual({ ok: true, column: 0 });
    expect(core.extraCount(s, 0)).toBe(0);
    expect(O.typedColumn(s, 0, 0, 4, 'over')).toEqual({ ok: true, column: 1 });
    expect(core.extraCount(s, 0)).toBe(1);
    core.ensureColumnList(s, s.patterns[0], 0, 1)[4] = { note: E4, sample: s.ids.LEAD };
    expect(O.typedColumn(s, 0, 0, 6, 'over')).toEqual({ ok: true, column: 2 });
  });
  it('the tracker\'s typing: on Play over a note typed on the line goes to a free spare column, one undo step; on Replace, or typed in a spare column, as always', () => {
    // every instrument in the one sounds list, as a song made in the app has them
    const made = song(LONG);
    made.samples.forEach((x, i) => { if (!made.palette.sounds.some((e) => e.sample === i)) made.palette.sounds.push({ id: '#' + (i + 1), kind: 'instrument', sample: i, list: true }); });
    ok(made);
    const store = App.ui.createStore({ song: made });
    const where = { pattern: 0, channel: 0, row: 4 };
    expect(App.ui.gridTypeOver(store, where, { note: E4 })).toBe(null);
    store.set({ typedNote: 'over' });
    const before = JSON.stringify(store.state.song);
    expect(App.ui.gridTypeOver(store, where, { note: E4 })).toEqual({ ok: true, column: 1 });
    const typed = spare(store.state.song, 1)[4];
    expect(typed.note).toBe(E4);
    expect(core.cellInstrument(store.state.song, typed)).toBe(store.state.song.ids.HOLD);
    expect(lineOf(store.state.song)[4]).toBe(null);
    ok(store.state.song);
    // typed in the spare column itself (grid column 1): the caller writes it there, as always
    expect(App.ui.gridTypeOver(store, { pattern: 0, channel: 1, row: 6 }, { note: G4 })).toBe(null);
    expect(store.undo()).toBe(true);
    expect(JSON.stringify(store.state.song)).toBe(before);
  });
  it('the store starts on Replace and takes only the two choices', () => {
    const store = App.ui.createStore({ song: song(LONG) });
    expect(store.state.typedNote).toBe('replace');
    store.set({ typedNote: 'over' });
    expect(store.state.typedNote).toBe('over');
    expect(() => store.set({ typedNote: 'mix' })).toThrow();
  });
});

describe('each edit is one undo step', () => {
  it('drop, Play over, Replace, length, a typed over note: Undo puts the song back', () => {
    const base = song(Object.assign({ cols: [{ 20: { note: E4, sample: 'LEAD' }, 24: { note: 'off' } }] }, { line: { 0: { note: C4, sample: 'HOLD' }, 4: { note: E4 }, 8: { note: 'off' }, 16: { note: G4 } } }));
    [
      (x) => O.drop(x, 0, 0, dropped(x, 1, 2)).ok,
      (x) => O.playOver(x, 0, 0, 4).ok,
      (x) => O.replace(x, 0, 0, 1, 20).ok,
      (x) => O.setLength(x, 0, 0, 1, 20, 2, 1).ok,
      (x) => O.typedColumn(x, 0, 0, 21, 'over').ok
    ].forEach((f) => {
      const store = App.ui.createStore({ song: clone(base) });
      const before = JSON.stringify(store.state.song);
      expect(store.edit((x) => f(x), null)).toBe(true);
      expect(JSON.stringify(store.state.song)).not.toBe(before);
      ok(store.state.song);
      expect(store.undo()).toBe(true);
      expect(JSON.stringify(store.state.song)).toBe(before);
      expect(store.canUndo()).toBe(false);
    });
  });
});

describe('Auto never moves an over note and writes none', () => {
  for (const m of C.MACHINES) {
    const on = ' (' + C.NAME[m] + ')';
    it('a block of parts with an over note in A2: the plan writes the hand-worked cells and leaves the spare column as it was' + on, () => {
      const s = C.blank(m, 8, 4, 1, [0]);
      s.patterns[0].parts = { tune: [{ row: 0, length: 8, note: 60, sound: 'plain' }] };
      core.addColumn(s, 0);
      const list = core.ensureColumnList(s, s.patterns[0], 0, 1);
      list[2] = { note: 64, sound: { id: 'plain' } };
      list[4] = { note: 'off' };
      const own = clone(s.patterns[0].extra);
      C.held(s);
      // the same block with no over note, planned: the cells the planner writes for the tune
      const bare = clone(s);
      delete bare.patterns[0].extra;
      delete bare.extraColumns;
      core.planCells.place(bare, 0);
      core.planCells.place(s, 0);
      expect(s.patterns[0].extra).toEqual(own);
      expect(s.extraColumns).toEqual({ '1A': 1, '1B': 0, '1C': 0 });
      expect(s.patterns[0].channels).toEqual(bare.patterns[0].channels);
      // hand-worked: the tune's one note on the first free channel, at row 0, naming its sound by id, and nothing else
      const notes = [];
      Object.keys(s.patterns[0].channels).forEach((a) => s.patterns[0].channels[a].forEach((c, r) => { if (c && c.note !== undefined) notes.push([a, r, c.note]); }));
      expect(notes).toEqual([['1A', 0, 60]]);
      expect(core.validateSong(C.held(clone(s))).errors).toEqual([]);
    });
  }
});

describe('imported songs carry no spare columns', () => {
  it('a hand-built song saved as PT3 and read back has no spare columns', () => {
    const s = song({ line: { 0: { note: C4, sample: 'HOLD' }, 4: { note: E4 }, 8: { note: 'off' } } });
    const made = App.formats.exportPT3(C.held(clone(s)));
    expect(made.ok).toBe(true);
    const read = App.formats.importPT3(made.bytes);
    expect(read.ok).toBe(true);
    const back = read.song;
    expect(core.hasExtraColumns(back)).toBe(false);
    expect(back.patterns.every((p) => p.extra === undefined)).toBe(true);
  });
});
