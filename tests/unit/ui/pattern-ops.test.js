// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-001, EDT-001. The Pattern menu's workings without a page
// (docs/design/menus.md, help text AP.1): a new pattern and a copy go after
// the one on screen in the song order; a name; the length; double keeps every
// note and adds an empty row after each; halve keeps every other row and
// lists the notes it would drop first. Every change keeps the song valid.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/pattern-ops.js');
const ops = App.ui.patternOps;
const { createSong, validateSong } = App.core;

function song() {
  const s = createSong({ rows: 8 });
  const p = s.patterns[0];
  p.channels['1A'][0] = { note: 60, sample: 0 };
  p.channels['1A'][1] = { note: 62, sample: 0 };
  p.channels['1B'][2] = { note: 64, sample: 0 };
  p.channels['1A'][3] = { note: 65, sample: 0 };
  p.events = [{ row: 2, value: 7 }, { row: 3, value: 9 }];
  return s;
}
const valid = (s) => expect(validateSong(s).errors).toEqual([]);

describe('a new pattern and a copy', () => {
  it('a new pattern is empty, as long as this one, and follows it in the order', () => {
    const s = song();
    expect(ops.addPattern(s, 0)).toBe(1);
    expect(s.patterns.length).toBe(2);
    expect(s.positions).toEqual([0, 1]);
    expect(s.patterns[1].rows).toBe(8);
    expect(App.core.positionCells(s.patterns[1]).every((l) => l.every((c) => c === null))).toBe(true);
    valid(s);
  });
  it('goes after the pattern on screen, not at the end, and keeps the repeat point with its pattern', () => {
    const s = song();
    ops.addPattern(s, 0); ops.addPattern(s, 1);
    s.loopPosition = 1;
    expect(ops.addPattern(s, 0)).toBe(1);
    expect(s.positions.length).toBe(4);
    expect(s.positions[1]).toBe(3);
    expect(s.loopPosition).toBe(2);
    valid(s);
  });
  it('a copy holds the same notes on its own, without the name', () => {
    const s = song();
    s.patterns[0].name = 'Verse';
    expect(ops.copyPattern(s, 0)).toBe(1);
    expect(s.patterns[1].channels['1A'][0].note).toBe(60);
    expect(s.patterns[1].name === undefined).toBe(true);
    s.patterns[1].channels['1A'][0].note = 70;
    expect(s.patterns[0].channels['1A'][0].note).toBe(60);
    valid(s);
  });
  it('are refused when the song is full', () => {
    const s = song();
    while (s.patterns.length < App.core.PT3_LIMITS.patterns) s.patterns.push(JSON.parse(JSON.stringify(s.patterns[0])));
    expect(ops.addPattern(s, 0)).toBe(-1);
    expect(ops.copyPattern(s, 0)).toBe(-1);
  });
});

describe('a name', () => {
  it('is set, trimmed, and taken off by an empty one', () => {
    const s = song();
    expect(ops.rename(s, 0, '  Verse   one ')).toBe(true);
    expect(s.patterns[0].name).toBe('Verse one');
    expect(ops.rename(s, 0, 'Verse one')).toBe(false);
    expect(ops.rename(s, 0, '')).toBe(true);
    expect(s.patterns[0].name === undefined).toBe(true);
  });
});

describe('the length', () => {
  it('grows with empty rows and shrinks by dropping the last rows and their markers', () => {
    const s = song();
    expect(ops.setLength(s, 0, 16)).toBe(true);
    expect(s.patterns[0].rows).toBe(16);
    expect(App.core.positionCells(s.patterns[0]).every((l) => l.length === 16)).toBe(true);
    expect(ops.setLength(s, 0, 3)).toBe(true);
    expect(s.patterns[0].channels['1A'].length).toBe(3);
    expect(s.patterns[0].events).toEqual([{ row: 2, value: 7 }]);
    valid(s);
  });
  it('refuses the same length, nothing and too many', () => {
    const s = song();
    expect(ops.setLength(s, 0, 8)).toBe(false);
    expect(ops.setLength(s, 0, 0)).toBe(false);
    expect(ops.setLength(s, 0, 257)).toBe(false);
    expect(ops.setLength(s, 0, 'abc')).toBe(false);
  });
  it('leaves a pattern written in parts alone', () => {
    const s = song();
    s.patterns[0].parts = { tune: [{ row: 0, note: 60, length: 2 }] };
    expect(ops.resizable(s.patterns[0])).toBe(false);
    expect(ops.setLength(s, 0, 4)).toBe(false);
    expect(ops.double(s, 0)).toBe(false);
    expect(ops.halve(s, 0)).toBe(false);
  });
});

