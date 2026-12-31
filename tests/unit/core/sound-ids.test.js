// SPDX-License-Identifier: GPL-3.0-or-later
// One sounds list with permanent ids (FMT-033), first piece: an instrument
// may carry its `id`, and everything that names an instrument (a cell's
// `sample`, a palette instrument, a part note's own cells, a kit drum) names
// it by that id, never by its place in the list. Moving instruments in the
// list then changes no cell: a song whose list is put in another order with
// every id kept plays every frame as before, on the 128K and the Pentagon,
// and its PT3 and .xay are byte for byte those of the same move made today
// by renumbering every cell (the exports number the instruments in the
// list's order). A defect found in review: today's renumbering misses a palette
// instrument and a part note's own cells; by id there is nothing to miss.
// REQ: FMT-033, ENG-010, ENG-011.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const G = require('../../helpers/plan-guard.js');

const App = G.app();
require('../../helpers/harness.js').load('src/core/list-items.js');
const core = App.core;
const MACHINES = ['ZX128', 'PENTAGON'];
const copy = (v) => JSON.parse(JSON.stringify(v));
const errorsOf = (s) => core.validateSong(s).errors;
const line = (volume, o) => Object.assign({ tone: true, noise: false, env: false, volume, pitch: 0, noiseOffset: 0, volumeSlide: 0 }, o || {});
const inst = (name, volume, o) => ({ name, loop: 0, frames: [line(volume, o)] });

function frames(song, machine) {
  const s = copy(song);
  s.target.machine = machine;
  if (core.onMachine) core.onMachine(s, machine);
  return core.sequenceSong(s).frames;
}
function sameFrames(a, b, what) {
  if (a.length !== b.length) throw new Error(what + ': ' + a.length + ' frames, wanted ' + b.length);
  for (let i = 0; i < b.length; i++) for (let r = 0; r < 14; r++) if (a[i][r] !== b[i][r]) throw new Error(what + ': frame ' + i + ' register ' + r);
}
function files(song, machine) {
  const model = App.ui.exportModel;
  const made = model.makeFiles(song, model.cleanChoice({ target: machine, files: ['pt3', 'xay'], own: true }), { untitled: 'Song' });
  const out = {};
  // The .xay 2.0 also holds the whole song as set, the ids included
  // (FMT-042): what plays is its song data, compared byte for byte.
  const played = (f) => (f.id === 'xay' ? App.formats.readXayFile(f.bytes).data : f.bytes);
  made.files.forEach((f) => { out[f.id] = Buffer.from(played(f)).toString('hex'); });
  made.errors.forEach((e) => { out[e.id] = 'refused: ' + e.error; });
  return out;
}

// The song with its instruments in `order` (old places), each keeping its
// place as its id; no cell, palette entry, part note or kit changes.
function byId(song, order) {
  const s = copy(song);
  s.samples = order.map((i) => Object.assign({ id: i }, song.samples[i]));
  return s;
}

// Four instruments in cells: two channels, an extra column, the virtual
// channel; the second note of A names no instrument (it plays A's).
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
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}

// A song in parts: a palette instrument on a Tune note, and a Bass note
// whose own cells name an instrument (the renumbering defect).
function partsSong() {
  const s = core.createSong({ rows: 16 });
  s.speed = 3;
  s.samples = [inst('a', 15), inst('hiss', 13, { noise: true, noiseOffset: 2 }), inst('soft', 8, { pitch: 1 })];
  s.palette = { name: '', sounds: [{ id: 'p', name: 'hiss', kind: 'instrument', sample: 1 }] };
  s.patterns[0].parts = {
    tune: [{ row: 0, length: 8, note: 60, sound: 'p' }],
    bass: [{ row: 2, length: 8, note: 36, cells: [{ at: 0, sample: 2 }, { at: 4, volume: 10 }] }],
  };
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}

describe('an instrument names its id; a list in another order plays every frame as before', () => {
  const cases = [
    ['cells, the last instrument moved to the top', cellsSong, [3, 0, 1, 2]],
    ['cells, the first moved to the end', cellsSong, [1, 2, 3, 0]],
    ['cells, reversed', cellsSong, [3, 2, 1, 0]],
    ['parts (palette instrument, a part note\'s own cells), reversed', partsSong, [2, 1, 0]],
    ['parts, the palette instrument moved to the top', partsSong, [1, 0, 2]],
  ];
  for (const [what, make, order] of cases) {
    it(what + ': the song checks pass and every frame is as before, both machines', () => {
      const s = make();
      expect(errorsOf(s)).toEqual([]);
      const b = byId(s, order);
      expect(errorsOf(b)).toEqual([]);
      for (const m of MACHINES) sameFrames(frames(b, m), frames(s, m), what + ', ' + m);
    });
  }

  it('the renumbering defect: a palette instrument and a part note\'s own cells keep their instrument when the list moves', () => {
    const s = partsSong();
    const want = frames(s, 'ZX128');
    // Today's renumbering (a move made by renumbering every reference) and the id form, side by side.
    const b = byId(s, [2, 1, 0]);
    expect(b.palette.sounds[0].sample).toBe(1);
    expect(b.patterns[0].parts.bass[0].cells[0].sample).toBe(2);
    sameFrames(frames(b, 'ZX128'), want, 'by id');
  });
});

