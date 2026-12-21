// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-008, EXP-012. The PT3 fitter writes the features the scene's PT3
// files rely on (format audit, 8 December 2026 [M]) wherever they give the
// app's frames exactly: channel volume, tone slide and portamento, sample
// volume slides, accumulating tone and noise offsets, the base noise period
// in the pattern, envelope slide and on/off; and at most one effect on a
// line where that can be helped. For each: frames made by hand that the
// feature fits (the file uses it, and read back and played it gives every
// frame), and frames it cannot give (the feature is not written, and the
// file still gives every frame). The closest sound, then the most
// features, then size (ADR-0034, which replaced size first): a feature is
// kept where it gives the same frames even when the file is larger
// (pt3-closest-first.test.js shows each). Where a test shows one feature's
// own shape, the fit is asked for that feature alone (`alone`): with every
// feature on, another may hold the same frames as well.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const audit = require('../../../scripts/format-audit.js');
const App = load('src/formats/pt3-fit.js');
const { formats, core } = App;

const CLOCK = core.CLOCKS.ZX128;
const period = (note) => core.periodForFrequency(core.noteToFrequency(note), CLOCK);
const NONE = 0xff;

// One frame: { a, b, c } channels as { tone, level, env (true: buzz on),
// noise (true: noise on), quiet (true: tone off) }; noise period, envelope
// period and shape for the chip.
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
// A note on channel A: one frame per level, at the tone period, then a
// silent line (4 frames), so the next note starts after silence.
const noteA = (tone, levels) => levels.map((level) => frame({ a: { tone, level } })).concat([0, 1, 2, 3].map(() => frame()));

const ALL_OFF = { volume: false, slide: false, portamento: false, volumeSlide: false, toneAcc: false, offsetAcc: false, noiseBase: false, envelopeSlide: false, onOff: false, oneEffect: false };
// The one feature on, the others off (one effect a line on).
const alone = (name) => Object.assign({}, ALL_OFF, { oneEffect: true, [name]: true });

// The fit, its file read back and played, every frame the same (PT3's own
// tuning allowed, as the export reports it), and what the file uses.
function fit(frames, options) {
  const r = formats.fitFramesPT3(frames, Object.assign({ rowFrames: 4, rowsPerPattern: 64 }, options));
  expect(r.ok).toBe(true);
  const back = formats.importPT3(r.bytes);
  expect(back.ok).toBe(true);
  const got = core.sequenceSong(back.song).frames;
  const allowed = r.tuning ? r.tuning.largestCents : 0;
  expect(formats.comparePT3Frames(frames, got, allowed).exact).toBe(frames.length);
  r.scan = audit.scanPT3(r.bytes);
  r.song = back.song;
  return r;
}
const effectsOf = (song, type) => {
  const out = [];
  song.patterns.forEach((p) => App.core.positionCells(p).forEach((list) => list.forEach((cell) => (cell && cell.effects || []).forEach((fx) => { if (fx.type === type) out.push(fx); }))));
  return out;
};
const cellsWith = (song, key) => {
  const out = [];
  song.patterns.forEach((p) => App.core.positionCells(p).forEach((list, c) => list.forEach((cell) => { if (cell && cell[key] !== undefined) out.push({ c, value: cell[key] }); })));
  return out;
};
const linesOf = (song) => [].concat(...song.samples.map((s) => core.instrumentForm.tableLines(s).frames));

