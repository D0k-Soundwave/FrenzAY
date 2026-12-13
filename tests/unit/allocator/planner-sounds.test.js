// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-012, SND-015, VCH-010, ENG-004. The sounds of the library as the
// planner plays them (Simple slice 5; docs/design/presets/real-instruments.md
// section 3 and chip-classics.md): the buzz (the chip's hardware envelope)
// tuned to the note, a ratio or a detune, a tone layer before it; chord
// patterns, pitch moves, slides, glides, gating and a fixed pitch; and the
// one buzz, frame by frame (planner-rules.md section 2): the Bass first,
// then the Chords, then the Tune, then the Echo, a part that loses it
// playing its sound's Lite version, every such frame listed.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/allocator/planner.js');
const { plan } = App.allocator;
const core = App.core;

const ENV = 0x10;
const toneOn = (r, c) => (r[7] & (1 << c)) === 0;
const noiseOn = (r, c) => (r[7] & (8 << c)) === 0;
const period = (r, c) => r[2 * c] | (r[2 * c + 1] << 8);
const envPeriod = (r) => r[11] | (r[12] << 8);
const clock = core.CLOCKS.ZX128;
const tp = (midi, cents) => core.periodForFrequency(core.noteToFrequency(midi + (cents || 0) / 100), clock);

const one = (part, sound, notes, length) => {
  const parts = {};
  parts[part] = part === 'chords'
    ? { sound, chords: notes.map((n) => ({ notes: n.notes, on: n.on, off: n.off })) }
    : { sound, notes };
  return plan({ machine: 'ZX128', length: length || 40, parts });
};
const CH = { tune: 0, chords: 1, bass: 2 };

