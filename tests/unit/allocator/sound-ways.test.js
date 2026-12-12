// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-012, SND-015, VCH-010. Two ways a sound keeps its character
// across its range at no cost to the player (once-a-frame register values
// only): the formant gate, where the buzz carries the note and the tone
// runs a whole number of times faster, near the instrument's formant; and
// a sound's ways by range, where notes from a given note up play another
// way of the same sound (one sound, one name). A gate that would sweep
// faster than the sound allows plays the Lite version, the whole note, and
// is listed as out of tune.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/analysis/copy-sound.js');
load('src/engine/render.js');
const { plan } = App.allocator;
const core = App.core;

const ENV = 0x10;
const toneOn = (r, c) => (r[7] & (1 << c)) === 0;
const period = (r, c) => r[2 * c] | (r[2 * c + 1] << 8);
const envPeriod = (r) => r[11] | (r[12] << 8);
const clock = core.CLOCKS.ZX128;
const tp = (midi) => core.periodForFrequency(core.noteToFrequency(midi), clock);
const tune = (sound, note, length) => plan({ machine: 'ZX128', length: length || 30, parts: { tune: { sound, notes: [{ note, on: 0, off: length || 30 }] } } });

const C2 = 36;
const C3 = 48;
const C4 = 60;
const C5 = 72;

describe('the formant gate: the buzz carries the note, the tone a whole number of times faster', () => {
  it('core.gateTone: n is the formant over the buzz\'s pitch, rounded, at least 2; the tone period fits n cycles in one of the buzz', () => {
    // A saw of period 106 (C2): 1,773,400 / (256 x 106) = 65.35 Hz; a 470 Hz
    // formant is n = 7.19 -> 7; the tone period 16 x 106 / 7 = 242.3 -> 242.
    const g = core.gateTone(106, 8, 470, clock);
    expect(g.n).toBe(7);
    expect(g.period).toBe(242);
    const sweep = Math.abs(clock / (16 * 242) - 7 * clock / (256 * 106));
    expect(Math.abs(g.sweep - sweep) < 1e-9).toBe(true);
    // A triangle of the same period sounds an octave lower: n doubles; 32 x.
    const t = core.gateTone(106, 10, 470, clock);
    expect(t.n).toBe(14);
    expect(t.period).toBe(Math.round(32 * 106 / 14));
    // A formant at or under the note still puts the tone at least an octave up.
    expect(core.gateTone(106, 8, 50, clock).n).toBe(2);
  });

  it('core.gateTone tries n one either side where the rounding sweeps too fast, and gives null where none is slow enough', () => {
    // A 392 Hz formant over a saw of 106 is n = 6; no n of 5, 6, 7 lands
    // exactly (a power of two always does: 16 x the period is divisible by it).
    const g = core.gateTone(106, 8, 392, clock, 0.0001);
    [5, 6, 7].forEach((n) => {
      const p = Math.round(16 * 106 / n);
      const s = Math.abs(clock / (16 * p) - n * clock / (256 * 106));
      if (s <= 0.0001) throw new Error('n ' + n + ' sweeps only ' + s);
    });
    expect(g).toBe(null);
    // A period that divides exactly: 16 x 112 / 7 = 256, no sweep at all.
    expect(core.gateTone(112, 8, 433, clock, 0.0001)).toEqual({ n: 7, period: 256, sweep: 0 });
    // Of the n either side, the one nearer the formant is tried first.
    expect(core.gateTone(106, 8, 392, clock, 0.5).n).toBe(6);
    // The default limit is core.GATE_SWEEP_HZ.
    expect(typeof core.GATE_SWEEP_HZ).toBe('number');
  });

  it('a gated note: the buzz at the note, the tone on at the gate\'s period, every frame of the note', () => {
    const s = { volume: 'F', buzz: { shape: 8, gate: 470 }, lite: { volume: 'D' } };
    const f = tune(s, C2).frames;
    const bp = core.buzzPeriodForNote(tp(C2), 8);
    const g = core.gateTone(bp, 8, 470, clock);
    for (let a = 0; a < 30; a++) {
      expect(f[a][8]).toBe(ENV);
      expect(envPeriod(f[a])).toBe(bp);
      expect(toneOn(f[a], 0)).toBe(true);
      expect(period(f[a], 0)).toBe(g.period);
    }
  });

  it('a gated note whose buzz is out of tune, or whose gate sweeps too fast, plays the Lite version and is listed', () => {
    // C4: the saw is 33 cents flat, so the Lite plays.
    const s = { volume: 'F', buzz: { shape: 8, gate: 470 }, lite: { volume: 'D' } };
    const r = tune(s, C4);
    expect(r.frames[2][8]).toBe(13);
    expect(period(r.frames[2], 0)).toBe(tp(C4));
    expect(r.report.decisions.filter((d) => d.what === 'out-of-tune').length).toBe(1);
    // A gate held to no sweep at all at C2 (n 5 to 7 do not divide 16 x 106): the Lite plays, listed with its sweep.
    const strict = { volume: 'F', buzz: { shape: 8, gate: 392, gateSweep: 0.0001 }, lite: { volume: 'D' } };
    const q = tune(strict, C2);
    expect(q.frames[2][8]).toBe(13);
    const d = q.report.decisions.filter((x) => x.what === 'out-of-tune');
    expect(d.length).toBe(1);
    expect(d[0].sweep > 0.0001).toBe(true);
  });

  it('core.soundErrors: a gate is a frequency, with the buzz at the note, not set in seconds', () => {
    const ok = { volume: 'F', buzz: { shape: 8, gate: 470 }, lite: { volume: 'D' } };
    expect(core.soundErrors(ok)).toEqual([]);
    expect(core.soundErrors({ volume: 'F', buzz: { shape: 10, gate: 200, gateSweep: 2 }, lite: { volume: 'D' } })).toEqual([]);
    const bad = (b) => core.soundErrors({ volume: 'F', buzz: Object.assign({ shape: 8 }, b), lite: { volume: 'D' } }).length > 0;
    expect(bad({ gate: 0 })).toBe(true);
    expect(bad({ gate: 'high' })).toBe(true);
    expect(bad({ gate: 470, ratio: 0.5 })).toBe(true);
    expect(bad({ gate: 470, seconds: 1 })).toBe(true);
    expect(bad({ gateSweep: 1 })).toBe(true);
    expect(bad({ gate: 470, gateSweep: 0 })).toBe(true);
  });
});

