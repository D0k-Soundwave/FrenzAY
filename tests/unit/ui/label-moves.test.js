// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-030, UIX-026. Labels move with their cells (docs/design/
// foundation.md 1.5): every action that moves, removes or renumbers cells
// moves, removes or renumbers their labels in the same step and the same
// undo step, through the one shared function (core.labels.move). For each
// action the app has today, on a labelled block: afterwards every label
// still names the cell it named (the same cell contents), a label whose
// cell went is gone with it, the song still passes the song check, and one
// Undo puts back both the cells and the labels.
//   rows: insert, delete (one channel, the whole row), block length shorter
//         and longer, double, halve, tidy to the grid, paste over a block,
//         clear a block;
//   channels: swap (also an extra column with a channel);
//   columns: remove an extra column (the later ones move left), add one;
//   chips: the AY and YM switch keeps every address;
//   blocks: copy a pattern, copy a block, paste blocks, make a repeat its
//         own copy (each copy gets record ids of its own).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/frame.js');
load('src/ui/tracker.js');
load('src/ui/pattern-ops.js');
load('src/ui/song-model.js');
load('src/ui/lane-model.js');
load('src/conversion/chip-switch.js');
const core = App.core;
const L = core.labels;
const ui = App.ui;
const model = ui.tracker;
const ops = ui.patternOps;

// A one-chip song, 8 rows, an extra column on 1A (two), labelled cells:
// 1A rows 1, 3, 6; 1B row 2; extra column 1 of 1A row 4, column 2 row 5.
function song() {
  const s = core.createSong({ rows: 8, speed: 6, target: { machine: 'ZX128', chips: 1 } });
  core.addColumn(s, 0); core.addColumn(s, 0);
  const put = (address, column, row, note, id, part) =>
    L.writeCell(s, 0, { address, column, row }, { note, sample: 0 }, { id, role: 'head' }, { part });
  put('1A', 0, 1, 60, 'n1', 'tune');
  put('1A', 0, 3, 62, 'n2', 'tune');
  put('1A', 0, 6, 64, 'n3', 'tune');
  put('1B', 0, 2, 48, 'n4', 'bass');
  put('1A', 1, 4, 67, 'n5', 'counter');
  put('1A', 2, 5, 69, 'n6', 'counter');
  return s;
}
const copy = (v) => JSON.parse(JSON.stringify(v));
// Every label of block pi as 'key note record-id', so a test can say which
// note each label names now.
function named(s, pi) {
  const p = s.patterns[pi];
  const cells = (p.labels && p.labels.cells) || {};
  return Object.keys(cells).sort().map((k) => {
    const at = L.parseKey(k);
    const cell = L.listAt(p, at.address, at.column)[at.row];
    return k + ' ' + (cell ? cell.note : 'empty') + ' ' + cells[k].id;
  });
}
// Runs an action as the app does (one store.edit), then checks the labels
// name `want`, the song is valid, and one undo restores the song.
function act(change, what, want, pi) {
  const store = ui.createStore({ song: song() });
  const before = copy(store.state.song);
  expect(store.edit(change, what)).toBe(true);
  expect(named(store.state.song, pi || 0)).toEqual(want);
  expect(core.validateSong(store.state.song).errors).toEqual([]);
  expect(store.undo()).toBe(true);
  expect(copy(store.state.song)).toEqual(before);
  return store;
}
// A grid action, wrapped as the tracker wraps it (the grid view, then commit).
function onGrid(fn) {
  return (s) => { const v = core.gridView(s, 0); const out = fn(v); v.commit(); return out; };
}
// The grid columns: 0 1A, 1 1A2, 2 1A3, 3 1B, 4 1C.
const ALL = [0, 1, 2, 3, 4];
const START = ['1A.0.1 60 n1', '1A.0.3 62 n2', '1A.0.6 64 n3', '1A.1.4 67 n5', '1A.2.5 69 n6', '1B.0.2 48 n4'];

describe('the starting block', () => {
  it('is labelled as the tests expect', () => {
    expect(named(song(), 0)).toEqual(START);
    expect(core.gridColumns(song()).map((c) => c.channel + '.' + c.column)).toEqual(['0.0', '0.1', '0.2', '1.0', '2.0']);
  });
});

