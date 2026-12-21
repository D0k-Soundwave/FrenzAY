// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-028. The scene's features, job 3 (scene-features spec 2 and 3;
// pt3-spec.md sections 3, 5, 6 and 7): a glide on a block's first note from
// the part's last note in the block before (the song plays on), then base
// noise, the buzz slide, on/off, the accumulating noise or buzz offset in a
// sound and the sound or pattern position on a note, each played exactly
// as a PT3 player plays it: a PT3 file made here byte by byte, read by our
// own reader and played by our own sequencer in the machine's own tuning,
// gives the registers the feature touches frame for frame as the planner
// does for the same notes, on the 128K and on the Pentagon.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/allocator/planner.js');
const App = load('src/formats/pt3.js');
const { core, formats, allocator } = App;

const text = (s, n) => Array.from({ length: n }, (_, i) => (i < s.length ? s.charCodeAt(i) : 32));
const word = (v) => [v & 255, (v >> 8) & 255];

// One sample line (pt3-spec section 3): `v` the volume; `tone` (default
// on), `noise` and `env` (default off) the three switches; `slide` -1, 0
// or 1; `pitch` the tone offset and `acc` it accumulating; `off` the 5-bit
// noise or envelope offset and `offAcc` it accumulating.
function line(x) {
  const l = typeof x === 'number' ? { v: x } : x;
  const b0 = (l.env ? 0 : 0x01) | (l.slide ? 0x80 : 0) | (l.slide > 0 ? 0x40 : 0) | (((l.off || 0) & 0x1f) << 1);
  const b1 = (l.noise ? 0 : 0x80) | (l.acc ? 0x40 : 0) | (l.offAcc ? 0x20 : 0) | (l.tone === false ? 0x10 : 0) | l.v;
  return [b0, b1].concat(word((l.pitch || 0) & 0xffff));
}

// A PT3 file of version 3.6 (pt3-spec sections 2 to 5): the patterns
// given (each channel A's stream, B and C silent), played in order; one
// sample (the given lines, looping at `loop`); ornament 0 empty and
// ornament 1 as given (or empty); `speed` frames a line.
function pt3File(streams, lines, loop, speed, orn) {
  const head = [].concat(text('ProTracker 3.6 compilation of ', 30), text('scene features', 32), text(' by ', 4), text('test', 32), [32, 2, speed, 1, 0]);
  expect(head.length).toBe(0x67);
  const positions = streams.map((_, i) => i * 3).concat([0xff]);
  const patternTable = 0xc9 + positions.length;
  const sample = patternTable + 6 * streams.length;
  const sampleBytes = [loop, lines.length].concat(...lines.map(line));
  const ornament = sample + sampleBytes.length;
  const ornamentBytes = [0, 1, 0];
  const ornament1 = ornament + ornamentBytes.length;
  const ornament1Bytes = orn ? [orn.loop, orn.steps.length].concat(orn.steps.map((x) => x & 255)) : [0, 1, 0];
  const quiet = [0xb1, 64, 0xd0, 0x00];
  let at = ornament1 + ornament1Bytes.length;
  const table = [];
  const data = [];
  streams.forEach((a) => {
    table.push(...word(at), ...word(at + a.length), ...word(at + a.length + quiet.length));
    data.push(...a, ...quiet, ...quiet);
    at += a.length + 2 * quiet.length;
  });
  const samplePointers = [];
  for (let i = 0; i < 32; i++) samplePointers.push(...word(i <= 1 ? sample : 0));
  const ornamentPointers = [];
  for (let i = 0; i < 16; i++) ornamentPointers.push(...word(i === 1 ? ornament1 : ornament));
  return Uint8Array.from([].concat(head, word(patternTable), samplePointers, ornamentPointers, positions, table, sampleBytes, ornamentBytes, ornament1Bytes, data));
}
const NOTE = (midi) => 0x50 + midi - 24;
const slideFx = (delay, step) => [delay].concat(word(step & 0xffff));
const portaFx = (delay, size) => [delay, 0, 0].concat(word(size & 0xffff));

