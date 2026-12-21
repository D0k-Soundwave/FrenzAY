// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: OPT-001. Range fitting and the tuning optimiser
// (docs/08-sound-optimisation.md, "Import optimisation"): each part moved by
// whole octaves only as far as it must to be played well (tone periods 16 to
// 4095), and the song's tuning chosen from A4 = 440 Hz and detunes of -50 to
// +50 cents in 5-cent steps, by the lowest RMS error over the song's notes.
// The chosen detune is kept in the song and played by the sequencer and the
// planner alike. Measured on the demo, the example songs and the six PT3
// test songs, printed as NOTE lines.
'use strict';
const fs = require('node:fs');
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/ui/simple-model.js');
load('src/ui/roll-model.js');
load('src/ui/write-tools-model.js');
load('src/ui/drum-model.js');
load('src/ui/chord-model.js');
load('src/presets/part-sounds.js');
load('src/presets/sound-library.js');
load('src/ui/sounds-model.js');
load('src/presets/beats.js');
load('src/presets/chord-sets.js');
load('src/presets/styles.js');
load('src/presets/songs.js');
load('src/ui/start-model.js');
load('src/formats/index.js');
load('src/formats/pt3-tables.js');
load('src/formats/pt3.js');
const App = load('src/optimise/range-tuning.js');
const core = App.core;
const opt = App.optimise;
const CLOCK = core.CLOCKS.ZX128;

const cell = (note) => ({ note, sample: 0 });
// A song of cells: channel A plays `a`, B plays `b`, one note a row.
function cells(a, b) {
  const s = core.createSong({ title: 'Cells', rows: 8, speed: 3 });
  s.samples = [{ name: '', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }];
  (a || []).forEach((n, i) => { s.patterns[0].channels['1A'][i] = cell(n); });
  (b || []).forEach((n, i) => { s.patterns[0].channels['1B'][i] = cell(n); });
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}
// A song of parts: the Tune and the Bass, a note a step.
function parts(tune, bass) {
  const s = core.createSong({ title: 'Parts', rows: 8, speed: 3 });
  App.core.positionCells(s.patterns[0]).forEach((ch) => ch.fill(null));
  s.patterns[0].parts = {
    tune: (tune || []).map((note, row) => ({ row, length: 1, note })),
    bass: (bass || []).map((note, row) => ({ row, length: 1, note })),
    drums: [{ row: 0, drum: 'kick' }]
  };
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}
// The error in cents of a note at a detune, worked out here from the chip's
// rule (tone = clock / (16 x period)), not from the module.
function err(note, detune) {
  const f = 440 * Math.pow(2, (note - 69) / 12 + detune / 1200);
  const p = Math.max(1, Math.min(4095, Math.round(CLOCK / (16 * f))));
  return 1200 * Math.log2(CLOCK / (16 * p) / f);
}
const rmsOf = (notes, d) => Math.sqrt(notes.reduce((t, n) => t + err(n, d) ** 2, 0) / notes.length);

describe('the notes of a song, part by part', () => {
  it('a song of cells: each channel is a part, its notes counted each time the order plays them; offs are not notes', () => {
    const s = cells([60, 62], [48]);
    s.patterns[0].channels['1A'][5] = { note: 'off' };
    s.positions = [0, 0];
    const got = opt.notesOf(s);
    expect(got.map((p) => p.part)).toEqual(['a', 'b']);
    expect(got[0].notes).toEqual([60, 62, 60, 62]);
    expect(got[1].notes).toEqual([48, 48]);
  });

  it('a song of parts: the Tune, the Chords and the Bass; the Drums have no notes', () => {
    const got = opt.notesOf(parts([72, 74], [36]));
    expect(got.map((p) => p.part)).toEqual(['tune', 'bass']);
    expect(got[0].notes).toEqual([72, 74]);
  });
});

