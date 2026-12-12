// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: ENG-002, ENG-010, OPT-001. Edge cases for core/tuning.js that the main
// tuning test does not cover: other machines, bad input, table options.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const {
  CLOCKS, noteToFrequency, periodForFrequency, frequencyForPeriod,
  buildNoteTable, tuningErrorCents, retunePeriod, envelopePeriodForNote,
} = load('src/core/tuning.js').core;

describe('machines', () => {
  it('the clocks cannot be changed by accident', () => {
    expect(Object.isFrozen(CLOCKS)).toBe(true);
  });

  it('a Pentagon needs slightly smaller periods than a 128K for the same note', () => {
    // 440 Hz: 1750000 / 7040 = 248.58 -> 249; 1773400 / 7040 = 251.90 -> 252
    expect(periodForFrequency(440, CLOCKS.PENTAGON)).toBe(249);
    expect(periodForFrequency(440, CLOCKS.ZX128)).toBe(252);
    expect(retunePeriod(252, CLOCKS.ZX128, CLOCKS.PENTAGON)).toBe(249);
  });

  it('the same period sounds lower on a Pentagon', () => {
    expect(frequencyForPeriod(252, CLOCKS.PENTAGON)).toBeLessThan(frequencyForPeriod(252, CLOCKS.ZX128));
  });
});

describe('note table', () => {
  it('takes a first note, a count and a tuning reference', () => {
    const t = buildNoteTable(CLOCKS.ZX128, { firstMidi: 69, count: 3 });
    expect(Array.from(t)).toEqual([252, 238, 224]);
    expect(buildNoteTable(CLOCKS.ZX128, { firstMidi: 69, count: 1, a4: 432 })[0]).toBe(257);
    expect(buildNoteTable(CLOCKS.ZX128, { count: 0 }).length).toBe(0);
  });

  it('is a Uint16Array and every entry is a period the chip has', () => {
    const t = buildNoteTable(CLOCKS.ZX128);
    expect(t instanceof Uint16Array).toBe(true);
    for (const p of t) expect(p >= 1 && p <= 4095).toBe(true);
  });

  it('every note in the default table is within half a step of the true pitch where the chip allows', () => {
    // Tuning error grows with pitch because periods are whole numbers. Up to
    // A6 (index 72, period 63) the nearest period is within 14 cents:
    // half a period step at period 63 is 1200 * log2(63.5 / 63) = 13.7 cents.
    const t = buildNoteTable(CLOCKS.ZX128);
    for (let i = 0; i <= 72; i++) {
      const cents = tuningErrorCents(t[i], noteToFrequency(21 + i), CLOCKS.ZX128);
      expect(Math.abs(cents), `index ${i}`).toBeLessThan(14);
    }
  });
});

describe('out-of-range and bad input', () => {
  it('a frequency of zero or below gives the lowest note', () => {
    expect(periodForFrequency(0, CLOCKS.ZX128)).toBe(4095);
    expect(periodForFrequency(-5, CLOCKS.ZX128)).toBe(4095);
  });

  it('refuses values that are not numbers, and clocks or periods that are not above zero', () => {
    expect(() => periodForFrequency(NaN, CLOCKS.ZX128)).toThrow(RangeError);
    expect(() => periodForFrequency(440, 0)).toThrow(RangeError);
    expect(() => periodForFrequency(440, undefined)).toThrow(RangeError);
    expect(() => frequencyForPeriod(0, CLOCKS.ZX128)).toThrow(RangeError);
    expect(() => noteToFrequency('69')).toThrow(RangeError);
    expect(() => noteToFrequency(69, 0)).toThrow(RangeError);
    expect(() => tuningErrorCents(252, 0, CLOCKS.ZX128)).toThrow(RangeError);
    expect(() => retunePeriod(0, 1, 1)).toThrow(RangeError);
    expect(() => envelopePeriodForNote(0)).toThrow(RangeError);
    expect(() => buildNoteTable(CLOCKS.ZX128, { count: 1.5 })).toThrow(RangeError);
  });

  it('envelope period: a negative shift lowers the buzz an octave', () => {
    expect(envelopePeriodForNote(252, -1)).toBe(32);
  });
});