describe('channel volume (C1-CF): one sample for a sound at several levels', () => {
  // Line volumes 15, 14, 12, 10, 8 at channel volume 8 give 8, 7, 6, 5, 4
  // in both of PT3's volume tables (the older and the newer).
  const loud = [15, 14, 12, 10, 8, 8, 8, 8];
  const quiet = [8, 7, 6, 5, 4, 4, 4, 4];
  const C4 = period(60);

  it('a sound played loud and quiet is one sample, the quiet note written at channel volume 8', () => {
    const frames = [].concat(noteA(C4, loud), noteA(C4, quiet), noteA(C4, loud), noteA(C4, quiet));
    const r = fit(frames);
    expect(r.report.samples).toBe(1);
    expect(r.report.features).toContain('volume');
    expect(r.scan.commands.volume > 0).toBe(true);
    expect(cellsWith(r.song, 'volume').map((x) => x.value)).toContain(8);
    // Without channel volume: two samples, as before.
    const plain = fit(frames, { features: ALL_OFF });
    expect(plain.report.samples).toBe(2);
    expect(plain.scan.commands.volume).toBe(0);
  });

  it('a quieter note that no channel volume gives from the loud note whole stays a sample of its own, each note held whole; nothing is lost', () => {
    // 15, 13, 11, 9 against 15, 15, 13, 11: no channel volume turns one
    // note into the other. With a note on every line, lines of one would
    // play at a channel volume as lines of the other; the scene's way is
    // judged per note (pt3-spec.md 16.4 step 9): each note held whole by
    // its sample beats the same frames spelt line by line, so channel
    // volume is not written here. Every frame exact.
    const frames = [].concat(noteA(C4, [15, 13, 11, 9, 9, 9, 9, 9]), noteA(C4, [15, 15, 13, 11, 11, 11, 11, 11]));
    const r = fit(frames, { plain: false });
    expect(r.report.samples).toBe(2);
    expect(r.report.features).not.toContain('volume');
    expect(r.scan.commands.volume).toBe(0);
  });

  it('the file with channel volume is kept over the one without (ADR-0034: the features before size)', () => {
    const frames = [].concat(noteA(C4, loud), noteA(C4, quiet), noteA(C4, loud), noteA(C4, quiet));
    const both = fit(frames);
    expect(both.report.features).toContain('volume');
    expect(fit(frames, { features: ALL_OFF }).report.features).toEqual([]);
  });
});

describe('tone slide and portamento: a pitch that moves the way the effects move it', () => {
  // On the Pentagon PT3's table 2 is the machine's own tuning, so every
  // period below must come back exact.
  const P = (note) => core.periodForFrequency(core.noteToFrequency(note), core.CLOCKS.PENTAGON);
  const opts = { machine: 'PENTAGON' };
  const silentLine = () => [0, 1, 2, 3].map(() => frame());

  it('a period that moves by the same step at the same pace is one tone slide (effect 1) and a one-line sample', () => {
    // Down in pitch (the period grows by 3 every 2 frames), then up (shrinks by 5 every frame).
    const down = [];
    for (let i = 0; i < 24; i++) down.push(frame({ a: { tone: P(60) + Math.floor(i / 2) * 3, level: 15 } }));
    const up = [];
    for (let i = 0; i < 24; i++) up.push(frame({ a: { tone: P(64) - i * 5, level: 15 } }));
    const frames = [].concat(down, silentLine(), up, silentLine());
    const r = fit(frames, Object.assign({ features: alone('slide') }, opts));
    expect(r.report.features).toContain('slide');
    expect(effectsOf(r.song, 'slide')).toEqual([{ type: 'slide', delay: 2, step: 3 }, { type: 'slide', delay: 1, step: -5 }]);
    expect(r.scan.effects.slideUp.length).toBe(1);
    expect(r.scan.effects.slideDown.length).toBe(1);
    expect(r.report.samples).toBe(1);
    expect(linesOf(r.song).length).toBe(1);
    // With every feature on, the slides stay, with whatever else holds the same frames.
    expect(fit(frames, opts).report.features).toContain('slide');
  });

  it('a glide from one note that stops on the next is portamento (effect 2)', () => {
    // The spec's portamento, worked out here again: from the note before
    // (period a) towards the new one (period b) by 7 every 2 frames, and
    // the new note's own period once the slide reaches or passes it.
    const a = P(60);
    const b = P(57);
    const frames = [];
    for (let i = 0; i < 8; i++) frames.push(frame({ a: { tone: a, level: 15 } }));
    let amount = 0;
    let reached = false;
    for (let i = 0; i < 40; i++) {
      frames.push(frame({ a: { tone: reached ? b : a + amount, level: 15 } }));
      if ((i + 1) % 2 === 0 && !reached) { amount += 7; if (amount >= b - a) reached = true; }
    }
    frames.push(...silentLine());
    const r = fit(frames, Object.assign({ features: alone('portamento') }, opts));
    expect(r.report.features).toContain('portamento');
    expect(effectsOf(r.song, 'portamento')).toEqual([{ type: 'portamento', delay: 2, step: 7 }]);
    expect(r.scan.effects.portamento.length).toBe(1);
  });

  it('a pitch that curves is no slide, and a glide that does not stop on a note is no portamento; every frame still exact', () => {
    const curve = [];
    for (let i = 0; i < 24; i++) curve.push(frame({ a: { tone: P(60) + i * i, level: 15 } }));
    const r = fit([].concat(curve, silentLine()), Object.assign({ plain: false }, opts));
    expect(r.report.features).not.toContain('slide');
    expect(effectsOf(r.song, 'slide')).toEqual([]);
    // Off the note: the glide stops 9 short of the new note's period.
    const a = P(60);
    const b = P(57) - 9;
    const frames = [];
    for (let i = 0; i < 8; i++) frames.push(frame({ a: { tone: a, level: 15 } }));
    for (let i = 0; i < 40; i++) frames.push(frame({ a: { tone: Math.min(b, a + Math.floor((i + 1) / 2) * 7 > b ? b : a + Math.floor(i / 2) * 7), level: 15 } }));
    const g = fit(frames.concat(silentLine()), Object.assign({ plain: false }, opts));
    expect(effectsOf(g.song, 'portamento')).toEqual([]);
  });
});

