// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-012, SND-015, VCH-010. A buzz that follows the note sounds at the
// note for every shape: the repeating triangles (shapes 10 and 14) rise and
// fall in one cycle, two ramps, so their envelope period is half a saw's for
// the same note (chip-techniques.md R1). Where the whole-number envelope
// period leaves a buzz note more than 30 cents from its note, that note
// plays the sound's Lite (tone) version instead, note by note, and the
// planner's report lists it (chip-techniques.md R2).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/analysis/copy-sound.js');
load('src/engine/render.js');
const F = require('../../../scripts/fit-instrument.js');
const { plan } = App.allocator;
const core = App.core;

const ENV = 0x10;
const toneOn = (r, c) => (r[7] & (1 << c)) === 0;
const period = (r, c) => r[2 * c] | (r[2 * c + 1] << 8);
const envPeriod = (r) => r[11] | (r[12] << 8);
const clock = core.CLOCKS.ZX128;
const tp = (midi) => core.periodForFrequency(core.noteToFrequency(midi), clock);
// The buzz's own pitch from its period: a saw is one ramp of 16 steps a
// cycle, a triangle two.
const buzzHz = (p, shape) => clock / ((shape === 10 || shape === 14 ? 512 : 256) * p);
const centsOff = (hz, midi) => 1200 * Math.log2(hz / core.noteToFrequency(midi));
const tune = (sound, note, length) => plan({ machine: 'ZX128', length: length || 30, parts: { tune: { sound, notes: [{ note, on: 0, off: length || 30 }] } } });

const SHAPES = [8, 10, 12, 14];
const C2 = 36;
const C3 = 48;
const C4 = 60;

describe('a buzz that follows the note sounds at the note, every shape', () => {
  it('core.buzzPeriodForNote: a saw\'s period is a sixteenth of the tone\'s, a triangle\'s a thirty-second, the ratio applied once', () => {
    expect(core.buzzPeriodForNote(424, 8)).toBe(27);
    expect(core.buzzPeriodForNote(424, 12)).toBe(27);
    expect(core.buzzPeriodForNote(424, 10)).toBe(13);
    expect(core.buzzPeriodForNote(424, 14)).toBe(13);
    // A ratio is applied to the tone's own period, rounded once.
    expect(core.buzzPeriodForNote(424, 8, 2)).toBe(53);
    expect(core.buzzPeriodForNote(424, 10, 2)).toBe(27);
    expect(core.buzzPeriodForNote(1695, 10, 0.5)).toBe(26);
    // Never under 1.
    expect(core.buzzPeriodForNote(10, 10, 0.25)).toBe(1);
    // The saw's is envelopePeriodForNote's, as before.
    [100, 424, 847, 1695].forEach((t) => expect(core.buzzPeriodForNote(t, 8)).toBe(core.envelopePeriodForNote(t)));
  });

  it('core.buzzCentsOut: how far the whole-number period puts the buzz from its note', () => {
    // C2 at 128K: tone 1695, saw 106, triangle 53: both 1.5 cents flat.
    SHAPES.forEach((shape) => expect(Math.abs(core.buzzCentsOut(core.noteToFrequency(C2), clock, shape)) < 2).toBe(true));
    // C4: a saw of 27 is 33 cents flat, a triangle of 13 is 32 sharp.
    expect(Math.round(core.buzzCentsOut(core.noteToFrequency(C4), clock, 8))).toBe(Math.round(centsOff(buzzHz(27, 8), C4)));
    expect(Math.round(core.buzzCentsOut(core.noteToFrequency(C4), clock, 10))).toBe(Math.round(centsOff(buzzHz(13, 10), C4)));
    // At a ratio, against the note the ratio asks for: a saw at ratio 2 an octave down.
    const down = core.noteToFrequency(C4) / 2;
    expect(Math.round(core.buzzCentsOut(core.noteToFrequency(C4), clock, 8, 2))).toBe(Math.round(1200 * Math.log2(buzzHz(53, 8) / down)));
  });

  it('the planner sets each shape\'s period for its note, at C2, C3 and C4, where the buzz is in tune', () => {
    SHAPES.forEach((shape) => [C2, C3, C4].forEach((note) => {
      const s = { volume: 'F', buzz: { shape }, lite: { volume: 'F' } };
      const f = tune(s, note).frames;
      const want = core.buzzPeriodForNote(tp(note), shape);
      const off = centsOff(buzzHz(want, shape), note);
      if (Math.abs(off) <= 30) {
        expect(f[2][8]).toBe(ENV);
        expect(envPeriod(f[2])).toBe(want);
      } else {
        // Out of tune: the Lite version plays the note on the tone.
        expect(f[2][8]).toBe(15);
        expect(toneOn(f[2], 0)).toBe(true);
        expect(period(f[2], 0)).toBe(tp(note));
      }
    }));
  });

  it('read from the engine\'s sound, every shape plays at its note within 30 cents at C2, C3 and C4', () => {
    const machine = 'ZX128';
    SHAPES.forEach((shape) => [C2, C3, C4].forEach((note) => {
      const r = F.checkR2(App, { volume: 'F', buzz: { shape }, lite: { volume: 'F' } }, note, machine);
      if (!r.ok) throw new Error('shape ' + shape + ' at ' + note + ' read ' + r.heard);
      expect(r.ok).toBe(true);
    }));
  });

  it('a triangle at ratio 1/2 plays an octave up, as a saw at 1/2 does', () => {
    // A1 (33): tone 2015, a triangle of 31 is 27 cents sharp of A2.
    [10, 14].forEach((shape) => {
      const f = tune({ volume: 'F', buzz: { shape, ratio: 0.5 }, lite: { volume: 'F' } }, 33).frames;
      expect(envPeriod(f[2])).toBe(Math.round(tp(33) / 64));
      expect(Math.abs(centsOff(buzzHz(envPeriod(f[2]), shape), 33 + 12)) < 30).toBe(true);
      // C2 at 1/2: a triangle of 26 is 32 cents sharp of C3, so the Lite plays.
      expect(tune({ volume: 'F', buzz: { shape, ratio: 0.5 }, lite: { volume: 'F' } }, C2).frames[2][8]).toBe(15);
    });
  });
});

