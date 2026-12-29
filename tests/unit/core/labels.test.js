// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-030, UIX-026. Labels on the tracker data (docs/design/foundation.md
// 1.5): what only Simple uses is kept beside the cells as labels keyed
// '<address>.<column>.<row>' (1A.0.12, 2B.1.12, v1.0.12), never a second copy
// of the notes. Labels are saved and loaded in the project file; the song
// check refuses a key whose source, channel, column or row the song does
// not have, a key naming an empty cell, a label naming no record and a
// record no key names, each with a plain reason. Labels never play and
// never reach a machine export. The cell writer (core.labels.writeCell)
// writes a cell and its label in one step.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/core/sequencer.js');
load('src/core/project.js');
load('src/core/columns.js');
load('src/core/virtual.js');
load('src/ui/strings-en.js');
const core = App.core;
const L = core.labels;

const songOf = (chips) => core.createSong({ rows: 16, speed: 6, target: { machine: 'ZX128', chips } });
const roundTrip = (song) => core.readProject(core.writeProject(song).text);
const errorsOf = (song) => core.validateSong(song).errors;

// A song with a note on 1A row 0 and 1B row 4, labelled as one Tune note
// (head and a rest after a drum's turn) and one Bass note.
function labelled(chips) {
  const song = songOf(chips || 1);
  L.writeCell(song, 0, { address: '1A', column: 0, row: 0 }, { note: 60, sample: 0 }, { id: 'n1', role: 'head' }, { part: 'tune', length: 8 });
  L.writeCell(song, 0, { address: '1A', column: 0, row: 4 }, { note: 60, sample: 0 }, { id: 'n1', role: 'rest' });
  L.writeCell(song, 0, { address: '1B', column: 0, row: 4 }, { note: 48, sample: 0 }, { id: 'n2', role: 'head' }, { part: 'bass' });
  return song;
}

describe('the keys', () => {
  it('a key is the address, the column and the row', () => {
    expect(L.keyOf('1A', 0, 12)).toBe('1A.0.12');
    expect(L.keyOf('2B', 1, 12)).toBe('2B.1.12');
    expect(L.keyOf('v1', 0, 12)).toBe('v1.0.12');
    expect(L.parseKey('2B.1.12')).toEqual({ address: '2B', column: 1, row: 12 });
    expect(L.parseKey('v1.0.3')).toEqual({ address: 'v1', column: 0, row: 3 });
  });
  it('anything else is no key', () => {
    ['1A.12', '1A-0-12', 'A1.0.12', '1a.0.12', '1A.00.1', '1A.0.01', '1A.0.-1', '0A.0.1', 'v0.0.1', '', null, 12].forEach((k) => {
      expect([k, L.parseKey(k)]).toEqual([k, null]);
    });
  });
  it('the labels the writer stores have exactly that form', () => {
    const song = labelled(1);
    expect(song.patterns[0].labels).toEqual({
      cells: { '1A.0.0': { id: 'n1', role: 'head' }, '1A.0.4': { id: 'n1', role: 'rest' }, '1B.0.4': { id: 'n2', role: 'head' } },
      notes: { n1: { part: 'tune', length: 8 }, n2: { part: 'bass' } }
    });
    expect(core.validateSong(song)).toEqual({ ok: true, errors: [] });
  });
  it('a song level label names a part\'s home channel by the same address', () => {
    const song = labelled(2);
    song.labels = { parts: { tune: { name: 'Lead', home: '2A' }, bass: { home: 'v1' } } };
    expect(core.validateSong(song).ok).toBe(true);
  });
  it('the size of a labelled 128K song as a project file (reported)', () => {
    const song = labelled(1);
    const plain = songOf(1);
    plain.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
    plain.patterns[0].channels['1A'][4] = { note: 60, sample: 0 };
    plain.patterns[0].channels['1B'][4] = { note: 48, sample: 0 };
    const withLabels = core.writeProject(song).bytes.length;
    const without = core.writeProject(plain).bytes.length;
    console.log('NOTE: a labelled 128K song (16 rows, 3 cells, 3 labels, 2 records): ' + withLabels + ' bytes; the same cells without labels: ' + without + ' bytes');
    expect(withLabels).toBeGreaterThan(without);
  });
});

