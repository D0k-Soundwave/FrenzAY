// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-028. The scene's features, job 4 (scene-features spec 2 and 3;
// pt3-spec.md sections 5, 6 and 7): a sound's buzz offset moves the one
// buzz period the chip has, whichever part's sound carries it, as a PT3
// player adds every channel's offset to it (ruled 9 December 2026); played
// against a PT3 file made here byte by byte, read by our own reader and
// played by our own sequencer in the machine's own tuning, on the 128K and
// on the Pentagon.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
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
  const frames = core.sequenceSong(heldSong(song)).frames;
  expect(frames.length >= length).toBe(true);
  return frames.slice(0, length);
}
const env = (r) => r[11] | (r[12] << 8);
const BUZZ = { volume: 'F', buzz: { shape: 10, tone: true }, lite: { volume: 'F' } };
const buzzPeriod = (machine, note) => {
  const r = allocator.plan({ machine, length: 1, anyTuning: true, parts: { bass: { sound: BUZZ, notes: [{ note, on: 0, off: 1 }] } } }).frames[0];
  return env(r);
};

describe('a buzz offset moves the one buzz period, whichever part\'s sound carries it (ruled 9 December 2026)', () => {
  // The Tune's sound: no buzz, no noise, its buzz offsets walking over a loop.
  const tuneLines = [{ v: 15, off: 2 }, { v: 13, off: -1, offAcc: true }, { v: 12, off: 3 }];
  const tuneSound = { volume: 'F|DC', noiseBuzzOffsets: [{ by: 2 }, { by: -1, accumulates: true }, { by: 3 }] };
  ['ZX128', 'PENTAGON'].forEach((machine) => {
    it(machine + ': the Tune\'s offsets move the Bass\'s buzz frame for frame as a PT3 player does; the Bass\'s own add to them', () => {
      const p48 = buzzPeriod(machine, 48);
      const bassLines = [{ v: 0, env: true, off: 1 }, { v: 0, env: true, off: -2 }];
      const A = [0xb1, 24, 0xd1, 0xcf, NOTE(67), 0x00];
      const B = [0xb1, 24, 0xd0, 0x00];
      const C = [0xb1, 24, 0x1a, hi(p48), lo(p48), 4, 0xcf, NOTE(48), 0x00];
      const want = sequenced(pt3File([A, B, C], [{ lines: tuneLines, loop: 1 }, { lines: bassLines, loop: 1 }], 1), machine, 24);
      const bassSound = Object.assign({}, BUZZ, { volume: 'F|F', noiseBuzzOffsets: [{ by: 1 }, { by: -2 }] });
      const got = allocator.plan({ machine, length: 24, anyTuning: true, parts: {
        tune: { sound: tuneSound, notes: [{ note: 67, on: 0, off: 24 }] },
        bass: { sound: bassSound, notes: [{ note: 48, on: 0, off: 24 }] } } }).frames;
      expect(got.map(env)).toEqual(want.map(env));
      // Heard: frame 1 is the Tune's 2 - 1 and the Bass's -2 on the buzz.
      expect(env(got[0])).toBe(p48 + 2 + 1);
      expect(env(got[1])).toBe(p48 - 1 - 2);
    });
  });

  it('with no buzz in the frame the buzz period is left as it was; a song without offsets plays as before', () => {
    const r = allocator.plan({ machine: 'ZX128', length: 6, parts: { tune: { sound: tuneSound, notes: [{ note: 67, on: 0, off: 6 }] } } }).frames;
    expect(r.map(env)).toEqual([0, 0, 0, 0, 0, 0]);
    const plain = allocator.plan({ machine: 'ZX128', length: 6, anyTuning: true, parts: {
      tune: { sound: { volume: 'F|DC' }, notes: [{ note: 67, on: 0, off: 6 }] },
      bass: { sound: BUZZ, notes: [{ note: 48, on: 0, off: 6 }] } } }).frames;
    expect(plain.map(env)).toEqual(new Array(6).fill(buzzPeriod('ZX128', 48)));
  });
});