describe('rows', () => {
  it('insert a row on one channel: the labels below move down, the last row goes', () => {
    act(onGrid((v) => model.insertRow(v, [0], 3)), { patterns: [0] },
      ['1A.0.1 60 n1', '1A.0.4 62 n2', '1A.0.7 64 n3', '1A.1.4 67 n5', '1A.2.5 69 n6', '1B.0.2 48 n4']);
  });
  it('insert a row on every channel', () => {
    act(onGrid((v) => model.insertRow(v, ALL, 2)), { patterns: [0] },
      ['1A.0.1 60 n1', '1A.0.4 62 n2', '1A.0.7 64 n3', '1A.1.5 67 n5', '1A.2.6 69 n6', '1B.0.3 48 n4']);
  });
  it('insert pushes a labelled last row off the block, its label with it', () => {
    act(onGrid((v) => model.insertRow(v, [0], 0)), { patterns: [0] },
      ['1A.0.2 60 n1', '1A.0.4 62 n2', '1A.0.7 64 n3', '1A.1.4 67 n5', '1A.2.5 69 n6', '1B.0.2 48 n4']);
    act(onGrid((v) => { model.insertRow(v, [0], 0); return model.insertRow(v, [0], 0); }), { patterns: [0] },
      ['1A.0.3 60 n1', '1A.0.5 62 n2', '1A.1.4 67 n5', '1A.2.5 69 n6', '1B.0.2 48 n4']);
  });
  it('delete a labelled row: its label and record go, the rest move up', () => {
    act(onGrid((v) => model.deleteRow(v, [0], 3)), { patterns: [0] },
      ['1A.0.1 60 n1', '1A.0.5 64 n3', '1A.1.4 67 n5', '1A.2.5 69 n6', '1B.0.2 48 n4']);
    act(onGrid((v) => {
      const did = model.deleteRow(v, ALL, 4);
      expect(v.labels.notes.n5).toBe(undefined);
      return did;
    }), { patterns: [0] }, ['1A.0.1 60 n1', '1A.0.3 62 n2', '1A.0.5 64 n3', '1A.2.4 69 n6', '1B.0.2 48 n4']);
  });
  it('the block made shorter: labels past the end go', () => {
    act((s) => ops.setLength(s, 0, 5), { patterns: [0] }, ['1A.0.1 60 n1', '1A.0.3 62 n2', '1A.1.4 67 n5', '1B.0.2 48 n4']);
  });
  it('the block made longer: every label stays', () => {
    act((s) => ops.setLength(s, 0, 12), { patterns: [0] }, START);
  });
  it('double: every label to twice its row', () => {
    act((s) => ops.double(s, 0), { patterns: [0] },
      ['1A.0.12 64 n3', '1A.0.2 60 n1', '1A.0.6 62 n2', '1A.1.8 67 n5', '1A.2.10 69 n6', '1B.0.4 48 n4']);
  });
  it('halve: labels on even rows to half, on odd rows gone', () => {
    act((s) => ops.halve(s, 0), { patterns: [0] }, ['1A.0.3 64 n3', '1A.1.2 67 n5', '1B.0.1 48 n4']);
  });
  it('tidy to the grid: a label goes with its note (rows 1 and 3 to the nearest line of 2, rounded up)', () => {
    act((s) => ops.tidyRows(s, 0, { row: 0, channel: 0 }, { row: 7, channel: 1 }, 2, 'all').moved > 0, { patterns: [0] },
      ['1A.0.2 60 n1', '1A.0.4 62 n2', '1A.0.6 64 n3', '1A.1.4 67 n5', '1A.2.5 69 n6', '1B.0.2 48 n4']);
  });
  it('clear a block: the labels of the cells cleared go', () => {
    act(onGrid((v) => model.clearBlock(v, { row: 2, channel: 0 }, { row: 5, channel: 3 }) > 0), { patterns: [0] },
      ['1A.0.1 60 n1', '1A.0.6 64 n3']);
  });
  it('paste over the whole block (Ctrl+A twice, then paste): the cells written over lose their labels', () => {
    const block = { rows: 8, channels: [0, 1, 2, 3, 4].map(() => Array(8).fill(null)) };
    block.channels[0][1] = { note: 60, sample: 0 };     // the same cell as is there: kept, label kept
    block.channels[0][3] = { note: 50, sample: 0 };     // a different cell: label gone
    act(onGrid((v) => model.pasteBlock(v, block, { row: 0, channel: 0 }, { samples: 1, ornaments: 1 }).changed), { patterns: [0] },
      ['1A.0.1 60 n1']);
  });
  it('a merge paste leaves the labels of the cells it does not write (row 2 empty in the block; row 3 written over)', () => {
    const block = { rows: 2, channels: [[null, { note: 50, sample: 0 }]] };
    act(onGrid((v) => model.pasteBlock(v, block, { row: 2, channel: 0 }, { samples: 1, ornaments: 1 }, true).changed), { patterns: [0] },
      ['1A.0.1 60 n1', '1A.0.6 64 n3', '1A.1.4 67 n5', '1A.2.5 69 n6', '1B.0.2 48 n4']);
  });
});

