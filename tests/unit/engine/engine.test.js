// SPDX-License-Identifier: GPL-3.0-or-later
// Spec: docs/02-architecture.md (engine). REQ: ENG-001, ENG-007
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { renderOffline } = load('src/engine/render.js').engine;
const { toneFrame } = require('../../helpers/frames.js');

const opts = { clock: 1773400, sampleRate: 44100, rate: 50, chipType: 'AY', stereo: 'MONO' };
const silent = () => Uint8Array.from([0, 0, 0, 0, 0, 0, 0, 0x3f, 0, 0, 0, 0, 0, 0xff]);

describe('renderOffline', () => {
  it('produces 1 s of audio for 50 frames at 50 Hz', () => {
    const { left } = renderOffline(Array.from({ length: 50 }, silent), opts);
    expect(left.length).toBe(44100);
  });

  it('is silent when all channels are off', () => {
    const { left } = renderOffline(Array.from({ length: 10 }, silent), opts);
    let max = 0;
    for (let i = 2000; i < left.length; i++) max = Math.max(max, Math.abs(left[i]));
    expect(max).toBeLessThan(1e-3);
  });

  it('plays A4 (period 252) at ~440 Hz', () => {
    const { left } = renderOffline(Array.from({ length: 50 }, () => toneFrame(252)), opts);
    let mean = 0;
    for (const v of left) mean += v;
    mean /= left.length;
    let crossings = 0;
    for (let i = 1; i < left.length; i++) if (left[i - 1] - mean < 0 && left[i] - mean >= 0) crossings++;
    expect(crossings).toBeGreaterThan(430);
    expect(crossings).toBeLessThan(450);
  });

  it('is deterministic', () => {
    const f = Array.from({ length: 20 }, () => toneFrame(300, 12));
    const a = renderOffline(f, opts).left;
    const b = renderOffline(f, opts).left;
    expect(Array.from(a)).toEqual(Array.from(b));
  });

  it('renders YM mode differently from AY on envelope sounds', () => {
    const env = Uint8Array.from([0, 0, 0, 0, 0, 0, 0, 0x3f, 0x10, 0, 0, 0x10, 0x00, 0x0c]);
    const a = renderOffline([env, ...Array(9).fill(env.map((v, i) => (i === 13 ? 0xff : v)))], opts).left;
    const y = renderOffline([env, ...Array(9).fill(env.map((v, i) => (i === 13 ? 0xff : v)))], { ...opts, chipType: 'YM' }).left;
    expect(Array.from(a)).not.toEqual(Array.from(y));
  });
});
