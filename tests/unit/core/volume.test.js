// SPDX-License-Identifier: GPL-3.0-or-later
// Spec: docs/02-architecture.md (core/volume.js). AY levels are logarithmic, ~3 dB per step. REQ: OPT-002
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { amplitudeToLevel, levelToAmplitude, modVolumeToLevel, velocityToLevel } = load('src/core/volume.js').core;

describe('amplitudeToLevel', () => {
  it('maps full scale to 15 and silence to 0', () => {
    expect(amplitudeToLevel(1)).toBe(15);
    expect(amplitudeToLevel(0)).toBe(0);
  });
  it('uses ~3 dB per step', () => {
    expect(amplitudeToLevel(0.5)).toBe(13);      // -6 dB
    expect(amplitudeToLevel(0.7079)).toBe(14);   // -3 dB
  });
  it('clamps very quiet values to 0', () => {
    expect(amplitudeToLevel(1e-4)).toBe(0);
  });
  it('is monotonic non-decreasing', () => {
    let prev = 0;
    for (let a = 0; a <= 1; a += 0.001) {
      const l = amplitudeToLevel(a);
      expect(l).toBeGreaterThanOrEqual(prev);
      prev = l;
    }
  });
});

describe('levelToAmplitude', () => {
  it('inverts amplitudeToLevel for levels 1..15', () => {
    expect(levelToAmplitude(0)).toBe(0);
    expect(levelToAmplitude(15)).toBeCloseTo(1, 9);
    for (let l = 1; l <= 15; l++) expect(amplitudeToLevel(levelToAmplitude(l))).toBe(l);
  });
});

describe('import mappings', () => {
  it('maps MOD volumes 0..64 on the log curve, not linearly', () => {
    expect(modVolumeToLevel(64)).toBe(15);
    expect(modVolumeToLevel(0)).toBe(0);
    expect(modVolumeToLevel(32)).toBe(13); // a linear map would give 7 or 8
  });
  it('maps MIDI velocity', () => {
    expect(velocityToLevel(127)).toBe(15);
    expect(velocityToLevel(0)).toBe(0);
  });
});
