// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-032, SND-033, EXP-008, EXP-011. The ways a song sound holds
// (docs/specs/one-shot-buzz-spec.md sections 2 to 6): the buzz that plays
// once with its length in seconds and the "struck again" switch, level
// only, the buzz at a free ratio, the buzz started again partway with or
// without a new shape, and the tone switched step by step under the buzz;
// the song model's checks and the planner's frames, on the 128K and the
// Pentagon.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/allocator/planner.js');
const core = App.core;
const { plan } = App.allocator;

const ENV = 0x10;
const MACHINES = ['ZX128', 'PENTAGON'];
const clockOf = (m) => core.machines.chipClock(m);
const envPeriod = (r) => r[11] | (r[12] << 8);
const toneOn = (r, c) => (r[7] & (1 << c)) === 0;
const noiseOn = (r, c) => (r[7] & (8 << c)) === 0;
const C2 = 36;
const C4 = 60;
const C6 = 84;
const LITE = { volume: 'DCBA9|8' };
// The cards' codes and every other one-shot code; 0 is written as 9 and 15 as 4 (spec 2.2), and
// 1 to 3 as 9 and 5 to 7 as 4, their twins, the codes the compact fitter writes for them.
const ONE_SHOT = [0, 1, 2, 3, 4, 5, 6, 7, 9, 11, 13, 15];
const WRITTEN = (c) => (c < 4 ? 9 : c < 8 || c === 15 ? 4 : c);
const oneShot = (shape, more) => ({ volume: 'F', buzz: Object.assign({ shape, seconds: 0.3 }, more || {}), lite: LITE });
const SAW = { volume: 'F', buzz: { shape: 8 }, lite: { volume: 'D' } };

const tuneOnly = (sound, note, held, machine, more) => plan(Object.assign({ machine: machine || 'ZX128', length: held + 4,
  parts: { tune: { sound, loudness: 15, notes: [{ note, on: 0, off: held }] } } }, more || {})).frames;
// The Tune's note of `held` frames on channel A, the Bass taking the one buzz
// on frames `from` to `to` - 1 (a saw in tune at C2).
const withBass = (sound, held, from, to, machine, note) => plan({ machine: machine || 'ZX128', length: held + 4,
  parts: { tune: { sound, loudness: 15, notes: [{ note: note || C4, on: 0, off: held }] }, bass: { sound: SAW, notes: [{ note: C2, on: from, off: to }] } } }).frames;
const r13 = (frames) => frames.map((r) => r[13]);