// Our sequencer's frames for the file, in the machine's own tuning.
function sequenced(bytes, machine, length) {
  const r = formats.importPT3(bytes);
  expect(r.ok).toBe(true);
  const song = r.song;
  song.target.machine = machine;
  song.target.clock = core.CLOCKS[machine];
  song.tuning = { kind: 'machine' };
  delete song.volumeTable;
  const frames = core.sequenceSong(heldSong(song)).frames;
  expect(frames.length >= length).toBe(true);
  return frames.slice(0, length);
}
const planned = (machine, length, tune, extra) => allocator.plan(Object.assign({ machine, length, parts: { tune } }, extra || {})).frames;
// Channel A as the chip hears it: tone period, volume register, tone and noise switches.
const chA = (r) => [r[0] | (r[1] << 8), r[8], r[7] & 9];
function same(a, b, regs) {
  expect(a.length).toBe(b.length);
  for (let f = 0; f < a.length; f++) {
    if (chA(a[f])[1] === 0 && chA(b[f])[1] === 0) continue;
    expect(chA(a[f]).concat((regs || []).map((k) => a[f][k])), 'frame ' + f).toEqual(chA(b[f]).concat((regs || []).map((k) => b[f][k])));
  }
}

describe('a glide on a block\'s first note from the part\'s last note in the block before (ruled 9 December 2026)', () => {
  const sound = { volume: 'FDB|9' };
  const notes = [
    { note: 60, on: 0, off: 16, toneSlide: { delay: 2, step: 3 } },
    { note: 64, on: 16, off: 32, portamento: { delay: 3, step: 7 } },     // not there by the block's end
    { note: 67, on: 32, off: 48, portamento: { delay: 1, step: 9 } },     // the next block's first note
    { note: 62, on: 48, off: 64, portamento: { delay: 2, step: 5 } }
  ];
  ['ZX128', 'PENTAGON'].forEach((machine) => {
    it(machine + ': planned as two blocks, the second given the first\'s ends, it plays every frame as one block of both', () => {
      const whole = planned(machine, 64, { sound, notes });
      const one = allocator.plan({ machine, length: 32, parts: { tune: { sound, notes: notes.slice(0, 2) } } });
      expect(one.ends.tune.on).toBe(16 - 32);
      expect(one.ends.tune.porta.origin).toBe(60);
      const shifted = notes.slice(2).map((n) => Object.assign({}, n, { on: n.on - 32, off: n.off - 32 }));
      const two = allocator.plan({ machine, length: 32, parts: { tune: { sound, notes: shifted, before: one.ends.tune } } });
      same(one.frames.concat(two.frames), whole);
      expect(two.report.decisions.filter((d) => d.what === 'lost')).toEqual([]);
      // Without the block before it is the block's first note, as before: lost.
      const alone = allocator.plan({ machine, length: 32, parts: { tune: { sound, notes: shifted } } });
      expect(alone.report.decisions.filter((d) => d.what === 'lost').length).toBe(1);
    });

    it(machine + ': our PT3 sequencer plays a portamento across the pattern break as the planner does', () => {
      const A1 = [].concat([0xb1, 1, 0xd1, 0xcf, 0x01, NOTE(60)], slideFx(2, 3), [0x00]);
      const A2 = [].concat([0xb1, 1, 0x02, NOTE(64)], portaFx(1, 9), [0x00]);
      const want = sequenced(pt3File([A1, A2], [15, 13, 11, 9], 3, 16), machine, 32);
      const got = planned(machine, 32, { sound, notes: [{ note: 60, on: 0, off: 16, toneSlide: { delay: 2, step: 3 } }, { note: 64, on: 16, off: 32, portamento: { delay: 1, step: 9 } }] });
      same(got, want);
    });
  });

  it('a song of blocks plays it: the second block\'s glide, and the first block\'s glide when it is played again after the second', () => {
    const s = core.createSong({ rows: 16, target: { machine: 'ZX128' } });
    s.speed = 2;
    s.partSounds = { tune: { id: 'mine', name: 'Mine', sound } };
    const block2 = JSON.parse(JSON.stringify(s.patterns[0]));
    s.patterns[0].parts = { tune: [{ row: 0, length: 8, note: 62, portamento: { delay: 1, step: 4 } }, { row: 8, length: 8, note: 60, toneSlide: { delay: 2, step: 3 } }] };
    block2.parts = { tune: [{ row: 0, length: 8, note: 64, portamento: { delay: 3, step: 7 } }, { row: 8, length: 8, note: 67 }] };
    s.patterns.push(block2);
    s.positions = [0, 1, 0];
    expect(core.validateSong(heldSong(s)).ok).toBe(true);
    const frames = core.sequenceSong(heldSong(s)).frames;
    // The same notes as one block: the glides from the note before.
    const whole = planned('ZX128', 96, { sound, notes: [
      { note: 62, on: 0, off: 16 }, { note: 60, on: 16, off: 32, toneSlide: { delay: 2, step: 3 } },
      { note: 64, on: 32, off: 48, portamento: { delay: 3, step: 7 } }, { note: 67, on: 48, off: 64 },
      { note: 62, on: 64, off: 80, portamento: { delay: 1, step: 4 } }, { note: 60, on: 80, off: 96, toneSlide: { delay: 2, step: 3 } }] });
    same(frames.slice(0, 96), whole);
    // The first time through, block 1's glide has no note before: its own note.
    const first = planned('ZX128', 16, { sound, notes: [{ note: 62, on: 0, off: 16 }] });
    same(frames.slice(0, 16), first);
    expect(chA(frames[64])[0]).not.toBe(chA(frames[0])[0]);
  });
});

