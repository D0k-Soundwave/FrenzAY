// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-028. The scene's features, job 5 (scene-features spec 2 and 3;
// pt3-spec.md section 7 steps 2, 3 and 5): a channel that is sounding adds
// its sound's buzz offset to the one buzz period even on a frame its level
// is 0, as a PT3 player does (ruled 9 December 2026); a note silent on its
// on/off off frames is not sounding and adds nothing. Played against a PT3
// file made here byte by byte, read by our own reader and played by our own
// sequencer in the machine's own tuning, on the 128K and on the Pentagon.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/allocator/planner.js');
const App = load('src/formats/pt3.js');
const { core, formats, allocator } = App;

const text = (s, n) => Array.from({ length: n }, (_, i) => (i < s.length ? s.charCodeAt(i) : 32));
const word = (v) => [v & 255, (v >> 8) & 255];
const hi = (v) => (v >> 8) & 255;
const lo = (v) => v & 255;
const NOTE = (midi) => 0x50 + midi - 24;

// One sample line (pt3-spec section 3): `v` the volume; `noise` and `env`
// (default off) and the tone (default on); `off` the 5-bit noise or
// envelope offset and `offAcc` it accumulating.
function line(l) {
  const b0 = (l.env ? 0 : 0x01) | (((l.off || 0) & 0x1f) << 1);
  const b1 = (l.noise ? 0 : 0x80) | (l.offAcc ? 0x20 : 0) | (l.tone === false ? 0x10 : 0) | l.v;
  return [b0, b1, 0, 0];
}

// A PT3 file of version 3.6 (pt3-spec sections 2 to 5) of one pattern,
// its three channels' streams as given; samples 1, 2, ... as given ({
// lines, loop }); ornament 0 empty; `speed` frames a line.
function pt3File(streams, samples, speed) {
  const head = [].concat(text('ProTracker 3.6 compilation of ', 30), text('scene features', 32), text(' by ', 4), text('test', 32), [32, 2, speed, 1, 0]);
  expect(head.length).toBe(0x67);
  const positions = [0, 0xff];
  const patternTable = 0xc9 + positions.length;
  let at = patternTable + 6;
  const sampleAt = [];
  const sampleBytes = [];
  samples.forEach((s) => {
    sampleAt.push(at);
    const bytes = [s.loop, s.lines.length].concat(...s.lines.map(line));
    sampleBytes.push(...bytes);
    at += bytes.length;
  });
  const ornament = at;
  const ornamentBytes = [0, 1, 0];
  at += ornamentBytes.length;
  const table = [];
  const data = [];
  streams.forEach((s) => { table.push(...word(at)); data.push(...s); at += s.length; });
  const samplePointers = [];
  for (let i = 0; i < 32; i++) samplePointers.push(...word(i >= 1 && i <= samples.length ? sampleAt[i - 1] : sampleAt[0]));
  const ornamentPointers = [];
  for (let i = 0; i < 16; i++) ornamentPointers.push(...word(ornament));
  return Uint8Array.from([].concat(head, word(patternTable), samplePointers, ornamentPointers, positions, table, sampleBytes, ornamentBytes, data));
}

// Our sequencer's frames for the file, in the machine's own tuning.
function sequenced(bytes, machine, length) {
  const r = formats.importPT3(bytes);
  expect(r.error || null).toBe(null);
  const song = r.song;
  song.target.machine = machine;
  song.target.clock = core.CLOCKS[machine];
  song.tuning = { kind: 'machine' };
  delete song.volumeTable;
  const frames = core.sequenceSong(song).frames;
  expect(frames.length >= length).toBe(true);
  return frames.slice(0, length);
}
const env = (r) => r[11] | (r[12] << 8);
const BUZZ = { volume: 'F', buzz: { shape: 10, tone: true }, lite: { volume: 'F' } };
const buzzPeriod = (machine, note) => {
  const r = allocator.plan({ machine, length: 1, anyTuning: true, parts: { bass: { sound: BUZZ, notes: [{ note, on: 0, off: 1 }] } } }).frames[0];
  return env(r);
};

