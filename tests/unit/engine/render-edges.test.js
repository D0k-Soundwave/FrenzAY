// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: ENG-001, ENG-004, ENG-007, ENG-010. The offline renderer beyond the
// main engine test: frame timing at real machine rates, stereo modes,
// headroom, more than one chip, sample rates, bad input.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { renderOffline, renderOfflineChips, pansFor, levelsFor, mostASideReceives, headroomGain, mixerOptions,
  DEFAULT_STEREO, HEADROOM_GAIN, FILTER_ABS_SUM, Ayumi } = load('src/engine/render.js').engine;
const { toneFrame, randomFrames } = require('../../helpers/frames.js');

const opts = { clock: 1773400, sampleRate: 44100, rate: 50, chipType: 'AY', stereo: 'MONO' };
const peak = (a, from = 0) => { let m = 0; for (let i = from; i < a.length; i++) m = Math.max(m, Math.abs(a[i])); return m; };
const energy = (a) => { let s = 0; for (const v of a) s += v * v; return s; };
// Three tones at full volume: A, B and C all sounding.
const chord = () => Uint8Array.from([252, 0, 200, 0, 126, 0, 0, 0x38, 15, 15, 15, 0, 0, 0xff]);
// One tone on one channel (0, 1 or 2), the others silent.
const solo = (ch) => {
  const r = [0, 0, 0, 0, 0, 0, 0, 0x3f & ~(1 << ch), 0, 0, 0, 0, 0, 0xff];
  r[ch * 2] = 252;
  r[8 + ch] = 15;
  return Uint8Array.from(r);
};

describe('frame timing', () => {
  it('uses the real frame rate: 500 frames on a 128K and on a Pentagon', () => {
    const frames = Array.from({ length: 500 }, () => toneFrame(252));
    // 500 frames at 50.0212 a second is 9.99576 s; at 48.828 it is 10.24 s.
    expect(renderOffline(frames, { ...opts, rate: 50.0212 }).left.length).toBe(Math.round(500 * 44100 / 50.0212));
    expect(renderOffline(frames, { ...opts, rate: 48.828 }).left.length).toBe(Math.round(500 * 44100 / 48.828));
  });

  it('does not drift when a frame is not a whole number of samples', () => {
    // 44100 / 48.828 = 903.17 samples a frame: boundaries are placed from the
    // start of the song, so a register change lands within one sample of
    // where it belongs however long the song is.
    const frames = Array.from({ length: 1000 }, (_, i) => (i < 999 ? Uint8Array.from([0, 0, 0, 0, 0, 0, 0, 0x3f, 0, 0, 0, 0, 0, 0xff]) : toneFrame(100)));
    const { left } = renderOffline(frames, { ...opts, rate: 48.828 });
    const start = Math.round(999 * 44100 / 48.828);
    expect(peak(left.subarray(0, start - 200), 3000)).toBeLessThan(1e-3);
    expect(peak(left.subarray(start))).toBeGreaterThan(0.05);
  });

  it('gives no samples for no frames', () => {
    expect(renderOffline([], opts).left.length).toBe(0);
  });

  it('returns left, right and the sample rate, as 32-bit samples', () => {
    const r = renderOffline([toneFrame(252)], opts);
    expect(r.left instanceof Float32Array && r.right instanceof Float32Array).toBe(true);
    expect(r.right.length).toBe(r.left.length);
    expect(r.sampleRate).toBe(44100);
  });
});