describe('the song model: every shape code, and the new fields', () => {
  it('soundErrors takes each code 0 to 15 with seconds (2.9 test 1)', () => {
    for (let c = 0; c <= 15; c++) expect(core.soundErrors(oneShot(c)), 'code ' + c).toEqual([]);
  });
  it('refuses a one-shot without seconds, with seconds at or below 0, and with a repeating pitch or a cycle\'s end', () => {
    [0, 1, 4, 9, 11, 15].forEach((c) => {
      expect(core.soundErrors({ volume: 'F', buzz: { shape: c }, lite: LITE }).length > 0, 'no seconds, code ' + c).toBe(true);
    });
    expect(core.soundErrors(oneShot(9, { seconds: 0 })).length > 0).toBe(true);
    expect(core.soundErrors(oneShot(9, { seconds: -1 })).length > 0).toBe(true);
    const refused = { ratio: 2, detune: 1, sweep: 0.1, drift: { by: 1, every: 2 }, gate: 800, gateSweep: 10, atNote: true, endLow: true };
    Object.keys(refused).forEach((k) => {
      expect(core.soundErrors(oneShot(9, { [k]: refused[k] })).length > 0, k).toBe(true);
      expect(core.soundErrors(oneShot(11, { [k]: refused[k] })).length > 0, k + ' on code 11').toBe(true);
    });
    // The Lite version stays required.
    expect(core.soundErrors({ volume: 'F', buzz: { shape: 9, seconds: 0.3 } }).length > 0).toBe(true);
  });
  it('a code 13 sound saved before keeps what it held: a buzz that follows the note, with its ratio (2.6)', () => {
    expect(core.soundErrors({ volume: 'F', buzz: { shape: 13 }, lite: LITE })).toEqual([]);
    expect(core.soundErrors({ volume: 'F', buzz: { shape: 13, ratio: 2 }, lite: LITE })).toEqual([]);
    expect(core.soundErrors({ volume: 'F', buzz: { shape: 13, seconds: 2 }, lite: LITE })).toEqual([]);
  });
  it('the new fields: strikeAgain and free true or false, restarts rising inside from and until, buzz.toneOff and levelOnly as toneOff', () => {
    expect(core.soundErrors(oneShot(9, { strikeAgain: true }))).toEqual([]);
    expect(core.soundErrors(oneShot(9, { strikeAgain: 1 })).length > 0).toBe(true);
    expect(core.soundErrors({ volume: 'F', buzz: { shape: 8, ratio: 2.2, free: true }, lite: LITE })).toEqual([]);
    expect(core.soundErrors({ volume: 'F', buzz: { shape: 8, free: 'yes' }, lite: LITE }).length > 0).toBe(true);
    expect(core.soundErrors(oneShot(9, { restarts: [{ at: 14 }, { at: 26, shape: 13 }] }))).toEqual([]);
    expect(core.soundErrors(oneShot(9, { restarts: [{ at: 26 }, { at: 14 }] })).length > 0).toBe(true);
    expect(core.soundErrors(oneShot(9, { restarts: [{ at: 4, shape: 16 }] })).length > 0).toBe(true);
    expect(core.soundErrors(oneShot(9, { restarts: [] })).length > 0).toBe(true);
    expect(core.soundErrors(oneShot(9, { from: 5, restarts: [{ at: 3 }] })).length > 0).toBe(true);
    expect(core.soundErrors(oneShot(9, { until: 10, restarts: [{ at: 10 }] })).length > 0).toBe(true);
    expect(core.soundErrors({ volume: 'F', buzz: { shape: 8, restartEvery: true, restarts: [{ at: 3 }] }, lite: LITE }).length > 0).toBe(true);
    // A one-shot shape at a restart takes the sound's seconds: a sound without them may not have one.
    expect(core.soundErrors({ volume: 'F', buzz: { shape: 8, restarts: [{ at: 3, shape: 9 }] }, lite: LITE }).length > 0).toBe(true);
    expect(core.soundErrors({ volume: 'F', buzz: { shape: 8, restartEvery: 'x' }, lite: LITE }).length > 0).toBe(true);
    expect(core.soundErrors({ volume: 'F', buzz: { shape: 8, tone: true, toneOff: { frames: [0, 1] } }, lite: LITE })).toEqual([]);
    expect(core.soundErrors({ volume: 'F', buzz: { shape: 8, tone: true, toneOff: { frames: [] } }, lite: LITE }).length > 0).toBe(true);
    expect(core.soundErrors({ volume: 'F8|0', levelOnly: { all: true } })).toEqual([]);
    expect(core.soundErrors({ volume: 'F8|0', levelOnly: { frames: [0, 1] } })).toEqual([]);
    expect(core.soundErrors({ volume: 'F8|0', levelOnly: true }).length > 0).toBe(true);
  });
  it('the length in seconds and the chip period stay in step (2.3, 2.9 test 3)', () => {
    const s = core.buzzSecondsOfPeriod(2078, clockOf('ZX128'));
    expect(s).toBe(2078 * 256 / 1773400);
    expect(core.buzzPeriodOfSeconds(s, clockOf('ZX128'))).toBe(2078);
    expect(core.buzzPeriodOfSeconds(s, clockOf('PENTAGON'))).toBe(2051);
    expect(core.buzzPeriodOfSeconds(0.3, clockOf('ZX128'))).toBe(2078);
    expect(core.buzzPeriodOfSeconds(0.3, clockOf('PENTAGON'))).toBe(2051);
    expect(Math.abs(core.buzzNearestSeconds(0.3, clockOf('ZX128')) - 0.299971) < 0.000001).toBe(true);
    expect(core.buzzPeriodOfSeconds(9.5, clockOf('ZX128'))).toBe(65535);
    expect(core.buzzPeriodOfSeconds(0.00001, clockOf('ZX128'))).toBe(1);
    expect(core.buzzLongestSeconds(clockOf('ZX128')).toFixed(3)).toBe('9.460');
    expect(core.buzzLongestSeconds(clockOf('PENTAGON')).toFixed(3)).toBe('9.587');
    expect([8, 10, 12, 14].some((c) => core.isOneShotShape(c))).toBe(false);
    expect(ONE_SHOT.every((c) => core.isOneShotShape(c))).toBe(true);
    expect(ONE_SHOT.map((c) => core.buzzWrittenShape(c))).toEqual(ONE_SHOT.map(WRITTEN));
  });
});

