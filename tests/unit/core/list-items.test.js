// SPDX-License-Identifier: GPL-3.0-or-later
// Moving, deleting and nudging items in the instruments, arpeggios and
// moves lists (src/core/list-items.js): every cell that uses a moved or
// deleted arpeggio or move is renumbered everywhere in the song (channels,
// extra columns, the virtual channel, every song of the project); an
// instrument keeps its permanent id, so its cells and kit drums do not
// change (FMT-033); the count of notes that use an item for the delete
// question, one undo step, and a moved song that plays, saves and exports
// exactly as before.
// REQ: EDT-021, EDT-022, EDT-013, EXP-012, UIX-023, FMT-033 (docs/design/interaction.md
// 1.2 and 1.4, Delete and Cut).
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { songWith } = require('../../helpers/compact-songs.js');
const { pt3, appFrames, same } = require('../../helpers/golden-songs.js');
const { named } = require('../../helpers/instrument-ids.js');

const App = load('src/ui/export-model.js');
load('src/ui/frame.js');
load('src/core/list-items.js');
const core = App.core;
const F = App.formats;

const copy = (v) => JSON.parse(JSON.stringify(v));
const line = (volume) => ({ tone: true, noise: false, env: false, volume, pitch: 0, noiseOffset: 0, volumeSlide: 0 });
// Instruments told apart by their loudness, so a wrong number is heard.
const inst = (name, volume) => ({ name, loop: 0, frames: [line(volume)] });
const arp = (name, steps) => ({ name, loop: 0, steps });
const mv = (name, steps) => ({ name, steps, loop: 0 });
const fx = (type, n) => ({ type, frames: 1, move: n });
const valid = (song) => { const c = core.validateSong(heldSong(song), { firstNotes: false }); if (!c.ok) throw new Error(c.errors[0]); return true; };
const frames = (song) => core.sequenceSong(heldSong(song)).frames;
function sameFrames(a, b, what) {
  if (a.length !== b.length) throw new Error(what + ': ' + a.length + ' frames, before ' + b.length);
  for (let i = 0; i < b.length; i++) for (let r = 0; r < 14; r++) if (a[i][r] !== b[i][r]) throw new Error(`${what}: frame ${i} reg ${r}`);
}

// Four instruments (loudness 15, 12, 9, 6), three arpeggios besides the
// empty one, two moves; notes on A and B, the second note of A naming no
// instrument (it plays the one before).
function song4(o) {
  const s = songWith(core, {}, {
    rows: 16, speed: 2,
    samples: [inst('b', 12), inst('c', 9), inst('d', 6)],
    ornaments: [arp('x', [0, 4, 7]), arp('y', [0, 3, 7]), arp('z', [0, 12])],
  });
  s.moves = [mv('m1', [0, 5, -5]), mv('m2', [0, 30])];
  const put = { A: { 0: { note: 60, sample: 1, ornament: 2 }, 4: { note: 62 }, 8: { note: 64, sample: 3, ornament: 1, effects: [fx('move', 2)] }, 12: { note: 'off' } },
    B: { 0: { note: 48, sample: 2, effects: [fx('buzzMove', 1)] }, 6: { volume: 10 }, 8: { note: 50, sample: 0, ornament: 3 } } };
  for (const [ch, rows] of Object.entries(put)) for (const [r, cell] of Object.entries(rows)) s.patterns[0].channels['1' + ch][Number(r)] = cell;
  s.samples[0].name = 'a';
  if (o && o.extra) {
    s.extraColumns = { '1A': 1, '1B': 0, '1C': 0 };
    s.patterns[0].extra = { '1A': [new Array(16).fill(null)], '1B': [], '1C': [] };
    s.patterns[0].extra['1A'][0][2] = { note: 72, sample: 3, ornament: 3, effects: [fx('move', 1)] };
  }
  if (o && o.virtual) {
    s.patterns[0].channels.v1 = new Array(16).fill(null);
    s.patterns[0].channels.v1[3] = { note: 67, sample: 2, ornament: 1 };
  }
  valid(s);
  return s;
}
const cellsOf = (song, ch) => song.patterns[0].channels['1' + ch];

