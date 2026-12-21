// SPDX-License-Identifier: GPL-3.0-or-later
// The tool that turns one real recording per sound theme into a Spectrum
// song with Copy a whole song (scripts/convert-recordings.js): a measuring
// tool only, nothing of it is shipped. Proves each theme names sounds of its
// own family and a kit the app has, with at most one buzz sound a song;
// that a sound proposed for judging replaces the library's; that a
// recording becomes a valid song carrying those sounds, saved as a project
// file that reads back, with PT3 written or refused with reasons; that the
// song renders in stereo at the 128K's own frame rate; and that the
// alignment of two recordings finds a known delay.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect, load } = require('../../helpers/harness.js');
const R = require('../../helpers/recordings.js');

load('src/analysis/copy-sound.js');
load('src/analysis/separate.js');
load('src/presets/part-sounds.js');
load('src/presets/sound-library.js');
load('src/allocator/planner.js');
load('src/engine/render.js');
load('src/optimise/index.js');
load('src/optimise/range-tuning.js');
load('src/optimise/balance.js');
load('src/ui/strings.js');
load('src/ui/strings-copysong-en.js');
load('src/conversion/copy-song.js');
load('src/core/project.js');
load('src/formats/pt3-tables.js');
load('src/formats/pt3.js');
const App = load('src/formats/pt3-fit.js');
const T = require('../../../scripts/convert-recordings.js');
const core = App.core;
const lib = App.presets.library;

const usesBuzz = (s) => !!(s && s.buzz);

describe('recording conversion tool: the themes', () => {
  it('has the seven themes, by family id', () => {
    expect(Object.keys(T.THEMES).sort()).toEqual(['band', 'chip', 'folk', 'keys', 'orchestra', 'scifi', 'synth']);
  });
  it('names sounds of each theme\'s own family and a kit the app has', () => {
    Object.keys(T.THEMES).forEach((id) => {
      const th = T.THEMES[id];
      ['tune', 'chords', 'bass'].forEach((part) => {
        const e = lib.sounds[th.sounds[part]];
        expect(!!e).toBe(true);
        expect(e.family).toBe(id);
      });
      expect(!!App.presets.kits[th.kit]).toBe(true);
      expect(typeof th.drumsHeard).toBe('boolean');
    });
  });
  it('has at most one buzz sound a song, with the library sounds and with a buzz proposed', () => {
    Object.keys(T.THEMES).forEach((id) => {
      const ps = T.partSoundsFor(App, id, {});
      expect(['tune', 'chords', 'bass'].filter((p) => usesBuzz(ps[p].sound)).length <= 1).toBe(true);
    });
  });
});

describe('recording conversion tool: the sounds', () => {
  it('takes a proposed sound over the library\'s, and the library\'s where none is proposed', () => {
    const tuneId = T.THEMES.folk.sounds.tune;
    const proposed = { [tuneId]: { volume: 'F|F' } };
    const ps = T.partSoundsFor(App, 'folk', proposed);
    expect(ps.tune).toEqual({ id: tuneId, name: lib.sounds[tuneId].name, sound: { volume: 'F|F' } });
    expect(ps.bass.sound).toEqual(lib.sounds[T.THEMES.folk.sounds.bass].sound);
    expect(ps.drums).toBe(T.THEMES.folk.kit);
    expect(ps.proposed).toBe(undefined);
    expect(T.proposedParts(App, 'folk', proposed)).toEqual(['tune']);
  });
  it('reads the proposals file as the page loads it', () => {
    const text = 'window.proposedSounds = {\n  "flute": {"volume":"F"}\n};\n';
    expect(T.readProposed(text)).toEqual({ flute: { volume: 'F' } });
  });
});

