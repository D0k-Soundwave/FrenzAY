// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-012, EXP-008. PT3 written the scene's way (D0k, 8 December 2026,
// 23:38 and 23:44; ADR-0034): of the fits that play every frame as the app
// does, the PT3 fitter keeps the closest sound first, then the one with the
// most of the scene's features, then the smallest; smallest is XAY's job.
// So each feature is kept where it gives the same frames even when the
// file without it is smaller, and no frame is changed to make room for one.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const audit = require('../../../scripts/format-audit.js');
const App = load('src/formats/pt3-fit.js');
const { formats, core } = App;

const NONE = 0xff;
const C = (note) => core.periodForFrequency(core.noteToFrequency(note), core.CLOCKS.ZX128);
// On the Pentagon PT3's table 2 is the machine's own tuning: glides come back exact.
const P = (note) => core.periodForFrequency(core.noteToFrequency(note), core.CLOCKS.PENTAGON);

// One frame: { a, b, c } channels as { tone, level, env, noise, quiet }; the
// chip's noise period, envelope period and shape.
function frame(chs, chip) {
  const r = new Array(14).fill(0);
  r[7] = 0x3f;
  r[13] = NONE;
  ['a', 'b', 'c'].forEach((k, c) => {
    const x = chs && chs[k];
    if (!x) return;
    const p = x.tone || 0;
    r[2 * c] = p & 255;
    r[2 * c + 1] = (p >> 8) & 15;
    if (!x.quiet) r[7] &= ~(1 << c);
    if (x.noise) r[7] &= ~(8 << c);
    r[8 + c] = (x.level || 0) | (x.env ? 0x10 : 0);
  });
  const o = chip || {};
  r[6] = o.noise || 0;
  r[11] = (o.envelope || 0) & 255;
  r[12] = ((o.envelope || 0) >> 8) & 255;
  if (o.shape !== undefined) r[13] = o.shape;
  return r;
}
const silent = (n) => Array.from({ length: n || 4 }, () => frame());
const noteA = (tone, levels) => levels.map((level) => frame({ a: { tone, level } })).concat(silent());
const times = (n, make) => [].concat(...Array.from({ length: n }, make));

const FEATURES = ['volume', 'slide', 'portamento', 'volumeSlide', 'toneAcc', 'offsetAcc', 'noiseBase', 'envelopeSlide', 'onOff'];
// The one feature on, the others off (one effect a line stays on: it is a way of placing).
const only = (name) => { const o = { oneEffect: true }; FEATURES.forEach((k) => { o[k] = k === name; }); return o; };
const NO_FEATURES = only(null);

// The fit, its file read back and played: every frame the same (PT3's own
// tuning allowed, as the export reports it).
function fit(frames, options) {
  const r = formats.fitFramesPT3(frames, Object.assign({ rowFrames: 4, rowsPerPattern: 64 }, options));
  expect(r.ok).toBe(true);
  const back = formats.importPT3(r.bytes);
  expect(back.ok).toBe(true);
  const got = core.sequenceSong(back.song).frames;
  const allowed = r.tuning ? r.tuning.largestCents : 0;
  expect(formats.comparePT3Frames(frames, got, allowed).exact).toBe(frames.length);
  r.scan = audit.scanPT3(r.bytes);
  return r;
}