describe('moving items renumbers every cell that uses them (rule 1.2)', () => {
  it('instruments: the list takes its new order, each keeping its id, so no cell changes; the map says where each went', () => {
    const s = song4();
    const before = frames(s);
    const r = core.moveItems(s, 'instruments', [3], 0);
    expect(r.changed).toBe(true);
    expect(r.map).toEqual([1, 2, 3, 0]);
    expect(s.samples.map((x) => x.name)).toEqual(['d', 'a', 'b', 'c']);
    expect(s.samples.map((x) => x.id)).toEqual([3, 0, 1, 2]);
    expect(cellsOf(s, 'A')[0].sample).toBe(1);
    expect(cellsOf(s, 'A')[8].sample).toBe(3);
    expect(cellsOf(s, 'B')[0].sample).toBe(2);
    expect(cellsOf(s, 'B')[8].sample).toBe(0);
    expect(cellsOf(s, 'A')[4]).toEqual({ note: 62 });
    expect(valid(s)).toBe(true);
    sameFrames(frames(s), before, 'moved instruments');
  });

  it('several chosen items, with gaps, move together in list order; the place is kept inside the list', () => {
    const s = song4();
    const r = core.moveItems(s, 'instruments', [3, 0], 1);
    expect(s.samples.map((x) => x.name)).toEqual(['b', 'a', 'd', 'c']);
    expect(r.map).toEqual([1, 0, 3, 2]);
    const t = song4();
    core.moveItems(t, 'instruments', [0], 99);
    expect(t.samples.map((x) => x.name)).toEqual(['b', 'c', 'd', 'a']);
    const u = song4();
    expect(core.moveItems(u, 'instruments', [1], 1).changed).toBe(false);
    expect(core.moveItems(u, 'instruments', [], 0).changed).toBe(false);
    expect(() => core.moveItems(u, 'instruments', [4], 0)).toThrow();
  });

  it('extra columns, the virtual channel and every song of the project are renumbered too; their instruments and the kits keep their ids', () => {
    const s = song4({ extra: true, virtual: true });
    core.setKit(s, { id: 'k', name: 'Kit', drums: [{ name: 'kick', sample: 3 }, { name: 'snare', sample: 1 }] });
    core.addSubsong(s, { title: 'Two', rows: 8 });
    s.subsongs[0].patterns[0].channels['1C'][0] = { note: 55, sample: 3, ornament: 2, effects: [fx('move', 2)] };
    valid(s);
    const before = frames(s);
    core.moveItems(s, 'instruments', [3], 1);
    core.moveItems(s, 'arpeggios', [3], 1);
    core.moveItems(s, 'moves', [1], 0);
    expect(s.samples.map((x) => x.id)).toEqual([0, 3, 1, 2]);
    expect(s.patterns[0].extra['1A'][0][2]).toEqual({ note: 72, sample: 3, ornament: 1, effects: [fx('move', 2)] });
    expect(s.patterns[0].channels.v1[3]).toEqual({ note: 67, sample: 2, ornament: 2 });
    expect(core.kitsOf(s)[0].drums.map((d) => d.sample)).toEqual([3, 1]);
    expect(s.subsongs[0].patterns[0].channels['1C'][0]).toEqual({ note: 55, sample: 3, ornament: 3, effects: [fx('move', 1)] });
    expect(valid(s)).toBe(true);
    sameFrames(frames(s), before, 'extra columns and virtual channel');
    const two = core.subsongOf(s, 1);
    expect(two.samples[1].name).toBe('d');
  });

  it('arpeggios: the empty arpeggio 0 never moves; cells follow the moved ones', () => {
    const s = song4();
    const before = frames(s);
    const r = core.moveItems(s, 'arpeggios', [3], 1);
    expect(r.map).toEqual([0, 2, 3, 1]);
    expect(s.ornaments.map((x) => x.name)).toEqual(['', 'z', 'x', 'y']);
    expect(cellsOf(s, 'A')[0].ornament).toBe(3);
    expect(cellsOf(s, 'A')[8].ornament).toBe(2);
    expect(cellsOf(s, 'B')[8].ornament).toBe(1);
    sameFrames(frames(s), before, 'moved arpeggios');
    expect(() => core.moveItems(song4(), 'arpeggios', [0], 2)).toThrow();
    const t = song4();
    core.moveItems(t, 'arpeggios', [2], 0);
    expect(t.ornaments.map((x) => x.name)).toEqual(['', 'y', 'x', 'z']);
  });

  it('moves: the move effects (numbered from 1) follow; .00 stays a stop', () => {
    const s = song4();
    cellsOf(s, 'C')[4] = { note: 40, sample: 0, effects: [fx('move', 0)] };
    const before = frames(s);
    const r = core.moveItems(s, 'moves', [1], 0);
    expect(r.map).toEqual([1, 0]);
    expect(s.moves.map((m) => m.name)).toEqual(['m2', 'm1']);
    expect(cellsOf(s, 'A')[8].effects).toEqual([fx('move', 1)]);
    expect(cellsOf(s, 'B')[0].effects).toEqual([fx('buzzMove', 2)]);
    expect(cellsOf(s, 'C')[4].effects).toEqual([fx('move', 0)]);
    sameFrames(frames(s), before, 'moved moves');
  });
});