describe('the buzz that plays once (2.4, 2.9 tests 2 to 4)', () => {
  MACHINES.forEach((machine) => {
    it(`every one-shot code at three notes on the ${machine}: R13 on the first frame only, 0 as 9 and 15 as 4, the period from seconds, R8 the buzz`, () => {
      const want = Math.round(clockOf(machine) * 0.3 / 256);
      ONE_SHOT.forEach((c) => {
        [C2, C4, C6].forEach((note) => {
          const f = tuneOnly(oneShot(c), note, 12, machine);
          expect(f[0][13], `code ${c} note ${note}`).toBe(WRITTEN(c));
          for (let a = 1; a < 16; a++) expect(f[a][13], `code ${c} frame ${a}`).toBe(0xff);
          for (let a = 0; a < 12; a++) {
            expect(f[a][8], `code ${c} R8 frame ${a}`).toBe(ENV);
            expect(envPeriod(f[a])).toBe(want);
          }
        });
      });
    });
  });
  it('a length past the longest on the song\'s machine writes 65,535', () => {
    const f = tuneOnly(oneShot(9, { seconds: 9.5 }), C4, 6, 'ZX128');
    expect(envPeriod(f[0])).toBe(65535);
  });
  it('a one-shot is not held to the tuning limit: it plays the buzz at every note', () => {
    for (let note = C2; note <= C6; note++) expect(tuneOnly(oneShot(9), note, 4)[0][8], 'note ' + note).toBe(ENV);
  });
});

describe('a note that loses the buzz: the "struck again" switch (2.5, 2.9 tests 7 to 9)', () => {
  MACHINES.forEach((machine) => {
    it(`switch off on the ${machine}: the Lite version from frame 5 to the note's end, never struck again, a restart after it not played`, () => {
      const f = withBass(oneShot(9, { restarts: [{ at: 9 }] }), 12, 5, 8, machine);
      for (let a = 0; a < 5; a++) expect(f[a][8], 'frame ' + a).toBe(ENV);
      for (let a = 5; a < 12; a++) expect(f[a][8] & ENV, 'frame ' + a).toBe(0);
      expect(f[5][13]).toBe(8);
      for (let a = 6; a < 16; a++) expect(f[a][13], 'frame ' + a).toBe(0xff);
      // The Lite version is heard: its tone on channel A.
      expect(toneOn(f[6], 0) && f[6][8] > 0).toBe(true);
      expect(toneOn(f[9], 0) && f[9][8] > 0).toBe(true);
    });
    it(`switch on on the ${machine}: struck again on frame 8, the period from seconds, the Lite version on frames 5 to 7 only`, () => {
      const f = withBass(oneShot(9, { strikeAgain: true }), 12, 5, 8, machine);
      for (let a = 5; a < 8; a++) expect(f[a][8] & ENV, 'frame ' + a).toBe(0);
      expect(f[8][13]).toBe(9);
      expect(envPeriod(f[8])).toBe(Math.round(clockOf(machine) * 0.3 / 256));
      for (let a = 8; a < 12; a++) expect(f[a][8], 'frame ' + a).toBe(ENV);
      for (let a = 9; a < 12; a++) expect(f[a][13]).toBe(0xff);
    });
  });
  it('a code 13 sound without the field is struck again, as before; with strikeAgain false it is not', () => {
    const was = withBass({ volume: 'F', buzz: { shape: 13, seconds: 0.3 }, lite: LITE }, 12, 5, 8);
    expect(was[8][13]).toBe(13);
    expect(was[8][8]).toBe(ENV);
    const off = withBass({ volume: 'F', buzz: { shape: 13, seconds: 0.3, strikeAgain: false }, lite: LITE }, 12, 5, 8);
    expect(off[8][13]).toBe(0xff);
    for (let a = 5; a < 12; a++) expect(off[a][8] & ENV, 'frame ' + a).toBe(0);
  });
  it('a repeating shape is started again when the buzz comes back, whatever the switch', () => {
    // C2: a saw in tune, so the note keeps its buzz.
    const f = withBass({ volume: 'F', buzz: { shape: 8, strikeAgain: false }, lite: LITE }, 12, 5, 8, 'ZX128', C2);
    expect(f[8][13]).toBe(8);
    expect(f[8][8]).toBe(ENV);
  });
});