const hi = (v) => (v >> 8) & 255;
const lo = (v) => v & 255;
// The buzz period the planner gives a buzz sound's note on its first frame.
const BUZZ = { volume: 'F', buzz: { shape: 10, tone: true }, lite: { volume: 'F' } };
const buzzPeriod = (machine, note) => {
  const r = planned(machine, 1, { sound: BUZZ, notes: [{ note, on: 0, off: 1 }] }, { anyTuning: true })[0];
  return r[11] | (r[12] << 8);
};
const ENV = [11, 12];

describe('base noise and the noise offset in a sound, as PT3 plays them', () => {
  ['ZX128', 'PENTAGON'].forEach((machine) => {
    it(machine + ': the base noise from a note on, the frame\'s offset with its running total added, within five bits; back to 0 in the next block', () => {
      const lines = [{ v: 15, noise: true, off: 2 }, { v: 13, noise: true, off: -3, offAcc: true }, { v: 12, noise: true, off: 1 }, { v: 11, noise: true, off: 9, offAcc: true }];
      const A1 = [].concat([0xb1, 1, 0xd1, 0xcf, 0x25, NOTE(60)], [NOTE(62)], [0x3e, NOTE(64)], [0x00]);
      const A2 = [].concat([0xb1, 1, NOTE(65)], [0x00]);
      const want = sequenced(pt3File([A1, A2], lines, 1, 12), machine, 48);
      const sound = { volume: 'F|DCB', noise: { period: 0, all: true }, noiseBuzzOffsets: [{ by: 2 }, { by: -3, accumulates: true }, { by: 1 }, { by: 9, accumulates: true }] };
      const got = planned(machine, 36, { sound, notes: [{ note: 60, on: 0, off: 12, baseNoise: 5 }, { note: 62, on: 12, off: 24 }, { note: 64, on: 24, off: 36, baseNoise: 30 }] })
        .concat(planned(machine, 12, { sound, notes: [{ note: 65, on: 0, off: 12 }] }));
      same(got, want, [6]);
      // It is heard: the noise period walks, and the base moves it.
      expect(got[1][6]).toBe((5 - 3) & 31);
      expect(got[5][6]).not.toBe(got[2][6]);
      expect(got[24][6]).toBe((30 + 2) & 31);
    });
  });

  it('a song with none of them plays as before; base noise moves a drum\'s noise too', () => {
    const kit = { hat: { role: 'hat', frames: [{ level: 12, hz: null, noise: 3 }, { level: 10, hz: null, noise: 3 }] } };
    const plan = (base) => allocator.plan({ machine: 'ZX128', length: 8, parts: {
      tune: { sound: { volume: 'F' }, notes: [Object.assign({ note: 60, on: 0, off: 8 }, base === undefined ? {} : { baseNoise: base })] },
      drums: { kit, hits: [{ drum: 'hat', on: 2 }] } } }).frames;
    expect(plan()[2][6]).toBe(3);
    expect(plan(4)[2][6]).toBe(7);
    expect(plan(0)).toEqual(plan());
  });
});

