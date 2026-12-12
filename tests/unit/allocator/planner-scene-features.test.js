// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-028. The planner plays a note's channel volume (its loudness, or
// its part's own) and the tone slide in period steps exactly as a PT3
// player does (pt3-spec.md sections 6, 7 and 9; scene-features spec 3),
// on the 128K and on the Pentagon: a PT3 file made here byte by byte, read
// by our own reader and played by our own sequencer in the machine's own
// tuning, gives channel A's registers frame for frame as the planner does
// for the same notes and effects.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/allocator/planner.js');
const App = load('src/formats/pt3.js');
const { core, formats, allocator } = App;

const text = (s, n) => Array.from({ length: n }, (_, i) => (i < s.length ? s.charCodeAt(i) : 32));
const word = (v) => [v & 255, (v >> 8) & 255];

// A PT3 file of version 3.6 (pt3-spec sections 2 to 5): one pattern, one
// sample (tone only, no envelope, the given line volumes, looping at
// `loop`), the empty ornament; channel A's stream as given, B and C
// silent; `speed` frames a line.
function pt3File(streamA, volumes, loop, speed) {
  const head = [].concat(text('ProTracker 3.6 compilation of ', 30), text('scene features', 32), text(' by ', 4), text('test', 32), [32, 2, speed, 1, 0]);
  expect(head.length).toBe(0x67);
  const positions = [0, 0xff];
  const patternTable = 0xc9 + positions.length;
  const sample = patternTable + 6;
  const sampleBytes = [loop, volumes.length].concat(...volumes.map((v) => [0x01, 0x80 | v, 0, 0]));
  const ornament = sample + sampleBytes.length;
  const ornamentBytes = [0, 1, 0];
  const a = ornament + ornamentBytes.length;
  const quiet = [0xb1, 64, 0xd0, 0x00];
  const b = a + streamA.length;
  const c = b + quiet.length;
  const samplePointers = [];
  for (let i = 0; i < 32; i++) samplePointers.push(...word(i <= 1 ? sample : 0));
  const ornamentPointers = [];
  for (let i = 0; i < 16; i++) ornamentPointers.push(...word(i === 0 ? ornament : 0));
  const bytes = [].concat(head, word(patternTable), samplePointers, ornamentPointers, positions, word(a), word(b), word(c), sampleBytes, ornamentBytes, streamA, quiet, quiet);
  expect(bytes[0xc9]).toBe(0);
  return Uint8Array.from(bytes);
}
const NOTE = (midi) => 0x50 + midi - 24;
const slideFx = (delay, step) => [delay].concat(word(step & 0xffff));

// Our sequencer's frames for the file, in the machine's own tuning.
function sequenced(bytes, machine, length) {
  const r = formats.importPT3(bytes);
  expect(r.ok).toBe(true);
  const song = r.song;
  song.target.machine = machine;
  song.target.clock = core.CLOCKS[machine];
  song.tuning = { kind: 'machine' };
  delete song.volumeTable;
  const frames = core.sequenceSong(song).frames;
  expect(frames.length >= length).toBe(true);
  return frames.slice(0, length);
}
const planned = (machine, length, tune) => allocator.plan({ machine, length, parts: { tune } }).frames;
// Channel A as the chip hears it: tone period, volume register, tone and noise switches.
const chA = (r) => [r[0] | (r[1] << 8), r[8], r[7] & 9];

function same(a, b) {
  expect(a.length).toBe(b.length);
  for (let f = 0; f < a.length; f++) expect(chA(a[f]), 'frame ' + f).toEqual(chA(b[f]));
}

