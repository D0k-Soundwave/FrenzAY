// SPDX-License-Identifier: GPL-3.0-or-later
// The instruments list's own edits on permanent ids (FMT-033; design note
// sound-ids.md section 2): Move, Nudge and Paste change only the list's
// order and change no cell, palette instrument, part note or kit drum; the
// first note of a column that played the first instrument without naming
// it is given that instrument's id when another comes first, as before.
// Delete stops the notes that used the instrument, as before, and keeps
// every other id. A new instrument takes the lowest free id. A list whose
// ids are all its places holds none. The defect found in review (moving or
// deleting an instrument did not renumber a palette instrument or a part
// note's own cells) is gone from the live edits. Every frame checked on the
// 128K and the Pentagon.
// REQ: FMT-033, EDT-021, EDT-022, ENG-010, ENG-011.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const G = require('../../helpers/plan-guard.js');

const App = G.app();
const H = require('../../helpers/harness.js');
H.load('src/core/list-items.js');
H.load('src/ui/store.js');
const core = App.core;
const MACHINES = ['ZX128', 'PENTAGON'];
const copy = (v) => JSON.parse(JSON.stringify(v));
const valid = (s) => { require('../../helpers/song-held.js').held(core, s); const c = core.validateSong(s, { firstNotes: false }); if (!c.ok) throw new Error(c.errors[0]); return true; };
const line = (volume, o) => Object.assign({ tone: true, noise: false, env: false, volume, pitch: 0, noiseOffset: 0, volumeSlide: 0 }, o || {});
const inst = (name, volume, o) => ({ name, loop: 0, frames: [line(volume, o)] });

function frames(song, machine) {
  const s = copy(song);
  s.target.machine = machine;
  if (core.onMachine) core.onMachine(s, machine);
  require('../../helpers/song-held.js').held(core, s);
  return core.sequenceSong(s).frames;
}
function sameFrames(a, b, what) {
  if (a.length !== b.length) throw new Error(what + ': ' + a.length + ' frames, wanted ' + b.length);
  for (let i = 0; i < b.length; i++) for (let r = 0; r < 14; r++) if (a[i][r] !== b[i][r]) throw new Error(what + ': frame ' + i + ' register ' + r);
}
const framesOf = (s) => MACHINES.map((m) => frames(s, m));
const sameAll = (s, want, what) => MACHINES.forEach((m, i) => sameFrames(frames(s, m), want[i], what + ', ' + m));
const names = (s) => s.samples.map((x) => x.name);
const ids = (s) => s.samples.map((x, i) => core.instrumentIdAt(s, i));
// Every cell of every block (channels, extra columns, the virtual channel), the kits, the
// palette and the parts: what an edit that only reorders the list must leave as it was.
// The instruments' own sounds in the list (list: true) are left out: a paste lists the instruments it
// adds, every song made in the app listing its instruments (FMT-033).
const { named, soundsBesideInstruments } = require('../../helpers/instrument-ids.js');
const references = (s) => copy({ patterns: s.patterns, subsongs: s.subsongs || null, kits: s.kits || null, palette: s.palette ? Object.assign({}, s.palette, { sounds: soundsBesideInstruments(s) }) : null });

