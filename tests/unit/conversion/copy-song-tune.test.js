// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: CNV-006; roadmap M4.28.
// Copy a whole song: the Tune read at its own pitch and from its own start.
//
// The recordings are our own (tests/helpers/recordings.js and the sounds
// below), so what was played is known:
//   a bright sound whose first harmonic is weak and whose second and third
//     are the loudest (as a trumpet's or a violin's can be), a melody over a
//     held bass: its notes are the Tune's at their own pitch, none an octave
//     or a twelfth (the second or the third harmonic) over it;
//   a melody whose notes rise slowly (0.12 s, a short noise at each start)
//     over chord notes held in the Tune's range: the start of each note is
//     the melody's, not a held chord note heard before the melody's note
//     has grown.
//   a bowed melody at 96 bpm whose notes rise over 0.2 s, with no noise
//     at their starts: each note starts on its own step, not a step late
//     (where the line first takes it, the note has grown for 0.08 s or
//     more, past half a step);
//   and the rule itself (riseStarts) on frames made by hand;
//   a melody over a held chord, landing on the chord's own notes: those
//     notes are the Tune's, not left out as the chord's held notes.
// A note is found when the Tune has a note of the same pitch starting
// within one step of it [A: a step is the grid the song is written on];
// for the bowed melody, on the step itself.
// Floors [M, 2 December 2026, these recordings], held as measured so it
// cannot get worse: the bright melody 12/14 at its own pitch with 2 an
// octave up (before: 4/14, with 12 an octave or a twelfth up); the
// slow melody 14/14 with no held chord note in the Tune (the same before:
// held notes an octave under the melody showed the start misread, but the
// rule leaves an octave alone, so this holds the line rather than proving
// the rule; the known-answer pieces measure it); the bowed melody
// 14 of 14 on their own step (BOWED_FLOOR; before the rise rule 12, with 2
// a step late); the melody on the held chord's notes 8 of its 9 notes on
// a chord note (DOUBLED_FLOOR; before the held-note rule 2, 7/14 in all).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const R = require('../../helpers/recordings.js');

load('src/analysis/copy-sound.js');
load('src/analysis/separate.js');
load('src/presets/part-sounds.js');
load('src/allocator/planner.js');
load('src/engine/render.js');
load('src/optimise/index.js');
load('src/optimise/range-tuning.js');
load('src/optimise/balance.js');
load('src/ui/strings.js');
load('src/ui/strings-copysong-en.js');
load('src/ui/strings-en.js');
load('src/ui/simple-model.js');
const App = load('src/conversion/copy-song.js');
const A = App.analysis;
const C = App.conversion;

// A held note with the harmonic levels `amps` (the first harmonic first),
// rising over `rise` seconds and falling over 30 ms.
function sound(hz, seconds, amps, rise, gain) {
  const out = R.silence(seconds, R.RATE);
  for (let i = 0; i < out.length; i++) {
    const t = i / R.RATE;
    let v = 0;
    amps.forEach((a, k) => { if ((k + 1) * hz < R.RATE / 2) v += a * Math.sin(2 * Math.PI * (k + 1) * hz * t); });
    out[i] = gain * v * Math.min(1, t / rise, (seconds - t) / 0.03);
  }
  return out;
}

function partNotes(song, part) {
  const out = [];
  song.positions.forEach((pi, b) => {
    const pat = song.patterns[pi];
    ((pat.parts || {})[part] || []).forEach((n) => out.push([b * pat.rows + n.row, n.note]));
  });
  return out;
}
function found(want, got) {
  const used = new Set();
  let n = 0;
  want.forEach(([s, v]) => {
    const i = got.findIndex((g, k) => !used.has(k) && g[1] === v && Math.abs(g[0] - s) <= 1);
    if (i >= 0) { used.add(i); n++; }
  });
  return n;
}

// [step, length in sixteenths, note]: D5 C#5 B4 A4 G4 F#4 E4 D4 in the
// first two bars, A4 B4 C#5 D5 E5 D5 after.
const MELODY = [[0, 4, 74], [4, 4, 73], [8, 4, 71], [12, 4, 69], [16, 4, 67], [20, 4, 66], [24, 4, 64], [28, 4, 62],
  [32, 4, 69], [36, 4, 71], [40, 4, 73], [44, 4, 74], [48, 8, 76], [56, 8, 74]];
const BPM = 120;
const BOWED_FLOOR = 14;
const DOUBLED_FLOOR = 8;
const stepS = 60 / BPM / 4;