describe('level only (3.3, 3.6)', () => {
  it('levelOnly on all frames, volume F8|0: both mixer bits off, R8 0F, 08, then 00', () => {
    const f = tuneOnly({ volume: 'F8|0', levelOnly: { all: true } }, C4, 6);
    expect([f[0][8], f[1][8], f[2][8]]).toEqual([15, 8, 0]);
    [0, 1].forEach((a) => { expect(toneOn(f[a], 0)).toBe(false); expect(noiseOn(f[a], 0)).toBe(false); });
  });
  it('levelOnly on frames 0 and 1, then the square: the tone comes in on frame 2', () => {
    const f = tuneOnly({ volume: 'FFFF', levelOnly: { frames: [0, 1] } }, C4, 4);
    expect([toneOn(f[0], 0), toneOn(f[1], 0), toneOn(f[2], 0)]).toEqual([false, false, true]);
    expect([f[0][8], f[1][8], f[2][8]]).toEqual([15, 15, 15]);
  });
  it('the tone off and no level only: silent on every frame without hiss, as before', () => {
    const f = tuneOnly({ volume: 'F', toneOff: { all: true }, noise: { period: 5, frames: [0, 1] } }, C4, 6);
    expect(noiseOn(f[0], 0) && f[0][8] === 15).toBe(true);
    for (let a = 2; a < 6; a++) expect(f[a][8], 'frame ' + a).toBe(0);
  });
  it('hiss listed wins over level only, and a frame whose hiss was lost to another part is silent, not a click', () => {
    const tune = { volume: 'F', toneOff: { all: true }, noise: { period: 5, all: true }, levelOnly: { frames: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] } };
    const alone = tuneOnly(tune, C4, 6);
    expect(noiseOn(alone[0], 0) && alone[0][6] === 5 && alone[0][8] === 15).toBe(true);
    const f = plan({ machine: 'ZX128', length: 12, parts: {
      tune: { sound: tune, loudness: 15, notes: [{ note: C4, on: 0, off: 10 }] },
      bass: { sound: { volume: 'F', noise: { period: 9, all: true } }, notes: [{ note: C2, on: 2, off: 6 }] } } }).frames;
    // Hiss lost to the Bass on frames 2 to 5: silent there, where level only was asked for but hiss listed.
    for (let a = 2; a < 6; a++) { expect(f[a][6]).toBe(9); expect(f[a][8], 'frame ' + a).toBe(0); }
  });
  it('a buzz playing wins over level only', () => {
    const f = tuneOnly({ volume: 'F', buzz: { shape: 8 }, lite: { volume: 'D' }, levelOnly: { all: true } }, C2, 4);
    expect(f[0][8]).toBe(ENV);
  });
});

describe('the buzz at a free ratio (4.3, 4.4)', () => {
  const at = (free, ratio) => {
    const s = { volume: 'F', buzz: Object.assign({ shape: 8, tone: true, ratio }, free ? { free: true } : {}), lite: { volume: 'D' } };
    const out = [];
    for (let note = C2; note <= C6; note++) out.push(tuneOnly(s, note, 4)[1][8] === ENV);
    return out;
  };
  it('ratio 2.2 with the marker plays the buzz at every note C-2 to C-6; without it the Lite version on 9 of 49 notes', () => {
    expect(at(true, 2.2).every((x) => x)).toBe(true);
    expect(at(false, 2.2).filter((x) => !x).length).toBe(9);
  });
  it('a free-marked sound at ratio 2 plays the buzz on every note too, and the ratio played is the whole-number period\'s', () => {
    expect(at(true, 2).every((x) => x)).toBe(true);
    const f = tuneOnly({ volume: 'F', buzz: { shape: 8, tone: true, ratio: 2.2, free: true }, lite: { volume: 'D' } }, C4, 4);
    const tone = f[0][0] | (f[0][1] << 8);
    expect(tone).toBe(424);
    expect(envPeriod(f[0])).toBe(Math.round(424 / 16 * 2.2));
  });
});