describe('the planner plays channel volume and the tone slide as PT3 does', () => {
  ['ZX128', 'PENTAGON'].forEach((machine) => {
    it(machine + ': notes with their own channel volume and tone slides, a note without one cancelling it, every frame of channel A', () => {
      // Speed 16: each line a note of 16 frames. The sample: 15, 13, 11, then 9 held.
      const A = [].concat(
        [0xb1, 1, 0xd1, 0xcf, 0x01, NOTE(60)], slideFx(2, 3),            // vol 15, slide down in pitch, 3 every 2 frames
        [0xc8, NOTE(64)],                                                // vol 8, no slide: the slide ends
        [0xcb, 0x01, NOTE(67)], slideFx(1, -5),                          // vol 11, slide up, 5 every frame
        [NOTE(62)],                                                      // vol 11 still, no slide
        [0x00]);
      const want = sequenced(pt3File(A, [15, 13, 11, 9], 3, 16), machine, 64);
      const got = planned(machine, 64, {
        sound: { volume: 'FDB|9' },
        notes: [
          { note: 60, on: 0, off: 16, toneSlide: { delay: 2, step: 3 } },
          { note: 64, on: 16, off: 32, loudness: 8 },
          { note: 67, on: 32, off: 48, loudness: 11, toneSlide: { delay: 1, step: -5 } },
          { note: 62, on: 48, off: 64, loudness: 11 }
        ]
      });
      same(got, want);
      // The slides moved the period, and the volumes were scaled.
      expect(chA(got[15])[0] - chA(got[0])[0]).toBe(21);
      expect(chA(got[16])[1]).toBe(8);
      expect(chA(got[47])[0] - chA(got[32])[0]).toBe(-75);
    });

    it(machine + ': a sound\'s own tone slide on every note, the part\'s own channel volume, and a slide past the 12-bit period wrapping as PT3 keeps it', () => {
      const A = [].concat(
        [0xb1, 1, 0xd1, 0xc6, 0x01, NOTE(72)], slideFx(3, -2),
        [0x01, NOTE(76)], slideFx(3, -2),
        [0xcf, 0x01, NOTE(24)], slideFx(1, 100),                         // the lowest note, the period past 4095
        [0x00]);
      const want = sequenced(pt3File(A, [15, 14, 13, 12], 0, 16), machine, 48);
      const got = allocator.plan({
        machine,
        length: 48,
        parts: {
          tune: {
            sound: { volume: 'FEDC|FEDC', toneSlide: { delay: 3, step: -2 } },
            loudness: 6,
            notes: [{ note: 72, on: 0, off: 16 }, { note: 76, on: 16, off: 32 }, { note: 24, on: 32, off: 48, loudness: 15, toneSlide: { delay: 1, step: 100 } }]
          }
        }
      }).frames;
      same(got, want);
      // The low note's period went past 4095 and wrapped.
      const lows = got.slice(32, 48).map((r) => chA(r)[0]);
      expect(lows.some((p, i) => i > 0 && p < lows[i - 1])).toBe(true);
    });
  });
});

describe('the tone slide in the planner', () => {
  it('moves the tone only: a buzz sound\'s buzz period is its note\'s, the slide or not', () => {
    const sound = { volume: 'F', buzz: { shape: 10, tone: true }, lite: { volume: 'F' } };
    const plain = planned('ZX128', 20, { sound, notes: [{ note: 48, on: 0, off: 20 }] });
    const slid = planned('ZX128', 20, { sound, notes: [{ note: 48, on: 0, off: 20, toneSlide: { delay: 2, step: 4 } }] });
    const env = (r) => r[11] | (r[12] << 8);
    for (let f = 0; f < 20; f++) {
      expect(env(slid[f]), 'frame ' + f).toBe(env(plain[f]));
      expect(chA(slid[f])[0] - chA(plain[f])[0], 'frame ' + f).toBe(4 * Math.floor(f / 2));
    }
  });

  it('carries on through the note\'s fade, and starts again with the next note', () => {
    const got = planned('ZX128', 24, {
      sound: { volume: 'F', fade: 1, toneSlide: { delay: 1, step: 1 } },
      notes: [{ note: 60, on: 0, off: 4 }, { note: 60, on: 12, off: 24 }]
    });
    const p0 = chA(got[0])[0];
    expect(chA(got[6])[0]).toBe(p0 + 6);           // the fade, still sliding
    expect(chA(got[12])[0]).toBe(p0);              // the next note starts from 0
  });

  it('a note\'s or a sound\'s tone slide out of range is refused', () => {
    const bad = (t) => () => planned('ZX128', 8, { sound: { volume: 'F' }, notes: [{ note: 60, on: 0, off: 8, toneSlide: t }] });
    expect(bad({ delay: 0, step: 1 })).toThrow(RangeError);
    expect(bad({ delay: 1, step: 40000 })).toThrow(RangeError);
    expect(() => planned('ZX128', 8, { sound: { volume: 'F', toneSlide: { delay: 1 } }, notes: [{ note: 60, on: 0, off: 8 }] })).toThrow(RangeError);
  });

  it('a song without them plays exactly as before (no shipped song uses them)', () => {
    const tune = { sound: { volume: 'FDB|9', slide: { cents: -30, frames: 2 } }, notes: [{ note: 60, on: 0, off: 16, loudness: 9 }] };
    const a = planned('ZX128', 16, tune);
    const b = planned('ZX128', 16, JSON.parse(JSON.stringify(tune)));
    expect(b).toEqual(a);
  });
});
