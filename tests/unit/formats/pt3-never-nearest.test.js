// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-012. Never the nearest (D0k, 17 December 2026; pt3-spec.md 16.4
// step 9, version 1.13): where PT3 cannot hold a frame exactly (more than
// 31 distinct samples would be needed, or a level, noise or buzz value PT3
// cannot express), PT3 is not offered and XAY is the default, with the
// reason. No approximated PT3 is ever written. This replaces the nearest
// of 9 December 2026 (the closest samples merged until 31 fit, the file
// written with the largest difference said); the cases it was tested on
// are kept here, now refused.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/formats/pt3-fit.js');
const { formats, core } = App;

// Since any short samples are kept together (D0k, 10 December 2026;
// pt3-packing.test.js), simple cases play exactly. These cases have more
// lines of their own than 31 samples of 64 lines can hold, however kept
// together. A fixed pseudo-random run makes each row's lines its own.
function run(seed) {
  let x = seed;
  return () => { x = (x * 1103515245 + 12345) % 2147483648; return x >> 8; };
}
// 80 notes of 48 frames on one pitch at level 12, the period wobbling by 0
// to 5 above 3000 on every frame: no two rows alike, more than PT3 holds
// [M, 10 December 2026: 60 samples needed].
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
const plainOnly = { volume: false, slide: false, portamento: false, volumeSlide: false, toneAcc: false, offsetAcc: false, noiseBase: false, envelopeSlide: false, onOff: false, oneEffect: false };

describe('more than 31 samples: refused with the reason, nothing written, never the nearest', () => {
  it('80 notes of wobbling pitch: refused, 60 samples needed', () => {
    const r = formats.fitFramesPT3(manySounds(), { rowFrames: 6 });
    expect(r.ok).toBe(false);
    expect(r.bytes).toBe(undefined);
    expect(r.nearest).toBe(undefined);
    expect(r.reasons).toEqual([{ id: 'reason.samples', values: { n: 60, max: 31 } }]);
    expect(r.notes.map((n) => n.id)).toEqual(['not-fit', 'reason.samples', 'not-fit-next']);
  });

  it('60 notes of changing level: refused, nothing written', () => {
    const r = formats.fitFramesPT3(manyLevels(), { rowFrames: 8, features: plainOnly });
    expect(r.ok).toBe(false);
    expect(r.bytes).toBe(undefined);
    expect(r.nearest).toBe(undefined);
    expect(r.reasons.map((x) => x.id)).toContain('reason.samples');
  });

  it('asking for the nearest changes nothing: the option is gone', () => {
    const a = formats.fitFramesPT3(manySounds(), { rowFrames: 6 });
    const b = formats.fitFramesPT3(manySounds(), { rowFrames: 6, nearest: true });
    expect(b).toEqual(a);
  });

  it('a song that fits exactly says it fits, and has no nearest', () => {
    const r = formats.fitFramesPT3(manySounds(20), { rowFrames: 6 });
    expect(r.ok).toBe(true);
    expect(r.nearest).toBe(undefined);
    expect(r.report.nearest).toBe(undefined);
    expect(r.notes.some((n) => n.id === 'fits')).toBe(true);
    expect(r.notes.some((n) => n.id === 'nearest')).toBe(false);
    const back = formats.importPT3(r.bytes);
    expect(back.ok).toBe(true);
    const want = manySounds(20).map((x) => Uint8Array.from(x));
    expect(formats.comparePT3Frames(want, core.sequenceSong(back.song).frames, r.tuning ? r.tuning.largestCents : 0).exact).toBe(want.length);
  });

  it('the fitter has no nearest path left', () => {
    const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', '..', '..', 'src', 'formats', 'pt3-fit.js'), 'utf8');
    expect(/mergeNearest|nearness|orNearest|opts\.nearest|options\.nearest/.test(src)).toBe(false);
  });
});

describe('the hard limits refuse as before', () => {
  it('more than 85 patterns is refused', () => {
    // 90 lines of one frame each, a pattern each, each its own pitch.
    const frames = Array.from({ length: 90 }, (_, k) => { const p = 1000 + 7 * k; return [p & 255, p >> 8, 0, 0, 0, 0, 0, 0x3e, 15, 0, 0, 0, 0, 0xff]; });
    const r = formats.fitFramesPT3(frames, { rowFrames: 1, rowsPerPattern: 1 });
    expect(r.ok).toBe(false);
    expect(r.bytes).toBe(undefined);
    expect(r.reasons.map((x) => x.id)).toContain('reason.length');
  });

  it('another player rate and more than one chip are refused', () => {
    const base = core.createSong();
    const rate = JSON.parse(JSON.stringify(base));
    rate.target.rate = 100;
    expect(formats.fitPT3(rate).ok).toBe(false);
    const chips = JSON.parse(JSON.stringify(base));
    chips.target.chips = 2;
    expect(formats.fitPT3(chips).ok).toBe(false);
  });
});
