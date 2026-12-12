// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-021, SND-022, NFR-008. Reading a recording for Copy a sound:
// the notes and hits found in it, each with its start, its end and its
// pitch where it has one (the marks of the strip), and a note, the drums or
// the tune taken out of a mix. Plain JavaScript of our own; the recordings
// are our own, made in tests/helpers/recordings.js.
//
// The figures the tests hold the analysis to, and where each comes from:
//   a start within one chip frame, 20 ms [C: 1 / 50.02 frames a second]: a
//     mark then lands on the frame the copy starts on;
//   a pitch within 10 cents [A: about the smallest difference in pitch most
//     listeners hear between two notes; the chip's own step at C6 is 16
//     cents, C: 1200 x log2(107 / 106)], and always the right note;
//   a part taken out of a mix at least 6 dB clearer of the rest than the
//     mix was [C: 6 dB is the rest at half its amplitude beside the part].
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const R = require('../../helpers/recordings.js');

const App = load('src/analysis/separate.js');
load('src/presets/sound-library.js');
load('src/engine/render.js');
const A = App.analysis;
const FRAME = 1 / 50.02;
const rec = (samples) => A.recording([samples], R.RATE);
const cents = (hz, midi) => 1200 * Math.log2(hz / R.hzOf(midi));

describe('the transform the analysis stands on', () => {
  it('a sine is found in its own bin, and the transform undone gives the samples back', () => {
    const n = 1024;
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    for (let i = 0; i < n; i++) re[i] = Math.sin(2 * Math.PI * 37 * i / n) + 0.25 * Math.cos(2 * Math.PI * 100 * i / n);
    const first = Float64Array.from(re);
    A.fft(re, im);
    const mag = (k) => Math.hypot(re[k], im[k]);
    expect(Math.abs(mag(37) - n / 2)).toBeLessThan(1e-6);
    expect(Math.abs(mag(100) - n / 8)).toBeLessThan(1e-6);
    expect(mag(38)).toBeLessThan(1e-6);
    A.fft(re, im, true);
    for (let i = 0; i < n; i++) expect(Math.abs(re[i] - first[i])).toBeLessThan(1e-9);
  });

  it('a recording taken apart into frames and put together again is the same recording', () => {
    const x = R.place(1, [[0.1, R.pluck(220, 0.5)], [0.4, R.hit(0.2)]]);
    const st = A.stft(x, 2048, 512);
    const back = A.istft(st, x.length);
    let worst = 0;
    for (let i = 2048; i < x.length - 2048; i++) worst = Math.max(worst, Math.abs(back[i] - x[i]));
    expect(worst).toBeLessThan(1e-4);
  });

  it('two channels are read as one, and a recording says how long it is', () => {
    const r = A.recording([Float32Array.from([1, 0, 0.5, 0]), Float32Array.from([0, 0, 0.5, 1])], 4);
    expect(Array.from(r.samples)).toEqual([0.5, 0, 0.5, 0.5]);
    expect(r.rate).toBe(4);
    expect(r.seconds).toBe(1);
  });
});