describe('sample volume slides and accumulating offsets: a sound held in fewer lines', () => {
  const C4 = period(60);
  const silentLine = () => [0, 1, 2, 3].map(() => frame());

  it('a fall of one level a frame is a line that slides the volume down, looped (sample volume slide down)', () => {
    const fall = [];
    for (let l = 15; l >= 1; l--) fall.push(l);
    const r = fit(noteA(C4, fall));
    expect(r.report.features).toContain('volumeSlide');
    expect(r.scan.samples.some((x) => x.lines.volDown > 0)).toBe(true);
    expect(linesOf(r.song).length).toBeLessThanOrEqual(3);
    const plain = fit(noteA(C4, fall), { features: ALL_OFF });
    expect(linesOf(plain.song).length).toBe(16);   // the 15 levels and the silent line
  });

  it('a rise of one level a frame slides the volume up (sample volume slide up)', () => {
    const rise = [];
    for (let l = 1; l <= 15; l++) rise.push(l);
    const r = fit(noteA(C4, rise.concat([15, 15, 15, 15])));
    expect(r.report.features).toContain('volumeSlide');
    expect(r.scan.samples.some((x) => x.lines.volUp > 0)).toBe(true);
  });

  it('a kick whose period falls by the same amount each frame, and a noise that rises a step each frame, accumulate in one line each', () => {
    const kick = [];
    for (let i = 0; i < 40; i++) kick.push(frame({ a: { tone: 200 + 37 * i, level: 15 } }));
    const r = fit(kick.concat(silentLine()), { features: { slide: false, portamento: false } });
    expect(r.report.features).toContain('toneAcc');
    expect(r.scan.samples.some((x) => x.lines.accTone > 0)).toBe(true);
    const hiss = [];
    for (let i = 0; i < 40; i++) hiss.push(frame({ a: { quiet: true, noise: true, level: 12 } }, { noise: i % 32 }));
    const n = fit(hiss.concat(silentLine()));
    expect(n.report.features).toContain('offsetAcc');
    expect(n.scan.samples.some((x) => x.lines.accOffset > 0)).toBe(true);
    expect(linesOf(n.song).length).toBeLessThanOrEqual(3);
  });

  it('levels that jump keep their lines; pitches and noise that wander accumulate only in as few lines as before; every frame still exact', () => {
    const r = fit(noteA(C4, [15, 9, 13, 4, 11, 2, 14, 7]), { plain: false });
    expect(r.report.features).not.toContain('volumeSlide');
    // A wander written as changes takes as many lines as written as
    // offsets: the changes are taken on the tie (the features before size,
    // ADR-0034), never more lines for the same features.
    const wander = [0, 5, 3, 11, 2, 9, 1, 7].map((x, i) => frame({ a: { tone: C4 + x * 3, noise: true, level: 12 } }, { noise: [3, 9, 4, 17, 2, 30, 5, 8][i] }));
    const w = fit(wander.concat(silentLine()), { plain: false });
    const plain = fit(wander.concat(silentLine()), { features: ALL_OFF });
    expect(linesOf(w.song).length).toBeLessThanOrEqual(linesOf(plain.song).length);
  });
});

