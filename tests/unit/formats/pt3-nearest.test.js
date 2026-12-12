// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-012. Where PT3 cannot hold a frame exactly, the nearest is
// written instead of refusing (D0k, 9 December 2026; pt3-spec.md 16.4
// step 9): the closest samples are merged until 31 fit, the file is read
// back and played, and the export names the largest difference in cents
// and in volume steps (help text P, pt3.export.nearest). Only the hard
// limits still refuse: more than 85 patterns, 255 positions or 65,535
// bytes, another player rate, more than one chip. `nearest: false` is the
// exact search alone (the tests' way of showing what it refuses).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/formats/pt3-fit.js');
const { formats, core } = App;

const tone = (r, c) => (r[2 * c] | (r[2 * c + 1] << 8)) & 0xfff;
const heard = (r, c) => (r[8 + c] & 0x10) !== 0 || (r[8 + c] & 15) > 0;
const toneOn = (r, c) => (r[7] & (1 << c)) === 0;
const level = (r, c) => ((r[8 + c] & 0x10) ? 0 : r[8 + c] & 15);

// Since any short samples are kept together (D0k, 10 December 2026;
// pt3-packing.test.js), the cases these tests were built on play exactly
// and need no nearest: 33 notes, each a different one-frame pitch kick
// (3000 + k on its sixth frame of twelve), and 40 notes of eight frames
// on one pitch, each with its own fall of level. They were:
//   for (let k = 0; k < 33; k++) for (let i = 0; i < 12; i++) { const p =
//     i === 5 ? 3000 + k : 3000; frames.push([p & 255, p >> 8, 0, 0, 0, 0,
//     0, 0x3e, i < 6 ? 12 : 0, 0, 0, 0, 0, 0xff]); }
//   for (let k = 0; k < 40; k++) for (let i = 0; i < 8; i++) { const v = i <
//     6 ? Math.max(1, 15 - Math.floor(i * (1 + (k % 8)) / 3) - (k >> 3)) :
//     0; frames.push([200, 1, 0, 0, 0, 0, 0, 0x3e, v, 0, 0, 0, 0, 0xff]); }
// The tests now stand on cases that still truly need the nearest: more
// lines of their own than 31 samples of 64 lines can hold, however kept
// together. A fixed pseudo-random run makes each row's lines its own.
function run(seed) {
  let x = seed;
  return () => { x = (x * 1103515245 + 12345) % 2147483648; return x >> 8; };
}
// 80 notes of 48 frames on one pitch at level 12, the period wobbling by 0
// to 5 above 3000 on every frame: no two rows alike, more than PT3 holds
// [M, 10 December 2026: the exact search's nearest way needs 60 samples].
function manySounds(count) {
  const next = run(12345);
  const frames = [];
  for (let k = 0; k < (count || 80); k++) {
    for (let i = 0; i < 48; i++) {
      const p = 3000 + next() % 6;
      frames.push([p & 255, p >> 8, 0, 0, 0, 0, 0, 0x3e, 12, 0, 0, 0, 0, 0xff]);
    }
  }
  return frames;
}
// 60 notes of 48 frames on one pitch, the level 1 to 15 on every frame
// [M, 10 December 2026: 45 samples needed, by lines of eight frames].
function manyLevels() {
  const next = run(12345);
  const frames = [];
  for (let k = 0; k < 60; k++) {
    for (let i = 0; i < 48; i++) frames.push([200, 1, 0, 0, 0, 0, 0, 0x3e, 1 + next() % 15, 0, 0, 0, 0, 0xff]);
  }
  return frames;
}

// The largest difference, frame by frame, between what the app plays and
// what the file plays: in cents (tone periods heard on both) and in volume
// steps (the level of a channel heard on either, 0 where silent).
function measured(want, got) {
  let cents = 0;
  let levels = 0;
  want.forEach((a, f) => {
    const b = got[f];
    for (let c = 0; c < 3; c++) {
      if (!heard(a, c) && !heard(b, c)) continue;
      levels = Math.max(levels, Math.abs((heard(a, c) ? level(a, c) : 0) - (heard(b, c) ? level(b, c) : 0)));
      if (heard(a, c) && heard(b, c) && toneOn(a, c) && toneOn(b, c) && tone(a, c) !== tone(b, c)) {
        cents = Math.max(cents, Math.abs(1200 * Math.log2(tone(a, c) / tone(b, c))));
      }
    }
  });
  return { cents, levels };
}