describe('nudging (rule 1.4): one place up or down, items side by side together', () => {
  it('up and down; nothing moves when one of them is at the end it would leave', () => {
    const s = song4();
    expect(core.nudgeItems(s, 'instruments', [1, 2], -1).map).toEqual([2, 0, 1, 3]);
    expect(s.samples.map((x) => x.name)).toEqual(['b', 'c', 'a', 'd']);
    expect(core.nudgeItems(s, 'instruments', [0, 1], -1).changed).toBe(false);
    expect(core.nudgeItems(s, 'instruments', [0, 2], 1).map).toEqual([1, 0, 3, 2]);
    expect(s.samples.map((x) => x.name)).toEqual(['c', 'b', 'd', 'a']);
    expect(core.nudgeItems(s, 'instruments', [3], 1).changed).toBe(false);
    expect(valid(s)).toBe(true);
    const a = song4();
    expect(core.nudgeItems(a, 'arpeggios', [1], -1).changed).toBe(false);
    expect(core.nudgeItems(a, 'arpeggios', [2], -1).map).toEqual([0, 2, 1, 3]);
    expect(() => core.nudgeItems(a, 'arpeggios', [2], 2)).toThrow();
  });
});

describe('the first instrument: notes that name no instrument play it', () => {
  it('moving it away gives the first such note of each column its id, so nothing changes', () => {
    // The loop goes to an empty second block, so the first is played once.
    const s = songWith(core, [{
      A: { 0: { note: 60 }, 4: { note: 62 }, 8: { note: 64, sample: 1 }, 12: { note: 65 } },
      B: { 2: { volume: 9 }, 3: { note: 50 } },
    }, {}], { rows: 16, speed: 2, samples: [inst('b', 9)], patterns: 2, positions: [0, 1], loop: 1 });
    s.samples[0] = inst('a', 14);
    valid(s);
    const before = frames(s);
    const r = core.moveItems(s, 'instruments', [0], 1);
    expect(r.unsure).toBe(0);
    expect(s.samples.map((x) => x.id)).toEqual([1, 0]);
    expect(cellsOf(s, 'A')[0]).toEqual(Object.assign({ note: 60 }, named(App, s, 0)));
    expect(cellsOf(s, 'A')[4]).toEqual({ note: 62 });
    expect(cellsOf(s, 'A')[8].sample).toBe(1);
    expect(cellsOf(s, 'B')[3]).toEqual(Object.assign({ note: 50 }, named(App, s, 0)));
    sameFrames(frames(s), before, 'first instrument moved');
  });

  it('counts no cell as unsure when the first note of the column already names its sound (the loop comes back to it)', () => {
    // A: the note at row 0 is named by the song's holding; the loop comes back to it with b in force.
    const s = songWith(core, { A: { 0: { note: 60 }, 8: { note: 64, sample: 1 } } }, { rows: 16, speed: 2, samples: [inst('b', 9)], loop: 0 });
    const r = core.moveItems(s, 'instruments', [1], 0);
    expect(r.unsure).toBe(0);
    expect(cellsOf(s, 'A')[0]).toEqual(Object.assign({ note: 60 }, named(App, s, 0)));
  });
});