// Four instruments in cells: two channels, an extra column, the virtual
// channel, a kit, a second song; A's second note names no instrument.
function cellsSong() {
  const s = core.createSong({ rows: 16 });
  s.speed = 2;
  s.samples = [inst('a', 15), inst('b', 12, { noise: true, noiseOffset: 3 }), inst('c', 9, { pitch: 2 }), inst('d', 6)];
  const A = s.patterns[0].channels['1A'];
  const B = s.patterns[0].channels['1B'];
  A[0] = { note: 60, sample: 1 }; A[4] = { note: 62 }; A[8] = { note: 64, sample: 3 }; A[12] = { note: 'off' };
  B[0] = { note: 48, sample: 2 }; B[6] = { volume: 10 }; B[8] = { note: 50, sample: 0 };
  s.extraColumns = { '1A': 1, '1B': 0, '1C': 0 };
  s.patterns[0].extra = { '1A': [new Array(16).fill(null)], '1B': [], '1C': [] };
  s.patterns[0].extra['1A'][0][2] = { note: 72, sample: 3 };
  s.patterns[0].channels.v1 = new Array(16).fill(null);
  s.patterns[0].channels.v1[3] = { note: 67, sample: 2 };
  core.setKit(s, { id: 'k', name: 'kit', drums: [{ name: 'boom', sample: 3 }, { name: 'tss', sample: 1 }] });
  core.addSubsong(s, { title: 'Two', rows: 8 });
  s.subsongs[0].patterns[0].channels['1C'][0] = { note: 55, sample: 3 };
  valid(s);
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}

// A song in parts: a palette instrument on a Tune note, and a Bass note
// whose own cells name an instrument.
function partsSong() {
  const s = core.createSong({ rows: 16 });
  s.speed = 3;
  s.samples = [inst('a', 15), inst('hiss', 13, { noise: true, noiseOffset: 2 }), inst('soft', 8, { pitch: 1 }), inst('spare', 4)];
  s.palette = { name: '', sounds: [{ id: 'p', name: 'hiss', kind: 'instrument', sample: 1 }] };
  s.patterns[0].parts = {
    tune: [{ row: 0, length: 8, note: 60, sound: 'p' }, { row: 8, length: 8, note: 64 }],
    bass: [{ row: 2, length: 8, note: 36, cells: [{ at: 0, sample: 2 }, { at: 4, volume: 10 }] }],
  };
  valid(s);
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}

describe('Move, Nudge and Paste change only the list\'s order: no cell changes', () => {
  const edits = [
    ['move the last to the top', (s) => core.moveItems(s, 'instruments', [3], 0), ['d', 'a', 'b', 'c'], [3, 0, 1, 2]],
    ['move two with a gap', (s) => core.moveItems(s, 'instruments', [1, 3], 0), ['b', 'd', 'a', 'c'], [1, 3, 0, 2]],
    ['nudge the third up', (s) => core.nudgeItems(s, 'instruments', [2], -1), ['a', 'c', 'b', 'd'], [0, 2, 1, 3]],
    ['nudge the second and third down', (s) => core.nudgeItems(s, 'instruments', [1, 2], 1), ['a', 'd', 'b', 'c'], [0, 3, 1, 2]],
  ];
  for (const [what, edit, order, wantIds] of edits) {
    it(what + ': the list in its new order, every id kept, every cell, kit and second song unchanged, every frame as before', () => {
      const s = cellsSong();
      const want = framesOf(s);
      const refs = references(s);
      const r = edit(s);
      expect(r.changed).toBe(true);
      expect(names(s)).toEqual(order);
      expect(ids(s)).toEqual(wantIds);
      expect(references(s)).toEqual(refs);
      expect(valid(s)).toBe(true);
      sameAll(s, want, what);
    });
  }

  it('Paste and Duplicate: the copies go in at their place under the lowest free ids; no cell changes', () => {
    const s = cellsSong();
    const want = framesOf(s);
    const refs = references(s);
    const r = core.insertItems(s, 'instruments', 1, [inst('new', 3), inst('two', 5)]);
    expect(r.changed).toBe(true);
    expect(r.at).toBe(1);
    expect(r.count).toBe(2);
    expect(r.map).toEqual([0, 3, 4, 5]);
    expect(names(s)).toEqual(['a', 'new', 'two', 'b', 'c', 'd']);
    expect(ids(s)).toEqual([0, 4, 5, 1, 2, 3]);
    expect(references(s)).toEqual(refs);
    // Each copy is listed under an id of the song's own; the instruments listed before keep theirs.
    const listedBefore = cellsSong().palette.sounds.filter((e) => e.list === true);
    listedBefore.forEach((e) => expect(core.instrumentEntryOf(s, e.sample)).toEqual(e));
    [4, 5].forEach((id) => expect(core.instrumentEntryOf(s, id)).not.toBe(null));
    sameAll(s, want, 'pasted');
    // After a delete the free id is the one the deleted held.
    const t = cellsSong();
    core.moveItems(t, 'instruments', [3], 0);
    core.deleteItems(t, 'instruments', [2]);
    expect(ids(t)).toEqual([3, 0, 2]);
    core.insertItems(t, 'instruments', 3, [inst('back', 7)]);
    expect(ids(t)).toEqual([3, 0, 2, 1]);
    expect(valid(t)).toBe(true);
  });

  it('a list whose ids are all its places holds none (moved and moved back; pasted at the end)', () => {
    const s = cellsSong();
    const was = copy(s);
    core.moveItems(s, 'instruments', [3], 0);
    expect(s.samples.every((x) => typeof x.id === 'number')).toBe(true);
    core.moveItems(s, 'instruments', [0], 3);
    expect(s).toEqual(was);
    const t = cellsSong();
    core.insertItems(t, 'instruments', 4, [inst('end', 3)]);
    expect(t.samples.some((x) => x.id !== undefined)).toBe(false);
    expect(t.samples[4].name).toBe('end');
  });
});