describe('the base noise period in the pattern (20-3F): one sample for a sound at several noise periods', () => {
  const hiss = (noise, n) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => frame({ a: { quiet: true, noise: true, level: 12 - i } }, { noise: noise + (i % 2) }))
    .concat([0, 1, 2, 3].map(() => frame())).slice(0, n || 12);

  it('a hiss played at noise 5 and at noise 12 is one sample, the base set in the pattern', () => {
    const frames = [].concat(hiss(5), hiss(12), hiss(5), hiss(12));
    const r = fit(frames);
    expect(r.report.features).toContain('noiseBase');
    expect(r.scan.commands.noise > 0).toBe(true);
    const bases = cellsWith(r.song, 'noise').map((x) => x.value);
    expect(bases).toContain(5);
    expect(bases).toContain(12);
    expect(r.report.samples).toBe(1);
    const plain = fit(frames, { features: ALL_OFF });
    expect(plain.report.samples).toBe(2);
    expect(plain.scan.commands.noise).toBe(0);
  });

  it('a hiss at one noise period throughout: the base is set once though it adds bytes (ADR-0034), the noise held as offsets from it', () => {
    const r = fit([].concat(hiss(7), hiss(7)));
    expect(r.report.features).toContain('noiseBase');
    expect(cellsWith(r.song, 'noise').map((x) => x.value)).toContain(7);
  });
});

describe('envelope slide (effect 8): an envelope period that moves at a steady pace after its start', () => {
  // A buzz on channel A (tone off, the envelope on), started with shape 10.
  const buzz = (periods, start) => periods.map((e, i) => frame({ a: { quiet: true, env: true } }, i === 0 ? { envelope: start, shape: 10 } : { envelope: e }));

  it('a period rising by 3 every 2 frames is one envelope slide on its start, and no envelope offsets in the sample', () => {
    const rise = [];
    for (let i = 0; i < 24; i++) rise.push(100 + Math.floor(i / 2) * 3);
    const frames = [].concat(buzz(rise, 100), buzz([60, 60, 60, 60, 60, 60, 60, 60], 60), [0, 1, 2, 3].map(() => frame()));
    const r = fit(frames);
    expect(r.report.features).toContain('envelopeSlide');
    expect(effectsOf(r.song, 'envelopeSlide')).toEqual([{ type: 'envelopeSlide', delay: 2, step: 3 }]);
    expect(r.scan.effects.envelopeSlide.length).toBe(1);
    expect(r.scan.samples.every((x) => x.lines.envOffset === 0)).toBe(true);
  });

  it('a period that wanders a little is held by the sample\'s envelope offsets, not a slide; every frame still exact', () => {
    const wander = [100, 101, 104, 109, 103, 100, 108, 102];
    const frames = [].concat(buzz(wander, 100), buzz([60, 60, 60, 60], 60), [0, 1, 2, 3].map(() => frame()));
    const r = fit(frames, { plain: false });
    expect(r.report.features).not.toContain('envelopeSlide');
    expect(effectsOf(r.song, 'envelopeSlide')).toEqual([]);
  });
});