describe('stereo modes (ENG-004)', () => {
  const render = (stereo, ch, extra) => renderOffline(Array.from({ length: 10 }, () => solo(ch)), { ...opts, stereo, ...(extra || {}) });

  it('mono puts every channel equally on both sides', () => {
    for (const ch of [0, 1, 2]) {
      const { left, right } = render('MONO', ch);
      expect(Array.from(left)).toEqual(Array.from(right));
      expect(energy(left)).toBeGreaterThan(1);
    }
  });

  it('ABC: A on the left, B in the centre, C on the right', () => {
    const a = render('ABC', 0), b = render('ABC', 1), c = render('ABC', 2);
    expect(energy(a.right)).toBe(0);
    expect(energy(a.left)).toBeGreaterThan(1);
    expect(Array.from(b.left)).toEqual(Array.from(b.right));
    expect(energy(c.left)).toBe(0);
    expect(energy(c.right)).toBeGreaterThan(1);
  });

  it('ACB: A on the left, C in the centre, B on the right', () => {
    const a = render('ACB', 0), b = render('ACB', 1), c = render('ACB', 2);
    expect(energy(a.right)).toBe(0);
    expect(energy(b.left)).toBe(0);
    expect(energy(b.right)).toBeGreaterThan(1);
    expect(Array.from(c.left)).toEqual(Array.from(c.right));
  });

  it('a narrower width moves A and C towards the centre', () => {
    expect(pansFor('ABC')).toEqual([0, 0.5, 1]);
    expect(pansFor('ABC', 0.5)).toEqual([0.25, 0.5, 0.75]);
    expect(pansFor('ABC', 0)).toEqual([0.5, 0.5, 0.5]);
    expect(pansFor('ACB', 1)).toEqual([0, 1, 0.5]);
    const half = render('ABC', 0, { stereoWidth: 0.5 });
    expect(energy(half.right)).toBeGreaterThan(0);
    expect(energy(half.left)).toBeGreaterThan(energy(half.right));
  });

  it('ACB is the default: with no spread given, B is on the right and C in the centre', () => {
    const { stereo, ...noStereo } = opts;
    expect(stereo).toBe('MONO');
    const render1 = (ch) => renderOffline(Array.from({ length: 5 }, () => solo(ch)), noStereo);
    const a = render1(0), b = render1(1), c = render1(2);
    expect(energy(a.right)).toBe(0);
    expect(energy(b.left)).toBe(0);
    expect(energy(b.right)).toBeGreaterThan(0);
    expect(Array.from(c.left)).toEqual(Array.from(c.right));
    expect(energy(c.left)).toBeGreaterThan(0);
    expect(DEFAULT_STEREO).toBe('ACB');
    expect(pansFor()).toEqual(pansFor('ACB'));
  });

});

// The centre channel plays in both sides at the same level as a side
// channel plays in its one side (ENG-004).
describe('the level of each channel in each side (ENG-004)', () => {
  const render = (stereo, ch, extra) => renderOffline(Array.from({ length: 10 }, () => solo(ch)), { ...opts, stereo, ...(extra || {}) });
  const same = (x, y) => expect(Array.from(x)).toEqual(Array.from(y));
  const silent = (x) => expect(energy(x)).toBe(0);
  // Every sample of x is `times` the same sample of y (to the accuracy of the samples).
  const scaled = (x, y, times, what) => {
    let worst = 0;
    for (let i = 0; i < x.length; i++) worst = Math.max(worst, Math.abs(x[i] - times * y[i]));
    expect(worst, what).toBeLessThan(1e-6);
    expect(energy(y), what).toBeGreaterThan(0.5);
  };

  it('the levels, mode by mode: a side channel is 1 in its side and 0 in the other, the centre is 1 in both', () => {
    expect(levelsFor('ACB')).toEqual({ left: [1, 0, 1], right: [0, 1, 1] });
    expect(levelsFor('ABC')).toEqual({ left: [1, 1, 0], right: [0, 1, 1] });
    expect(levelsFor('MONO')).toEqual({ left: [1, 1, 1], right: [1, 1, 1] });
    expect(levelsFor()).toEqual(levelsFor('ACB'));
    expect(mixerOptions({ ...opts, stereo: 'ACB' }, 1).levels).toEqual({ left: [1, 0, 1], right: [0, 1, 1] });
  });

  it('ACB in sound: C in the centre is as loud in each side as A is in the left and B in the right', () => {
    const a = render('ACB', 0), b = render('ACB', 1), c = render('ACB', 2);
    silent(a.right);
    silent(b.left);
    expect(energy(a.left)).toBeGreaterThan(0.5);
    // The same tone at the same volume: the samples are the same, not just close.
    same(c.left, a.left);
    same(c.right, b.right);
    same(c.left, c.right);
  });

  it('ABC in sound: B in the centre is as loud in each side as A is in the left and C in the right', () => {
    const a = render('ABC', 0), b = render('ABC', 1), c = render('ABC', 2);
    silent(a.right);
    silent(c.left);
    expect(energy(a.left)).toBeGreaterThan(0.5);
    same(b.left, a.left);
    same(b.right, c.right);
    same(b.left, b.right);
  });

  it('a narrower width: the far side rises towards full, the near side stays at full', () => {
    expect(levelsFor('ABC', 0.5)).toEqual({ left: [1, 1, 0.5], right: [0.5, 1, 1] });
    expect(levelsFor('ACB', 0.5)).toEqual({ left: [1, 0.5, 1], right: [0.5, 1, 1] });
    expect(levelsFor('ACB', 0.25).left[1]).toBeCloseTo(0.75, 12);
    expect(levelsFor('ACB', 0.25).left[0]).toBe(1);
    for (const stereo of ['ABC', 'ACB']) expect(levelsFor(stereo, 0)).toEqual({ left: [1, 1, 1], right: [1, 1, 1] });
    // In sound, at half width: A's far side is half its near side, and the
    // centre channel is still as loud in each side as A is in its own.
    const a = render('ACB', 0, { stereoWidth: 0.5 }), c = render('ACB', 2, { stereoWidth: 0.5 });
    scaled(a.right, a.left, 0.5, 'far side');
    same(c.left, a.left);
    same(c.left, c.right);
  });

  it('at width 0 every channel is in both sides alike, and the sound is the mono sound', () => {
    for (const ch of [0, 1, 2]) {
      const mono = render('MONO', ch);
      for (const stereo of ['ABC', 'ACB']) {
        const zero = render(stereo, ch, { stereoWidth: 0 });
        same(zero.left, mono.left);
        same(zero.right, mono.left);
      }
    }
  });

  it('mono: all three channels are equal, and both sides are the same', () => {
    const a = render('MONO', 0), b = render('MONO', 1), c = render('MONO', 2);
    same(a.left, a.right);
    same(b.left, a.left);
    same(c.left, a.left);
  });

  it('mono: one channel is at two thirds of its level in a stereo side, because three share the one output', () => {
    scaled(render('MONO', 0).left, render('ACB', 0).left, 2 / 3, 'mono against a side');
    expect(headroomGain(levelsFor('MONO')) / headroomGain(levelsFor('ACB'))).toBeCloseTo(2 / 3, 12);
  });
});

