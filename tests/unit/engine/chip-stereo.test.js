// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: ENG-004, ENG-013, ENG-016. A stereo layout for each chip (foundation
// 3.2; docs/04-file-formats.md, "target.stereos"): the song holds a layout
// for each chip only where its chips differ in layout; the accessors
// (core.songChips.chips, stereos) give each chip its own; the frame mixer
// places each chip's channels by its own layout, as ENG-004 says; the output
// gain is worked out from the most one side receives over every chip, only
// for a song whose chips differ in layout; live playback, the offline render
// and WAV give the same samples; a song with one layout is as it was.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/ui/frame.js');
const App = load('src/formats/wav.js');
const { createSong, validateSong, sequenceSong, soundOf, songChips, writeProject, readProject } = App.core;
const { renderOfflineChips, mixerOptions, FrameMixer, levelsFor, headroomGain, FILTER_ABS_SUM } = App.engine;
const { exportWAVChips } = App.formats;
const { createStore, createTransport } = App.ui;

const SAMPLE_RATE = 44100;
const CHANNELS = ['A', 'B', 'C'];

// A song of `chips` chips (AY), with a layout for each where `stereos` is
// given; `notes` lists the [chip, channel] pairs that hold a note at full
// volume (every channel when left out).
function songOf(chips, stereos, notes, width) {
  const target = { machine: 'ZX128', chips, chipType: Array(chips).fill('AY') };
  if (stereos) { target.stereo = stereos[0]; target.stereos = stereos; }
  if (width !== undefined) target.stereoWidth = width;
  const s = createSong({ rows: 16, speed: 6, target });
  const all = [];
  for (let c = 0; c < chips; c++) for (const ch of CHANNELS) all.push([c, ch]);
  for (const [c, ch] of notes || all) s.patterns[0].channels[(c + 1) + ch][0] = { note: 57, sample: 0, volume: 15 };
  return s;
}
const errorsOf = (song) => validateSong(song).errors.filter((e) => e.indexOf('target.stereos') === 0);
function play(song, over) {
  const q = sequenceSong(song);
  return { q, out: renderOfflineChips(q.chips, { ...soundOf(song), sampleRate: SAMPLE_RATE, ...(over || {}) }) };
}
const peak = (a) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i])); return m; };
const differ = (a, b) => { let n = Math.abs(a.length - b.length); for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) n += 1; return n; };
function floats(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset + 58, bytes.byteLength - 58);
  const left = [], right = [];
  for (let i = 0; i < view.byteLength; i += 8) { left.push(view.getFloat32(i, true)); right.push(view.getFloat32(i + 4, true)); }
  return { left, right };
}

describe('the song holds a layout for each chip only where they differ (target.stereos)', () => {
  it('a song made without it has none, and every chip takes target.stereo', () => {
    const s = songOf(2);
    expect('stereos' in s.target).toBe(false);
    expect(songChips.stereos(s)).toEqual([s.target.stereo, s.target.stereo]);
    expect(songChips.chips(s).map((c) => c.stereo)).toEqual([s.target.stereo, s.target.stereo]);
    expect(soundOf(s).chipStereo).toEqual([s.target.stereo, s.target.stereo]);
  });
  it('a song with two layouts keeps them, each chip its own, and through a project file', () => {
    const s = songOf(2, ['ABC', 'ACB']);
    expect(validateSong(s).ok).toBe(true);
    expect(songChips.stereos(s)).toEqual(['ABC', 'ACB']);
    expect(songChips.chips(s).map((c) => c.stereo)).toEqual(['ABC', 'ACB']);
    expect(soundOf(s).chipStereo).toEqual(['ABC', 'ACB']);
    expect(soundOf(s).stereo).toBe('ABC');
    const back = readProject(writeProject(s).bytes);
    expect(back.ok).toBe(true);
    expect(back.song.target.stereos).toEqual(['ABC', 'ACB']);
  });
  it('the song check refuses a malformed list', () => {
    const bad = [
      ['not a list', 'ACB'],
      ['one short', ['ACB']],
      ['one too many', ['ACB', 'ABC', 'MONO']],
      ['not a layout', ['ACB', 'CBA']],
      ['first not target.stereo', ['ABC', 'ACB']],
      ['every chip at target.stereo', ['ACB', 'ACB']]
    ];
    bad.forEach(([name, stereos]) => {
      const s = songOf(2);
      s.target.stereos = stereos;
      expect(errorsOf(s).length, name).toBe(1);
    });
    expect(() => createSong({ target: { machine: 'ZX128', chips: 2, chipType: ['AY', 'AY'], stereos: ['ACB', 'ACB'] } })).toThrow(RangeError);
  });
});