describe('a sounding channel adds its buzz offset even at level 0 (ruled 9 December 2026)', () => {
  // The Tune's sound: no buzz, no noise; level 0 from its second line on,
  // where its buzz offsets keep walking over a loop.
  const tuneLines = [{ v: 15, off: 2 }, { v: 0, off: -1, offAcc: true }, { v: 0, off: 3 }];
  const tuneSound = { volume: 'F|00', noiseBuzzOffsets: [{ by: 2 }, { by: -1, accumulates: true }, { by: 3 }] };
  ['ZX128', 'PENTAGON'].forEach((machine) => {
    it(machine + ': the Tune\'s offsets at level 0 move the Bass\'s buzz frame for frame as a PT3 player does', () => {
      const p48 = buzzPeriod(machine, 48);
      const A = [0xb1, 24, 0xd1, 0xcf, NOTE(67), 0x00];
      const B = [0xb1, 24, 0xd0, 0x00];
      const C = [0xb1, 24, 0x1a, hi(p48), lo(p48), 4, 0xcf, NOTE(48), 0x00];
      const want = sequenced(pt3File([A, B, C], [{ lines: tuneLines, loop: 1 }, { lines: [{ v: 0, env: true }], loop: 0 }], 1), machine, 24);
      const got = allocator.plan({ machine, length: 24, anyTuning: true, parts: {
        tune: { sound: tuneSound, notes: [{ note: 67, on: 0, off: 24 }] },
        bass: { sound: BUZZ, notes: [{ note: 48, on: 0, off: 24 }] } } }).frames;
      expect(got.map(env)).toEqual(want.map(env));
      // At level 0 on frames 1 to 3: -1, then 3 - 1, then -1 - 1.
      expect(got.slice(0, 4).map(env)).toEqual([p48 + 2, p48 - 1, p48 + 2, p48 - 2]);
      // The Tune is not heard on those frames: its channel's level is 0.
      expect(got.slice(1, 4).map((r) => r[8])).toEqual([0, 0, 0]);
    });
  });

  it('a note silent on its on/off off frames is not sounding: its offset is not added there', () => {
    const p48 = buzzPeriod('ZX128', 48);
    const sound = { volume: 'F', noiseBuzzOffsets: [{ by: 2 }] };
    const got = allocator.plan({ machine: 'ZX128', length: 8, anyTuning: true, parts: {
      tune: { sound, notes: [{ note: 67, on: 0, off: 8, onOff: { on: 2, off: 2 } }] },
      bass: { sound: BUZZ, notes: [{ note: 48, on: 0, off: 8 }] } } }).frames;
    expect(got.map(env)).toEqual([2, 2, 0, 0, 2, 2, 0, 0].map((by) => p48 + by));
  });

  it('with no buzz in the frame nothing is added; a part muted for listening keeps its offsets, as it keeps its buzz', () => {
    const p48 = buzzPeriod('ZX128', 48);
    const alone = allocator.plan({ machine: 'ZX128', length: 4, parts: {
      tune: { sound: tuneSound, notes: [{ note: 67, on: 0, off: 4 }] } } }).frames;
    expect(alone.map(env)).toEqual([0, 0, 0, 0]);
    // Muted for listening without giving its room away, the Tune's buzz
    // offsets stay as planned, so the Bass's buzz sounds as in the song.
    const parts = {
      tune: { sound: tuneSound, notes: [{ note: 67, on: 0, off: 4 }] },
      bass: { sound: BUZZ, notes: [{ note: 48, on: 0, off: 4 }] } };
    const heard = allocator.plan({ machine: 'ZX128', length: 4, anyTuning: true, parts }).frames;
    const muted = allocator.plan({ machine: 'ZX128', length: 4, anyTuning: true, listen: { mute: ['tune'] }, parts }).frames;
    expect(muted.map(env)).toEqual(heard.map(env));
    expect(heard.map(env)).toEqual([p48 + 2, p48 - 1, p48 + 2, p48 - 2]);
    expect(muted.map((r) => r[8])).toEqual([0, 0, 0, 0]);
  });
});