describe('headroom', () => {
  it('the most a side receives: 2 channels in stereo, 3 in mono, 3 less the width in between', () => {
    expect(mostASideReceives(levelsFor('ACB'))).toBe(2);
    expect(mostASideReceives(levelsFor('ABC'))).toBe(2);
    expect(mostASideReceives(levelsFor('MONO'))).toBe(3);
    expect(mostASideReceives(levelsFor('ACB', 0))).toBe(3);
    expect(mostASideReceives(levelsFor('ABC', 0.5))).toBe(2.5);
    expect(mostASideReceives(levelsFor('ACB', 0.25))).toBeCloseTo(2.75, 12);
  });

  it('the gain follows from it, and is what the mixer is given', () => {
    expect(headroomGain(levelsFor('ACB'))).toBeCloseTo(1 / (2 * FILTER_ABS_SUM), 12);
    expect(headroomGain(levelsFor('ACB'))).toBeCloseTo(0.2818, 4);
    expect(headroomGain(levelsFor('MONO'))).toBeCloseTo(1 / (3 * FILTER_ABS_SUM), 12);
    expect(headroomGain(levelsFor('MONO'))).toBeCloseTo(0.1879, 4);
    expect(headroomGain(levelsFor('ABC', 0.5))).toBeCloseTo(1 / (2.5 * FILTER_ABS_SUM), 12);
    expect(HEADROOM_GAIN).toBe(headroomGain(levelsFor('ACB')));
    for (const [stereo, stereoWidth] of [['ACB', 1], ['ABC', 1], ['MONO', 1], ['ACB', 0.3], ['ABC', 0]]) {
      expect(mixerOptions({ ...opts, stereo, stereoWidth }, 1).gain).toBe(headroomGain(levelsFor(stereo, stereoWidth)));
      expect(mixerOptions({ ...opts, stereo, stereoWidth }, 3).gain).toBe(headroomGain(levelsFor(stereo, stereoWidth)) / 3);
    }
  });

  it('three channels at full volume never pass full scale, at any width', () => {
    for (const stereo of ['ABC', 'ACB']) {
      for (const stereoWidth of [0, 0.1, 0.5, 0.9, 1]) {
        const { left, right } = renderOffline(Array.from({ length: 50 }, chord), { ...opts, stereo, stereoWidth });
        expect(peak(left), `${stereo} ${stereoWidth} left`).toBeLessThanOrEqual(1);
        expect(peak(right), `${stereo} ${stereoWidth} right`).toBeLessThanOrEqual(1);
        expect(peak(left)).toBeGreaterThan(0.1);
      }
    }
  });

  it('2,000 frames of random register values never pass full scale at a narrow width', () => {
    for (const [stereo, stereoWidth, seed] of [['ACB', 0, 4], ['ABC', 0.5, 5], ['ACB', 0.75, 6]]) {
      const frames = randomFrames(2000, seed).map((f) => { f[8] |= 15; f[9] |= 15; f[10] |= 15; return f; });
      const { left, right } = renderOffline(frames, { ...opts, stereo, stereoWidth });
      expect(peak(left), `${stereo} ${stereoWidth} left`).toBeLessThanOrEqual(1);
      expect(peak(right), `${stereo} ${stereoWidth} right`).toBeLessThanOrEqual(1);
      expect(peak(left)).toBeGreaterThan(0.2);
    }
  });

  it('three channels at full volume never pass full scale, in any mode', () => {
    for (const stereo of ['MONO', 'ABC', 'ACB']) {
      for (const chipType of ['AY', 'YM']) {
        const { left, right } = renderOffline(Array.from({ length: 50 }, chord), { ...opts, stereo, chipType });
        expect(peak(left), `${stereo} ${chipType} left`).toBeLessThanOrEqual(1);
        expect(peak(right), `${stereo} ${chipType} right`).toBeLessThanOrEqual(1);
      }
    }
  });

  it('the gain is one over the most the output can ever reach', () => {
    // 2 (the most a side receives in stereo: a side channel and the centre
    // one, both at full level) times the sum of the sizes of the output
    // filter's taps, about 1.774.
    expect(FILTER_ABS_SUM).toBeCloseTo(1.7742385746, 9);
    expect(HEADROOM_GAIN).toBeCloseTo(1 / (2 * FILTER_ABS_SUM), 12);
  });

  it('2,000 frames of random register values never pass full scale', () => {
    for (const [stereo, chipType, seed] of [['ABC', 'AY', 1], ['MONO', 'YM', 2], ['ACB', 'AY', 3]]) {
      const frames = randomFrames(2000, seed).map((f) => { f[8] |= 15; f[9] |= 15; f[10] |= 15; return f; });
      const { left, right } = renderOffline(frames, { ...opts, stereo, chipType });
      expect(peak(left), `${stereo} left`).toBeLessThanOrEqual(1);
      expect(peak(right), `${stereo} right`).toBeLessThanOrEqual(1);
      // And the test is not passing on silence.
      expect(peak(left)).toBeGreaterThan(0.2);
    }
  });

  it('a single full-volume tone comes out at the level the gain predicts', () => {
    // One channel is a square wave from 0 to 1. With the steady offset
    // removed that is +/- 0.5, times the gain. In mono (gain 0.188) that is
    // about 0.094 of full scale; in a stereo side (gain 0.282) about 0.141;
    // a little more with the filter's ringing. (Quiet on purpose: see
    // headroomGain.)
    const frames = Array.from({ length: 20 }, () => toneFrame(252));
    const mono = peak(renderOffline(frames, opts).left, 3000);
    const monoGain = headroomGain(levelsFor('MONO'));
    expect(mono).toBeGreaterThanOrEqual(0.5 * monoGain);
    expect(mono).toBeLessThan(0.5 * monoGain * FILTER_ABS_SUM);
    expect(mono).toBeGreaterThan(0.09);
    expect(mono).toBeLessThan(0.12);
    const side = peak(renderOffline(frames, { ...opts, stereo: 'ACB' }).left, 3000);
    expect(side).toBeGreaterThanOrEqual(0.5 * HEADROOM_GAIN);
    expect(side).toBeLessThan(0.5 * HEADROOM_GAIN * FILTER_ABS_SUM);
    expect(side).toBeGreaterThan(0.14);
    expect(side).toBeLessThan(0.18);
  });
});

