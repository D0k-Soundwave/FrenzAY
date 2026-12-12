// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: ENG-001. The chip emulation is a port of ayumi (MIT). This test holds
// the port to the original: for each scenario in engine/scenarios.json the
// port's output must be the same, to the last bit, as the output of the
// original C code, whose SHA-256 was recorded when the port was made
// (tests/golden/engine/README.md says how). Never regenerate a hash from our
// own code to make this pass; find the difference instead.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readFileSync } = require('node:fs');
const { createHash } = require('node:crypto');

const { Ayumi, chipCodeText } = load('src/engine/ayumi.js').engine;
const scenarios = JSON.parse(readFileSync('tests/golden/engine/scenarios.json', 'utf8'));

// Runs a scenario and returns its samples: left, right, left, right ...
function run(ChipClass, s) {
  const total = s.steps.reduce((n, step) => n + step[0], 0);
  const out = new Float64Array(total * 2);
  const chip = new ChipClass({ clock: s.clock, sampleRate: s.sampleRate, type: s.type });
  for (let i = 0; i < 3; i++) chip.setPan(i, s.pan[i], s.equalPower);
  let n = 0;
  for (const [count, registers] of s.steps) {
    chip.setRegisters(registers);
    for (let k = 0; k < count; k++) {
      chip.processSample();
      if (s.removeDc) chip.removeDc();
      out[n++] = chip.left;
      out[n++] = chip.right;
    }
  }
  return out;
}

const sha256 = (floats) => createHash('sha256').update(Buffer.from(floats.buffer, floats.byteOffset, floats.byteLength)).digest('hex');

describe('the chip emulation matches the original ayumi, bit for bit', () => {
  it('has a good spread of scenarios', () => {
    expect(scenarios.length).toBeGreaterThanOrEqual(19);
    expect(scenarios.some((s) => s.type === 'YM')).toBe(true);
    expect(scenarios.some((s) => s.sampleRate === 96000)).toBe(true);
    expect(scenarios.some((s) => s.clock === 1750000)).toBe(true);
    for (const s of scenarios) expect(/^[0-9a-f]{64}$/.test(s.reference.sha256), s.name).toBe(true);
  });

  it.each(scenarios.map((s) => [s.name, s]))('%s', (name, s) => {
    const out = run(Ayumi, s);
    expect(out.length).toBe(s.reference.samples);
    // The first and last values are compared first so that a failure shows numbers.
    expect(Array.from(out.slice(0, 8))).toEqual(s.reference.first);
    expect(Array.from(out.slice(out.length - 8))).toEqual(s.reference.last);
    expect(sha256(out)).toBe(s.reference.sha256);
  });

  it('the comparison notices a single wrong sample', () => {
    const s = scenarios.find((x) => x.name === 'tone-a4');
    const out = run(Ayumi, s);
    out[1001] += 1e-15;
    expect(sha256(out)).not.toBe(s.reference.sha256);
  });
});

describe('the same code as text (for the audio thread)', () => {
  it('runs with nothing but its own text and gives the same output', () => {
    // A fresh function scope with no access to App: as on the audio thread.
    const made = new Function('return ' + chipCodeText)();
    expect(typeof made.Ayumi).toBe('function');
    expect(made.Ayumi === Ayumi).toBe(false);
    for (const name of ['three-tones-abc', 'envelope-shapes-ym', 'noise']) {
      const s = scenarios.find((x) => x.name === name);
      expect(sha256(run(made.Ayumi, s)), name).toBe(s.reference.sha256);
    }
  });

  it('refers to nothing outside itself', () => {
    expect(chipCodeText).not.toMatch(/\bApp\b|\bwindow\b|\bdocument\b|\bengine\./);
  });
});

describe('the decimation filter adds only its non-zero taps', () => {
  // The filter's 95 outer tap pairs include 11 that weigh nothing (every
  // eighth). The loop runs over a list of the other 84, in the original's
  // order, so the sum is the same to the last bit (the scenarios above) and
  // no tap is tested for zero on every sample.
  const { FILTER_TAPS, FILTER_ABS_SUM } = load('src/engine/ayumi.js').engine;

  it('lists the 84 non-zero tap pairs, outer first, none of them zero', () => {
    expect(FILTER_TAPS.index.length).toBe(84);
    expect(FILTER_TAPS.weight.length).toBe(84);
    for (let i = 0; i < 84; i++) {
      expect(FILTER_TAPS.weight[i] !== 0, 'tap ' + FILTER_TAPS.index[i]).toBe(true);
      if (i > 0) expect(FILTER_TAPS.index[i]).toBeGreaterThan(FILTER_TAPS.index[i - 1]);
    }
    expect(FILTER_TAPS.index[0]).toBe(1);
    expect(FILTER_TAPS.index[83]).toBe(95);
    for (let k = 8; k < 96; k += 8) expect(Array.from(FILTER_TAPS.index).includes(k), 'tap ' + k).toBe(false);
  });

  it('loses no weight: the listed taps and the centre make the whole filter', () => {
    let sum = 0.125;
    for (let i = 0; i < 84; i++) sum += 2 * Math.abs(FILTER_TAPS.weight[i]);
    expect(sum).toBe(FILTER_ABS_SUM);
  });

  it('the loop over samples no longer tests each tap for zero', () => {
    expect(chipCodeText).not.toMatch(/if \(w !== 0\)/);
  });
});
