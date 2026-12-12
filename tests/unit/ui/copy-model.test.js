// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-010, SND-020, SND-021, SND-022, BGN-005. Copy a sound, the
// screens' workings (Simple slice 5b, part 2; board desktop-28; help text
// W.2): where a mark sits on the strip, trimming its edges, which mark a
// click lands on, what Follow this note is offered for, the outline path and
// the words for a kind of copy.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/copy-model.js');
const m = App.ui.copyModel;

const marks = [
  { start: 0.1, end: 0.5, kind: 'note', note: 57, hz: 220 },
  { start: 0.5, end: 0.8, kind: 'hit', note: null, hz: null },
  { start: 1.0, end: 1.6, kind: 'note', note: 64, hz: 329.6 }
];

describe('where a mark sits', () => {
  it('is a share of the strip, in whole percent of a thousandth', () => {
    const b = m.box(marks[0], 2);
    expect(b.left).toBeCloseTo(5, 6);
    expect(b.width).toBeCloseTo(20, 6);
  });
  it('stays inside the strip', () => {
    const b = m.box({ start: 1.9, end: 2.4 }, 2);
    expect(b.left + b.width).toBeLessThanOrEqual(100);
  });
});

describe('which mark a time falls in', () => {
  it('finds the mark holding the time, or none', () => {
    expect(m.markAt(marks, 0.3)).toBe(0);
    expect(m.markAt(marks, 0.6)).toBe(1);
    expect(m.markAt(marks, 0.9)).toBe(-1);
    expect(m.markAt(marks, 1.2)).toBe(2);
  });
});

describe('trimming an edge', () => {
  it('moves the start or the end to a time', () => {
    expect(m.trim({ from: 0.1, to: 0.5 }, 'start', 0.2, 2)).toEqual({ from: 0.2, to: 0.5 });
    expect(m.trim({ from: 0.1, to: 0.5 }, 'end', 0.4, 2)).toEqual({ from: 0.1, to: 0.4 });
  });
  it('keeps the part at least the shortest the copy can read, and inside the recording', () => {
    const a = m.trim({ from: 0.1, to: 0.5 }, 'start', 0.49, 2);
    expect(a.to - a.from).toBeCloseTo(m.SHORTEST, 6);
    expect(a.to).toBe(0.5);
    const b = m.trim({ from: 0.1, to: 0.5 }, 'end', 0.11, 2);
    expect(b.from).toBe(0.1);
    expect(b.to - b.from).toBeCloseTo(m.SHORTEST, 6);
    expect(m.trim({ from: 0.1, to: 0.5 }, 'start', -3, 2).from).toBe(0);
    expect(m.trim({ from: 0.1, to: 0.5 }, 'end', 9, 2).to).toBe(2);
  });
  it('steps by one chip frame from the keyboard', () => {
    expect(m.STEP).toBeCloseTo(0.02, 6);
  });
});

describe('Follow this note', () => {
  it('is offered for a note and not for a hit or when nothing is chosen', () => {
    expect(m.canFollow(marks, 0)).toBe(true);
    expect(m.canFollow(marks, 1)).toBe(false);
    expect(m.canFollow(marks, -1)).toBe(false);
    expect(m.canFollow([], 0)).toBe(false);
  });
  it('finds the mark of a followed recording nearest where the chosen one started', () => {
    expect(m.nearest(marks, 0.9)).toBe(2);
    expect(m.nearest(marks, 0.0)).toBe(0);
    expect(m.nearest([], 1)).toBe(-1);
  });
});

describe('the outline', () => {
  it('is one closed path mirrored about the middle, a column to each value', () => {
    const d = m.outline([0, 0.5, 1, 0.5], 100);
    expect(d.charAt(0)).toBe('M');
    expect(d).toMatch(/Z$/);
    const nums = d.match(/-?\d+(\.\d+)?/g).map(Number);
    expect(Math.min.apply(null, nums.filter((_, i) => i % 2 === 1))).toBeGreaterThanOrEqual(0);
    expect(Math.max.apply(null, nums.filter((_, i) => i % 2 === 1))).toBeLessThanOrEqual(100);
  });
  it('is empty for no values', () => { expect(m.outline([], 100)).toBe(''); });
});

describe('the words', () => {
  it('names each kind of copy by a string id', () => {
    ['tone', 'tone+hiss', 'buzz', 'buzz+tone', 'hiss'].forEach((k) => expect(m.kindId(k)).toBe('copy.kind.' + k.replace('+', '-')));
  });
  it('shows seconds to a tenth', () => {
    expect(m.seconds(0.64)).toBe('0.6');
    expect(m.seconds(4.2)).toBe('4.2');
  });
  it('shows closeness as a whole share', () => {
    expect(m.percent(81.6)).toBe(82);
    expect(m.percent(-3)).toBe(0);
    expect(m.percent(140)).toBe(100);
  });
});
