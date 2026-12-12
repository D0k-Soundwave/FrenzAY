// SPDX-License-Identifier: GPL-3.0-or-later
// Spec: docs/02-architecture.md (core/tuning.js), docs/03-hardware-reference.md. REQ: ENG-002, OPT-001
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const {
  CLOCKS, noteToFrequency, periodForFrequency, frequencyForPeriod,
  buildNoteTable, tuningErrorCents, retunePeriod, envelopePeriodForNote,
} = load('src/core/tuning.js').core;

describe('clocks', () => {
  it('defines the standard AY clocks', () => {
    expect(CLOCKS.ZX128).toBe(1773400);
    expect(CLOCKS.PENTAGON).toBe(1750000);
    expect(CLOCKS.ATARI_ST).toBe(2000000);
  });
});

describe('noteToFrequency', () => {
  it('uses A4 = MIDI 69 = 440 Hz equal temperament', () => {
    expect(noteToFrequency(69)).toBeCloseTo(440, 6);
    expect(noteToFrequency(57)).toBeCloseTo(220, 6);
    expect(noteToFrequency(81)).toBeCloseTo(880, 6);
  });
  it('supports a custom A4', () => {
    expect(noteToFrequency(69, 432)).toBeCloseTo(432, 6);
  });
});

describe('periodForFrequency', () => {
  it('computes round(clock / (16 * f))', () => {
    expect(periodForFrequency(440, CLOCKS.ZX128)).toBe(252);
    expect(periodForFrequency(27.5, CLOCKS.ZX128)).toBe(4030);
  });
  it('clamps to the 12-bit range 1..4095', () => {
    expect(periodForFrequency(10, CLOCKS.ZX128)).toBe(4095);
    expect(periodForFrequency(1e6, CLOCKS.ZX128)).toBe(1);
  });
});

describe('frequencyForPeriod', () => {
  it('is clock / (16 * period)', () => {
    expect(frequencyForPeriod(252, CLOCKS.ZX128)).toBeCloseTo(1773400 / 4032, 6);
  });
});

describe('tuningErrorCents', () => {
  it('reports small negative error for A4 on a 128K', () => {
    const c = tuningErrorCents(252, 440, CLOCKS.ZX128);
    expect(c).toBeLessThan(0);
    expect(c).toBeGreaterThan(-1);
  });
  it('is zero for an exact match', () => {
    expect(tuningErrorCents(250, 1000000 / (16 * 250), 1000000)).toBeCloseTo(0, 9);
  });
});

describe('buildNoteTable', () => {
  it('returns 96 periods from A0 by default, strictly non-increasing', () => {
    const t = buildNoteTable(CLOCKS.ZX128);
    expect(t.length).toBe(96);
    expect(t[0]).toBe(4030);
    for (let i = 1; i < t.length; i++) expect(t[i]).toBeLessThanOrEqual(t[i - 1]);
  });
  it('places A4 (MIDI 69) at index 48', () => {
    expect(buildNoteTable(CLOCKS.ZX128)[48]).toBe(252);
  });
});

describe('retunePeriod', () => {
  it('scales by clock ratio so pitch is preserved', () => {
    expect(retunePeriod(252, CLOCKS.ZX128, CLOCKS.ATARI_ST)).toBe(284);
  });
  it('clamps', () => {
    expect(retunePeriod(4000, 1000000, 2000000)).toBe(4095);
    expect(retunePeriod(1, 2000000, 1000000)).toBe(1);
  });
});

describe('envelopePeriodForNote', () => {
  it('is tone period / 16, rounded, with optional octave shift', () => {
    expect(envelopePeriodForNote(252)).toBe(16);
    expect(envelopePeriodForNote(252, 1)).toBe(8);
    expect(envelopePeriodForNote(8)).toBe(1);
  });
});