describe('on/off (effect 5): a note gated on and off at a steady pace', () => {
  const C4 = period(60);
  // 3 frames on, 2 off, over and over; the level falls only while it is on.
  const gated = (on, off, n) => {
    const out = [];
    let k = 0;
    for (let i = 0; i < n; i++) {
      if (i % (on + off) < on) out.push(frame({ a: { tone: C4, level: 15 - Math.min(14, k++) } }));
      else out.push(frame());
    }
    return out;
  };

  it('a note on for 3 frames and off for 2 is one note with on/off, its sample only the frames it is on', () => {
    // Lines of 7 frames: no line starts where the note comes back on.
    const frames = gated(3, 2, 35).concat([0, 1, 2, 3, 4, 5, 6].map(() => frame()));
    const r = fit(frames, { rowFrames: 7 });
    expect(r.report.features).toContain('onOff');
    expect(effectsOf(r.song, 'onOff')).toEqual([{ type: 'onOff', on: 3, off: 2 }]);
    expect(r.scan.effects.onOff.length).toBe(1);
  });

  it('a note that goes silent at an uneven pace is no on/off; every frame still exact', () => {
    const heard = [1, 1, 1, 0, 0, 1, 1, 0, 1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 0, 1];
    const frames = heard.map((h) => (h ? frame({ a: { tone: C4, level: 12 } }) : frame())).concat([0, 1, 2, 3].map(() => frame()));
    const r = fit(frames, { rowFrames: 10, plain: false });
    expect(r.report.features).not.toContain('onOff');
    expect(effectsOf(r.song, 'onOff')).toEqual([]);
  });
});

describe('one effect a line: the speed moves to a channel with no effect', () => {
  it('a line where a slide and a change of line length fall together: the speed on another channel, one effect each; every frame exact', () => {
    // Lines of 6 frames. Channel A slides from frame 12; channel B starts a
    // buzz at frame 15, between lines, so the fitter splits that line into
    // two of 3 frames: the speed effect falls on frame 12, with A's slide.
    const P = (note) => core.periodForFrequency(core.noteToFrequency(note), core.CLOCKS.PENTAGON);
    const frames = [];
    for (let f = 0; f < 48; f++) {
      const a = f >= 12 && f < 40 ? { tone: P(64) + Math.floor((f - 12) / 2) * 3, level: 15 } : null;
      const b = f >= 15 && f < 40 ? { quiet: true, env: true } : null;
      frames.push(frame({ a, b }, f === 15 ? { envelope: 80, shape: 10 } : { envelope: 80 }));
    }
    const perLine = (r) => {
      const out = [];
      formats.importPT3(r.bytes).song.patterns.forEach((p) => {
        for (let row = 0; row < p.rows; row++) out.push(App.core.positionCells(p).reduce((n, list) => n + (list[row] && list[row].effects ? list[row].effects.length : 0), 0));
      });
      return out;
    };
    const cells = (r) => {
      const out = [];
      formats.importPT3(r.bytes).song.patterns.forEach((p) => App.core.positionCells(p).forEach((list) => list.forEach((cell) => { if (cell && cell.effects) out.push(cell.effects.length); })));
      return out;
    };
    const r = fit(frames, { rowFrames: 6, machine: 'PENTAGON', plain: false });
    expect(r.report.features).toContain('slide');
    expect(effectsOf(r.song, 'speed').length > 0).toBe(true);
    expect(cells(r).every((n) => n === 1)).toBe(true);
    expect(r.scan.commands.multiEffectLines).toBe(0);
    // Without it, the speed stays on channel A beside the slide.
    const two = fit(frames, { rowFrames: 6, machine: 'PENTAGON', plain: false, features: { oneEffect: false } });
    expect(cells(two).some((n) => n === 2)).toBe(true);
    expect(perLine(two).length).toBe(perLine(r).length);
  });
});
