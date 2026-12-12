// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-017. Spec: docs/17-hover-help.md section 3.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const {
  FRAME_RATE, AY_CLOCK, frameMs, framesToMs, perSecond, rowsToMs,
  formatDuration, formatSeconds, formatLong, formatRate, explainFrames, toneHz, noteName,
} = load('src/ui/help/units.js').ui.help;

describe('frame timing per machine', () => {
  it('uses the real interrupt rates', () => {
    expect(FRAME_RATE['128k']).toBeCloseTo(3546900 / 70908, 6);
    expect(FRAME_RATE.pentagon).toBeCloseTo(3500000 / 71680, 6);
    expect(FRAME_RATE['48k']).toBeCloseTo(3500000 / 69888, 6);
  });
  it('converts frames to milliseconds', () => {
    expect(frameMs('128k')).toBeCloseTo(19.9915, 3);
    expect(framesToMs(4, '128k')).toBeCloseTo(79.966, 2);
    expect(framesToMs(4, 'pentagon')).toBeCloseTo(81.92, 2);
  });
  it('converts frames to a rate per second', () => {
    expect(perSecond(4, '128k')).toBeCloseTo(12.505, 2);
    expect(perSecond(1, 'pentagon')).toBeCloseTo(48.828, 2);
  });
  it('converts rows at a speed to time', () => {
    expect(rowsToMs(1, 6, '128k')).toBeCloseTo(119.95, 1);
    expect(rowsToMs(16, 6, '128k')).toBeCloseTo(1919.2, 0);
  });
  it('rejects unknown machines', () => {
    expect(() => frameMs('c64')).toThrow();
  });
});

describe('formatting', () => {
  it('formats durations for non-technical readers', () => {
    expect(formatDuration(0.5)).toBe('0.5 ms');
    expect(formatDuration(79.966)).toBe('80 ms');
    expect(formatDuration(999.4)).toBe('999 ms');
    expect(formatDuration(1000)).toBe('1 second');
    expect(formatDuration(1199.5)).toBe('1.2 seconds');
    expect(formatDuration(1919.2)).toBe('1.92 seconds');
  });
  it('formats sub-second values as seconds too', () => {
    expect(formatSeconds(79.966)).toBe('0.08 seconds');
    expect(formatSeconds(1000)).toBe('1 second');
  });
  it('formats rates to at most one decimal', () => {
    expect(formatRate(50.02)).toBe('50');
    expect(formatRate(16.67)).toBe('16.7');
    expect(formatRate(12.505)).toBe('12.5');
  });
});

describe('explainFrames: the hover text for any frame value', () => {
  it('matches the Arpeggio Builder example', () => {
    expect(explainFrames(4, '128k')).toEqual({
      value: '4 frames', time: '80 ms', long: '80 milliseconds (0.08 seconds)', rate: '12.5 a second',
    });
  });
  it('uses the singular for one frame', () => {
    expect(explainFrames(1, '128k').value).toBe('1 frame');
    expect(explainFrames(1, '128k').time).toBe('20 ms');
  });
  it('changes with the target machine', () => {
    expect(explainFrames(4, 'pentagon')).toMatchObject({ time: '82 ms', rate: '12.2 a second' });
  });
});

describe('pitch', () => {
  it('turns a tone period into Hz', () => {
    expect(AY_CLOCK['128k']).toBe(1773400);
    expect(toneHz(4031, AY_CLOCK['128k'])).toBeCloseTo(27.497, 2);
  });
  it('names the nearest note with how far off it is in cents', () => {
    expect(noteName(440)).toEqual({ name: 'A4', cents: 0 });
    expect(noteName(27.5)).toEqual({ name: 'A0', cents: 0 });
    expect(noteName(261.63).name).toBe('C4');
    expect(noteName(toneHz(4031, AY_CLOCK['128k']))).toEqual({ name: 'A0', cents: 0 });
  });
});

describe('edges', () => {
  it('takes the names the song model uses for the machines', () => {
    expect(frameMs('ZX128')).toBe(frameMs('128k'));
    expect(frameMs('PENTAGON')).toBe(frameMs('pentagon'));
  });
  it('the Pentagon has its own chip clock', () => {
    expect(AY_CLOCK.pentagon).toBe(1750000);
  });
  it('a time that rounds to a second is worded in seconds, and one that rounds to 1 ms in whole milliseconds', () => {
    expect(formatDuration(999.6)).toBe('1 second');
    expect(formatDuration(0.97)).toBe('1 ms');
    expect(formatDuration(0)).toBe('0 ms');
  });
  it('a very short time never reads as 0 seconds', () => {
    expect(formatSeconds(0.5)).toBe('0.0005 seconds');
    expect(formatSeconds(0)).toBe('0 seconds');
  });
  it('gives both forms under a second and seconds alone from a second up', () => {
    expect(formatLong(0.5)).toBe('0.5 milliseconds (0.0005 seconds)');
    expect(formatLong(1)).toBe('1 millisecond (0.001 seconds)');
    expect(formatLong(1919.2)).toBe('1.92 seconds');
  });
  it('says sharp as cents above zero and flat as cents below, and never -0', () => {
    expect(noteName(445)).toEqual({ name: 'A4', cents: 20 });
    expect(noteName(435)).toEqual({ name: 'A4', cents: -20 });
    expect(Object.is(noteName(439.99).cents, 0)).toBe(true);
    expect(noteName(277.18).name).toBe('C#4');
  });
  it('refuses what is not a number', () => {
    expect(() => framesToMs('4', '128k')).toThrow();
    expect(() => perSecond(0, '128k')).toThrow();
    expect(() => noteName(0)).toThrow();
  });
});