describe('each chip\'s channels sit where its layout puts them (ENG-004)', () => {
  // The loudness of one side: the root of the mean square.
  const rms = (a) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * a[i]; return Math.sqrt(s / a.length); };
  // Where each layout puts A, B and C (ENG-004): ACB is A left, B right, C
  // centre; ABC is A left, B centre, C right; mono all in both.
  const PLACE = { ACB: { A: 'left', B: 'right', C: 'centre' }, ABC: { A: 'left', B: 'centre', C: 'right' }, MONO: { A: 'centre', B: 'centre', C: 'centre' } };

  for (const stereos of [['ABC', 'ACB'], ['ACB', 'ABC'], ['ABC', 'MONO'], ['MONO', 'ACB']]) {
    it(stereos.join(' on one chip, ') + ' on the other: each channel in its place, the centre at a side\'s level in both sides', () => {
      // The level a side channel has in its one side, read on the first chip's A (a side in ABC and ACB).
      let sideLevel = null;
      for (let c = 0; c < 2; c++) {
        for (const ch of CHANNELS) {
          const { out } = play(songOf(2, stereos, [[c, ch]]));
          const l = rms(out.left), r = rms(out.right);
          const where = PLACE[stereos[c]][ch];
          if (where === 'left') { expect(l > 0.01, c + ch).toBe(true); expect(peak(out.right), c + ch).toBe(0); }
          if (where === 'right') { expect(r > 0.01, c + ch).toBe(true); expect(peak(out.left), c + ch).toBe(0); }
          if (where === 'centre') expect(differ(out.left, out.right), c + ch).toBe(0);
          const level = where === 'right' ? r : l;
          if (sideLevel === null) sideLevel = level;
          // One gain for the whole song, so every channel, side or centre,
          // is at the same level in each side it plays in.
          expect(Math.abs(level / sideLevel - 1), c + ch).toBeLessThan(1e-3);
        }
      }
    });
  }

  it('the width is the song\'s one width, applied to each chip\'s layout', () => {
    const o = mixerOptions({ clock: 1773400, sampleRate: SAMPLE_RATE, chipStereo: ['ABC', 'ACB'], stereoWidth: 0.5 }, 2);
    expect(o.chipLevels).toEqual([levelsFor('ABC', 0.5), levelsFor('ACB', 0.5)]);
  });
});

describe('the output gain from the most one side receives over every chip (ENG-013)', () => {
  const opts = { clock: 1773400, sampleRate: SAMPLE_RATE };
  it('only a song whose chips differ in layout takes the new gain; every other gain is today\'s, exactly', () => {
    for (const stereo of ['ABC', 'ACB', 'MONO']) {
      for (const chips of [1, 2, 3]) {
        const today = headroomGain(levelsFor(stereo, 1)) / chips;
        expect(mixerOptions({ ...opts, stereo }, chips).gain).toBe(today);
        expect(mixerOptions({ ...opts, stereo, chipStereo: Array(chips).fill(stereo) }, chips).gain).toBe(today);
        expect(mixerOptions({ ...opts, stereo, chipStereo: Array(chips).fill(stereo) }, chips).chipLevels).toBe(undefined);
      }
    }
    // ABC and ACB: each side holds 2 + 2 channels at full level; ABC and mono: the left 2 + 3.
    expect(mixerOptions({ ...opts, chipStereo: ['ABC', 'ACB'] }, 2).gain).toBeCloseTo(1 / (4 * FILTER_ABS_SUM), 12);
    expect(mixerOptions({ ...opts, chipStereo: ['ABC', 'MONO'] }, 2).gain).toBeCloseTo(1 / (5 * FILTER_ABS_SUM), 12);
    expect(mixerOptions({ ...opts, chipStereo: ['MONO', 'MONO', 'ABC'] }, 3).gain).toBeCloseTo(1 / (8 * FILTER_ABS_SUM), 12);
    // One left out takes the song's one layout.
    expect(mixerOptions({ ...opts, stereo: 'MONO', chipStereo: ['ABC'] }, 2).chipLevels).toEqual([levelsFor('ABC'), levelsFor('MONO')]);
    expect(() => mixerOptions({ ...opts, chipStereo: ['ABC', 'CBA'] }, 2)).toThrow(RangeError);
  });

  it('the peak never passes full scale on the worst-case song of three chips, in every mix of layouts', () => {
    const layouts = [['MONO', 'MONO', 'ABC'], ['ABC', 'ACB', 'MONO'], ['MONO', 'ACB', 'ACB'], ['ABC', 'ACB', 'ABC']];
    // Every channel's tone and noise off, its level jumping from silence to
    // full and back each frame: the sharpest edges, so the chip's filter
    // rings the most, on every channel together.
    const frames = Array.from({ length: 50 }, (_, f) => Uint8Array.from([0, 0, 0, 0, 0, 0, 0, 0x3f, f % 2 ? 0 : 15, f % 2 ? 0 : 15, f % 2 ? 0 : 15, 0, 0, 0xff]));
    for (const stereos of layouts) {
      const song = songOf(3, stereos);
      const music = play(song).out;
      const edges = renderOfflineChips([frames, frames, frames], { ...soundOf(song), sampleRate: SAMPLE_RATE });
      for (const out of [music, edges]) {
        expect(peak(out.left), stereos.join()).toBeLessThanOrEqual(1);
        expect(peak(out.right), stereos.join()).toBeLessThanOrEqual(1);
      }
      expect(peak(edges.left) > 0.05).toBe(true);
    }
  });
});