describe('how many notes use an item (the delete question)', () => {
  it('counts each note that sounds with the item in force, the notes that carry it included', () => {
    const s = song4();
    // A0 (b, arpeggio 2), A4 carries both, A8 (d, arpeggio 1, move 2), B0 (c, the buzz's move 1,
    // carried to B8), B8 (a, arpeggio 3, which the loop's second time carries to B0).
    expect(core.itemUses(s, 'instruments')).toEqual([1, 2, 1, 1]);
    expect(core.itemUses(s, 'arpeggios')).toEqual([1, 1, 2, 2]);
    expect(core.itemUses(s, 'moves')).toEqual([2, 1]);
    expect(core.itemUseCount(s, 'instruments', [1, 3])).toBe(3);
    expect(core.itemUseCount(s, 'arpeggios', [2])).toBe(2);
  });

  it('a block the order list never plays counts only what its cells name', () => {
    const s = song4();
    s.patterns.push(copy(s.patterns[0]));
    s.patterns[1].channels['1A'][0] = { note: 70 };
    valid(s);
    // Its row-0 note names no instrument: not counted. Its others are.
    expect(core.itemUses(s, 'instruments')).toEqual([2, 2, 2, 2]);
  });
});

describe('deleting items', () => {
  it('an instrument: the notes that would play it stop there; the rest keep theirs, each by its id', () => {
    const s = song4();
    const r = core.deleteItems(s, 'instruments', [1]);
    expect(r.notes).toBe(2);
    expect(r.map).toEqual([0, -1, 1, 2]);
    expect(s.samples.map((x) => x.name)).toEqual(['a', 'c', 'd']);
    expect(s.samples.map((x) => x.id)).toEqual([0, 2, 3]);
    expect(cellsOf(s, 'A')[0]).toEqual({ note: 'off', ornament: 2 });
    expect(cellsOf(s, 'A')[4]).toEqual({ note: 'off' });
    expect(cellsOf(s, 'A')[8].sample).toBe(3);
    expect(cellsOf(s, 'B')[0].sample).toBe(2);
    expect(valid(s)).toBe(true);
    // Channel A is silent until its row-8 note.
    const f = frames(s);
    for (let i = 0; i < 16; i++) expect(f[i][8] & 15).toBe(0);
  });

  it('an instrument changed to in the middle of a note stops that note there; an empty cell becomes empty', () => {
    const s = song4();
    cellsOf(s, 'B')[4] = { sample: 3 };
    valid(s);
    core.deleteItems(s, 'instruments', [3]);
    expect(cellsOf(s, 'B')[4]).toEqual({ note: 'off' });
    expect(cellsOf(s, 'A')[8].note).toBe('off');
    const t = song4();
    cellsOf(t, 'C')[2] = { sample: 3 };
    valid(t);
    core.deleteItems(t, 'instruments', [3]);
    expect(cellsOf(t, 'C')[2]).toBe(null);
  });

  it('a kit drum that plays a deleted instrument leaves its kit; a song keeps at least one instrument', () => {
    const s = song4();
    core.setKit(s, { id: 'k', name: 'Kit', drums: [{ name: 'kick', sample: 3 }, { name: 'snare', sample: 2 }] });
    core.deleteItems(s, 'instruments', [2]);
    expect(core.kitsOf(s)[0].drums).toEqual([{ name: 'kick', sample: 3 }]);
    expect(valid(s)).toBe(true);
    expect(() => core.deleteItems(song4(), 'instruments', [0, 1, 2, 3])).toThrow();
  });

  it('an arpeggio: cells that start it start no arpeggio; later ones move down', () => {
    const s = song4();
    const r = core.deleteItems(s, 'arpeggios', [2]);
    expect(r.notes).toBe(2);
    expect(s.ornaments.map((x) => x.name)).toEqual(['', 'x', 'z']);
    expect(cellsOf(s, 'A')[0].ornament).toBe(0);
    expect(cellsOf(s, 'A')[8].ornament).toBe(1);
    expect(cellsOf(s, 'B')[8].ornament).toBe(2);
    expect(valid(s)).toBe(true);
    expect(() => core.deleteItems(song4(), 'arpeggios', [0])).toThrow();
  });

  it('a move: effects that start it stop the move instead; the last one gone leaves no Moves list', () => {
    const s = song4();
    const r = core.deleteItems(s, 'moves', [0]);
    expect(r.notes).toBe(2);
    expect(cellsOf(s, 'B')[0].effects).toEqual([fx('buzzMove', 0)]);
    expect(cellsOf(s, 'A')[8].effects).toEqual([fx('move', 1)]);
    core.deleteItems(s, 'moves', [0]);
    expect(s.moves).toBe(undefined);
    expect(valid(s)).toBe(true);
  });

  it('an item no note uses goes without changing a frame', () => {
    const s = song4();
    s.samples.push(inst('spare', 3));
    s.ornaments.push(arp('spare', [0, 1]));
    s.moves.push(mv('spare', [1]));
    const before = frames(s);
    expect(core.deleteItems(s, 'instruments', [4]).notes).toBe(0);
    expect(core.deleteItems(s, 'arpeggios', [4]).notes).toBe(0);
    expect(core.deleteItems(s, 'moves', [2]).notes).toBe(0);
    sameFrames(frames(s), before, 'unused items deleted');
  });
});

