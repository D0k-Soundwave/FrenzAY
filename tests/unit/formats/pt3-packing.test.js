// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-012. PT3 as widely as possible: any short samples kept together
// (D0k, 10 December 2026, widening the buzz tone's packing of the same
// day). Where a song needs more than PT3's 31 samples after every exact
// way of sharing them, samples are kept together in one sample, one after
// another, each to as far as its notes play it and the last with its own
// loop, and each note starts at its own line with the sample position
// effect (effect 3, pt3-spec.md 6); every frame plays exactly. Any samples,
// not only those alike but for a locked tone's offset (pt3-buzz-tone.test.js),
// as long as they fit in one sample's 64 lines together; only as many are
// kept together as bring the count to 31, and only where there are more
// than 31, so a song that fitted before is written as before. Notes with
// more lines of their own than 31 samples of 64 lines hold still need more
// than 31: the exact search refuses them, and the nearest merges them
// (pt3-nearest.test.js).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/formats/pt3-fit.js');
const { formats, core } = App;

// `count` notes on one pitch, `length` frames each, the first six heard at
// level 12, each with a one-frame pitch kick of its own (3000 + k on its
// sixth frame): a sample each, all different.
function kicks(count, length) {
  const frames = [];
  for (let k = 0; k < count; k++) {
    for (let i = 0; i < length; i++) {
      const p = i === 5 ? 3000 + k : 3000;
      frames.push([p & 255, p >> 8, 0, 0, 0, 0, 0, 0x3e, i < 6 ? 12 : 0, 0, 0, 0, 0, 0xff]);
    }
  }
  return frames;
}

// 80 notes of 48 frames on one pitch at level 12, the period wobbling by 0
// to 5 above 3000 on every frame (a fixed pseudo-random run): no two rows
// alike, more lines of their own than 31 samples of 64 hold, however kept
// together (pt3-nearest.test.js's case).
function wobbling() {
  let x = 12345;
  const next = () => { x = (x * 1103515245 + 12345) % 2147483648; return x >> 8; };
  const frames = [];
  for (let k = 0; k < 80; k++) {
    for (let i = 0; i < 48; i++) {
      const p = 3000 + next() % 6;
      frames.push([p & 255, p >> 8, 0, 0, 0, 0, 0, 0x3e, 12, 0, 0, 0, 0, 0xff]);
    }
  }
  return frames;
}

function fitted(frames, machine, options) {
  const r = formats.fitFramesPT3(frames, Object.assign({ rowFrames: 6, nearest: false, machine }, options));
  expect(r.ok, JSON.stringify(r.reasons)).toBe(true);
  const back = formats.importPT3(r.bytes);
  expect(back.ok).toBe(true);
  expect(back.report.warnings).toEqual([]);
  // A tone period apart by no more than the leftover the fit reports (its
  // note table's), as every PT3 file is checked.
  const cmp = formats.comparePT3Frames(frames, core.sequenceSong(back.song).frames, r.tuning ? r.tuning.largestCents : 0);
  r.exact = [cmp.exact, cmp.total];
  r.used = new Set();
  r.positions = 0;
  back.song.patterns.forEach((p) => App.core.positionCells(p).forEach((ch) => ch.forEach((cell) => {
    if (!cell) return;
    if (cell.sample !== undefined) r.used.add(cell.sample);
    if ((cell.effects || []).some((e) => e.type === 'samplePosition')) r.positions++;
  })));
  return r;
}

describe('any short samples kept together: more songs play exactly in PT3', () => {
  it('33 short notes, each its own pitch kick, no buzz: exact on the 128K and the Pentagon, in at most 31 samples, kept together', () => {
    const frames = kicks(33, 12);
    for (const machine of ['ZX128', 'PENTAGON']) {
      const r = fitted(frames, machine);
      expect(r.exact).toEqual([frames.length, frames.length]);
      expect(r.used.size <= 31).toBe(true);
      expect(r.nearest).toBe(undefined);
      expect(r.report.packed >= 2).toBe(true);
      expect(r.positions > 0).toBe(true);
      expect(r.notes.some((n) => n.id === 'fits')).toBe(true);
    }
  });

  it('60 short notes: as many kept together as bring the count to 31, all exact', () => {
    const frames = kicks(60, 12);
    const r = fitted(frames, 'ZX128');
    expect(r.exact).toEqual([frames.length, frames.length]);
    expect(r.used.size <= 31).toBe(true);
    expect(r.report.packed >= 29).toBe(true);
  });

  it('with 31 samples or fewer nothing is kept together: written as before, no sample position', () => {
    const frames = kicks(20, 12);
    const r = fitted(frames, 'ZX128');
    expect(r.exact).toEqual([frames.length, frames.length]);
    expect(r.positions).toBe(0);
    expect(r.report.packed).toBe(0);
  });

  it('more lines of their own than 31 samples of 64 hold: the exact search still refuses them, for the samples', () => {
    const r = formats.fitFramesPT3(wobbling(), { rowFrames: 6, nearest: false });
    expect(r.ok).toBe(false);
    expect(r.reasons).toEqual([{ id: 'reason.samples', values: { n: 60, max: 31 } }]);
  });
});