describe('the notes and hits found in a recording (the strip)', () => {
  // Four plucked notes, two noise hits and a chip note, apart from each other.
  const STARTS = [[0.2, 'note', 57], [0.7, 'note', 60], [1.2, 'hit', null], [1.6, 'note', 64], [2.1, 'hit', null], [2.5, 'note', 69]];
  const samples = R.place(3.2, STARTS.map(([at, kind, midi]) => [at, kind === 'hit' ? R.hit(0.25) : R.pluck(R.hzOf(midi), 0.35, { fade: 0.08 })]));
  const found = A.findNotes(rec(samples));

  it('each note and each hit is found once, in order, within a chip frame of where it starts', () => {
    expect(found.marks.length).toBe(STARTS.length);
    let worst = 0;
    found.marks.forEach((m, i) => { worst = Math.max(worst, Math.abs(m.start - STARTS[i][0])); });
    console.log('NOTE: note starts found within ' + (worst * 1000).toFixed(1) + ' ms on our six test sounds (limit ' + (FRAME * 1000).toFixed(1) + ')');
    expect(worst).toBeLessThan(FRAME);
  });

  it('a note has its pitch, a hit has none', () => {
    let worst = 0;
    found.marks.forEach((m, i) => {
      expect(m.kind, 'mark ' + i).toBe(STARTS[i][1]);
      if (STARTS[i][1] === 'hit') { expect(m.hz).toBe(null); expect(m.note).toBe(null); return; }
      expect(m.note, 'mark ' + i).toBe(STARTS[i][2]);
      worst = Math.max(worst, Math.abs(cents(m.hz, STARTS[i][2])));
    });
    console.log('NOTE: pitch of the plucked test notes found within ' + worst.toFixed(1) + ' cents (limit 10)');
    expect(worst).toBeLessThan(10);
  });

  it('each mark ends after it starts, before the next one starts, and once the sound has died away', () => {
    found.marks.forEach((m, i) => {
      expect(m.end).toBeGreaterThan(m.start);
      if (i + 1 < found.marks.length) expect(m.end <= found.marks[i + 1].start).toBe(true);
      // The test sounds are 0.25 and 0.35 s long with silence after.
      expect(m.end - m.start).toBeLessThan(0.4);
      expect(m.end - m.start).toBeGreaterThan(0.04);
    });
  });

  it('the strip has the recording\'s outline to draw, and its length', () => {
    expect(Math.abs(found.seconds - 3.2)).toBeLessThan(0.001);
    expect(found.strip.peaks.length).toBeGreaterThan(100);
    const at = (t) => found.strip.peaks[Math.floor(t / found.strip.seconds)];
    expect(at(0.22)).toBeGreaterThan(at(0.05) * 10 + 0.01);
    for (const p of found.strip.peaks) expect(p >= 0 && p <= 1).toBe(true);
  });

  it('notes played by the chip, one straight after another, are found with their pitches', () => {
    const sound = { volume: 'FEDCBA98765', fade: 1 };
    const notes = [48, 55, 60, 67, 72];
    const step = 12 * FRAME;
    const x = R.place(1.6, notes.map((n, i) => [0.1 + i * step, R.chip(App, sound, n, 11, 12)]));
    const f = A.findNotes(rec(x));
    expect(f.marks.map((m) => m.note)).toEqual(notes);
    f.marks.forEach((m, i) => expect(Math.abs(m.start - (0.1 + i * step)), 'note ' + i).toBeLessThan(FRAME));
  });

  it('silence has no marks, and neither has a recording too short to read', () => {
    expect(A.findNotes(rec(R.silence(1))).marks).toEqual([]);
    expect(A.findNotes(rec(new Float32Array(100))).marks).toEqual([]);
  });

  it('the same notes are found in a recording at another sample rate', () => {
    const x = R.place(1.2, [[0.2, R.pluck(220, 0.35, { rate: 22050, fade: 0.08 })], [0.7, R.hit(0.25, { rate: 22050 })]], 22050);
    const f = A.findNotes(A.recording([x], 22050));
    expect(f.marks.map((m) => m.kind)).toEqual(['note', 'hit']);
    expect(f.marks[0].note).toBe(57);
    expect(Math.abs(f.marks[0].start - 0.2)).toBeLessThan(FRAME);
  });
});