describe('labels on two and three chips: save, load, check, identical', () => {
  function many(chips) {
    const song = songOf(chips);
    core.addColumn(song, 0);
    L.writeCell(song, 0, { address: '1A', column: 0, row: 0 }, { note: 60, sample: 0 }, { id: 'n1', role: 'head' }, { part: 'tune' });
    L.writeCell(song, 0, { address: '1A', column: 1, row: 2 }, { note: 64, sample: 0 }, { id: 'n2', role: 'head' }, { part: 'counter' });
    L.writeCell(song, 0, { address: '2B', column: 0, row: 3 }, { note: 55, sample: 0 }, { id: 'n3', role: 'head' }, { part: 'chords' });
    L.writeCell(song, 0, { address: 'v1', column: 0, row: 5 }, { note: 67, sample: 0 }, { id: 'n4', role: 'head' }, { part: 'tune' });
    L.writeCell(song, 0, { address: '1C', column: 0, row: 6 }, { note: 36, sample: 0 }, { id: 'n5', role: 'drum' }, { part: 'drums' });
    if (chips === 3) L.writeCell(song, 0, { address: '3C', column: 0, row: 7 }, { note: 40, sample: 0 }, { id: 'n6', role: 'head' }, { part: 'bass' });
    song.labels = { parts: { tune: { name: 'Tune', home: '1A' }, chords: { home: '2B' } } };
    return song;
  }
  [2, 3].forEach((chips) => {
    it(chips + ' chips', () => {
      const song = many(chips);
      expect(errorsOf(song)).toEqual([]);
      const back = roundTrip(song);
      expect(back.ok).toBe(true);
      expect(back.song.patterns[0].labels).toEqual(song.patterns[0].labels);
      expect(back.song.labels).toEqual(song.labels);
      expect(back.song).toEqual(JSON.parse(JSON.stringify(song)));
      expect(core.writeProject(back.song).text).toBe(core.writeProject(song).text);
      expect(Object.keys(back.song.patterns[0].labels.cells)).toEqual(
        ['1A.0.0', '1A.1.2', '2B.0.3', 'v1.0.5', '1C.0.6'].concat(chips === 3 ? ['3C.0.7'] : []));
    });
  });
});

describe('the song check refuses bad labels with a plain reason', () => {
  const cases = [
    ['a key that is no key', (s) => { s.patterns[0].labels.cells['1A-0-2'] = { id: 'n1', role: 'rest' }; },
      'patterns[0].labels.cells.1A-0-2: is no label key: a key is the address, the column and the row, as 1A.0.12'],
    ['a channel the song does not have', (s) => { s.patterns[0].labels.cells['2A.0.0'] = { id: 'n1', role: 'rest' }; },
      'patterns[0].labels.cells.2A.0.0: names 2A, which is no channel of the song'],
    ['a source this version does not have', (s) => { s.patterns[0].labels.cells['b1.0.0'] = { id: 'n1', role: 'rest' }; },
      'patterns[0].labels.cells.b1.0.0: names b1: this version has no the beeper'],
    ['a source that is no source at all', (s) => { s.patterns[0].labels.cells['q1.0.0'] = { id: 'n1', role: 'rest' }; },
      'patterns[0].labels.cells.q1.0.0: names q1, which is no source of the song'],
    ['a column the channel does not have', (s) => { s.patterns[0].labels.cells['1A.1.0'] = { id: 'n1', role: 'rest' }; },
      'patterns[0].labels.cells.1A.1.0: names column 1 of 1A, which has no extra columns'],
    ['a column of the virtual part', (s) => { s.patterns[0].labels.cells['v1.2.0'] = { id: 'n1', role: 'rest' }; },
      'patterns[0].labels.cells.v1.2.0: names column 2 of v1: the virtual part has only its own'],
    ['a row the block does not have', (s) => { s.patterns[0].labels.cells['1A.0.16'] = { id: 'n1', role: 'rest' }; },
      'patterns[0].labels.cells.1A.0.16: names row 16: the block has 16 rows'],
    ['a key naming an empty cell', (s) => { s.patterns[0].labels.cells['1C.0.1'] = { id: 'n1', role: 'rest' }; },
      'patterns[0].labels.cells.1C.0.1: names an empty cell: a label belongs on a cell that holds something'],
    ['an empty virtual part', (s) => { s.patterns[0].labels.cells['v1.0.1'] = { id: 'n1', role: 'rest' }; },
      'patterns[0].labels.cells.v1.0.1: names an empty cell: a label belongs on a cell that holds something'],
    ['a record no key names', (s) => { s.patterns[0].labels.notes.n9 = { part: 'tune' }; },
      'patterns[0].labels.notes.n9: is named by no label: a record belongs to at least one cell'],
    ['a label naming no record', (s) => { s.patterns[0].labels.cells['1A.0.4'] = { id: 'n7', role: 'rest' }; },
      'patterns[0].labels.cells.1A.0.4.id: names n7, which is no record of the block'],
    ['a role there is none of', (s) => { s.patterns[0].labels.cells['1A.0.4'].role = 'tail'; },
      'patterns[0].labels.cells.1A.0.4.role: must be one of head, rest, drum, echo, thicken'],
    ['a part there is none of', (s) => { s.patterns[0].labels.notes.n2.part = 'flute'; },
      'patterns[0].labels.notes.n2.part: must be one of tune, chords, bass, drums, counter'],
    ['a record field there is none of', (s) => { s.patterns[0].labels.notes.n2.pitch = 48; },
      'patterns[0].labels.notes.n2: unknown field pitch'],
    ['a home channel the song does not have', (s) => { s.labels = { parts: { tune: { home: '2C' } } }; },
      'labels.parts.tune.home: names 2C, which is no channel of the song']
  ];
  cases.forEach(([what, spoil, why]) => {
    it(what, () => {
      const song = labelled(1);
      spoil(song);
      const errors = errorsOf(song);
      expect(errors).toContain(why);
      expect(core.writeProject(song).ok).toBe(false);
    });
  });
  it('a damaged file is turned away on load with the reason', () => {
    const song = labelled(1);
    const file = JSON.parse(core.writeProject(song).text);
    file.song.patterns[0].labels.cells['1C.0.1'] = { id: 'n1', role: 'rest' };
    const back = core.readProject(JSON.stringify(file));
    expect(back.ok).toBe(false);
    expect(back.error).toBe('The song in the project is damaged: patterns[0].labels.cells.1C.0.1: names an empty cell: a label belongs on a cell that holds something');
  });
});

