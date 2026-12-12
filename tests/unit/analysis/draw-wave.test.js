// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-025. Draw a wave: one cycle drawn by the user, played at a note
// as a recording, and the chip's closest way to play it found among the
// ways of draw-a-wave.md section 2, each played by the app's own planner
// and engine and scored by tone colour (the comparison Copy a sound uses).
//
// Figures: each start (Square, Sawtooth, Triangle, drawn as the chip plays
// them) comes back as its own way at 90 or more [A: draw-a-wave.md section
// 5], at notes 48 and 60 (C3, C4), below the range where the buzz's coarse
// pitch steps pass 15 cents for a triangle (OUT_OF_TUNE [A]); measured
// values are printed.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');

const App = load('src/analysis/draw-wave.js');
load('src/presets/sound-library.js');
load('src/engine/render.js');
const A = App.analysis;
const core = App.core;

const family = (id) => id.replace('+tone', '');

describe('draw a wave: the starts come back as their own way', () => {
  const own = { square: 'tone', sawtooth: 'saw-down', triangle: 'triangle' };
  Object.keys(own).forEach((start) => {
    [48, 60].forEach((note) => {
      it(start + ' at note ' + note + ' is ' + own[start] + ' at 90 or more', () => {
        const r = A.drawWave(A.startWave(start), { note });
        console.log('  ' + start + ' ' + note + ': ' + r.ways.slice(0, 3).map((w) => w.id + ' ' + w.closeness).join(', '));
        expect(r.ok).toBe(true);
        expect(family(r.best.id)).toBe(own[start]);
        expect(r.best.closeness >= 90).toBe(true);
      });
    });
  });
  it('a sawtooth drawn rising is the rising buzz, shape 12', () => {
    const r = A.drawWave(A.startWave('sawtooth').slice().reverse(), { note: 48 });
    expect(family(r.best.id)).toBe('saw-up');
    expect(r.best.shape).toBe(12);
  });
});

describe('draw a wave: the ways scored', () => {
  const sq = A.startWave('square');
  const saw = A.startWave('sawtooth');
  const between = sq.map((v, i) => (v + saw[i]) / 2);
  const r = A.drawWave(between, { note: 48 });
  it('a drawing between two ways scores both, the better first', () => {
    console.log('  between: ' + r.ways.map((w) => w.id + ' ' + w.closeness).join(', '));
    const tone = r.ways.find((w) => w.id === 'tone');
    const sawWay = r.ways.find((w) => family(w.id) === 'saw-down');
    expect(!!tone && !!sawWay).toBe(true);
    const first = r.ways.indexOf(tone) < r.ways.indexOf(sawWay) ? tone : sawWay;
    const second = first === tone ? sawWay : tone;
    expect(first.closeness >= second.closeness).toBe(true);
    // Each scores well above a way it is not.
    const hiss = r.ways.find((w) => w.id === 'tone+hiss');
    expect(second.closeness > hiss.closeness).toBe(true);
  });
  it('lists every way of section 2 once, best first, each with its cost', () => {
    for (let i = 1; i < r.ways.length; i++) expect(r.ways[i - 1].closeness >= r.ways[i].closeness).toBe(true);
    const ids = r.ways.map((w) => w.id);
    expect(new Set(ids).size).toBe(ids.length);
    ['tone', 'tone+hiss', 'octave', 'fifth'].forEach((id) => expect(ids.includes(id)).toBe(true));
    expect(ids.some((id) => family(id) === 'triangle' || id === 'triangle-rising')).toBe(true);
    r.ways.forEach((w) => expect(['none', 'buzz', 'hiss'].includes(w.cost)).toBe(true));
    expect(r.ways.find((w) => w.id === 'tone').cost).toBe('none');
    expect(r.ways.find((w) => w.id === 'tone+hiss').cost).toBe('hiss');
  });
  it('every way is an ordinary sound of the library; a buzz way carries its Lite version', () => {
    r.ways.forEach((w) => {
      expect(core.soundErrors(w.sound)).toEqual([]);
      if (w.sound.buzz) expect(!!w.sound.lite && !w.sound.lite.buzz).toBe(true);
    });
  });
});