describe('copying real music: the Tune at its own pitch and from its own start', () => {
  it('a bright melody whose first harmonic is weak is read at its own pitch, not an octave or a twelfth up', () => {
    const amps = [0.12, 1, 0.9, 0.6, 0.5, 0.35, 0.25, 0.2];
    const list = MELODY.map(([s, len, n]) => [s * stepS, sound(R.hzOf(n), len * stepS * 0.95, amps, 0.02, 0.12)]);
    [[0, 16, 38], [16, 16, 43], [32, 16, 45], [48, 16, 38]].forEach(([s, len, n]) => list.push([s * stepS, R.held(R.hzOf(n), len * stepS * 0.95, { harmonics: 6, gain: 0.3 })]));
    const samples = R.place((64 + 4) * stepS, list);
    const r = C.copySong(A.recording([samples], R.RATE), { machine: 'ZX128', bpm: BPM });
    const got = partNotes(r.song, 'tune');
    const right = found(MELODY.map(([s, , n]) => [s, n]), got);
    const up = found(MELODY.map(([s, , n]) => [s, n + 12]), got) + found(MELODY.map(([s, , n]) => [s, n + 19]), got);
    console.log('NOTE: a bright melody with a weak first harmonic: ' + right + '/14 at its own pitch, ' + up + ' an octave or a twelfth up (' + got.map((x) => x.join(':')).join(' ') + ')');
    expect(right >= 12, right + '/14').toBe(true);
    expect(up <= 2, up + ' an octave or a twelfth up').toBe(true);
  });

  it('a melody rising slowly over chord notes held in the Tune\'s range starts with its own notes', () => {
    const amps = [1, 0.5, 0.33, 0.25];
    const up = MELODY.map(([s, len, n]) => [s, len, n + 5]);
    const list = up.map(([s, len, n]) => [s * stepS, sound(R.hzOf(n), len * stepS * 0.95, amps, 0.12, 0.3)]);
    // A short noise at each start, as a bow's or a tongue's.
    up.forEach(([s], i) => list.push([s * stepS, R.hit(0.03, { fade: 0.008, gain: 0.25, seed: 11 + i })]));
    // Held notes that are no octave of a melody note.
    const PAD = [[61, 65, 68], [63, 65, 70], [61, 65, 68], [63, 65, 70]];
    PAD.forEach((ns, b) => ns.forEach((n) => list.push([b * 16 * stepS, R.held(R.hzOf(n), 16 * stepS * 0.95, { harmonics: 4, gain: 0.12 })])));
    const samples = R.place((64 + 4) * stepS, list);
    const r = C.copySong(A.recording([samples], R.RATE), { machine: 'ZX128', bpm: BPM });
    const got = partNotes(r.song, 'tune');
    const right = found(up.map(([s, , n]) => [s, n]), got);
    const pads = new Set([].concat.apply([], PAD));
    const padIn = got.filter(([, n]) => pads.has(n)).length;
    console.log('NOTE: a slowly rising melody over held chord notes: ' + right + '/14, held chord notes in the Tune ' + padIn + ' (' + got.map((x) => x.join(':')).join(' ') + ')');
    expect(right >= 14, right + '/14').toBe(true);
    expect(padIn, 'held chord notes in the Tune').toBe(0);
  });
});