describe('one undo step', () => {
  it('a move or delete made in one edit is taken back by one undo', () => {
    const s = song4({ extra: true });
    const store = App.ui.createStore({ song: copy(s) });
    expect(store.edit((sg) => core.moveItems(sg, 'instruments', [3, 1], 0).changed)).toBe(true);
    expect(store.edit((sg) => core.deleteItems(sg, 'moves', [1]).changed)).toBe(true);
    store.undo();
    expect(store.state.song.moves.length).toBe(2);
    store.undo();
    expect(store.state.song).toEqual(s);
  });
});

describe('a moved or deleted song saves and exports exactly', () => {
  it('the project file reads back to the same song, and writes the same text again', () => {
    const s = song4({ extra: true, virtual: true });
    core.moveItems(s, 'instruments', [0, 3], 1);
    core.nudgeItems(s, 'arpeggios', [3], -1);
    core.deleteItems(s, 'moves', [0]);
    core.deleteItems(s, 'instruments', [2]);
    const saved = core.writeProject(s);
    expect(saved.ok).toBe(true);
    const back = core.readProject(saved.text);
    expect(back.ok).toBe(true);
    expect(back.song).toEqual(s);
    expect(core.writeProject(back.song).text).toBe(saved.text);
  });

  for (const file of ['moonlight.pt3', 'summer.pt3', 'timeup.pt3', 'under_the_sun.pt3', 'enchanted_woods.pt3', 'proper_summer.pt3']) {
    it(`${file}: instruments and arpeggios reversed play, export to PT3 and .xay, and read back exactly as before`, () => {
      const song = pt3(file);
      const want = appFrames(song);
      const s = copy(song);
      const n = s.samples.length;
      const reversed = [];
      for (let i = n - 1; i >= 0; i--) reversed.push(i);
      const r1 = core.moveItems(s, 'instruments', reversed.slice(0, n - 1), 0);
      const arps = [];
      for (let i = s.ornaments.length - 1; i >= 1; i--) arps.push(i);
      core.moveItems(s, 'arpeggios', arps.slice(0, Math.max(0, arps.length - 1)), 1);
      expect(valid(s)).toBe(true);
      expect(r1.unsure).toBe(0);
      same(appFrames(s), want, file + ' played');
      const out = F.exportPT3(s);
      expect(out.ok).toBe(true);
      const back = F.importPT3(out.bytes);
      expect(back.ok).toBe(true);
      same(appFrames(back.song), want, file + ' PT3 read back');
      const x = F.exportXay(s, { target: s.target.machine });
      expect(x.ok).toBe(true);
      const xb = F.readXay(x.bytes);
      const wantX = appFrames(song, s.target.machine);
      same(F.playCompact(xb.data, wantX.length, null, null, xb.layout), wantX, file + ' .xay');
    });
  }
});