describe('draw a wave: one engine', () => {
  it('the copy heard is the best way played by the planner and engine, as a song plays it', () => {
    // A2 (45): a triangle in tune. (Once C3, where the triangle is past the
    // buzz tuning limit and a song plays its Lite: the next test.)
    const r = A.drawWave(A.startWave('triangle'), { note: 45 });
    const total = Math.round(A.DRAW.SECONDS * core.frameRate(r.machine));
    const again = A.playSound(r.best.sound, 45, total, total, { machine: r.machine });
    expect(again.samples.length).toBe(r.ours.samples.length);
    let most = 0;
    for (let i = 0; i < again.samples.length; i++) most = Math.max(most, Math.abs(again.samples[i] - r.ours.samples[i]));
    expect(most).toBe(0);
    // And the same sound in a song's part plays the same frames.
    const plan = App.allocator.plan({ machine: r.machine, length: total, parts: { tune: { sound: r.best.sound, notes: [{ note: 45, on: 0, off: total }] } } });
    expect(plan.frames.some((f) => f[13] === 10 || f[13] === 14)).toBe(true);
    expect(r.liteForTune).toBe(false);
  });
  it('where the buzz is past the tuning limit the shape is still found, and the copy heard and shown is the Lite a song plays', () => {
    // C3 (48): a triangle's period of 26 is 32 cents sharp.
    const r = A.drawWave(A.startWave('triangle'), { note: 48 });
    expect(family(r.best.id)).toBe('triangle');
    expect(r.liteForTune).toBe(true);
    const total = Math.round(A.DRAW.SECONDS * core.frameRate(r.machine));
    const again = A.playSound(r.best.sound, 48, total, total, { machine: r.machine });
    let most = 0;
    for (let i = 0; i < again.samples.length; i++) most = Math.max(most, Math.abs(again.samples[i] - r.ours.samples[i]));
    expect(most).toBe(0);
    const plan = App.allocator.plan({ machine: r.machine, length: total, parts: { tune: { sound: r.best.sound, notes: [{ note: 48, on: 0, off: total }] } } });
    expect(plan.frames.some((f) => (f[8] & 0x10) !== 0)).toBe(false);
    expect(A.chooseWay(r, 'tone').liteForTune).toBe(false);
  });
});

describe('draw a wave: the buzz shared, and out of tune', () => {
  it('a song already using the buzz gets the stand-in when the best needs the buzz', () => {
    const r = A.drawWave(A.startWave('sawtooth'), { note: 48, buzzBusy: true });
    expect(r.best.cost).toBe('buzz');
    expect(r.standIn).toBe(true);
    expect(A.drawWave(A.startWave('sawtooth'), { note: 48 }).standIn).toBe(false);
    expect(A.drawWave(A.startWave('square'), { note: 48, buzzBusy: true }).standIn).toBe(false);
  });
  it('says when the best way\'s buzz is more than 15 cents off the note', () => {
    expect(A.drawWave(A.startWave('sawtooth'), { note: 48 }).outOfTune).toBe(false);
    const high = A.drawWave(A.startWave('sawtooth'), { note: 84 });
    expect(Math.abs(high.ways.find((w) => w.cost === 'buzz').cents) > 15).toBe(true);
  });
});

describe('draw a wave: what it accepts', () => {
  it('a flat line is not a wave', () => {
    expect(A.drawWave([0.2, 0.2, 0.2, 0.2]).ok).toBe(false);
    expect(A.drawWave([0.2, 0.2, 0.2, 0.2]).reason).toBe('flat');
  });
  it('refuses points out of range and too few points', () => {
    expect(() => A.drawWave([0])).toThrow();
    expect(() => A.drawWave([0, 2])).toThrow();
    expect(() => A.drawWave([0, NaN])).toThrow();
    expect(() => A.startWave('sine')).toThrow();
  });
  it('the drawing as a recording repeats the cycle at the note, its loudest point at half scale', () => {
    const rec = A.waveRecording(A.startWave('square', 8), 441, { sampleRate: 44100 });
    expect(rec.samples.length).toBe(22050);
    let peak = 0;
    for (let i = 0; i < rec.samples.length; i++) peak = Math.max(peak, Math.abs(rec.samples[i]));
    expect(Math.abs(peak - 0.5) < 1e-6).toBe(true);
    expect(rec.samples[0]).toBe(rec.samples[100]);
  });
});