describe('copying real music: a slow start is where the note begins to grow', () => {
  it('a bowed melody whose notes rise slowly starts each note on its own step', () => {
    const bpm = 96;
    const step = 60 / bpm / 4;
    const amps = [1, 0.6, 0.4, 0.3, 0.2];
    const list = MELODY.map(([s, len, n]) => [(s + 4) * step, sound(R.hzOf(n), len * step * 0.97, amps, 0.2, 0.3)]);
    [[0, 16, 50], [16, 16, 55], [32, 16, 57], [48, 16, 50]].forEach(([s, len, n]) => list.push([(s + 4) * step, R.held(R.hzOf(n), len * step * 0.95, { harmonics: 4, gain: 0.2 })]));
    const samples = R.place((64 + 8) * step, list);
    const r = C.copySong(A.recording([samples], R.RATE), { machine: 'ZX128', bpm: bpm });
    const got = partNotes(r.song, 'tune');
    // The song's first step is where the recording's first note is.
    const first = got.length ? got[0][0] : 0;
    const want = MELODY.map(([s, , n]) => [s + first, n]);
    const onStep = want.filter(([s, n]) => got.some((g) => g[1] === n && g[0] === s)).length;
    const late = want.filter(([s, n]) => got.some((g) => g[1] === n && g[0] === s + 1)).length;
    console.log('NOTE: a bowed melody rising over 0.2 s: ' + onStep + '/14 on their own step, ' + late + ' a step late (' + got.map((x) => x.join(':')).join(' ') + ')');
    expect(onStep >= BOWED_FLOOR, onStep + '/14 on their own step').toBe(true);
  });

  // Frames made by hand: 0.02 s apart, one note's level in each.
  const S = C.copySongSteps;
  const FS = 0.02;
  const NOTE = 72;
  function frames(levelAt, count) {
    const out = [];
    for (let i = 0; i < count; i++) {
      const levels = new Array(96 - 28 + 1).fill(0);
      levels[NOTE - 28] = levelAt(i);
      out.push({ time: i * FS, levels: levels });
    }
    return out;
  }
  // Silent to frame 20, rising to 100 by frame 28, held.
  const slow = frames((i) => (i < 20 ? 0.5 : Math.min(100, (i - 19) * 12.5)), 60);
  it('a note taken late starts where its level begins to rise, the note before ending there', () => {
    const notes = [{ from: 0.1, to: 25 * FS, note: 60 }, { from: 25 * FS, to: 50 * FS, note: NOTE }];
    S.riseStarts(notes, slow, FS, []);
    expect(notes[1].from).toBeCloseTo(20 * FS, 9);
    expect(notes[0].to).toBeCloseTo(20 * FS, 9);
  });
  it('a note on a late mark starts where its level begins to rise', () => {
    const notes = [{ from: 25 * FS, to: 50 * FS, note: NOTE }];
    S.riseStarts(notes, slow, FS, [25 * FS]);
    expect(notes[0].from).toBeCloseTo(20 * FS, 9);
  });
  it('a note on its mark whose level rises a frame before it stays on the mark', () => {
    const sudden = frames((i) => (i < 19 ? 0.5 : i === 19 ? 40 : 100), 60);
    const notes = [{ from: 20 * FS, to: 50 * FS, note: NOTE }];
    S.riseStarts(notes, sudden, FS, [20 * FS]);
    expect(notes[0].from).toBeCloseTo(20 * FS, 9);
  });
  it('a note already sounding before (held on) does not move', () => {
    const held = frames(() => 100, 60);
    const notes = [{ from: 25 * FS, to: 50 * FS, note: NOTE }];
    S.riseStarts(notes, held, FS, []);
    expect(notes[0].from).toBeCloseTo(25 * FS, 9);
  });
  it('goes back no further than LATE_S, nor into the first frames of the note before', () => {
    const verySlow = frames((i) => (i < 5 ? 0.5 : Math.min(100, (i - 4) * 4)), 60);
    const alone = [{ from: 30 * FS, to: 50 * FS, note: NOTE }];
    S.riseStarts(alone, verySlow, FS, []);
    expect(alone[0].from).toBeCloseTo(30 * FS, 9);
    const after = [{ from: 18 * FS, to: 25 * FS, note: 60 }, { from: 25 * FS, to: 50 * FS, note: NOTE }];
    S.riseStarts(after, slow, FS, []);
    expect(after[1].from).toBeGreaterThanOrEqual(21 * FS - 1e-9);
  });
});

describe("copying real music: a melody that plays the held chord's notes", () => {
  it("a melody note on a note the chord holds is the Tune's, not left out as held", () => {
    // D major held for four bars (D4 F#4 A4), a melody over it that
    // often lands on the chord's own notes.
    const tune = [[0, 4, 69], [4, 4, 71], [8, 4, 73], [12, 4, 74], [16, 4, 69], [20, 4, 66], [24, 8, 62],
      [32, 4, 66], [36, 4, 69], [40, 4, 71], [44, 4, 69], [48, 4, 66], [52, 4, 64], [56, 8, 62]];
    const list = tune.map(([s, len, n]) => [s * stepS, sound(R.hzOf(n), len * stepS * 0.95, [0.5, 1, 0.8, 0.6, 0.4, 0.3], 0.02, 0.35)]);
    [62, 66, 69].forEach((n) => list.push([0, R.held(R.hzOf(n), 64 * stepS, { harmonics: 4, gain: 0.12 })]));
    [[0, 16, 38], [16, 16, 45], [32, 16, 43], [48, 16, 38]].forEach(([s, len, n]) => list.push([s * stepS, R.held(R.hzOf(n), len * stepS * 0.95, { harmonics: 6, gain: 0.3 })]));
    const samples = R.place((64 + 4) * stepS, list);
    const r = C.copySong(A.recording([samples], R.RATE), { machine: 'ZX128', bpm: BPM });
    const got = partNotes(r.song, 'tune');
    const onChord = tune.filter(([, , n]) => [62, 66, 69].includes(n));
    const right = found(onChord.map(([s, , n]) => [s, n]), got);
    const all = found(tune.map(([s, , n]) => [s, n]), got);
    console.log("NOTE: a melody on the held chord's notes: " + right + '/' + onChord.length + ' of those on a chord note, ' + all + '/14 in all (' + got.map((x) => x.join(':')).join(' ') + ')');
    expect(right >= DOUBLED_FLOOR, right + '/' + onChord.length).toBe(true);
  });
});