// The same move made the way the list edits made it before ids: the list in
// `order` (old places), with no ids, and every cell (channels, extra
// columns, the virtual channel) and kit drum renumbered to the new places.
// cellsSong has no column that plays the first instrument without naming it.
function renumbered(song, order) {
  const s = copy(song);
  const to = {};
  order.forEach((from, at) => { to[from] = at; });
  s.samples = order.map((i) => copy(song.samples[i]));
  const cell = (c) => { if (c && typeof c.sample === 'number') c.sample = to[c.sample]; };
  s.patterns.forEach((p) => {
    Object.values(p.channels).forEach((l) => l.forEach(cell));
    Object.values(p.extra || {}).forEach((ls) => ls.forEach((l) => l.forEach(cell)));
  });
  // A Pro kit's drums are instruments of the sounds list (FMT-033).
  ((s.palette && s.palette.sounds) || []).forEach((e) => { if (e.kind === 'instrument') cell(e); });
  return s;
}

describe('the exports number the instruments in the list\'s order (byte for byte with today)', () => {
  const cases = [[cellsSong, [3, 0, 1, 2], [3], 0], [cellsSong, [1, 2, 3, 0], [0], 3], [cellsSong, [0, 2, 1, 3], [2], 1]];
  for (const [make, order, moving, to] of cases) {
    it('order ' + order.join(',') + ': PT3 and .xay as the same move renumbered as before ids, both machines; the live move the same', () => {
      const s = make();
      const today = renumbered(s, order);
      const live = copy(s);
      core.moveItems(live, 'instruments', moving, to);
      expect(live.samples.map((x) => x.name)).toEqual(order.map((i) => s.samples[i].name));
      expect(live.samples.map((x) => x.id)).toEqual(order);
      const b = byId(s, order);
      for (const m of MACHINES) {
        const want = files(today, m);
        expect(Object.keys(want).sort()).toEqual(['pt3', 'xay']);
        expect(files(b, m)).toEqual(want);
        expect(files(live, m)).toEqual(want);
      }
    });
  }
  it('a song whose ids are its places exports as it did with no ids', () => {
    const s = cellsSong();
    const b = byId(s, [0, 1, 2, 3]);
    for (const m of MACHINES) expect(files(b, m)).toEqual(files(s, m));
  });
});

describe('the song check: ids all or none, each once, and every reference names one the list has', () => {
  it('ids are whole numbers 0 to 254, each once, on every instrument or on none', () => {
    const s = byId(cellsSong(), [3, 0, 1, 2]);
    expect(errorsOf(s)).toEqual([]);
    const twice = copy(s); twice.samples[1].id = 3;
    expect(errorsOf(twice).join(' ')).toContain('samples[1].id');
    const some = copy(s); delete some.samples[2].id;
    expect(errorsOf(some).join(' ')).toContain('samples[2].id');
    const big = copy(s); big.samples[0].id = 255;
    expect(errorsOf(big).join(' ')).toContain('samples[0].id');
    const half = copy(s); half.samples[0].id = 1.5;
    expect(errorsOf(half).join(' ')).toContain('samples[0].id');
  });
  it('a cell, a kit drum and a palette instrument naming an id the list lacks are refused', () => {
    const s = cellsSong();
    s.samples = [Object.assign({ id: 7 }, s.samples[3]), Object.assign({ id: 1 }, s.samples[1]), Object.assign({ id: 2 }, s.samples[2]), Object.assign({ id: 0 }, s.samples[0])];
    // Cell A[8] and the extra column name 3, which is gone: 7 is now the fourth.
    const e = errorsOf(s).join(' | ');
    expect(e).toContain("channels.1A[8].sample: there is no sample 3");
    expect(e).toContain('extra.1A[0][2].sample');
    // The kit's drum stands after the instrument's own sound in the list.
    const k = s.palette.sounds.findIndex((x) => x.kit !== undefined);
    expect(e).toContain('palette.sounds[' + k + '].sample');
    s.patterns[0].channels['1A'][8].sample = 7;
    s.patterns[0].extra['1A'][0][2].sample = 7;
    s.palette.sounds[k].sample = 7;
    expect(errorsOf(s)).toEqual([]);
    const p = byId(partsSong(), [0, 2]);
    expect(errorsOf(p).join(' ')).toContain('there is no instrument 1');
  });
  it('the accessors: by id, place of an id, id at a place', () => {
    const s = byId(cellsSong(), [3, 0, 1, 2]);
    expect(core.instrumentOf(s, 3).name).toBe('d');
    expect(core.instrumentOf(s, 0).name).toBe('a');
    expect(core.instrumentPlace(s, 3)).toBe(0);
    expect(core.instrumentPlace(s, 2)).toBe(3);
    expect(core.instrumentPlace(s, 9)).toBe(-1);
    expect(core.instrumentIdAt(s, 0)).toBe(3);
    expect(core.instrumentOf(s, 9)).toBe(undefined);
    const plain = cellsSong();
    expect(core.instrumentOf(plain, 2).name).toBe('c');
    expect(core.instrumentPlace(plain, 2)).toBe(2);
    expect(core.instrumentIdAt(plain, 1)).toBe(1);
  });
});

describe('the project file keeps the ids', () => {
  it('a song with ids reads back with them, plays the same; a song without writes none', () => {
    const s = byId(cellsSong(), [3, 0, 1, 2]);
    const text = core.writeProject(s).text;
    const back = core.readProject(text);
    expect(back.ok).toBe(true);
    expect(back.song.samples.map((x) => x.id)).toEqual([3, 0, 1, 2]);
    sameFrames(frames(back.song, 'ZX128'), frames(cellsSong(), 'ZX128'), 'read back');
    const plain = core.readProject(core.writeProject(cellsSong()).text);
    expect(plain.song.samples.some((x) => x.id !== undefined)).toBe(false);
  });
});