describe('the order: closest sound, then the most scene features, then size', () => {
  const better = formats.pt3BetterFit;
  const made = (o) => Object.assign({ fits: true, cents: 0, centsTotal: 0, written: [], bytes: new Uint8Array(100), samples: 1 }, o);

  it('a fit that plays the frames beats one that does not, whatever its features', () => {
    expect(better(made({ written: [] }), made({ fits: false, written: ['volume', 'slide'] }))).toBe(true);
    expect(better(made({ fits: false, written: ['volume'] }), made({}))).toBe(false);
  });

  it('the closer sound wins over more features and over a smaller file', () => {
    const close = made({ cents: 0.5, centsTotal: 3, bytes: new Uint8Array(400) });
    const rich = made({ cents: 0.9, centsTotal: 3, written: ['volume', 'slide', 'onOff'], bytes: new Uint8Array(100) });
    expect(better(close, rich)).toBe(true);
    expect(better(rich, close)).toBe(false);
    // The same largest difference: the smaller sum of differences.
    const fewer = made({ cents: 0.9, centsTotal: 2, bytes: new Uint8Array(400) });
    expect(better(fewer, rich)).toBe(true);
  });

  it('with the sound the same, the scene\'s way is judged per note: notes held whole (fewer note starts as played) win over more kinds of feature and a smaller file', () => {
    // pt3-spec.md 16.4 step 9 (D0k, 9 December 2026): a note held by one
    // effect or one sample feature beats the same frames spelt line by
    // line; only then more kinds of feature; then size.
    const whole = made({ starts: 2, written: ['slide'], bytes: new Uint8Array(300) });
    const spelt = made({ starts: 9, written: ['slide', 'toneAcc'], bytes: new Uint8Array(200) });
    expect(better(whole, spelt)).toBe(true);
    expect(better(spelt, whole)).toBe(false);
    // The closer sound still comes first.
    expect(better(made({ starts: 9, cents: 0.1 }), made({ starts: 2, cents: 0.5 }))).toBe(true);
  });

  it('with the sound the same, more features win over a smaller file; with the features the same, the smaller file', () => {
    const rich = made({ written: ['volume', 'noiseBase'], bytes: new Uint8Array(300) });
    const small = made({ written: ['volume'], bytes: new Uint8Array(200) });
    expect(better(rich, small)).toBe(true);
    expect(better(small, rich)).toBe(false);
    expect(better(made({ written: ['slide'], bytes: new Uint8Array(150) }), small)).toBe(true);
    // A full tie keeps the one met first.
    expect(better(made({ written: ['slide'] }), made({ written: ['volume'] }))).toBe(false);
  });
});