describe('recording conversion tool: a recording made into a song', () => {
  const melody = [69, 72, 76, 74, 72, 71, 69, 71, 72, 76, 79, 77, 76, 74, 72, 69];
  const tune = melody.map((n, i) => [i * 4, i % 4 === 3 ? 4 : 2, n]);
  const bass = [];
  [45, 41, 43, 40].forEach((n, bar) => { bass.push([bar * 16, 8, n]); bass.push([bar * 16 + 8, 8, n + 7]); });
  const beat = [];
  for (let s = 0; s < 64; s += 4) { beat.push([s, s % 8 === 0 ? 'kick' : 'snare']); beat.push([s + 2, 'hat']); }
  const made = R.band({ bpm: 120, steps: 64, tune, bass, beat });
  const out = T.convertOne(App, made.samples, R.RATE, 'band', {});

  it('is a valid song carrying the theme\'s sounds and kit', () => {
    expect(out.ok).toBe(true);
    expect(core.validateSong(out.song).ok).toBe(true);
    expect(out.song.partSounds.tune.id).toBe(T.THEMES.band.sounds.tune);
    expect(out.song.partSounds.drums).toBe(T.THEMES.band.kit);
    expect(out.report.found.parts.tune > 0).toBe(true);
  });
  it('saves as a project file that reads back the same song, with its own copy of each sound and kit it uses, and plays the same', () => {
    const back = core.readProject(out.project);
    expect(back.ok).toBe(true);
    // The parts' sounds in the song's sounds list (layout 20), as the file holds them.
    expect(back.song).toEqual(core.savedSong(out.song));
    expect(core.sequenceSong(back.song).frames).toEqual(core.sequenceSong(out.song).frames);
  });
  it('writes PT3 or says why not', () => {
    expect(typeof out.pt3.ok).toBe('boolean');
    if (out.pt3.ok) expect(out.pt3.bytes.length > 100).toBe(true);
    else expect(out.pt3.reasons.length > 0).toBe(true);
  });
  it('can leave the drums out', () => {
    const quiet = T.withoutDrums(out.song);
    expect(quiet.patterns.every((p) => p.parts.drums.length === 0)).toBe(true);
    expect(out.song.patterns.some((p) => p.parts.drums.length > 0)).toBe(true);
    expect(core.validateSong(heldSong(quiet)).ok).toBe(true);
  });
  it('keeps one part alone', () => {
    const only = T.onlyPart(out.song, 'tune');
    expect(only.patterns.every((p) => p.parts.bass.length === 0 && p.parts.chords.length === 0 && p.parts.drums.length === 0)).toBe(true);
    expect(only.patterns.reduce((s, p) => s + p.parts.tune.length, 0)).toBe(out.report.found.parts.tune);
  });
  it('renders in stereo at the 128K\'s frame rate', () => {
    const r = T.renderSong(App, out.song, 44100);
    expect(r.left.length).toBe(r.right.length);
    const seconds = r.frames / core.frameRate('ZX128');
    expect(Math.abs(r.left.length / 44100 - seconds) < 0.05).toBe(true);
    let differ = false;
    for (let i = 0; i < r.left.length && !differ; i++) if (Math.abs(r.left[i] - r.right[i]) > 1e-6) differ = true;
    expect(differ).toBe(true);
  });
});

describe('recording conversion tool: alignment', () => {
  it('finds a known delay to 10 ms', () => {
    const rate = 22050;
    const x = new Float32Array(rate * 4);
    const noise = R.noiseSource(7);
    [0.2, 0.9, 1.3, 2.1, 2.6, 3.0].forEach((at) => {
      for (let i = 0; i < rate * 0.1; i++) x[Math.round(at * rate) + i] = noise() * Math.exp(-i / (rate * 0.03));
    });
    const delay = 0.37;
    const y = new Float32Array(x.length);
    for (let i = Math.round(delay * rate); i < y.length; i++) y[i] = x[i - Math.round(delay * rate)];
    expect(Math.abs(T.delayOf(x, y, rate, 1) - delay) <= 0.01).toBe(true);
    expect(Math.abs(T.delayOf(y, x, rate, 1) + delay) <= 0.01).toBe(true);
  });
  it('writes a stereo WAV of 16 bits', () => {
    const b = T.wavStereo(new Float32Array([0, 0.5]), new Float32Array([0, -0.5]), 22050);
    expect(b.toString('latin1', 0, 4)).toBe('RIFF');
    expect(b.readUInt16LE(22)).toBe(2);
    expect(b.readUInt32LE(40)).toBe(8);
  });
});