describe('the block\'s chord list (FMT-034)', () => {
  const withChords = () => {
    const s = labelled();
    L.writeCell(s, 0, { address: '1C', column: 0, row: 8 }, { note: 64, sample: 0 }, { id: 'n3', role: 'head' }, { part: 'chords' });
    s.patterns[0].labels.chords = [{ row: 0, length: 8, notes: [60, 64, 67] }, { row: 8, length: 8, notes: [64, 67, 71], id: 'n3' }];
    return s;
  };
  it('a chord list with and without a record passes the song check and comes back from a file unchanged', () => {
    const s = withChords();
    expect(errorsOf(s)).toEqual([]);
    expect(roundTrip(s).song.patterns[0].labels).toEqual(s.patterns[0].labels);
  });
  it('is refused when damaged, with a plain reason', () => {
    const bad = (change) => { const s = withChords(); change(s.patterns[0].labels.chords); return errorsOf(s).join('; '); };
    expect(bad((c) => { c[1].row = 0; })).toMatch(/chords\[1\]\.row: has a chord already/);
    expect(bad((c) => { c.reverse(); })).toMatch(/chords\[1\]\.row: must come after the chord before it/);
    expect(bad((c) => { c[0].notes = [64, 60]; })).toMatch(/chords\[0\]\.notes: must be the chord's notes, lowest first/);
    expect(bad((c) => { c[0].id = 'n1'; })).toMatch(/chords\[0\]\.id: names n1, which is no Chords record of the block/);
    expect(bad((c) => { c[0].root = 0; })).toMatch(/chords\[0\]: unknown field root/);
  });
  it('a chord whose record goes keeps its place without it, and the labels stay while the list holds a chord', () => {
    const s = withChords();
    L.writeCell(s, 0, { address: '1C', column: 0, row: 8 }, null, null);
    expect(s.patterns[0].labels.chords[1].id).toBe(undefined);
    ['1A.0.0', '1A.0.4', '1B.0.4'].forEach((k) => { const a = L.parseKey(k); L.writeCell(s, 0, a, null, null); });
    expect(s.patterns[0].labels.chords.length).toBe(2);
    expect(errorsOf(s)).toEqual([]);
  });
});

describe('the cell writer', () => {
  it('writes the cell and its label in one step', () => {
    const song = songOf(1);
    const key = L.writeCell(song, 0, { address: '1B', column: 0, row: 3 }, { note: 62, sample: 0 }, { id: 'n1', role: 'head' }, { part: 'tune' });
    expect(key).toBe('1B.0.3');
    expect(song.patterns[0].channels['1B'][3]).toEqual({ note: 62, sample: 0 });
    expect(L.labelAt(song.patterns[0], { address: '1B', column: 0, row: 3 })).toEqual({ id: 'n1', role: 'head' });
  });
  it('an empty cell takes its label away, and the record when it was the last', () => {
    const song = labelled(1);
    L.writeCell(song, 0, { address: '1B', column: 0, row: 4 }, null);
    expect(song.patterns[0].channels['1B'][4]).toBe(null);
    expect(song.patterns[0].labels.notes.n2).toBe(undefined);
    expect(core.validateSong(song).ok).toBe(true);
  });
  it('a plain cell written over a labelled one takes the label away', () => {
    const song = labelled(1);
    L.writeCell(song, 0, { address: '1A', column: 0, row: 4 }, { note: 61, sample: 0 }, null);
    expect(Object.keys(song.patterns[0].labels.cells)).toEqual(['1A.0.0', '1B.0.4']);
    expect(core.validateSong(song).ok).toBe(true);
  });
  it('makes the extra column list and the virtual part it writes into', () => {
    const song = songOf(1);
    core.addColumn(song, 2); core.addColumn(song, 2);
    L.writeCell(song, 0, { address: '1C', column: 2, row: 1 }, { note: 50, sample: 0 }, { id: 'n1', role: 'head' }, { part: 'tune' });
    L.writeCell(song, 0, { address: 'v1', column: 0, row: 2 }, { note: 52, sample: 0 }, { id: 'n2', role: 'head' }, { part: 'tune' });
    expect(song.patterns[0].extra['1C'][1][1]).toEqual({ note: 50, sample: 0 });
    expect(song.patterns[0].channels.v1[2]).toEqual({ note: 52, sample: 0 });
    expect(core.validateSong(song).ok).toBe(true);
    L.writeCell(song, 0, { address: 'v1', column: 0, row: 2 }, null);
    expect(song.patterns[0].channels.v1).toBe(undefined);
  });
  it('refuses a place the song does not have, and a label on an empty cell', () => {
    const song = songOf(1);
    expect(() => L.writeCell(song, 0, { address: '2A', column: 0, row: 0 }, { note: 60 }, null)).toThrow(RangeError);
    expect(() => L.writeCell(song, 0, { address: '1A', column: 1, row: 0 }, { note: 60 }, null)).toThrow(RangeError);
    expect(() => L.writeCell(song, 0, { address: '1A', column: 0, row: 16 }, { note: 60 }, null)).toThrow(RangeError);
    expect(() => L.writeCell(song, 0, { address: '1A', column: 0, row: 0 }, null, { id: 'n1', role: 'head' })).toThrow(RangeError);
  });
});

describe('labels never play', () => {
  it('a labelled song plays the same frames as the same cells unlabelled, on 128K and Pentagon', () => {
    ['ZX128', 'PENTAGON'].forEach((machine) => {
      const song = labelled(1);
      song.target.machine = machine;
      song.target.clock = core.CLOCKS[machine];
      const plain = JSON.parse(JSON.stringify(song));
      delete plain.patterns[0].labels;
      expect(core.sequenceSong(song).frames).toEqual(core.sequenceSong(plain).frames);
    });
  });
});

// The block writer clears a block's labelled cells and writes them again
// cell by cell, tidying once (core.planCells.write): writeCell's tidy: false
// leaves the tidying to one labels.tidy afterwards, with the same result.
describe('writeCell with tidy: false, then one tidy, leaves the labels as tidying after each cell does', () => {
  const keys = (song) => Object.keys(song.patterns[0].labels || {}).concat(Object.keys((song.patterns[0].labels || {}).notes || {}));
  it('clearing every labelled cell, a chord list kept', () => {
    const each = labelled();
    each.patterns[0].labels.chords = [{ row: 0, length: 4, notes: [60], id: 'n1' }];
    const once = JSON.parse(JSON.stringify(each));
    Object.keys(each.patterns[0].labels.cells).forEach((k) => L.writeCell(each, 0, L.parseKey(k), null, null));
    Object.keys(once.patterns[0].labels.cells).forEach((k) => L.writeCell(once, 0, L.parseKey(k), null, null, null, { tidy: false }));
    expect(Object.keys(once.patterns[0].labels.notes).length).toBe(2);
    L.tidy(once.patterns[0]);
    expect(JSON.stringify(once)).toBe(JSON.stringify(each));
    expect(each.patterns[0].labels.chords[0].id).toBe(undefined);
  });
  it('clearing every labelled cell, nothing else: the labels go', () => {
    const each = labelled();
    const once = JSON.parse(JSON.stringify(each));
    Object.keys(each.patterns[0].labels.cells).forEach((k) => L.writeCell(each, 0, L.parseKey(k), null, null));
    Object.keys(once.patterns[0].labels.cells).forEach((k) => L.writeCell(once, 0, L.parseKey(k), null, null, null, { tidy: false }));
    L.tidy(once.patterns[0]);
    expect(each.patterns[0].labels).toBe(undefined);
    expect(JSON.stringify(once)).toBe(JSON.stringify(each));
  });
  it('new labelled cells on tidy labels, each with its record', () => {
    const each = labelled();
    const once = JSON.parse(JSON.stringify(each));
    const write = (song, opts) => {
      L.writeCell(song, 0, { address: '1A', column: 0, row: 8 }, { note: 62, sample: 0 }, { id: 'n3', role: 'head' }, { part: 'tune' }, opts);
      L.writeCell(song, 0, { address: '1B', column: 0, row: 9 }, { note: 50, sample: 0 }, { id: 'n4', role: 'head' }, { part: 'bass' }, opts);
    };
    write(each);
    write(once, { tidy: false });
    expect(JSON.stringify(once)).toBe(JSON.stringify(each));
    expect(keys(once)).toEqual(keys(each));
    expect(errorsOf(once)).toEqual([]);
  });
});