// Each feature, with frames where it holds each note whole (judged per
// note, pt3-spec.md 16.4 step 9) and, for seven of them, writing it makes
// the file larger than the plain fit: the feature is still kept, and every
// frame is exact (fit()). Channel volume and portamento holding whole
// notes make the file smaller here; they are kept all the same.
describe('each feature is preferred over a smaller plain fit; frames exact', () => {
  function preferred(name, frames, options, smaller) {
    const plain = fit(frames, Object.assign({}, options, { features: NO_FEATURES }));
    expect(plain.report.features).toEqual([]);
    const r = fit(frames, Object.assign({}, options, { features: only(name) }));
    expect(r.report.features).toEqual([name]);
    if (!smaller) expect(r.bytes.length > plain.bytes.length).toBe(true);
    // With every feature on, never fewer features (another may serve the
    // same frames: then the smaller of the two).
    const all = fit(frames, options);
    expect(all.report.features.length >= 1).toBe(true);
    return r;
  }

  it('channel volume: a quieter note shares the loud note\'s sample whole at a channel volume', () => {
    // Line volumes 15, 14, 12, 10, 8 at channel volume 8 give 8, 7, 6, 5, 4.
    const frames = [].concat(noteA(C(60), [15, 14, 12, 10, 8, 8, 8, 8]), noteA(C(60), [8, 7, 6, 5, 4, 4, 4, 4]));
    const r = preferred('volume', frames, {}, true);
    expect(r.scan.commands.volume > 0).toBe(true);
    expect(r.report.samples).toBe(1);
  });

  it('channel volume: a quieter note that no channel volume gives from the loud note whole is not spelt a line at a time to share lines (judged per note)', () => {
    const frames = [].concat(noteA(C(60), [15, 13, 11, 9, 9, 9, 9, 9]), noteA(C(60), [15, 15, 13, 11, 11, 11, 11, 11]));
    const r = fit(frames);
    expect(r.report.features).not.toContain('volume');
    expect(r.report.samples).toBe(2);
  });

  it('tone slide with every feature on: one slide a note, not a slide on each line with accumulating tone (judged per note)', () => {
    // Down in pitch (the period grows by 3 every 2 frames), then up (shrinks by 5 every frame).
    const down = [];
    for (let i = 0; i < 24; i++) down.push(frame({ a: { tone: P(60) + Math.floor(i / 2) * 3, level: 15 } }));
    const up = [];
    for (let i = 0; i < 24; i++) up.push(frame({ a: { tone: P(64) - i * 5, level: 15 } }));
    const frames = [].concat(down, silent(), up, silent());
    const r = fit(frames, { machine: 'PENTAGON' });
    const back = formats.importPT3(r.bytes).song;
    const starts = [];
    const slides = [];
    back.positions.forEach((pi) => App.core.positionCells(back.patterns[pi]).forEach((list) => list.forEach((cell) => {
      if (cell && typeof cell.note === 'number') starts.push(cell.note);
      (cell && cell.effects || []).forEach((fx) => { if (fx.type === 'slide') slides.push(fx); });
    })));
    expect(starts.length).toBe(2);
    expect(slides).toEqual([{ type: 'slide', delay: 2, step: 3 }, { type: 'slide', delay: 1, step: -5 }]);
    expect(r.report.features).toContain('slide');
    expect(r.report.features).not.toContain('toneAcc');
  });

  it('tone slide: a short slide played eight times, an effect on each note', () => {
    const frames = times(8, () => [0, 1, 2, 3].map((i) => frame({ a: { tone: P(60) + i * 3, level: 15 } })).concat(silent()));
    const r = preferred('slide', frames, { machine: 'PENTAGON' });
    expect(r.scan.effects.slideUp.length > 0).toBe(true);   // the period up (pitch down)
  });

  it('portamento: a glide down three semitones that lands on its note, played four times, one effect a glide', () => {
    const frames = times(4, () => {
      const a = P(60);
      const b = P(57);
      const out = [];
      for (let i = 0; i < 8; i++) out.push(frame({ a: { tone: a, level: 15 } }));
      let amount = 0;
      let reached = false;
      for (let i = 0; i < 40; i++) {
        out.push(frame({ a: { tone: reached ? b : a + amount, level: 15 } }));
        if ((i + 1) % 2 === 0 && !reached) { amount += 7; if (amount >= b - a) reached = true; }
      }
      return out.concat(silent());
    });
    const r = preferred('portamento', frames, { machine: 'PENTAGON' }, true);
    expect(r.scan.effects.portamento.length).toBe(4);
    expect(fit(frames, { machine: 'PENTAGON' }).report.features).toContain('portamento');
  });

  it('sample volume slide: a level that steps down and up by one, one line more than as it is', () => {
    const r = preferred('volumeSlide', noteA(C(60), [15, 14, 15, 14, 15, 14, 15, 14]));
    expect(r.scan.samples.some((x) => x.lines.volDown > 0 || x.lines.volUp > 0)).toBe(true);
  });

  it('accumulating tone: a three-step wobble, its changes one line more than its offsets', () => {
    const frames = [0, 3, 1, 0, 3, 1, 0, 3, 1, 0, 3, 1].map((x) => frame({ a: { tone: C(60) + x, level: 15 } })).concat(silent());
    const r = preferred('toneAcc', frames);
    expect(r.scan.samples.some((x) => x.lines.accTone > 0)).toBe(true);
  });

  it('accumulating noise: a three-step noise wobble, its changes one line more than its offsets', () => {
    const frames = [0, 3, 1, 0, 3, 1, 0, 3, 1, 0, 3, 1].map((x) => frame({ a: { quiet: true, noise: true, level: 12 } }, { noise: 8 + x })).concat(silent());
    const r = preferred('offsetAcc', frames);
    expect(r.scan.samples.some((x) => x.lines.accOffset > 0)).toBe(true);
  });

  it('base noise: a hiss at one noise period throughout, the base set in the pattern though it adds bytes', () => {
    const hiss = () => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => frame({ a: { quiet: true, noise: true, level: 12 - i } }, { noise: 7 + (i % 2) })).concat(silent());
    const r = preferred('noiseBase', [].concat(hiss(), hiss()));
    expect(r.scan.commands.noise > 0).toBe(true);
  });

  it('envelope slide: the same rising buzz eight times, an effect on each start', () => {
    const buzz = (periods, start) => periods.map((e, i) => frame({ a: { quiet: true, env: true } }, i === 0 ? { envelope: start, shape: 10 } : { envelope: e }));
    const frames = times(8, () => buzz([100, 100, 103, 103, 106, 106, 109, 109], 100)).concat(silent());
    const r = preferred('envelopeSlide', frames);
    expect(r.scan.effects.envelopeSlide.length > 0).toBe(true);
  });

  it('on/off: a note gated on 3 frames, off 2, through ten lines, four times, one effect each time the note starts', () => {
    // Lines of 7 frames: the gate runs through whole lines, then a silent line.
    const frames = times(4, () => times(14, () => Array.from({ length: 5 }, (x, i) => frame(i < 3 ? { a: { tone: C(60), level: 15 } } : null))).concat(silent(7)));
    const r = preferred('onOff', frames, { rowFrames: 7 });
    // Each note is 70 frames, longer than a sample's 64 lines, so it starts again once.
    expect(r.scan.effects.onOff.length).toBe(8);
    expect(fit(frames, { rowFrames: 7 }).report.features).toContain('onOff');
  });
});