describe('a buzz sound (real-instruments.md 3: "B8 follows")', () => {
  const SAW_BASS = { volume: 'F', buzz: { shape: 8 }, lite: { volume: 'FEDDCC|C', fade: 2 } };

  it('plays the buzz in tune with the note, its shape written at the note\'s start only, and no tone', () => {
    const r = one('bass', SAW_BASS, [{ note: 36, on: 0, off: 20 }]);
    const f = r.frames;
    expect(f[0][8 + CH.bass]).toBe(ENV);
    expect(envPeriod(f[0])).toBe(core.envelopePeriodForNote(tp(36)));
    expect(f[0][13]).toBe(8);
    expect(f[1][13]).toBe(0xFF);
    expect(toneOn(f[5], CH.bass)).toBe(false);
    // Cut at the note's end: nothing after it.
    expect(f[20][8 + CH.bass]).toBe(0);
    expect(r.report.decisions.filter((d) => d.what === 'lite')).toEqual([]);
  });

  it('with the tone on, a ratio (an octave down is 2) and a detune in periods', () => {
    // A saw: 424 / 16 x 2 is 53, in tune an octave down. (This test once
    // used the triangle, shape 10, at this period: that played two octaves
    // down, the triangle's period being half a saw's for the same note.)
    const s = { volume: 'F', buzz: { shape: 8, tone: true, ratio: 2, detune: 1 }, lite: { volume: 'D' } };
    const f = one('tune', s, [{ note: 60, on: 0, off: 10 }]).frames;
    expect(toneOn(f[2], CH.tune)).toBe(true);
    expect(period(f[2], CH.tune)).toBe(tp(60));
    // The ratio applies to the note's own period, rounded once: 424 / 16 x 2
    // is 53, in tune an octave down (rounding to 27 first made it 54, 33
    // cents flat).
    expect(envPeriod(f[2])).toBe(Math.round(tp(60) / 16 * 2) + 1);
    expect(f[0][13]).toBe(8);
  });

  it('a ratio under 1 is rounded once too: a saw (shape 8) an octave up is in tune', () => {
    // Once a triangle at ratio 1/2, read as "at the note": a triangle's
    // period is half a saw's, so a saw at 1/2 is the same period.
    const s = { volume: 'F', buzz: { shape: 8, ratio: 0.5 }, lite: { volume: 'D' } };
    [36, 41].forEach((note) => {
      const f = one('tune', s, [{ note, on: 0, off: 10 }]).frames;
      const want = tp(note) / 32;
      expect(envPeriod(f[2])).toBe(Math.round(want));
      expect(Math.abs(1200 * Math.log2(envPeriod(f[2]) / want)) < 70).toBe(true);
    });
  });

  it('a tone layer before the buzz: its levels first, then the buzz from that frame, then the tone\'s fade after the note', () => {
    // The Violin: frames 0 to 3 tone only, 579B; then the buzz; fade 1 on the tone.
    const violin = { volume: '579B', fade: 1, buzz: { shape: 12, tone: true, from: 4 }, lite: { volume: '579BCD|D', fade: 2 } };
    // A4 (69): G4 (67), where this test once played, is past the buzz
    // tuning limit for a saw (its period 33 cents out), so it plays the Lite.
    const f = one('tune', violin, [{ note: 69, on: 0, off: 10 }], 30).frames;
    expect([0, 1, 2, 3].map((a) => f[a][8])).toEqual([5, 7, 9, 11]);
    expect(f[4][8]).toBe(ENV);
    expect(f[4][13]).toBe(12);
    expect(f[9][8]).toBe(ENV);
    // After the note: the tone falls from B, one step a frame.
    expect([10, 11, 12].map((a) => f[a][8])).toEqual([10, 9, 8]);
  });

  it('until a frame (the Buzz pluck bass): the buzz first, then the tone from its levels', () => {
    const pluck = { volume: 'FFFFFF9876|5', fade: 2, buzz: { shape: 8, until: 6 }, lite: { volume: 'FEDDCC9876|5', fade: 2 } };
    const f = one('bass', pluck, [{ note: 36, on: 0, off: 20 }]).frames;
    expect(f[5][10]).toBe(ENV);
    expect([6, 7, 8, 9, 10, 11].map((a) => f[a][10])).toEqual([9, 8, 7, 6, 5, 5]);
    expect(toneOn(f[7], CH.bass)).toBe(true);
  });

  it('a buzz sound needs a Lite version without a buzz', () => {
    expect(() => one('tune', { volume: 'F', buzz: { shape: 8 } }, [{ note: 60, on: 0, off: 4 }])).toThrow(/Lite/);
    expect(() => one('tune', { volume: 'F', buzz: { shape: 8 }, lite: { volume: 'F', buzz: { shape: 8 } } }, [{ note: 60, on: 0, off: 4 }])).toThrow(/Lite/);
    // Every code 0 to 15 is a shape since the buzz that plays once (one-shot-buzz spec 2.3, 13 December
    // 2026): code 3 is refused for want of its seconds, and a code past 15 for its shape.
    expect(() => one('tune', { volume: 'F', buzz: { shape: 3 }, lite: { volume: 'F' } }, [{ note: 60, on: 0, off: 4 }])).toThrow(/seconds/);
    expect(() => one('tune', { volume: 'F', buzz: { shape: 16 }, lite: { volume: 'F' } }, [{ note: 60, on: 0, off: 4 }])).toThrow(/shape/);
  });
});