describe('channels', () => {
  it('swap two channels: the labels swap with them', () => {
    act(onGrid((v) => model.swapChannels(v, 0, 3)), { patterns: [0] },
      ['1A.0.2 48 n4', '1A.1.4 67 n5', '1A.2.5 69 n6', '1B.0.1 60 n1', '1B.0.3 62 n2', '1B.0.6 64 n3']);
  });
  it('swap an extra column with a channel', () => {
    act(onGrid((v) => model.swapChannels(v, 1, 4)), { patterns: [0] },
      ['1A.0.1 60 n1', '1A.0.3 62 n2', '1A.0.6 64 n3', '1A.2.5 69 n6', '1B.0.2 48 n4', '1C.0.4 67 n5']);
  });
});

describe('columns', () => {
  it('remove an extra column: its labels go, the later column\'s move left', () => {
    act((s) => core.removeColumn(s, 0, 1), null, ['1A.0.1 60 n1', '1A.0.3 62 n2', '1A.0.6 64 n3', '1A.1.5 69 n6', '1B.0.2 48 n4']);
  });
  it('remove the last extra column', () => {
    act((s) => core.removeColumn(s, 0, 2), null, ['1A.0.1 60 n1', '1A.0.3 62 n2', '1A.0.6 64 n3', '1A.1.4 67 n5', '1B.0.2 48 n4']);
  });
  it('add a column (after the others): every label stays', () => {
    act((s) => core.addColumn(s, 0), null, START);
    act((s) => core.addColumn(s, 1), null, START);
  });
});

describe('chips', () => {
  it('the AY and YM switch keeps every address and label', () => {
    const s = song();
    const r = App.conversion.switchChip(s, { chipType: 'YM' });
    expect(named(r.song, 0)).toEqual(START);
    expect(core.validateSong(r.song).errors).toEqual([]);
  });
});

describe('blocks: a copy gets record ids of its own', () => {
  const ids = (s, pi) => Object.keys(s.patterns[pi].labels.notes).sort();
  it('copy a pattern (Pattern menu)', () => {
    const store = act((s) => ops.copyPattern(s, 0) >= 0, null,
      ['1A.0.1 60 n7', '1A.0.3 62 n8', '1A.0.6 64 n9', '1A.1.4 67 n11', '1A.2.5 69 n12', '1B.0.2 48 n10'], 1);
    expect(store.redo()).toBe(true);
    expect(ids(store.state.song, 0)).toEqual(['n1', 'n2', 'n3', 'n4', 'n5', 'n6']);
  });
  it('copy a block (Song stage)', () => {
    act((s) => ui.songModel.copy(s, 0, 'Copy') >= 0, null,
      ['1A.0.1 60 n7', '1A.0.3 62 n8', '1A.0.6 64 n9', '1A.1.4 67 n11', '1A.2.5 69 n12', '1B.0.2 48 n10'], 1);
  });
  it('paste blocks', () => {
    const clip = ui.songModel.clipOfBlocks(song(), [0], () => 'Copy');
    act((s) => ui.songModel.pasteBlocks(s, 1, clip.blocks) >= 0, null,
      ['1A.0.1 60 n7', '1A.0.3 62 n8', '1A.0.6 64 n9', '1A.1.4 67 n11', '1A.2.5 69 n12', '1B.0.2 48 n10'], 1);
  });
  it('make a repeat its own copy', () => {
    const store = ui.createStore({ song: song() });
    store.edit((s) => { s.positions.push(0); return true; });
    const before = copy(store.state.song);
    expect(store.edit((s) => ui.laneModel.makeUnique(s, 1))).toBe(true);
    const s = store.state.song;
    expect(named(s, 1)).toEqual(['1A.0.1 60 n7', '1A.0.3 62 n8', '1A.0.6 64 n9', '1A.1.4 67 n11', '1A.2.5 69 n12', '1B.0.2 48 n10']);
    expect(named(s, 0)).toEqual(START);
    expect(core.validateSong(s).errors).toEqual([]);
    store.undo();
    expect(copy(store.state.song)).toEqual(before);
  });
});

describe('the one function', () => {
  it('a record whose cells all go goes too; no labels left, none kept', () => {
    const s = song();
    expect(L.move(s.patterns[0], () => null)).toBe(true);
    expect(s.patterns[0].labels).toBe(undefined);
  });
  it('nothing moved: nothing changed', () => {
    const s = song();
    const was = copy(s.patterns[0].labels);
    expect(L.move(s.patterns[0], (at) => at)).toBe(false);
    expect(s.patterns[0].labels).toEqual(was);
  });
  it('a block with no labels: nothing to do', () => {
    const s = core.createSong({ rows: 4 });
    expect(L.move(s.patterns[0], () => null)).toBe(false);
    expect(s.patterns[0].labels).toBe(undefined);
  });
  it('moveSong moves the song-level homes too', () => {
    const s = song();
    s.labels = { parts: { tune: { home: '1A' }, bass: { home: '1B' } } };
    L.moveSong(s, (at) => at, (a) => (a === '1A' ? '1C' : a === '1B' ? null : a));
    expect(s.labels).toEqual({ parts: { tune: { home: '1C' }, bass: {} } });
  });
});