describe('the first instrument: a column that played it without naming it keeps it', () => {
  it('moved away: the first such note of each column names its id, nothing else changes, every frame as before', () => {
    const s = cellsSong();
    // C plays the first instrument without naming it.
    s.patterns[0].channels['1C'][1] = { note: 40 };
    s.patterns[0].channels['1C'][5] = { note: 43 };
    valid(s);
    const want = framesOf(s);
    const r = core.moveItems(s, 'instruments', [0], 2);
    expect(r.unsure).toBe(0);
    expect(names(s)).toEqual(['b', 'c', 'a', 'd']);
    expect(ids(s)).toEqual([1, 2, 0, 3]);
    expect(s.patterns[0].channels['1C'][1]).toEqual(Object.assign({ note: 40 }, named(App, s, 0)));
    expect(s.patterns[0].channels['1C'][5]).toEqual({ note: 43 });
    // A names b (id 1) on its first note: unchanged; its second note carries b.
    expect(s.patterns[0].channels['1A'][0]).toEqual({ note: 60, sample: 1 });
    expect(s.patterns[0].channels['1A'][4]).toEqual({ note: 62 });
    sameAll(s, want, 'first moved away');
  });

  it('pasted at the top: the copy comes first, the unnamed notes keep the instrument they played', () => {
    const s = cellsSong();
    s.patterns[0].channels['1C'][1] = { note: 40 };
    const want = framesOf(s);
    const r = core.insertItems(s, 'instruments', 0, [inst('top', 2)]);
    expect(r.unsure).toBe(0);
    expect(ids(s)).toEqual([4, 0, 1, 2, 3]);
    expect(s.patterns[0].channels['1C'][1]).toEqual(Object.assign({ note: 40 }, named(App, s, 0)));
    sameAll(s, want, 'pasted at the top');
  });

  it('a cell the loop reaches again with another instrument in force is counted as unsure', () => {
    const s = core.createSong({ rows: 16 });
    s.speed = 2;
    s.samples = [inst('a', 14), inst('b', 9)];
    s.patterns[0].channels['1A'][0] = { note: 60 };
    s.patterns[0].channels['1A'][8] = { note: 64, sample: 1 };
    s.loopPosition = 0;
    const r = core.moveItems(s, 'instruments', [1], 0);
    expect(r.unsure).toBe(1);
    expect(s.patterns[0].channels['1A'][0]).toEqual(Object.assign({ note: 60 }, named(App, s, 0)));
    expect(s.patterns[0].channels['1A'][8]).toEqual({ note: 64, sample: 1 });
  });
});