function written(frames, options) {
  const r = formats.fitFramesPT3(frames, Object.assign({ rowFrames: 6 }, options));
  expect(r.ok).toBe(true);
  const back = formats.importPT3(r.bytes);
  expect(back.ok).toBe(true);
  expect(back.report.warnings).toEqual([]);
  expect(back.song.samples.filter((s) => s && s.frames && s.frames.length).length).toBeLessThanOrEqual(31);
  r.played = core.sequenceSong(back.song).frames;
  return r;
}

describe('more than 31 samples: the closest are merged until 31 fit, and the file is written', () => {
  // (On the 33 kicks: { n: 33, max: 31 }.)
  it('the exact search alone refuses, as before', () => {
    const r = formats.fitFramesPT3(manySounds(), { rowFrames: 6, nearest: false });
    expect(r.ok).toBe(false);
    expect(r.reasons).toEqual([{ id: 'reason.samples', values: { n: 60, max: 31 } }]);
  });

  // Was '33 pitch kicks: written with 31 samples, the nearest kick a period
  // step or two away, and said'.
  it('80 notes of wobbling pitch: written with 31 samples, the nearest a few period steps away, and said', () => {
    const want = manySounds();
    const r = written(want);
    expect(r.report.fits).toBe(false);
    expect(r.report.samples).toBe(31);
    const m = measured(want, r.played);
    // Each sample merged into its neighbour: a few periods at 3000, under 3
    // cents (on the 33 kicks, a period or two, about a cent).
    expect(m.cents > 0).toBe(true);
    expect(m.cents < 3).toBe(true);
    expect(m.levels).toBe(0);
    expect(r.nearest.cents).toBeCloseTo(m.cents, 6);
    expect(r.nearest.levels).toBe(0);
    // Said with the whole cents rounded up ("up to"), and not "fits".
    expect(r.notes.filter((n) => n.id === 'nearest')).toEqual([{ id: 'nearest', values: { c: Math.ceil(m.cents), v: 0 } }]);
    expect(r.notes.some((n) => n.id === 'fits')).toBe(false);
  });

  // Was '40 falls of level', with rowFrames 8 as now.
  it('60 notes of changing level: written with at most 31 samples; the largest difference in volume steps is the one measured', () => {
    const want = manyLevels();
    const plainOnly = { volume: false, slide: false, portamento: false, volumeSlide: false, toneAcc: false, offsetAcc: false, noiseBase: false, envelopeSlide: false, onOff: false, oneEffect: false };
    expect(formats.fitFramesPT3(want, { rowFrames: 8, nearest: false, features: plainOnly }).ok).toBe(false);
    const r = written(want, { rowFrames: 8, features: plainOnly });
    const m = measured(want, r.played);
    expect(m.levels > 0).toBe(true);
    expect(r.nearest.levels).toBe(m.levels);
    expect(r.notes.filter((n) => n.id === 'nearest')).toEqual([{ id: 'nearest', values: { c: Math.ceil(r.nearest.cents - 1e-9), v: m.levels } }]);
  });

  it('a song that fits exactly says it fits, and has no nearest', () => {
    // (On the 33 kicks: their first 20, manySounds().slice(0, 12 * 20).)
    const frames = manySounds(20);
    const r = written(frames);
    expect(r.nearest).toBe(undefined);
    expect(r.notes.some((n) => n.id === 'fits')).toBe(true);
    expect(r.notes.some((n) => n.id === 'nearest')).toBe(false);
  });
});

describe('only the hard limits refuse', () => {
  it('more than 85 patterns is still refused', () => {
    // 90 lines of one frame each, a pattern each, each its own pitch.
    const frames = Array.from({ length: 90 }, (_, k) => { const p = 1000 + 7 * k; return [p & 255, p >> 8, 0, 0, 0, 0, 0, 0x3e, 15, 0, 0, 0, 0, 0xff]; });
    const r = formats.fitFramesPT3(frames, { rowFrames: 1, rowsPerPattern: 1 });
    expect(r.ok).toBe(false);
    expect(r.bytes).toBe(undefined);
    expect(r.reasons.map((x) => x.id)).toContain('reason.length');
  });

  it('another player rate and more than one chip are still refused', () => {
    const base = core.createSong();
    const rate = JSON.parse(JSON.stringify(base));
    rate.target.rate = 100;
    expect(formats.fitPT3(rate).ok).toBe(false);
    const chips = JSON.parse(JSON.stringify(base));
    chips.target.chips = 2;
    expect(formats.fitPT3(chips).ok).toBe(false);
  });
});