describe('taking a part out of a mix', () => {
  // A tune of four held notes, a bass note under it, and four noise hits.
  // The tune keeps off the bass note's own harmonics but for its last note,
  // D5, a third of a semitone from the bass's seventh: two notes that share
  // a harmonic cannot be told apart there by this method, and are not asked to be.
  const TUNE = [[0.1, 72], [0.6, 77], [1.1, 79], [1.6, 74]];
  const HITS = [0.35, 0.85, 1.35, 1.85];
  const tune = R.place(2.3, TUNE.map(([at, midi]) => [at, R.held(R.hzOf(midi), 0.45)]));
  const bass = R.place(2.3, [[0.1, R.held(R.hzOf(40), 1.95, { gain: 0.25, harmonics: 3 })]]);
  const drums = R.place(2.3, HITS.map((at, i) => [at, R.hit(0.12, { seed: 11 + i, gain: 0.4 })]));
  const mix = R.place(2.3, [[0, tune], [0, bass], [0, drums]]);
  // How much louder the hits are than what lies between them.
  const hitWindows = (x) => {
    let on = 0;
    let off = 0;
    HITS.forEach((at) => {
      on += R.rms(x, Math.round(at * R.RATE), Math.round((at + 0.05) * R.RATE)) ** 2;
      off += R.rms(x, Math.round((at - 0.2) * R.RATE), Math.round((at - 0.05) * R.RATE)) ** 2;
    });
    return R.db(Math.sqrt(on / off));
  };
  // How much of x is the wanted part: the part's share against the rest's.
  const share = (x, want, rest) => {
    let w = 0;
    let r = 0;
    let ww = 0;
    let rr = 0;
    for (let i = 0; i < x.length; i++) { w += x[i] * want[i]; ww += want[i] * want[i]; r += x[i] * rest[i]; rr += rest[i] * rest[i]; }
    return R.db((Math.abs(w) / Math.sqrt(ww)) / (Math.abs(r) / Math.sqrt(rr) + 1e-12));
  };
  const others = (a, b) => { const o = new Float32Array(a.length); for (let i = 0; i < o.length; i++) o[i] = a[i] + b[i]; return o; };

  it('"the drums": the hits stand at least 6 dB clearer of the rest than in the mix, and are found as hits', () => {
    const out = A.takeFromMix(rec(mix), 'drums');
    expect(out.samples.length).toBe(mix.length);
    expect(out.rate).toBe(R.RATE);
    const gain = hitWindows(out.samples) - hitWindows(mix);
    console.log('NOTE: "the drums" on our test mix: the hits ' + gain.toFixed(1) + ' dB clearer of the rest than in the mix (limit 6)');
    expect(gain).toBeGreaterThan(6);
    const marks = A.findNotes(out).marks;
    expect(marks.filter((m) => m.kind === 'hit').length).toBe(HITS.length);
    marks.filter((m) => m.kind === 'hit').forEach((m, i) => expect(Math.abs(m.start - HITS[i])).toBeLessThan(FRAME));
  });

  it('"the tune": the tune stands at least 6 dB clearer of the bass and the hits, and its notes are found', () => {
    const out = A.takeFromMix(rec(mix), 'tune');
    const rest = others(bass, drums);
    const gain = share(out.samples, tune, rest) - share(mix, tune, rest);
    console.log('NOTE: "the tune" on our test mix: the tune ' + gain.toFixed(1) + ' dB clearer of the bass and hits than in the mix (limit 6)');
    expect(gain).toBeGreaterThan(6);
    const marks = A.findNotes(out).marks.filter((m) => m.kind === 'note');
    expect(marks.map((m) => m.note)).toEqual(TUNE.map((t) => t[1]));
  });

  it('"follow this note": the bass note clicked is kept through the recording, the rest at least 6 dB down', () => {
    const out = A.followNote(rec(mix), { hz: R.hzOf(40) });
    expect(out.samples.length).toBe(mix.length);
    const rest = others(tune, drums);
    const gain = share(out.samples, bass, rest) - share(mix, bass, rest);
    console.log('NOTE: "follow this note" on our test mix: the note ' + gain.toFixed(1) + ' dB clearer of the rest than in the mix (limit 6)');
    expect(gain).toBeGreaterThan(6);
    // The note is still there, at more than half its level.
    expect(R.rms(out.samples) / R.rms(bass)).toBeGreaterThan(0.5);
    // A mark from the strip is taken as it is.
    const mark = A.findNotes(rec(bass)).marks[0];
    expect(A.followNote(rec(mix), mark).samples.length).toBe(mix.length);
  });

  it('a hit, which has no pitch, cannot be followed, and an unknown part is refused', () => {
    expect(() => A.followNote(rec(mix), { hz: null })).toThrow();
    expect(() => A.takeFromMix(rec(mix), 'vocals')).toThrow();
  });
});