describe('the buzz started again partway (5.3, 5.8)', () => {
  it('restarts at 14 and 26 of a Falls once 40-frame note: R13 at 0, 14 and 26 only; shape 13 at 26: 09, 09, 0D', () => {
    const f = tuneOnly(oneShot(9, { restarts: [{ at: 14 }, { at: 26 }] }), C4, 40);
    const at = r13(f).map((v, i) => (v === 0xff ? -1 : i)).filter((i) => i >= 0);
    expect(at).toEqual([0, 14, 26]);
    const g = tuneOnly(oneShot(9, { restarts: [{ at: 14 }, { at: 26, shape: 13 }] }), C4, 40);
    expect([g[0][13], g[14][13], g[26][13]]).toEqual([9, 9, 13]);
    expect(envPeriod(g[30])).toBe(envPeriod(g[0]));
    // 0 written as 9 and 15 as 4 at a restart too.
    const h = tuneOnly(oneShot(9, { restarts: [{ at: 5, shape: 0 }, { at: 9, shape: 15 }] }), C4, 12);
    expect([h[5][13], h[9][13]]).toEqual([9, 4]);
  });
  it('a repeating saw with a restart: R13 at the restart frame, the period unchanged', () => {
    const f = tuneOnly({ volume: 'F', buzz: { shape: 8, restarts: [{ at: 6 }] }, lite: { volume: 'D' } }, C2, 12);
    expect(r13(f).map((v, i) => (v === 0xff ? -1 : i)).filter((i) => i >= 0)).toEqual([0, 6]);
    expect(envPeriod(f[6])).toBe(envPeriod(f[0]));
  });
  it('a one-shot that turns to a repeating shape at a restart follows the note from there', () => {
    const f = tuneOnly(oneShot(9, { restarts: [{ at: 6, shape: 8 }] }), C2, 12);
    expect(f[6][13]).toBe(8);
    expect(envPeriod(f[6])).toBe(core.buzzPeriodForNote(core.periodForFrequency(core.noteToFrequency(C2), clockOf('ZX128')), 8));
  });
  it('a restart on a frame where the Bass holds the buzz is not written; the Lite version plays that frame', () => {
    const f = withBass(oneShot(9, { restarts: [{ at: 6 }] }), 12, 5, 8);
    expect(f[6][13]).toBe(0xff);
    expect(f[6][8] & ENV).toBe(0);
  });
  it('restartEvery sounds: the shape written on every buzz frame, as before', () => {
    const f = tuneOnly({ volume: 'F', buzz: { shape: 8, restartEvery: true }, lite: { volume: 'D' } }, C2, 6);
    for (let a = 0; a < 6; a++) expect(f[a][13]).toBe(8);
  });
});

describe('tone switched step by step under the buzz (6.3, 6.5)', () => {
  it('buzz.toneOff frames 0 and 1 with buzz.tone: the tone bit off on 0 and 1, on after; R8 the buzz throughout', () => {
    const f = tuneOnly({ volume: 'F', buzz: { shape: 8, tone: true, toneOff: { frames: [0, 1] } }, lite: { volume: 'D' } }, C2, 6);
    expect([0, 1, 2, 3, 4, 5].map((a) => toneOn(f[a], 0))).toEqual([false, false, true, true, true, true]);
    for (let a = 0; a < 6; a++) expect(f[a][8]).toBe(ENV);
  });
  it('a sound with toneOff frames and a buzz with tone: the frames as without them (toneOff is not read under the buzz)', () => {
    const plain = tuneOnly({ volume: 'F', buzz: { shape: 8, tone: true }, lite: { volume: 'D' } }, C2, 6);
    const off = tuneOnly({ volume: 'F', toneOff: { frames: [0, 1] }, buzz: { shape: 8, tone: true }, lite: { volume: 'D' } }, C2, 6);
    expect(off).toEqual(plain);
  });
  it('a drum hit without a buzz: two frames of hiss alone, then the square: R7 37 37 3E', () => {
    const f = tuneOnly({ volume: 'FEDC', toneOff: { frames: [0, 1] }, noise: { period: 3, frames: [0, 1] } }, C4, 4);
    expect([f[0][7], f[1][7], f[2][7]]).toEqual([0x37, 0x37, 0x3e]);
  });
});
