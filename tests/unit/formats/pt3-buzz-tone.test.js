// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-012. A tone locked under the buzz plays exactly in PT3 (10
// December 2026). Under a buzz the tone keeps its exact period (it is set
// to the envelope's, as the clean buzz share locks it to a whole multiple
// of the buzz), so each sample line carries the tone's distance from the
// note table as its tone offset (pt3-spec.md 3 and 7 step 1). Notes alike
// but for that offset are each a sample of their own, and a song with many
// of them came to more than PT3's 31 samples. Such samples are now kept
// together, one after another, in one sample, and each note starts at its
// own line with the sample position effect (effect 3, pt3-spec.md 6), so
// every frame plays exactly. Only samples alike but for the tone offset on
// lines with the envelope are kept together this way, and only where there
// are more than 31 samples: a song that fitted before is written as before.
// Pitch kicks without the envelope went to the nearest until any short
// samples were kept together too, the same day (pt3-packing.test.js).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/formats/pt3-fit.js');
const { formats, core } = App;

// `count` buzz notes on C, one a line of 6 frames, the saw started again
// on each: the buzz alone for four frames, then its tone under it on the
// fifth (a period 650 + k, all nearest one note of the table, so each
// note's offset is its own), then the buzz alone again.
function buzzNotes(count) {
  const frames = [];
  for (let k = 0; k < count; k++) {
    for (let i = 0; i < 6; i++) {
      const p = i === 4 ? 650 + k : 0;
      const mixer = i === 4 ? 0x3b : 0x3f;
      frames.push([0, 0, 0, 0, p & 255, p >> 8, 0, mixer, 0, 0, 16, 83, 0, i === 0 ? 8 : 0xff]);
    }
  }
  return frames;
}

function fitted(frames, machine) {
  const r = formats.fitFramesPT3(frames, { rowFrames: 6, nearest: false, machine });
  expect(r.ok).toBe(true);
  const back = formats.importPT3(r.bytes);
  expect(back.ok).toBe(true);
  expect(back.report.warnings).toEqual([]);
  const cmp = formats.comparePT3Frames(frames, core.sequenceSong(back.song).frames, 0);
  r.back = back;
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

describe('a tone locked under the buzz plays exactly in PT3', () => {
  it('40 buzz notes, each with its own tone offset: exact on the 128K and the Pentagon, in at most 31 samples', () => {
    const frames = buzzNotes(40);
    for (const machine of ['ZX128', 'PENTAGON']) {
      const r = fitted(frames, machine);
      expect(r.exact).toEqual([frames.length, frames.length]);
      expect(r.used.size <= 31).toBe(true);
      expect(r.nearest).toBe(undefined);
      // Kept together: the notes start at their own lines (effect 3).
      expect(r.positions > 0).toBe(true);
    }
  });

  it('with 31 samples or fewer nothing is kept together: written as before, no sample position', () => {
    const frames = buzzNotes(20);
    for (const machine of ['ZX128', 'PENTAGON']) {
      const r = fitted(frames, machine);
      expect(r.exact).toEqual([frames.length, frames.length]);
      expect(r.positions).toBe(0);
    }
  });

  // Until 10 December 2026 (any short samples kept together, D0k) this
  // read 'pitch kicks without the envelope are not kept together: the exact
  // search still refuses them', with r.ok false and the reasons [{ id:
  // 'reason.samples', values: { n: 33, max: 31 } }].
  it('pitch kicks without the envelope are kept together after the buzz tones\' packing: exact, in at most 31 samples', () => {
    const frames = [];
    for (let k = 0; k < 33; k++) {
      for (let i = 0; i < 12; i++) {
        const p = i === 5 ? 3000 + k : 3000;
        frames.push([p & 255, p >> 8, 0, 0, 0, 0, 0, 0x3e, i < 6 ? 12 : 0, 0, 0, 0, 0, 0xff]);
      }
    }
    const r = fitted(frames, 'ZX128');
    expect(r.report.packed >= 2).toBe(true);
    expect(r.used.size <= 31).toBe(true);
    expect(r.positions > 0).toBe(true);
    // Every frame, a tone period apart by no more than the leftover the
    // fit reports (these kicks sit between the table's notes).
    const back = core.sequenceSong(r.back.song).frames;
    expect(formats.comparePT3Frames(frames, back, r.tuning ? r.tuning.largestCents : 0).exact).toBe(frames.length);
  });
});