describe('double and halve', () => {
  it('double puts an empty row after every row and moves the markers with them', () => {
    const s = song();
    expect(ops.double(s, 0)).toBe(true);
    const p = s.patterns[0];
    expect(p.rows).toBe(16);
    expect(p.channels['1A'][0].note).toBe(60);
    expect(p.channels['1A'][1]).toBe(null);
    expect(p.channels['1A'][2].note).toBe(62);
    expect(p.channels['1B'][4].note).toBe(64);
    expect(p.events).toEqual([{ row: 4, value: 7 }, { row: 6, value: 9 }]);
    valid(s);
  });
  it('double is refused past 256 rows', () => {
    const s = createSong({ rows: 200 });
    expect(ops.double(s, 0)).toBe(false);
  });
  it('halve lists the notes on the odd rows it would drop, then keeps every other row', () => {
    const s = song();
    expect(ops.dropped(s, 0)).toEqual([{ row: 1, channel: 0, note: 62 }, { row: 3, channel: 0, note: 65 }]);
    expect(ops.halve(s, 0)).toBe(true);
    const p = s.patterns[0];
    expect(p.rows).toBe(4);
    expect(p.channels['1B'][1].note).toBe(64);
    expect(p.channels['1A'][0].note).toBe(60);
    expect(p.events).toEqual([{ row: 1, value: 7 }]);
    valid(s);
  });
  it('double then halve gives the pattern back', () => {
    const s = song();
    const before = JSON.stringify(s.patterns[0]);
    ops.double(s, 0);
    expect(ops.dropped(s, 0)).toEqual([]);
    ops.halve(s, 0);
    expect(JSON.stringify(s.patterns[0])).toBe(before);
  });
  it('halve is refused at one row', () => {
    const s = createSong({ rows: 1 });
    expect(ops.halve(s, 0)).toBe(false);
  });
});

describe('tidying chosen grid rows (Edit menu, Tidy timing)', () => {
  function rowsSong() {
    const s = createSong({ rows: 8 });
    const p = s.patterns[0];
    p.channels['1A'][1] = { note: 60, sample: 0 };            // one step off the half beat: goes to row 2 (ties round up)
    p.channels['1A'][3] = { note: 62, sample: 0, placedAt: 3 };  // goes to row 4
    p.channels['1B'][5] = { note: 64, sample: 0 };            // outside the chosen channels
    p.channels['1A'][7] = { note: 65, sample: 0 };            // nearest line is 8: held at the last line, row 6
    return s;
  }
  it('moves each chosen note to the nearest line of the grid, in one pass, and says how many moved', () => {
    const s = rowsSong();
    const r = ops.tidyRows(s, 0, { row: 0, channel: 0 }, { row: 7, channel: 0 }, 2);
    expect(r).toEqual({ moved: 3, skipped: 0 });
    const c = App.core.positionCells(s.patterns[0]);
    expect(c[0][1]).toBe(null);
    expect(c[0][2].note).toBe(60);
    expect(c[0][4].note).toBe(62);
    expect(c[0][4].placedAt).toBe(undefined);
    expect(c[0][6].note).toBe(65);
    expect(c[1][5].note).toBe(64);
    valid(s);
  });
  it('leaves what is outside the corners alone, and takes the corners in either order', () => {
    const s = rowsSong();
    const r = ops.tidyRows(s, 0, { row: 7, channel: 0 }, { row: 2, channel: 0 }, 2);
    expect(r.moved).toBe(2);
    expect(s.patterns[0].channels['1A'][4].note).toBe(62);
    expect(s.patterns[0].channels['1A'][1].note).toBe(60);
  });
  it('does not write over a note already on the line, and counts it as skipped', () => {
    const s = createSong({ rows: 8 });
    const c = App.core.positionCells(s.patterns[0]);
    c[0][1] = { note: 60, sample: 0 };
    c[0][2] = { note: 62, sample: 0 };
    const r = ops.tidyRows(s, 0, { row: 0, channel: 0 }, { row: 7, channel: 0 }, 2);
    expect(r).toEqual({ moved: 0, skipped: 1 });
    expect(c[0][1].note).toBe(60);
    expect(c[0][2].note).toBe(62);
  });
  it('a grid of one step moves nothing', () => {
    const s = rowsSong();
    const before = JSON.stringify(s.patterns[0]);
    expect(ops.tidyRows(s, 0, { row: 0, channel: 0 }, { row: 7, channel: 1 }, 1).moved).toBe(0);
    expect(JSON.stringify(s.patterns[0])).toBe(before);
  });
});

describe('patterns written in parts', () => {
  it('say so: Length, Double and Halve are off for them', () => {
    const s = createSong({ rows: 8 });
    expect(ops.resizable(s.patterns[0])).toBe(true);
    s.patterns[0].parts = { tune: [{ row: 0, note: 60, length: 1 }] };
    expect(ops.resizable(s.patterns[0])).toBe(false);
  });
});
