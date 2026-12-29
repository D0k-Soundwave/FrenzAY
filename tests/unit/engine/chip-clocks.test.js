// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: ENG-016, ENG-001, ENG-011, ENG-010. A clock for each chip (foundation
// 3.2; docs/04-file-formats.md, "target.clocks"): the song holds a clock for
// each chip only where its chips differ in clock; the accessors
// (core.songChips.chips, clocks) give each chip its own; the frame mixer,
// the offline render, live playback and WAV play each chip at its clock,
// sample for sample the same; a song without the field is as it was.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/ui/frame.js');
const App = load('src/formats/wav.js');
const { createSong, validateSong, sequenceSong, soundOf, songChips, machines } = App.core;
const { renderOfflineChips, mixerOptions, FrameMixer } = App.engine;
const { exportWAVChips } = App.formats;
const { createStore, createTransport } = App.ui;

const SAMPLE_RATE = 44100;
// Two clocks of the machine table [P: machines.js]: the 128K's and the Pentagon's.
const ONE = machines.clockOf('ZX128');
const TWO = machines.clockOf('PENTAGON');

// Two chips, the same held note on the first channel of each.
function twoChips(clocks) {
  const target = { machine: 'ZX128', chips: 2, chipType: ['AY', 'AY'] };
  if (clocks) { target.clock = clocks[0]; target.clocks = clocks; }
  const s = createSong({ rows: 16, speed: 6, target });
  s.patterns[0].channels['1A'][0] = { note: 57, sample: 0, volume: 15 };
  s.patterns[0].channels['2A'][0] = { note: 57, sample: 0, volume: 15 };
  return s;
}
const errorsOf = (song) => validateSong(song).errors.filter((e) => e.indexOf('target.clocks') === 0);
// The float samples of a WAV written as fractions (58 bytes of header), left then right.
function floats(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset + 58, bytes.byteLength - 58);
  const left = [], right = [];
  for (let i = 0; i < view.byteLength; i += 8) { left.push(view.getFloat32(i, true)); right.push(view.getFloat32(i + 4, true)); }
  return { left, right };
}
const differ = (a, b) => { let n = Math.abs(a.length - b.length); for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) n += 1; return n; };

describe('the song holds a clock for each chip only where they differ (target.clocks)', () => {
  it('a song made without it has none, and every chip takes target.clock', () => {
    const s = twoChips();
    expect('clocks' in s.target).toBe(false);
    expect(songChips.clocks(s)).toEqual([s.target.clock, s.target.clock]);
    expect(songChips.chips(s).map((c) => c.clock)).toEqual([s.target.clock, s.target.clock]);
    expect(soundOf(s).chipClocks).toEqual([s.target.clock, s.target.clock]);
  });
  it('a song with two clocks keeps them, each chip its own', () => {
    const s = twoChips([ONE, TWO]);
    expect(validateSong(s).ok).toBe(true);
    expect(songChips.clocks(s)).toEqual([ONE, TWO]);
    expect(songChips.chips(s).map((c) => c.clock)).toEqual([ONE, TWO]);
    expect(soundOf(s).chipClocks).toEqual([ONE, TWO]);
    expect(soundOf(s).clock).toBe(ONE);
  });
  it('the song check refuses a malformed list', () => {
    const bad = [
      ['not a list', ONE],
      ['one short', [ONE]],
      ['one too many', [ONE, TWO, TWO]],
      ['not whole', [ONE, TWO + 0.5]],
      ['zero', [ONE, 0]],
      ['first not target.clock', [TWO, ONE]],
      ['every chip at target.clock', [ONE, ONE]]
    ];
    bad.forEach(([name, clocks]) => {
      const s = twoChips();
      s.target.clocks = clocks;
      expect(errorsOf(s).length, name).toBe(1);
    });
    expect(() => createSong({ target: { machine: 'ZX128', chips: 2, chipType: ['AY', 'AY'], clocks: [ONE, ONE] } })).toThrow(RangeError);
  });
});

describe('each chip plays at its own clock: live, offline and WAV sample for sample', () => {
  it('the mixer makes each chip at its clock: the chip at the higher clock sounds higher', () => {
    const q = sequenceSong(twoChips([ONE, TWO]));
    const alone = (c, clock) => {
      const frames = [q.chips[0], q.chips[1]].map((list, i) => (i === c ? list : list.map(() => Uint8Array.from([0, 0, 0, 0, 0, 0, 0, 0x3f, 0, 0, 0, 0, 0, 0xff]))));
      return renderOfflineChips(frames, { ...soundOf(twoChips([ONE, TWO])), chipClocks: [clock, clock], sampleRate: SAMPLE_RATE, stereo: 'MONO' }).left;
    };
    const both = renderOfflineChips(q.chips, { ...soundOf(twoChips([ONE, TWO])), sampleRate: SAMPLE_RATE, stereo: 'MONO' }).left;
    const second = alone(1, TWO);
    const sum = alone(0, ONE).map((v, i) => v + second[i]);
    // The two chips' sound at their own clocks adds up to the song's, to float rounding.
    let most = 0;
    for (let i = 0; i < both.length; i++) most = Math.max(most, Math.abs(both[i] - sum[i]));
    expect(most).toBeLessThan(1e-5);
    // A chip at another clock is another sound.
    expect(differ(second, alone(1, ONE)) > 0).toBe(true);
  });

  it('live playback is handed each chip\'s clock, and its mixer block by block is the offline render and the WAV, sample for sample', async () => {
    const song = twoChips([ONE, TWO]);
    let given = null;
    const player = {
      context: { currentTime: 0 }, on: () => {}, start: () => Promise.resolve({ started: true }),
      play: () => {}, stop: () => {}, close: () => {},
    };
    const win = { setTimeout: (fn) => { fn(); return 1; }, clearTimeout: () => {} };
    const transport = createTransport(createStore({ song }), win, { createPlayer: (o) => { given = o; return player; } });
    await transport.play();
    expect(given.chipClocks).toEqual([ONE, TWO]);

    const q = sequenceSong(song);
    const options = { ...soundOf(song), sampleRate: SAMPLE_RATE };
    const offline = renderOfflineChips(q.chips, options);
    // The live player's mixer, from the options it was handed (src/engine/player.js).
    const mixer = new FrameMixer(mixerOptions({
      clock: given.clock, chipClocks: given.chipClocks, sampleRate: SAMPLE_RATE, chipType: given.chipType,
      stereo: given.stereo, stereoWidth: given.stereoWidth, machine: given.machine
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

    // At one clock for both chips the sound is another: the second clock reached every route.
    const one = renderOfflineChips(q.chips, { ...options, chipClocks: [ONE, ONE] });
    expect(differ(one.left, offline.left) > 0).toBe(true);
  });

  it('a song with one clock renders as one clock given alone, sample for sample', () => {
    const song = twoChips();
    const q = sequenceSong(song);
    const a = renderOfflineChips(q.chips, { ...soundOf(song), sampleRate: SAMPLE_RATE });
    const b = renderOfflineChips(q.chips, { clock: song.target.clock, rate: soundOf(song).rate, chipType: 'AY', stereo: song.target.stereo, stereoWidth: song.target.stereoWidth, machine: 'ZX128', sampleRate: SAMPLE_RATE });
    expect(differ(a.left, b.left) + differ(a.right, b.right)).toBe(0);
  });
});