describe('Delete stops the notes that used the instrument; every other id is kept', () => {
  it('cells: the notes that played it stop, the others keep their ids, a kit drum that played it leaves its kit', () => {
    const s = cellsSong();
    const r = core.deleteItems(s, 'instruments', [1]);
    expect(r.changed).toBe(true);
    expect(r.notes).toBe(2);
    expect(r.map).toEqual([0, -1, 1, 2]);
    expect(names(s)).toEqual(['a', 'c', 'd']);
    expect(ids(s)).toEqual([0, 2, 3]);
    expect(s.patterns[0].channels['1A'][0]).toEqual({ note: 'off' });
    expect(s.patterns[0].channels['1A'][4]).toEqual({ note: 'off' });
    expect(s.patterns[0].channels['1A'][8]).toEqual({ note: 64, sample: 3 });
    expect(s.patterns[0].channels['1B'][0]).toEqual({ note: 48, sample: 2 });
    expect(s.patterns[0].extra['1A'][0][2]).toEqual({ note: 72, sample: 3 });
    expect(s.subsongs[0].patterns[0].channels['1C'][0]).toEqual({ note: 55, sample: 3 });
    expect(core.kitsOf(s)[0].drums).toEqual([{ name: 'boom', sample: 3 }]);
    expect(valid(s)).toBe(true);
    // Every frame of the other notes as before: the same song with those two notes stopped by hand.
    const hand = cellsSong();
    hand.patterns[0].channels['1A'][0] = { note: 'off' };
    hand.patterns[0].channels['1A'][4] = { note: 'off' };
    core.setKit(hand, { id: 'k', name: 'kit', drums: [{ name: 'boom', sample: 3 }] });
    sameAll(s, framesOf(hand), 'deleted');
  });

  it('the first instrument deleted: the notes that played it without naming it stop; the next comes first', () => {
    const s = cellsSong();
    s.patterns[0].channels['1C'][1] = { note: 40 };
    valid(s);
    core.deleteItems(s, 'instruments', [0]);
    expect(ids(s)).toEqual([1, 2, 3]);
    expect(s.patterns[0].channels['1C'][1]).toEqual({ note: 'off' });
    expect(s.patterns[0].channels['1B'][8]).toEqual({ note: 'off' });
    expect(valid(s)).toBe(true);
  });

  it('an unused instrument deleted changes no frame; the song keeps at least one instrument', () => {
    const s = partsSong();
    const want = framesOf(s);
    expect(core.deleteItems(s, 'instruments', [3]).notes).toBe(0);
    expect(names(s)).toEqual(['a', 'hiss', 'soft']);
    sameAll(s, want, 'unused deleted');
    expect(() => core.deleteItems(cellsSong(), 'instruments', [0, 1, 2, 3])).toThrow();
  });
});