describe('a buzz slide ended by another part\'s buzz is named in the clash report (ruled 9 December 2026)', () => {
  const slide = { delay: 2, step: -3 };
  const lost = (r) => r.report.decisions.filter((d) => d.what === 'lost' && d.feature === 'buzzSlide');
  it('the Bass\'s buzz starting while the Tune\'s sliding note still sounds ends the slide: named, with the frame and who wrote the buzz', () => {
    const r = allocator.plan({ machine: 'ZX128', length: 24, anyTuning: true, parts: {
      tune: { sound: BUZZ, notes: [{ note: 60, on: 0, off: 20, buzzSlide: slide }] },
      bass: { sound: BUZZ, notes: [{ note: 36, on: 8, off: 24 }] } } });
    expect(lost(r)).toEqual([{ part: 'tune', what: 'lost', feature: 'buzzSlide', note: 0, frame: 8, to: 'bass', why: 'buzz-written' }]);
  });
  it('ended by its own part\'s next buzz note, or by another part\'s buzz after its note has ended, nothing is named', () => {
    const own = allocator.plan({ machine: 'ZX128', length: 24, anyTuning: true, parts: {
      tune: { sound: BUZZ, notes: [{ note: 60, on: 0, off: 12, buzzSlide: slide }, { note: 62, on: 12, off: 24 }] } } });
    expect(lost(own)).toEqual([]);
    const after = allocator.plan({ machine: 'ZX128', length: 24, anyTuning: true, parts: {
      tune: { sound: BUZZ, notes: [{ note: 60, on: 0, off: 6, buzzSlide: slide }] },
      bass: { sound: BUZZ, notes: [{ note: 36, on: 8, off: 24 }] } } });
    expect(lost(after)).toEqual([]);
  });
});

describe('a plan made block by block works out the glide\'s note before from the song\'s order (ruled 9 December 2026)', () => {
  const sound = { volume: 'FDB|9' };
  function song(order, loopPosition) {
    const s = core.createSong({ rows: 16, target: { machine: 'ZX128' } });
    s.speed = 2;
    s.partSounds = { tune: { id: 'mine', name: 'Mine', sound } };
    const block2 = JSON.parse(JSON.stringify(s.patterns[0]));
    s.patterns[0].parts = { tune: [{ row: 0, length: 8, note: 62, portamento: { delay: 1, step: 4 } }, { row: 8, length: 8, note: 60, toneSlide: { delay: 2, step: 3 } }] };
    block2.parts = { tune: [{ row: 0, length: 8, note: 64, portamento: { delay: 3, step: 7 } }, { row: 8, length: 8, note: 67 }] };
    s.patterns.push(block2);
    s.positions = order;
    if (loopPosition !== undefined) s.loopPosition = loopPosition;
    expect(core.validateSong(heldSong(s)).ok).toBe(true);
    return s;
  }
  const lostGlides = (r) => r.report.decisions.filter((d) => d.what === 'lost' && d.feature === 'portamento');
  it('the second block glides from the first block\'s last note: not listed as lost, its frames as the song plays them', () => {
    const s = song([0, 1]);
    const input = core.blockPlan(s, 1, core.songPace(s));
    expect(input.parts.tune.before).toEqual(allocator.plan(core.blockPlan(s, 0, core.songPace(s))).ends.tune);
    const r = allocator.plan(input);
    expect(lostGlides(r)).toEqual([]);
    const frames = core.sequenceSong(heldSong(s)).frames;
    expect(r.frames.map((f) => [f[0], f[1], f[8]])).toEqual(frames.slice(32, 64).map((f) => [f[0], f[1], f[8]]));
  });
  it('the song\'s first block glides from the block the loop ends in; where the loop never comes back to it, it has none and is listed', () => {
    const s = song([0, 1]);
    expect(core.blockPlan(s, 0, core.songPace(s)).parts.tune.before).toEqual(allocator.plan(core.blockPlan(s, 1, core.songPace(s))).ends.tune);
    expect(lostGlides(allocator.plan(core.blockPlan(s, 0, core.songPace(s))))).toEqual([]);
    const t = song([0, 1], 1);
    expect(core.blockPlan(t, 0, core.songPace(t)).parts.tune.before).toBe(undefined);
    expect(lostGlides(allocator.plan(core.blockPlan(t, 0, core.songPace(t)))).length).toBe(1);
  });
  it('playing the song still takes the note before from the order played: the first pass plays its own note', () => {
    const s = song([0, 1]);
    const frames = core.sequenceSong(heldSong(s)).frames;
    const first = allocator.plan({ machine: 'ZX128', length: 16, parts: { tune: { sound, notes: [{ note: 62, on: 0, off: 16 }] } } }).frames;
    expect(frames.slice(0, 16).map((f) => [f[0], f[1], f[8]])).toEqual(first.map((f) => [f[0], f[1], f[8]]));
  });
});
