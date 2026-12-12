// SPDX-License-Identifier: GPL-3.0-or-later
// The click measurement of the shipped songs (scripts/measure-clicks.js): a
// measuring tool only. Proves it finds every note start in the register
// frames and that a hard start measures as more of a click than a soft one.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const M = require('../../../scripts/measure-clicks.js');

const frame = (levels, mixer) => [100, 0, 120, 0, 140, 0, 0, mixer === undefined ? 0x38 : mixer, levels[0], levels[1], levels[2], 0, 0, 0xff];

describe('the note starts of a song', () => {
  it('a channel going from silent to sounding is a start; holding on is not', () => {
    const frames = [frame([0, 0, 0]), frame([15, 0, 0]), frame([12, 0, 0]), frame([0, 0, 0]), frame([9, 9, 0])];
    // At 50 frames a second and 44,100 samples a second, frame f starts at f x 882.
    expect(M.onsets(frames, 50)).toEqual([882, 4 * 882, 4 * 882]);
  });
  it('a channel at a level with neither tone nor noise is silent', () => {
    const frames = [frame([15, 0, 0], 0x3f), frame([15, 0, 0], 0x3e)];
    expect(M.onsets(frames, 50)).toEqual([882]);
  });
});

describe('the measures', () => {
  it('a start that jumps measures as more of a click than one that rises', () => {
    const rate = 44100;
    const make = (rise) => {
      const x = new Float32Array(rate);
      for (let i = 4410; i < rate; i++) x[i] = Math.sin((2 * Math.PI * 220 * (i - 4410)) / rate + Math.PI / 2) * Math.min(1, (i - 4410) / Math.max(1, rise));
      return x;
    };
    const hard = M.measureSamples(make(0), [4410]);
    const soft = M.measureSamples(make(441), [4410]);
    expect(hard.onset > soft.onset).toBe(true);
    expect(hard.onsetHf > soft.onsetHf).toBe(true);
  });
});