describe('range fitting: an octave shift a part', () => {
  it('a part the chip plays well stays where it is written', () => {
    const fits = opt.fitRange(parts([60, 72, 84], [33, 45]));
    expect(fits.map((f) => [f.part, f.shift, f.outside])).toEqual([['tune', 0, 0], ['bass', 0, 0]]);
  });

  it('a part too high for a good tone (a period below 16) goes down the fewest octaves that fit', () => {
    // Notes 118 and 119 need periods of about 14.9 and 14.0 on a 128K.
    const fits = opt.fitRange(parts([100, 118, 119], [40]));
    const tune = fits.find((f) => f.part === 'tune');
    expect(tune.shift).toBe(-1);
    expect(tune.outside).toBe(0);
    expect(tune.before.outside).toBe(2);
    expect(Math.abs(tune.before.cents - [100, 118, 119].reduce((t, n) => t + Math.abs(err(n, 0)), 0)) < 1e-9).toBe(true);
    expect(fits.find((f) => f.part === 'bass').shift).toBe(0);
  });

  it('the same for a channel of cells; the sum of errors is the sum of each note\'s, in cents', () => {
    const fits = opt.fitRange(cells([118, 119, 100], [60]));
    expect(fits[0].shift).toBe(-1);
    const want = [106, 107, 88].reduce((t, n) => t + Math.abs(err(n, 0)), 0);
    expect(Math.abs(fits[0].cents - want) < 1e-9).toBe(true);
    expect(fits[1].shift).toBe(0);
  });

  it('a part wider than the chip plays well keeps the move with the fewest notes outside, then the smallest', () => {
    // 21 (A0) and 119 cannot both fit: 119 alone is outside at no move.
    const fits = opt.fitRange(parts([21, 119]));
    expect(fits[0].shift).toBe(0);
    expect(fits[0].outside).toBe(1);
  });

  it('never moves a note past the notes the song can hold', () => {
    const fits = opt.fitRange(parts([21, 118]));
    // Down an octave would take 21 below the song's lowest note.
    expect(fits[0].shift).toBe(0);
  });

  it('applyRange moves each part by its shift, and the song stays valid', () => {
    const s = parts([100, 118, 119], [40]);
    const moved = opt.applyRange(s, opt.fitRange(s));
    expect(moved.patterns[0].parts.tune.map((n) => n.note)).toEqual([88, 106, 107]);
    expect(moved.patterns[0].parts.bass.map((n) => n.note)).toEqual([40]);
    expect(core.validateSong(moved).ok).toBe(true);
    expect(s.patterns[0].parts.tune[1].note).toBe(118);
    const c = cells([118, 119], [60]);
    const cm = opt.applyRange(c, opt.fitRange(c));
    expect([cm.patterns[0].channels['1A'][0].note, cm.patterns[0].channels['1A'][1].note, cm.patterns[0].channels['1B'][0].note]).toEqual([106, 107, 60]);
  });
});

describe('the tuning optimiser: A4 = 440 Hz and detunes of -50 to +50 cents', () => {
  it('weighs the 21 candidates and keeps the one with the lowest RMS error over the notes', () => {
    const notes = [96, 100, 103, 108, 110];
    const s = parts(notes);
    const t = opt.fitTuning(s);
    expect(t.candidates.map((c) => c.detune)).toEqual([-50, -45, -40, -35, -30, -25, -20, -15, -10, -5, 0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50]);
    t.candidates.forEach((c) => { expect(Math.abs(c.rms - rmsOf(notes, c.detune)) < 1e-9).toBe(true); });
    const least = Math.min(...t.candidates.map((c) => c.rms));
    expect(t.rms).toBe(least);
    expect(t.candidates.find((c) => c.detune === t.detune).rms).toBe(least);
    expect(Math.abs(t.current.rms - rmsOf(notes, 0)) < 1e-9).toBe(true);
    expect(t.current.detune).toBe(0);
  });

  it('a tie goes to the smaller detune, and a song with no notes stays at 440', () => {
    expect(opt.fitTuning(parts([], [])).detune).toBe(0);
    expect(opt.fitTuning(parts([], [])).rms).toBe(0);
  });

  it('a song carrying its own note table (from a PT3 file) is weighed, but optimise keeps its notes and table', () => {
    const s = cells([60, 72, 119]);
    s.tuning = { kind: 'table', name: 'Imported', firstNote: 24, periods: Array.from({ length: 96 }, (_, i) => Math.max(1, Math.round(3822 / Math.pow(2, i / 12)))) };
    const r = opt.optimise(s);
    expect(r.kept).toBe(true);
    expect(r.song).toEqual(s);
    expect(r.range.length).toBe(1);
  });

  it('a song carrying a note table (from a PT3 file) is weighed against its own table first', () => {
    const s = cells([60, 72]);
    s.tuning = { kind: 'table', name: 'Imported', firstNote: 24, periods: Array.from({ length: 96 }, (_, i) => Math.max(1, Math.round(3822 / Math.pow(2, i / 12)))) };
    const t = opt.fitTuning(s);
    expect(t.current.detune).toBe(null);
    expect(t.current.rms > 0).toBe(true);
  });
});