describe('the defect found in review, in the live edits: a palette instrument and a part note\'s own cells keep their instrument', () => {
  const edits = [
    ['moved', (s) => core.moveItems(s, 'instruments', [2, 3], 0)],
    ['reversed by moves', (s) => { core.moveItems(s, 'instruments', [3], 0); core.moveItems(s, 'instruments', [3], 1); core.moveItems(s, 'instruments', [3], 2); }],
    ['nudged', (s) => core.nudgeItems(s, 'instruments', [1], -1)],
    ['pasted at the top', (s) => core.insertItems(s, 'instruments', 0, [inst('new', 3)])],
    ['an unused one deleted from before them', (s) => { core.moveItems(s, 'instruments', [3], 0); core.deleteItems(s, 'instruments', [0]); }],
  ];
  for (const [what, edit] of edits) {
    it(what + ': the song checks pass and every frame is as before, both machines', () => {
      const s = partsSong();
      const want = framesOf(s);
      edit(s);
      expect(valid(s)).toBe(true);
      expect(s.palette.sounds[0].sample).toBe(1);
      expect(s.patterns[0].parts.bass[0].cells[0].sample).toBe(2);
      sameAll(s, want, what);
    });
  }

  it('deleted: a palette instrument that played it goes, and the part notes that played it stop; they are counted', () => {
    const s = partsSong();
    expect(core.itemUseCount(s, 'instruments', [1])).toBe(1);
    expect(core.itemUseCount(s, 'instruments', [2])).toBe(1);
    const r = core.deleteItems(s, 'instruments', [1]);
    expect(r.notes).toBe(1);
    expect(s.palette.sounds).toEqual([]);
    expect(s.patterns[0].parts.tune).toEqual([{ row: 8, length: 8, note: 64 }]);
    expect(s.patterns[0].parts.bass[0].cells[0].sample).toBe(2);
    expect(valid(s)).toBe(true);
    const t = partsSong();
    expect(core.deleteItems(t, 'instruments', [2]).notes).toBe(1);
    expect(t.patterns[0].parts.bass).toEqual([]);
    expect(t.palette.sounds[0].sample).toBe(1);
    expect(valid(t)).toBe(true);
  });

  it('a part note that changes to it partway stops there', () => {
    const s = partsSong();
    s.patterns[0].parts.bass[0].cells.push({ at: 6, sample: 3 });
    valid(s);
    expect(core.itemUseCount(s, 'instruments', [3])).toBe(1);
    core.deleteItems(s, 'instruments', [3]);
    expect(s.patterns[0].parts.bass[0]).toEqual({ row: 2, length: 6, note: 36, cells: [{ at: 0, sample: 2 }, { at: 4, volume: 10 }] });
    expect(valid(s)).toBe(true);
  });
});

describe('a new instrument takes the lowest free id', () => {
  it('core.instrumentAdd: at the list\'s end; its place as id in a list without ids, else the lowest free', () => {
    const s = cellsSong();
    expect(core.instrumentAdd(s, inst('e', 5))).toBe(4);
    expect(s.samples[4].id).toBe(undefined);
    expect(s.samples.length).toBe(5);
    core.moveItems(s, 'instruments', [4], 0);
    core.deleteItems(s, 'instruments', [2]);
    expect(ids(s)).toEqual([4, 0, 2, 3]);
    const made = inst('f', 7);
    expect(core.instrumentAdd(s, made)).toBe(1);
    expect(ids(s)).toEqual([4, 0, 2, 3, 1]);
    made.name = 'changed';
    expect(s.samples[4].name).toBe('f');
    expect(valid(s)).toBe(true);
    expect(core.instrumentFreeId(s)).toBe(5);
  });
});

describe('the instrument the screen holds follows it (core.keptInstrument)', () => {
  it('kept while it is in the list; when it goes, the one now at its place (or the last); none in an empty list', () => {
    const before = cellsSong();
    const moved = copy(before);
    core.moveItems(moved, 'instruments', [3], 0);
    expect(core.keptInstrument(before, moved, 1)).toBe(1);
    const gone = copy(moved);
    core.deleteItems(gone, 'instruments', [2]);
    // b (id 1) was at place 2; c (id 2) is there now.
    expect(core.keptInstrument(moved, gone, 1)).toBe(2);
    const last = copy(moved);
    core.deleteItems(last, 'instruments', [3]);
    expect(core.keptInstrument(moved, last, 2)).toBe(1);
    expect(core.keptInstrument(moved, { samples: [] }, 2)).toBe(null);
  });
});

describe('one undo step puts the list and its ids back', () => {
  it('a move, a delete and a paste each undone: the song as it was', () => {
    const s = cellsSong();
    const store = App.ui.createStore({ song: copy(s) });
    expect(store.edit((sg) => core.moveItems(sg, 'instruments', [3], 0).changed)).toBe(true);
    expect(store.edit((sg) => core.deleteItems(sg, 'instruments', [1]).changed)).toBe(true);
    expect(store.edit((sg) => core.insertItems(sg, 'instruments', 1, [inst('x', 3)]).changed)).toBe(true);
    store.undo(); store.undo(); store.undo();
    expect(store.state.song).toEqual(s);
  });
});
