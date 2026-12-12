// SPDX-License-Identifier: GPL-3.0-or-later
// The test harness checks itself: every matcher the test files use must pass
// when it should and fail when it should, or the other tests prove nothing.
// REUSE-IgnoreStart
// (lines below mention licence tags as text, not as this file's licence)
'use strict';
const { describe, it, expect, equals } = require('../../helpers/harness.js');

// True if fn throws an expectation failure.
const fails = (fn) => {
  try { fn(); } catch (e) { return e.name === 'ExpectationError'; }
  return false;
};

describe('expect', () => {
  it('toBe is exact: no type juggling, NaN equals NaN, +0 is not -0', () => {
    expect(1).toBe(1);
    expect(NaN).toBe(NaN);
    expect(fails(() => expect(1).toBe('1'))).toBe(true);
    expect(fails(() => expect(0).toBe(-0))).toBe(true);
    expect(fails(() => expect({}).toBe({}))).toBe(true);
    expect(fails(() => expect(1).not.toBe(1))).toBe(true);
    expect(1).not.toBe(2);
  });

  it('toEqual compares by value, through arrays, objects and byte arrays', () => {
    expect({ a: [1, { b: 2 }] }).toEqual({ a: [1, { b: 2 }] });
    expect(Uint8Array.from([1, 2, 3])).toEqual(Uint8Array.from([1, 2, 3]));
    expect([]).toEqual([]);
    expect({ a: 1, b: undefined }).toEqual({ a: 1 });
    expect(fails(() => expect({ a: 1 }).toEqual({ a: 2 }))).toBe(true);
    expect(fails(() => expect([1, 2]).toEqual([1, 2, 3]))).toBe(true);
    expect(fails(() => expect(Uint8Array.from([1, 2])).toEqual(Uint8Array.from([1, 3])))).toBe(true);
    expect(fails(() => expect(Uint8Array.from([1, 2])).toEqual([1, 2]))).toBe(true);
    expect(fails(() => expect({ a: 1 }).toEqual({ a: 1, b: 2 }))).toBe(true);
    expect(fails(() => expect(['x']).toEqual([]))).toBe(true);
    expect([1]).not.toEqual([2]);
    expect(equals(new Map([[1, { a: 1 }]]), new Map([[1, { a: 1 }]]))).toBe(true);
    expect(equals(new Set([1, 2]), new Set([1, 3]))).toBe(false);
  });

  it('toMatchObject needs only the listed properties to match', () => {
    expect({ a: 1, b: 2, c: { d: 3, e: 4 } }).toMatchObject({ a: 1, c: { d: 3 } });
    expect(fails(() => expect({ a: 1 }).toMatchObject({ a: 2 }))).toBe(true);
    expect(fails(() => expect({ a: 1 }).toMatchObject({ b: 1 }))).toBe(true);
    expect(fails(() => expect({ a: [1, 2] }).toMatchObject({ a: [1] }))).toBe(true);
  });

  it('toBeCloseTo allows half a unit in the last digit asked for', () => {
    expect(0.1 + 0.2).toBeCloseTo(0.3, 6);
    expect(1.004).toBeCloseTo(1, 2);
    expect(fails(() => expect(1.006).toBeCloseTo(1, 2))).toBe(true);
    expect(fails(() => expect(440.001).toBeCloseTo(440, 6))).toBe(true);
    expect(fails(() => expect(NaN).toBeCloseTo(1, 2))).toBe(true);
  });

  it('comparisons are strict at the boundary', () => {
    expect(2).toBeGreaterThan(1);
    expect(2).toBeGreaterThanOrEqual(2);
    expect(1).toBeLessThan(2);
    expect(2).toBeLessThanOrEqual(2);
    expect(fails(() => expect(2).toBeGreaterThan(2))).toBe(true);
    expect(fails(() => expect(1).toBeGreaterThanOrEqual(2))).toBe(true);
    expect(fails(() => expect(2).toBeLessThan(2))).toBe(true);
    expect(fails(() => expect(3).toBeLessThanOrEqual(2))).toBe(true);
  });

  it('toContain and toMatch work on text and lists', () => {
    expect('hello world').toContain('lo w');
    expect([1, 2, 3]).toContain(2);
    expect('abc').not.toContain('x');
    expect('SPDX-License-Identifier: 0BSD').toMatch(/Identifier:\s*0BSD/);
    expect(fails(() => expect('abc').toContain('x'))).toBe(true);
    expect(fails(() => expect([1, 2]).toContain(3))).toBe(true);
    expect(fails(() => expect('abc').not.toContain('b'))).toBe(true);
    expect(fails(() => expect('abc').toMatch(/x/))).toBe(true);
  });

  it('toThrow checks that it threw, and the kind of error when one is named', () => {
    expect(() => { throw new RangeError('too big'); }).toThrow();
    expect(() => { throw new RangeError('too big'); }).toThrow(RangeError);
    expect(() => { throw new RangeError('too big'); }).toThrow('big');
    expect(() => { throw new RangeError('too big'); }).toThrow(/too/);
    expect(() => 1).not.toThrow();
    expect(fails(() => expect(() => 1).toThrow())).toBe(true);
    expect(fails(() => expect(() => { throw new TypeError('x'); }).toThrow(RangeError))).toBe(true);
    expect(fails(() => expect(() => { throw new Error('x'); }).toThrow('y'))).toBe(true);
    expect(fails(() => expect(() => { throw new Error('x'); }).not.toThrow())).toBe(true);
  });

  it('puts the message given to expect at the front of the failure', () => {
    let text = '';
    try { expect(1, 'frame 3 reg 7').toBe(2); } catch (e) { text = e.message; }
    expect(text.startsWith('frame 3 reg 7: ')).toBe(true);
  });
});

describe('it.each', () => {
  const seen = [];
  it.each([
    [1440, 900, 'fine', 'desktop'],
    [390, 844, 'coarse', 'phone'],
  ])('%ix%i (%s) is %s', (width, height, pointer, cls) => {
    seen.push([width, height, pointer, cls]);
  });
  it.each([5, 6])('single value %i', (n) => { seen.push(n); });

  it('ran once per row with the row as arguments', () => {
    expect(seen).toEqual([[1440, 900, 'fine', 'desktop'], [390, 844, 'coarse', 'phone'], 5, 6]);
  });
});

describe('async tests', () => {
  let done = false;
  it('are awaited', async () => {
    await new Promise((resolve) => setTimeout(resolve, 5));
    done = true;
  });
  it('before the next test starts', () => { expect(done).toBe(true); });
});

describe.skipIf(true)('a skipped group', () => {
  it('never runs', () => { throw new Error('this must not run'); });
});
// REUSE-IgnoreEnd