describe('the one buzz, frame by frame (planner-rules.md 2)', () => {
  const buzz = (shape) => ({ volume: 'F', buzz: { shape, tone: true }, lite: { volume: 'C|C' } });
  const input = (o) => ({
    machine: 'ZX128', length: 30,
    parts: {
      // Notes whose buzz is within the tuning limit for every shape used
      // (C5 and the C major chord were past it once the limit came in).
      tune: { sound: o.tune, notes: [{ note: 69, on: 0, off: 20 }] },
      chords: o.chords ? { sound: o.chords, chords: [{ notes: [62, 65, 69], on: 0, off: 20 }] } : undefined,
      bass: o.bass ? { sound: o.bass, notes: [{ note: 36, on: 10, off: 30 }] } : undefined,
    },
  });

  it('the Bass keeps it; the Tune plays its Lite version while both sound, and has the buzz back when the Bass is silent', () => {
    const r = plan(input({ tune: buzz(10), bass: buzz(8) }));
    const f = r.frames;
    expect(f[5][8]).toBe(ENV);                 // the Tune alone: its buzz
    expect(f[12][10]).toBe(ENV);               // the Bass from frame 10
    expect(f[12][8]).toBe(12);                 // the Tune's Lite: level C
    expect(toneOn(f[12], CH.tune)).toBe(true);
    expect(envPeriod(f[12])).toBe(core.envelopePeriodForNote(tp(36)));
    const lite = r.report.decisions.filter((d) => d.what === 'lite');
    expect(lite).toEqual([{ part: 'tune', what: 'lite', channel: 0, frames: [10, 19], to: 'bass' }]);
  });

  it('the Chords before the Tune; the shape is written again when the buzz changes hands', () => {
    const r = plan(input({ tune: buzz(10), chords: buzz(12) }));
    const f = r.frames;
    expect(f[3][9]).toBe(ENV);
    expect(f[3][8]).toBe(12);
    expect(f[0][13]).toBe(12);
    expect(r.report.decisions.filter((d) => d.what === 'lite').map((d) => [d.part, d.to])).toEqual([['tune', 'chords']]);
    // The Bass takes it at frame 10: the shape is written again, the Chords play Lite.
    const both = plan(input({ tune: buzz(10), chords: buzz(12), bass: buzz(8) }));
    expect(both.frames[10][13]).toBe(8);
    expect(both.frames[12][9]).toBe(12);
  });

  it('a tone sound is never touched by the buzz', () => {
    const plain = plan(input({ tune: { volume: 'C|C' }, bass: buzz(8) }));
    expect(plain.frames[12][8]).toBe(12);
    expect(plain.report.decisions.filter((d) => d.what === 'lite')).toEqual([]);
  });
});

describe('chord patterns, pitch moves and gating (real-instruments.md 3)', () => {
  it('a chord pattern on one note: the note and the pattern\'s steps in turn, at its speed', () => {
    const s = { volume: 'F|F', arp: { steps: [0, 4, 7], speed: 2 } };
    const f = one('tune', s, [{ note: 60, on: 0, off: 20 }]).frames;
    expect([0, 1, 2, 3, 4, 5, 6].map((a) => period(f[a], 0))).toEqual([tp(60), tp(60), tp(64), tp(64), tp(67), tp(67), tp(60)]);
  });

  it('a chord pattern for the first frames only (the Bell)', () => {
    const s = { volume: 'F|F', arp: { steps: [0, 24], speed: 1, frames: 4 } };
    const f = one('tune', s, [{ note: 72, on: 0, off: 20 }]).frames;
    expect([0, 1, 2, 3, 4, 5].map((a) => period(f[a], 0))).toEqual([tp(72), tp(96), tp(72), tp(96), tp(72), tp(72)]);
  });

  it('the Chords play their own chord\'s notes, at the sound\'s chord-pattern speed', () => {
    const s = { volume: 'F|F', arp: { steps: [0, 4, 7], speed: 3 } };
    const f = one('chords', s, [{ notes: [57, 60, 64], on: 0, off: 20 }]).frames;
    expect([0, 2, 3, 6].map((a) => period(f[a], 1))).toEqual([tp(57), tp(57), tp(60), tp(64)]);
  });

  it('pitch steps on the first frames, the last one held (+12 on frame 0)', () => {
    const f = one('tune', { volume: 'F|F', pitch: [12, 0] }, [{ note: 60, on: 0, off: 10 }]).frames;
    expect([0, 1, 5].map((a) => period(f[a], 0))).toEqual([tp(72), tp(60), tp(60)]);
  });

  it('a slide in: the note starts some cents away and reaches its pitch over some frames', () => {
    const f = one('tune', { volume: 'F|F', slide: { cents: -100, frames: 4 } }, [{ note: 60, on: 0, off: 10 }]).frames;
    expect([0, 2, 4].map((a) => period(f[a], 0))).toEqual([tp(60, -100), tp(60, -50), tp(60)]);
  });

  it('a glide: from the last note to the next over some frames', () => {
    const f = one('tune', { volume: 'F|F', glide: 4 }, [{ note: 60, on: 0, off: 10 }, { note: 64, on: 10, off: 20 }], 20).frames;
    expect(period(f[0], 0)).toBe(tp(60));
    expect([10, 12, 14].map((a) => period(f[a], 0))).toEqual([tp(60), tp(62), tp(64)]);
  });

  it('gating: the tone on some frames and silent on others, repeating (the Thin lead)', () => {
    const f = one('tune', { volume: 'F|F', gate: { on: 1, off: 2 } }, [{ note: 60, on: 0, off: 10 }]).frames;
    expect([0, 1, 2, 3, 4, 5, 6].map((a) => f[a][8])).toEqual([15, 0, 0, 15, 0, 0, 15]);
  });

  it('a fixed pitch ignores the note, and hiss on every frame (the Metallic hit)', () => {
    const f = one('tune', { volume: 'FC964', hz: 3000, noise: { period: 2, all: true } }, [{ note: 40, on: 0, off: 10 }]).frames;
    expect(period(f[0], 0)).toBe(core.periodForFrequency(3000, clock));
    expect(noiseOn(f[3], 0)).toBe(true);
    expect(f[3][6]).toBe(2);
  });

  it('the tone off on some frames or all of them: hiss alone (a hi-hat taken from a song)', () => {
    const all = one('tune', { volume: 'C61|0', noise: { period: 1, all: true }, toneOff: { all: true } }, [{ note: 60, on: 0, off: 10 }]).frames;
    expect(toneOn(all[0], 0)).toBe(false);
    expect(noiseOn(all[0], 0)).toBe(true);
    expect(all[0][8]).toBe(12);
    const some = one('tune', { volume: 'F|F', noise: { period: 3, frames: [0, 1] }, toneOff: { frames: [0, 1] } }, [{ note: 60, on: 0, off: 10 }]).frames;
    expect([0, 1, 2].map((a) => toneOn(some[a], 0))).toEqual([false, false, true]);
    expect(core.soundErrors({ volume: 'F', toneOff: { all: true } })).toEqual([]);
    expect(core.soundErrors({ volume: 'F', toneOff: { frames: [] } }).length).toBe(1);
  });

  it('a sound is checked: core.soundErrors names what is wrong, and the planner refuses it', () => {
    expect(core.soundErrors({ volume: 'F' })).toEqual([]);
    expect(core.soundErrors({ volume: 'FX' }).length).toBe(1);
    expect(core.soundErrors({ volume: 'F', arp: { steps: [], speed: 1 } }).length).toBe(1);
    expect(core.soundErrors({ volume: 'F', gate: { on: 0, off: 1 } }).length).toBe(1);
    expect(core.soundErrors({ volume: 'F', pitch: ['x'] }).length).toBe(1);
    expect(core.soundErrors({ volume: 'F', buzz: { shape: 8, ratio: 0 }, lite: { volume: 'F' } }).length).toBe(1);
    expect(core.soundErrors({ volume: 'F', noise: { period: 40, frames: [0] } }).length).toBe(1);
    expect(() => one('tune', { volume: 'F', slide: { cents: 'a', frames: 2 } }, [{ note: 60, on: 0, off: 4 }])).toThrow();
  });
});

