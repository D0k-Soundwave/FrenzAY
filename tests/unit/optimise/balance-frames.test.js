// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: OPT-003. The import balance worked out from the chip's register
// frames (D0k, 3 December 2026), with the rendered route kept as the
// fallback (docs/08-sound-optimisation.md, "Import optimisation").
//
// Each channel of each frame is taken as a steady level plus a moving part:
// the moving part's power from the chip's level table, every harmonic of a
// tone (a hiss's band, a buzz's wave) weighed by what the engine's three
// filters pass (decimation, the steady-offset remover, the machine's output
// stage), plus what the steady-offset remover lets through each time the
// steady level steps (a note starting, a level changing). Measured over the
// frames each part sounds in, the part alone and in mono, as the render is.
//
// The comparison set: every song the MIDI and the MOD conversion tests hand
// to the balance (tests/fixtures/balance/import-songs.json); every balanced
// part must get the steps the render gives it, with no exception.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/allocator/planner.js');
load('src/presets/part-sounds.js');
load('src/engine/render.js');
load('src/optimise/index.js');
const App = load('src/optimise/balance.js');
// The comparison set was captured with the earlier part defaults (Flute,
// Electric piano, Bass guitar), which its songs play where they hold no
// sound of their own: they stay the defaults here.
App.presets.partSounds = App.presets.earlierPartSounds;
const core = App.core;
const O = App.optimise;
const BALANCED = ['tune', 'chords', 'bass'];

function partsSong(o) {
  const opts = o || {};
  const song = core.createSong({ target: { machine: opts.machine || 'ZX128', stereo: opts.stereo || 'ACB' }, rows: 32 });
  const loud = (l) => (l === 15 || l === undefined ? {} : { loudness: l });
  song.patterns[0].parts = {
    tune: [0, 8, 16, 24].map((row, i) => Object.assign({ row, length: 8, note: 64 + 2 * i }, loud(opts.tune))),
    chords: [0, 16].map((row) => Object.assign({ row, length: 16, note: 55 }, loud(opts.chords))),
    bass: [0, 8, 16, 24].map((row) => Object.assign({ row, length: 8, note: 36 }, loud(opts.bass)))
  };
  require('../../helpers/song-held.js').held(global.App.core, song);
  return song;
}
function cellsSong() {
  const song = core.createSong({ target: { machine: 'ZX128' }, rows: 16 });
  const ch = App.core.positionCells(song.patterns[0]);
  ch[0][0] = { note: 60, sample: 0, volume: 15 };
  ch[1][4] = { note: 64, sample: 0, volume: 9 };
  ch[2][8] = { note: 40, sample: 0, volume: 12 };
  require('../../helpers/song-held.js').held(global.App.core, song);
  return song;
}
// Every value a set of steps yields, run straight through (no thread answers).
function drain(steps) {
  const seen = [];
  let r = steps.next();
  while (!r.done) { seen.push(r.value); r = steps.next(null); }
  return { seen, value: r.value };
}
const asksThreads = (seen) => seen.some((v) => v && typeof v === 'object' && v.threads);

describe('how loud each part is, from the register frames', () => {
  it('names the same parts and counts the same frames as the render, and reads each within half a level of it', () => {
    for (const song of [partsSong({ tune: 6 }), partsSong({ stereo: 'ABC', bass: 9 }), partsSong({ machine: 'PENTAGON' }), cellsSong()]) {
      const rendered = O.partLoudness(song).parts;
      const frames = O.partLoudnessFromFrames(song).parts;
      expect(frames.map((p) => p.part)).toEqual(rendered.map((p) => p.part));
      expect(frames.map((p) => p.frames)).toEqual(rendered.map((p) => p.frames));
      frames.forEach((p, i) => {
        const off = Math.abs(p.db - rendered[i].db);
        expect(off < O.BALANCE.HALF, p.part + ' ' + p.db.toFixed(2) + ' against ' + rendered[i].db.toFixed(2)).toBe(true);
      });
    }
  });

  it('a quieter part reads quieter: a Tune at loudness 6 is read some 20 dB under itself at 15', () => {
    const full = O.partLoudnessFromFrames(partsSong()).parts.find((p) => p.part === 'tune').db;
    const six = O.partLoudnessFromFrames(partsSong({ tune: 6 })).parts.find((p) => p.part === 'tune').db;
    // The render measures 20.7 dB (balance.test.js); the chip's table between
    // levels 6 and 15 is the same gap.
    expect(full - six > 18 && full - six < 23, (full - six).toFixed(2)).toBe(true);
  });

  it('fits by the render\'s own rule: the same target and steps from the same figures', () => {
    const song = partsSong({ tune: 5, bass: 12 });
    const fit = O.fitLoudnessFromFrames(song);
    const parts = O.partLoudnessFromFrames(song).parts;
    const moved = parts.filter((p) => BALANCED.includes(p.part));
    const target = moved.reduce((s, p) => s + p.db, 0) / moved.length;
    expect(Math.abs(fit.target - target) < 1e-9).toBe(true);
    fit.parts.forEach((p, i) => {
      const want = BALANCED.includes(p.part) && Math.abs(target - parts[i].db) >= O.BALANCE.HALF ? Math.round((target - parts[i].db) / O.BALANCE.LEVEL_DB) : 0;
      expect(p.steps, p.part).toBe(want);
    });
    expect(fit.parts.find((p) => p.part === 'tune').steps > 0).toBe(true);
  });
});

