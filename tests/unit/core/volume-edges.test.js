// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: OPT-002. Edge cases for core/volume.js that the main volume test does
// not cover: the whole curve, out-of-range values, bad input.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { MAX_LEVEL, amplitudeToLevel, levelToAmplitude, modVolumeToLevel, velocityToLevel } = load('src/core/volume.js').core;

describe('the level curve', () => {
  it('each step down is 3 dB quieter', () => {
    for (let l = 2; l <= 15; l++) {
      const db = 20 * Math.log10(levelToAmplitude(l) / levelToAmplitude(l - 1));
      expect(db).toBeCloseTo(3, 9);
    }
  });

  it('two steps down is about half the amplitude', () => {
    expect(levelToAmplitude(13)).toBeCloseTo(0.5012, 4);
    expect(levelToAmplitude(1)).toBeCloseTo(0.00794, 5);
  });

  it('every level from 0 to 15 is reachable from some amplitude', () => {
    const seen = new Set();
    for (let a = 0; a <= 1.0001; a += 0.0005) seen.add(amplitudeToLevel(a));
    expect([...seen].sort((x, y) => x - y)).toEqual(Array.from({ length: 16 }, (_, i) => i));
    expect(MAX_LEVEL).toBe(15);
  });
});

describe('out-of-range and bad input', () => {
  it('holds values within the chip range', () => {
    expect(amplitudeToLevel(2)).toBe(15);
    expect(amplitudeToLevel(-0.5)).toBe(0);
    expect(levelToAmplitude(-3)).toBe(0);
    expect(levelToAmplitude(20)).toBeCloseTo(1, 9);
    expect(modVolumeToLevel(80)).toBe(15);
    expect(velocityToLevel(200)).toBe(15);
  });

  it('quiet but not silent input still sounds at the lowest level, down to its edge', () => {
    // Level 1 is -42 dB; the edge between 1 and 0 is half a step lower, -43.5 dB.
    expect(amplitudeToLevel(Math.pow(10, -43.4 / 20))).toBe(1);
    expect(amplitudeToLevel(Math.pow(10, -43.6 / 20))).toBe(0);
    expect(velocityToLevel(1)).toBe(1);   // 1/127 is -42.1 dB
    expect(modVolumeToLevel(1)).toBe(3);  // 1/64 is -36.1 dB
  });

  it('refuses values that are not numbers', () => {
    expect(() => amplitudeToLevel(NaN)).toThrow(RangeError);
    expect(() => amplitudeToLevel('1')).toThrow(RangeError);
    expect(() => levelToAmplitude(undefined)).toThrow(RangeError);
    expect(() => modVolumeToLevel(null)).toThrow(RangeError);
    expect(() => velocityToLevel('loud')).toThrow(RangeError);
  });
});