describe('the buzz tuning limit: a buzz note more than 30 cents out plays the Lite version', () => {
  // A saw bass from C2 up: at C2 in tune; at C4 the period is 27 (33 cents flat).
  const SAW = { volume: 'F', buzz: { shape: 8 }, lite: { volume: 'D' } };

  it('note by note: an in-tune note keeps the buzz, an out-of-tune one plays the Lite all through, and the report lists it', () => {
    const r = plan({ machine: 'ZX128', length: 40, parts: { bass: { sound: SAW, notes: [{ note: C2, on: 0, off: 20 }, { note: C4, on: 20, off: 40 }] } } });
    const f = r.frames;
    expect(f[5][10]).toBe(ENV);
    expect(envPeriod(f[5])).toBe(core.buzzPeriodForNote(tp(C2), 8));
    for (let a = 20; a < 40; a++) {
      expect(f[a][10]).toBe(13);
      expect(toneOn(f[a], 2)).toBe(true);
      expect(period(f[a], 2)).toBe(tp(C4));
    }
    const out = r.report.decisions.filter((d) => d.what === 'out-of-tune');
    expect(out).toEqual([{ part: 'bass', what: 'out-of-tune', note: 1, frames: [20, 39], cents: out[0].cents }]);
    expect(Math.abs(out[0].cents) > 30).toBe(true);
    // Not a clash: no part took the buzz, so nothing is listed as one.
    expect(r.report.decisions.filter((d) => d.what === 'lite')).toEqual([]);
  });

  it('a buzz set in seconds (a swell) and a fixed pitch are not held to it', () => {
    const swell = { volume: 'F', buzz: { shape: 8, seconds: 1 }, lite: { volume: 'D' } };
    expect(tune(swell, C4 + 24).frames[2][8]).toBe(ENV);
    expect(tune(swell, C4 + 24).report.decisions.filter((d) => d.what === 'out-of-tune')).toEqual([]);
  });

  it('a song\'s detune is part of the note asked for', () => {
    // 128K C4 detuned: the limit is judged against the detuned note, so a
    // detune that brings the period nearer keeps the buzz.
    const ask = (detune) => plan({ machine: 'ZX128', length: 10, detune, parts: { tune: { sound: SAW, notes: [{ note: C4, on: 0, off: 10 }] } } });
    const flat = 1200 * Math.log2(buzzHz(27, 8) / core.noteToFrequency(C4));
    const r = ask(Math.round(flat));
    expect(r.frames[2][8]).toBe(ENV);
  });
});