describe('more than one chip', () => {
  it('two chips are mixed, each at half the level, and still fit', () => {
    const one = Array.from({ length: 20 }, chord);
    const single = renderOffline(one, opts);
    const double = renderOfflineChips([one, one], opts);
    expect(double.left.length).toBe(single.left.length);
    // Two identical chips at half level each equal one chip.
    for (let i = 0; i < single.left.length; i += 97) expect(double.left[i]).toBeCloseTo(single.left[i], 6);
    expect(peak(renderOfflineChips([one, one, one], { ...opts, stereo: 'ABC' }).left)).toBeLessThanOrEqual(1);
  });

  it('takes a chip type per chip', () => {
    const env = Uint8Array.from([0, 0, 0, 0, 0, 0, 0, 0x3f, 0x10, 0, 0, 0x10, 0x00, 0x0c]);
    const frames = Array.from({ length: 10 }, () => env);
    const ay = renderOfflineChips([frames, frames], { ...opts, chipType: ['AY', 'AY'] }).left;
    const mixed = renderOfflineChips([frames, frames], { ...opts, chipType: ['AY', 'YM'] }).left;
    expect(Array.from(ay)).not.toEqual(Array.from(mixed));
  });

  it('refuses chips with different numbers of frames', () => {
    expect(() => renderOfflineChips([[chord()], [chord(), chord()]], opts)).toThrow(RangeError);
    expect(() => renderOfflineChips([], opts)).toThrow(TypeError);
  });
});