describe('draw a wave: the drawing settles into the chip\'s copy', () => {
  const table = A.chipLevels(core.machines.listed()[0].id);
  // The size of the chip's biggest volume step, as a share of the -1 to 1 range.
  let step = 0;
  for (let l = 1; l < 16; l++) step = Math.max(step, 2 * (table[l] - table[l - 1]));
  const apart = (a, b) => { let most = 0; for (let i = 0; i < a.length; i++) most = Math.max(most, Math.abs(a[i] - b[i])); return most; };
  // The share of points within one volume step; the few at a steep edge are a sample or two off, as the engine's output is band-limited.
  const within = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) <= step) n++; return n / a.length; };
  it('every way carries one cycle of what the engine plays, as many points as the drawing, from -1 to 1', () => {
    const r = A.drawWave(A.startWave('sawtooth'), { note: 48 });
    r.ways.forEach((w) => {
      expect(w.cycle.length).toBe(256);
      expect(Math.min.apply(null, w.cycle)).toBe(-1);
      expect(Math.max.apply(null, w.cycle)).toBe(1);
    });
  });
  it('the starts do not move: each start is the cycle of its own way, 95% of its points within one volume step', () => {
    // A2 (45): every buzz in tune (C3 once; the triangle is past the
    // tuning limit there, and its copy is the Lite).
    [['square', 'tone'], ['sawtooth', 'saw-down'], ['triangle', 'triangle']].forEach(([start, id]) => {
      const wave = A.startWave(start);
      const r = A.drawWave(wave, { note: 45 });
      const w = r.ways.find((x) => x.id === id);
      const share = within(wave, w.cycle);
      console.log('  ' + start + ' against its cycle: ' + (share * 100).toFixed(1) + '% of points within one step (' + step.toFixed(3) + ')');
      expect(share >= 0.95).toBe(true);
    });
  });
  it('the cycle is what the engine renders: its correlation with the played recording is above 0.98', () => {
    const r = A.drawWave(A.startWave('sawtooth'), { note: 48 });
    const c = r.best.cycle;
    // Average the played recording's cycles the same way and compare shapes.
    const x = r.ours.samples;
    const hz = core.noteToFrequency(48);
    const per = r.ours.rate / hz;
    const mean = c.reduce((p, q) => p + q, 0) / c.length;
    // The recording near its end, one note's cycle long, against the cycle at every shift: the best shift matches.
    let top = -1;
    const from = Math.round(x.length * 0.6);
    const seg = []; for (let k = 0; k < 256; k++) seg.push(x[from + Math.round(k * per / 256)]);
    const sm = seg.reduce((p, q) => p + q, 0) / 256;
    for (let sh = 0; sh < 256; sh++) {
      let dot = 0; let aa = 0; let bb = 0;
      for (let k = 0; k < 256; k++) { const u = c[(k + sh) % 256] - mean; const v = seg[k] - sm; dot += u * v; aa += u * u; bb += v * v; }
      top = Math.max(top, dot / Math.sqrt(aa * bb));
    }
    expect(top > 0.98).toBe(true);
  });
  it('choosing another way makes it the best, with its own copy and flags', () => {
    const r = A.drawWave(A.startWave('sawtooth'), { note: 48, buzzBusy: true });
    const tone = A.chooseWay(r, 'tone');
    expect(tone.best.id).toBe('tone');
    expect(tone.ours === r.ways.find((w) => w.id === 'tone').ours).toBe(true);
    expect(tone.standIn).toBe(false);
    expect(A.chooseWay(r, r.best.id).standIn).toBe(true);
    expect(A.chooseWay(r, 'no such way')).toBe(null);
  });
  it('a drawing between two ways settles into the best way\'s shape, not its own', () => {
    const sq = A.startWave('square'); const saw = A.startWave('sawtooth');
    const between = sq.map((v, i) => (v + saw[i]) / 2);
    const r = A.drawWave(between, { note: 48 });
    expect(apart(between, r.best.cycle) > 0.05).toBe(true);
  });
});