describe('the buzz offset in a sound and the buzz slide, as PT3 plays them', () => {
  ['ZX128', 'PENTAGON'].forEach((machine) => {
    it(machine + ': the frame\'s buzz offset with its running total on the buzz period; a note\'s buzz slide every delay frames, ended by the next buzz note', () => {
      const p48 = buzzPeriod(machine, 48);
      const p50 = buzzPeriod(machine, 50);
      // Buzz lines: volume 0 with the envelope on (the register reads 16).
      const lines = [{ v: 0, env: true, off: 1 }, { v: 0, env: true, off: -2, offAcc: true }, { v: 0, env: true, off: 3 }];
      const A = [].concat(
        [0xb1, 1, 0x1a, hi(p48), lo(p48), 2, 0xcf, 0x08, NOTE(48)], slideFx(2, -3),
        [0x1a, hi(p50), lo(p50), 2, NOTE(50)],
        [0x00]);
      const want = sequenced(pt3File([A], lines, 1, 20), machine, 40);
      const sound = Object.assign({}, BUZZ, { volume: 'F|FF', noiseBuzzOffsets: [{ by: 1 }, { by: -2, accumulates: true }, { by: 3 }] });
      const got = planned(machine, 40, { sound, notes: [{ note: 48, on: 0, off: 20, buzzSlide: { delay: 2, step: -3 } }, { note: 50, on: 20, off: 40 }] }, { anyTuning: true });
      same(got, want, ENV);
      const env = (r) => r[11] | (r[12] << 8);
      // The slide is heard on the first note, and gone on the second.
      expect(env(got[19]) - env(got[17])).toBe(-3 + (-2));
      expect(env(got[20])).toBe(p50 + 1);
      expect(env(got[22])).toBe(p50 + 3 - 2);
    });
  });
});

describe('on/off on a note, as PT3 plays it', () => {
  ['ZX128', 'PENTAGON'].forEach((machine) => {
    it(machine + ': on frames then off frames in turn, the sound moving on only while it sounds; the sound\'s tone slide cancelled', () => {
      const A = [].concat(
        [0xb1, 1, 0xd1, 0xcf, 0x05, NOTE(60)], [3, 2],
        [0x01, NOTE(62)], slideFx(2, 3),
        [0x00]);
      const want = sequenced(pt3File([A], [15, 13, 11, 9, 7, 5, 3, 1], 7, 20), machine, 40);
      const got = planned(machine, 40, { sound: { volume: 'FDB97531', toneSlide: { delay: 2, step: 3 } }, notes: [{ note: 60, on: 0, off: 20, onOff: { on: 3, off: 2 } }, { note: 62, on: 20, off: 40 }] });
      same(got, want);
      // Silent on its off frames, and the volume line held while silent.
      expect(got.slice(0, 7).map((r) => r[8])).toEqual([15, 13, 11, 0, 0, 9, 7]);
      // No slide on the on/off note; the next note slides as the sound says.
      expect(chA(got[19])[0]).toBe(chA(got[0])[0]);
      expect(chA(got[23])[0]).not.toBe(chA(got[20])[0]);
    });
  });

  it('a note started again after the drums starts its on/off again: its turn says so', () => {
    const KIT = { kick: { role: 'kick', frames: [{ level: 15, hz: 80, noise: null }, { level: 13, hz: 70, noise: null }, { level: 11, hz: 60, noise: null }] } };
    const r = allocator.plan({ machine: 'ZX128', length: 48, ways: { drumsOnBass: true }, parts: {
      bass: { sound: { volume: 'F' }, notes: [{ note: 45, on: 0, off: 48, onOff: { on: 4, off: 4 } }] },
      drums: { kit: KIT, hits: [{ drum: 'kick', on: 2 }] } } });
    const turn = r.report.decisions.filter((d) => d.what === 'turn')[0];
    expect(turn.again).toEqual(['onOff']);
  });
});