describe('the comparison set: the songs the MIDI and MOD imports hand to the balance', () => {
  const songs = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'fixtures', 'balance', 'import-songs.json'), 'utf8'));
  songs.midi.concat(songs.mod).forEach((s) => require('../../helpers/song-held.js').held(global.App.core, s));
  it('holds the MIDI and the MOD test songs', () => {
    expect(songs.midi.length >= 25).toBe(true);
    expect(songs.mod.length >= 2).toBe(true);
  });
  it('every balanced part gets the steps the render gives it: no differences', () => {
    const differ = [];
    let parts = 0;
    let moved = 0;
    for (const song of songs.midi.concat(songs.mod)) {
      const rendered = O.fitLoudness(song).parts;
      const frames = O.fitLoudnessFromFrames(song).parts;
      expect(frames.map((p) => p.part)).toEqual(rendered.map((p) => p.part));
      rendered.forEach((p, i) => {
        if (!BALANCED.includes(p.part)) return;
        parts++;
        if (p.steps) moved++;
        if (frames[i].steps !== p.steps) differ.push(song.title + ' ' + p.part + ' ' + p.steps + ' -> ' + frames[i].steps);
      });
    }
    expect(differ).toEqual([]);
    // The set exercises the rule: some parts are moved.
    expect(parts > 40 && moved > 10, parts + ' parts, ' + moved + ' moved').toBe(true);
  });
  it('a MOD song is measured on the sounds fitted to its samples', () => {
    expect(songs.mod.every((s) => s.partSounds && Object.values(s.partSounds).some((p) => p.id === 'made'))).toBe(true);
  });
});

describe('the import balance uses the frames', () => {
  it('asks for no render thread and moves the parts by the frames\' steps', () => {
    const song = partsSong({ tune: 5, bass: 12 });
    const r = drain(O.balanceImportSteps(song));
    expect(asksThreads(r.seen)).toBe(false);
    const fit = O.fitLoudnessFromFrames(song);
    const want = O.applyLoudness(song, fit);
    const stereo = O.fitStereo(want);
    // Every note of these parts can move, so each part with steps is moved.
    const moved = fit.parts.filter((p) => p.steps).length;
    expect(moved > 0).toBe(true);
    expect(r.value).toEqual({ song: O.applyStereo(want, stereo), moved, stereo });
    expect(O.balanceImport(song)).toEqual(r.value);
  });

  it('falls back to the render where the frames cannot be worked out (no filter table in the engine)', () => {
    const song = partsSong({ tune: 5, bass: 12 });
    const taps = App.engine.FILTER_TAPS;
    delete App.engine.FILTER_TAPS;
    try {
      expect(O.fitLoudnessFromFrames(song)).toBe(null);
      const r = drain(O.balanceImportSteps(song));
      expect(asksThreads(r.seen)).toBe(true);
      const fit = O.fitLoudness(song);
      const want = O.applyLoudness(song, fit);
      expect(r.value.song).toEqual(O.applyStereo(want, O.fitStereo(want)));
    } finally {
      App.engine.FILTER_TAPS = taps;
    }
  });

  it('the sound check keeps its render: partLoudness and fitLoudness are the rendered figures, with the peak', () => {
    const song = partsSong();
    const fit = O.fitLoudness(song);
    expect(fit.peak > 0).toBe(true);
    expect(typeof fit.overload).toBe('boolean');
  });
});