describe('sample rates and machines', () => {
  it.each([[44100], [48000], [96000]])('plays A4 at about 440 Hz at %i samples a second', (sampleRate) => {
    const { left } = renderOffline(Array.from({ length: 50 }, () => toneFrame(252)), { ...opts, sampleRate });
    expect(left.length).toBe(sampleRate);
    let crossings = 0;
    for (let i = left.length >> 1; i < left.length; i++) if (left[i - 1] < 0 && left[i] >= 0) crossings++;
    // Half a second of 439.83 Hz is 220 cycles.
    expect(crossings).toBeGreaterThanOrEqual(219);
    expect(crossings).toBeLessThanOrEqual(221);
  });

  it('the same period sounds lower on a Pentagon clock', () => {
    const count = (clock) => {
      const { left } = renderOffline(Array.from({ length: 100 }, () => toneFrame(100)), { ...opts, clock });
      let c = 0;
      for (let i = 44100; i < left.length; i++) if (left[i - 1] < 0 && left[i] >= 0) c++;
      return c;
    };
    // 1773400 / 1600 = 1108.4 Hz; 1750000 / 1600 = 1093.75 Hz.
    expect(count(1773400)).toBeGreaterThan(count(1750000));
  });

  it('refuses a sample rate too low to carry the chip', () => {
    expect(() => new Ayumi({ clock: 1773400, sampleRate: 22050 })).toThrow(RangeError);
    expect(() => renderOffline([chord()], { ...opts, sampleRate: 22050 })).toThrow(RangeError);
  });
});

describe('bad input', () => {
  it('is refused with a clear error', () => {
    expect(() => renderOffline('nope', opts)).toThrow(TypeError);
    expect(() => renderOffline([Uint8Array.from([1, 2, 3])], opts)).toThrow(RangeError);
    expect(() => renderOffline([chord()], { ...opts, rate: 0 })).toThrow(RangeError);
    expect(() => renderOffline([chord()], { ...opts, sampleRate: 0 })).toThrow(RangeError);
    expect(() => renderOffline([chord()], { ...opts, stereo: 'SURROUND' })).toThrow(RangeError);
    expect(() => renderOffline([chord()], { ...opts, stereoWidth: 2 })).toThrow(RangeError);
    expect(() => renderOffline([chord()], { ...opts, chipType: 'SID' })).toThrow(RangeError);
    expect(() => new Ayumi({ clock: 0, sampleRate: 44100 })).toThrow(RangeError);
  });

  it('accepts plain lists as well as byte arrays for a frame', () => {
    const asList = renderOffline([Array.from(chord())], opts).left;
    const asBytes = renderOffline([chord()], opts).left;
    expect(Array.from(asList)).toEqual(Array.from(asBytes));
  });
});