describe('a sound\'s ways by range: from a note up, another way of the same sound', () => {
  const SAW = { volume: 'F', buzz: { shape: 8 }, lite: { volume: 'D' } };
  const HIGH = { volume: 'B' };
  const WAYS = Object.assign({}, SAW, { ranges: [{ from: C4, sound: HIGH }] });

  it('a note under the first range plays the sound itself; from the range\'s note up, the range\'s way', () => {
    const low = tune(WAYS, C3).frames;
    expect(low[2][8]).toBe(ENV);
    const high = tune(WAYS, C5).frames;
    expect(high[2][8]).toBe(11);
    expect(toneOn(high[2], 0)).toBe(true);
    expect(period(high[2], 0)).toBe(tp(C5));
    // At the range's own note, the range's way.
    expect(tune(WAYS, C4).frames[2][8]).toBe(11);
  });

  it('the last range whose note is reached wins', () => {
    const s = Object.assign({}, SAW, { ranges: [{ from: C3, sound: { volume: '9' } }, { from: C4, sound: HIGH }] });
    expect(tune(s, C2).frames[2][8]).toBe(ENV);
    expect(tune(s, C3 + 2).frames[2][8]).toBe(9);
    expect(tune(s, C5).frames[2][8]).toBe(11);
  });

  it('a range\'s way decides the tuning limit: a tone way above the buzz\'s reach lists nothing out of tune', () => {
    const r = plan({ machine: 'ZX128', length: 40, parts: { tune: { sound: WAYS, notes: [{ note: C2, on: 0, off: 20 }, { note: C4, on: 20, off: 40 }] } } });
    expect(r.report.decisions.filter((d) => d.what === 'out-of-tune')).toEqual([]);
    // Without the range the same C4 (a saw 33 cents flat) plays the Lite and is listed.
    const plain = plan({ machine: 'ZX128', length: 40, parts: { tune: { sound: SAW, notes: [{ note: C2, on: 0, off: 20 }, { note: C4, on: 20, off: 40 }] } } });
    expect(plain.report.decisions.filter((d) => d.what === 'out-of-tune').length).toBe(1);
  });

  it('a range\'s way may hold its own buzz, gate and Lite version', () => {
    const s = { volume: 'B', ranges: [{ from: C2, sound: { volume: 'F', buzz: { shape: 8, gate: 470 }, lite: { volume: 'D' } } }, { from: C3 + 12, sound: { volume: 'B' } }] };
    const f = tune(s, C2).frames;
    expect(f[2][8]).toBe(ENV);
    expect(toneOn(f[2], 0)).toBe(true);
    expect(tune(s, C2 - 1).frames[2][8]).toBe(11);
  });

  it('a chord plays each of its notes in that note\'s way', () => {
    const r = plan({ machine: 'ZX128', length: 4, parts: { chords: { sound: WAYS, speed: 1, chords: [{ notes: [C3, C5 + 4], on: 0, off: 4 }] } } });
    const levels = r.frames.slice(0, 2).map((x) => x[8] & 0x1f).concat(r.frames.slice(0, 2).map((x) => x[9] & 0x1f)).concat(r.frames.slice(0, 2).map((x) => x[10] & 0x1f));
    expect(levels.indexOf(ENV) >= 0).toBe(true);
    expect(levels.indexOf(11) >= 0).toBe(true);
  });

  it('core.soundErrors: ranges are a list of { from, sound } with rising notes; a way has no ranges of its own; a Lite version none', () => {
    expect(core.soundErrors(WAYS)).toEqual([]);
    const bad = (ranges) => core.soundErrors(Object.assign({}, SAW, { ranges })).length > 0;
    expect(bad([])).toBe(true);
    expect(bad({ from: C4, sound: HIGH })).toBe(true);
    expect(bad([{ from: 128, sound: HIGH }])).toBe(true);
    expect(bad([{ from: C4 }])).toBe(true);
    expect(bad([{ from: C4, sound: { volume: 'Z' } }])).toBe(true);
    expect(bad([{ from: C4, sound: HIGH }, { from: C3, sound: HIGH }])).toBe(true);
    expect(bad([{ from: C4, sound: HIGH }, { from: C4, sound: HIGH }])).toBe(true);
    expect(bad([{ from: C4, sound: Object.assign({}, HIGH, { ranges: [{ from: C5, sound: HIGH }] }) }])).toBe(true);
    expect(core.soundErrors({ volume: 'F', buzz: { shape: 8 }, lite: { volume: 'D', ranges: [{ from: C4, sound: HIGH }] } }).length > 0).toBe(true);
  });
});

describe('a gated note reads at its written note (rule R2)', () => {
  const F = require('../../../scripts/fit-instrument.js');
  it('a saw gate near a bassoon\'s formant reads within 30 cents on C2 to D3, where its buzz is in tune', () => {
    const s = { volume: 'F', buzz: { shape: 8, tone: true, gate: 494 }, lite: { volume: 'D' } };
    [36, 40, 43, 45, 47, 50].forEach((m) => {
      const r = F.checkR2(App, s, m, 'ZX128');
      if (!r.ok) throw new Error(m + ' read ' + r.heard);
      expect(r.ok).toBe(true);
    });
  });
});