describe('live, offline and WAV give the same samples for a song of two layouts', () => {
  it('live playback is handed each chip\'s layout, and its mixer block by block is the offline render and the WAV', async () => {
    // Notes on a few channels only: with the same note on every channel the
    // gain's share would even out the two layouts and hide which was used.
    const song = songOf(2, ['ABC', 'MONO'], [[0, 'A'], [0, 'C'], [1, 'B']]);
    let given = null;
    const player = {
      context: { currentTime: 0 }, on: () => {}, start: () => Promise.resolve({ started: true }),
      play: () => {}, stop: () => {}, close: () => {},
    };
    const win = { setTimeout: (fn) => { fn(); return 1; }, clearTimeout: () => {} };
    const transport = createTransport(createStore({ song }), win, { createPlayer: (o) => { given = o; return player; } });
    await transport.play();
    expect(given.chipStereo).toEqual(['ABC', 'MONO']);

    const q = sequenceSong(song);
    const options = { ...soundOf(song), sampleRate: SAMPLE_RATE };
    const offline = renderOfflineChips(q.chips, options);
    // The live player's mixer, from the options it was handed (src/engine/player.js).
    const mixer = new FrameMixer(mixerOptions({
      clock: given.clock, chipClocks: given.chipClocks, sampleRate: SAMPLE_RATE, chipType: given.chipType,
      stereo: given.stereo, chipStereo: given.chipStereo, stereoWidth: given.stereoWidth, machine: given.machine
    }, given.chips));
    mixer.play(q.chips, options.rate, -1);
    const left = new Float32Array(offline.left.length);
    const right = new Float32Array(offline.left.length);
    for (let at = 0; at < left.length; at += 128) mixer.render(left, right, Math.min(128, left.length - at), at);
    expect(differ(left, offline.left) + differ(right, offline.right)).toBe(0);

    const wav = exportWAVChips(q.chips, { ...soundOf(song), sampleRate: SAMPLE_RATE, bits: 'float' });
    expect(wav.ok).toBe(true);
    const w = floats(wav.bytes);
    expect(differ(w.left, Array.from(offline.left)) + differ(w.right, Array.from(offline.right))).toBe(0);

    // With one layout for both chips the sound is another: the second layout reached every route.
    const one = renderOfflineChips(q.chips, { ...options, chipStereo: ['ABC', 'ABC'] });
    expect(differ(one.left, offline.left) + differ(one.right, offline.right) > 0).toBe(true);
  });

  it('a song with one layout renders as that layout given alone, sample for sample', () => {
    for (const stereo of ['ABC', 'ACB', 'MONO']) {
      const song = createSong({ rows: 16, speed: 6, target: { machine: 'ZX128', chips: 2, chipType: ['AY', 'AY'], stereo } });
      song.patterns[0].channels['1A'][0] = { note: 57, sample: 0, volume: 15 };
      song.patterns[0].channels['2C'][0] = { note: 45, sample: 0, volume: 15 };
      const q = sequenceSong(song);
      const a = renderOfflineChips(q.chips, { ...soundOf(song), sampleRate: SAMPLE_RATE });
      const b = renderOfflineChips(q.chips, { clock: song.target.clock, rate: soundOf(song).rate, chipType: 'AY', stereo, stereoWidth: song.target.stereoWidth, machine: 'ZX128', sampleRate: SAMPLE_RATE });
      expect(differ(a.left, b.left) + differ(a.right, b.right)).toBe(0);
    }
  });
});