describe('a note\'s own movement, as set by ear (batch 07)', () => {
  const plain = { volume: 'F|F' };
  const noteWith = (moves) => one('tune', plain, [{ note: 60, on: 0, off: 20, moves }]).frames;
  const centsOf = (p) => 1200 * Math.log2(tp(60) / p);

  it('vibrato: 30 cents at 5.5 a second, from frame 4', () => {
    const f = noteWith({ vibrato: true });
    for (const a of [0, 1, 2, 3, 4]) expect(period(f[a], 0)).toBe(tp(60));
    // A quarter of a wave in is the peak; the rate is 50.02 a second.
    const peak = Math.round(4 + 50.02 / 5.5 / 4);
    expect(Math.abs(centsOf(period(f[peak], 0)))).toBeGreaterThan(28);
    const all = f.slice(4, 20).map((r) => Math.abs(centsOf(period(r, 0))));
    // One step of the period at C4 is about 4 cents, so the rounded period
    // can overshoot the 30 by up to that much [C: 1200 x log2(425 / 424) = 4.1].
    expect(Math.max(...all)).toBeLessThan(34.5);
    expect(Math.max(...all)).toBeGreaterThan(28);
  });

  it('slide in: from 200 cents below, over 6 frames', () => {
    const f = noteWith({ slideIn: true });
    expect([0, 3, 6].map((a) => period(f[a], 0))).toEqual([tp(60, -200), tp(60, -100), tp(60)]);
  });
});