describe('the sound or chord pattern starting at a frame, as PT3 plays it', () => {
  ['ZX128', 'PENTAGON'].forEach((machine) => {
    it(machine + ': soundFrom starts the sound\'s line there (its running totals from 0); patternFrom starts the chord pattern there', () => {
      const lines = [{ v: 15 }, { v: 14, slide: -1 }, { v: 13, pitch: 2, acc: true }, { v: 12, slide: -1 }, { v: 11, pitch: -1, acc: true }, { v: 10, slide: 1 }];
      const A = [].concat(
        [0xb1, 1, 0xd1, 0xcf, 0x41, 0x03, NOTE(60)], [2],
        [0x04, NOTE(62)], [1],
        [0x03, NOTE(64)], [9],
        [NOTE(57)],
        [0x00]);
      const want = sequenced(pt3File([A], lines, 3, 16, { loop: 0, steps: [0, 4, 7] }), machine, 64);
      const sound = { volume: 'FED|CBA', volumeSlide: [0, -1, 0, -1, 0, 1], toneOffsets: [{ by: 0 }, { by: 0 }, { by: 2, accumulates: true }, { by: 0 }, { by: -1, accumulates: true }, { by: 0 }], arp: { steps: [0, 4, 7], speed: 1 } };
      const got = planned(machine, 64, { sound, notes: [{ note: 60, on: 0, off: 16, soundFrom: 2 }, { note: 62, on: 16, off: 32, patternFrom: 1 }, { note: 64, on: 32, off: 48, soundFrom: 9 }, { note: 57, on: 48, off: 64 }] });
      same(got, want);
      expect(got[0][8]).toBe(13);
      // Held to the last frame, whose mark moves the volume up a level.
      expect(got[32][8]).toBe(11);
      const plain = planned(machine, 16, { sound, notes: [{ note: 62, on: 0, off: 16 }] });
      expect(chA(got[16])[0]).toBe(chA(plain[1])[0]);
    });
  });
});

describe('job 3\'s fields on a note, checked', () => {
  const plan = (n) => () => planned('ZX128', 8, { sound: { volume: 'F' }, notes: [Object.assign({ note: 60, on: 0, off: 8 }, n)] });
  it('out of range, or two effects on one note, is refused; base noise goes with any effect', () => {
    [{ baseNoise: 32 }, { buzzSlide: { delay: 0, step: 1 } }, { buzzSlide: { delay: 1, step: 0 } }, { onOff: { on: 0, off: 1 } }, { onOff: { on: 1 } },
      { soundFrom: 0 }, { soundFrom: 256 }, { patternFrom: 0 }, { onOff: { on: 1, off: 1 }, soundFrom: 2 }, { buzzSlide: { delay: 1, step: 1 }, toneSlide: { delay: 1, step: 1 } }]
      .forEach((n) => expect(plan(n), JSON.stringify(n)).toThrow(RangeError));
    expect(plan({ baseNoise: 31, onOff: { on: 1, off: 1 } })).not.toThrow();
    expect(() => planned('ZX128', 8, { sound: { volume: 'FE', noiseBuzzOffsets: [{ by: 16 }, { by: 0 }] }, notes: [{ note: 60, on: 0, off: 8 }] })).toThrow(RangeError);
  });
});