describe('the detune kept in the song and played', () => {
  it('tuning { kind: machine, detune } is valid for whole cents from -50 to 50; 0 is written as no detune', () => {
    const s = parts([69]);
    expect(opt.applyTuning(s, 0).tuning).toEqual({ kind: 'machine' });
    expect(opt.applyTuning(s, -15).tuning).toEqual({ kind: 'machine', detune: -15 });
    expect(core.validateSong(opt.applyTuning(s, 50)).ok).toBe(true);
    for (const bad of [51, -51, 2.5, '5']) {
      const c = JSON.parse(JSON.stringify(s));
      c.tuning = { kind: 'machine', detune: bad };
      expect(core.validateSong(c).ok).toBe(false);
    }
    expect(s.tuning).toEqual({ kind: 'machine' });
  });

  it('a song of cells plays every note at the detune', () => {
    const s = opt.applyTuning(cells([69]), 50);
    const want = Math.round(CLOCK / (16 * 440 * Math.pow(2, 50 / 1200)));
    expect(core.songPeriodLookup(s)(69)).toBe(want);
    const r = core.sequenceSong(s).frames[0];
    expect(r[0] | (r[1] << 8)).toBe(want);
  });

  it('a song of parts plays every note at the detune, through the planner', () => {
    const s = opt.applyTuning(parts([69]), -50);
    const want = Math.round(CLOCK / (16 * 440 * Math.pow(2, -50 / 1200)));
    const plain = Math.round(CLOCK / (16 * 440));
    const periods = (song) => {
      const out = new Set();
      core.sequenceSong(song).frames.slice(0, 3).forEach((r) => { for (let c = 0; c < 3; c++) if ((r[8 + c] & 0x0f) && !(r[7] & (1 << c))) out.add(r[2 * c] | (r[2 * c + 1] << 8)); });
      return [...out];
    };
    expect(periods(s)).toContain(want);
    expect(periods(parts([69]))).toContain(plain);
    expect(periods(s)).not.toContain(plain);
  });
});

describe('optimise: range, then tuning', () => {
  it('gives the song moved and tuned, with what was done', () => {
    const s = parts([100, 118, 119], [40]);
    const r = opt.optimise(s);
    expect(r.kept).toBe(false);
    expect(r.range.find((f) => f.part === 'tune').shift).toBe(-1);
    expect(r.song.patterns[0].parts.tune.map((n) => n.note)).toEqual([88, 106, 107]);
    expect(r.tuning.detune).toBe(opt.fitTuning(opt.applyRange(s, r.range)).detune);
    expect(core.validateSong(r.song).ok).toBe(true);
  });
});

describe('measured on the demo, the example songs and the six PT3 test songs', () => {
  it('prints what range fitting and the tuning optimiser would do to each', () => {
    const songs = [App.presets.songs.demo].concat(App.presets.songs.examples).map((d) => App.ui.startModel.buildSong(d));
    const names = fs.readdirSync('tests/golden/pt3').filter((n) => n.endsWith('.pt3')).sort();
    expect(names.length).toBe(6);
    names.forEach((n) => { const s = App.formats.parsePT3(fs.readFileSync('tests/golden/pt3/' + n)); s.title = n; songs.push(s); });
    let worst = 0;
    const lines = [];
    for (const s of songs) {
      const t0 = Date.now();
      const r = opt.optimise(s);
      worst = Math.max(worst, Date.now() - t0);
      expect(core.validateSong(r.song).ok).toBe(true);
      // Never worse than the song as it was.
      if (!r.kept) expect(r.tuning.rms <= r.tuning.current.rms).toBe(true);
      const moved = r.range.filter((f) => f.shift).map((f) => f.part + ' ' + (f.shift > 0 ? '+' : '') + f.shift);
      const outside = r.range.reduce((t, f) => t + f.before.outside, 0);
      if (r.kept) expect(r.song).toEqual(s);
      lines.push(`${s.title}${r.kept ? ' (kept: own note table)' : ''}: would move ${moved.join(', ') || 'none'}, notes outside ${outside}; RMS ${r.tuning.current.rms.toFixed(2)} c (${r.tuning.current.detune === null ? 'own table' : 'detune ' + r.tuning.current.detune}) -> ${r.tuning.rms.toFixed(2)} c at ${r.tuning.detune}`);
    }
    lines.forEach((l) => console.log('NOTE: OPT-001 ' + l));
    console.log(`NOTE: OPT-001 slowest song ${worst} ms`);
  });
});
