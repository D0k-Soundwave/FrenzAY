// SPDX-License-Identifier: GPL-3.0-or-later
// The stream form (docs/specs/stream-player-spec.md v1.4): packing the
// engine's register frames, and the app's own unpacker, which follows the
// unpacking rules of section 4. REQ: EXP-001, EXP-008, FMT-003.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { randomFrames } = require('../../helpers/frames.js');
const { fixture } = require('../../helpers/golden-songs.js');

const App = load('src/formats/stream.js');
const { packStream, unpackStream, streamBytes, STREAM } = App.formats;
const { sequenceSong } = load('src/core/sequencer.js').core;

const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];

// R0 to R12 compared as values, R13 as "written or not, and the value".
function sameFrames(actual, expected) {
  expect(actual.length).toBe(expected.length);
  for (let i = 0; i < expected.length; i++) {
    for (let r = 0; r < 14; r++) {
      if (actual[i][r] !== expected[i][r]) throw new Error(`frame ${i} reg ${r}: ${actual[i][r]} not ${expected[i][r]}`);
    }
  }
}

// The frames a looping song plays for three times round its loop.
function threePasses(frames, loopFrame) {
  const loop = frames.slice(loopFrame);
  return frames.concat(loop, loop);
}

const frame = (values) => {
  const f = Uint8Array.from([0, 0, 0, 0, 0, 0, 0, 0x3f, 0, 0, 0, 0, 0, 0xff]);
  for (const [r, v] of Object.entries(values)) f[r] = v;
  return f;
};

describe('round trip in the app', () => {
  for (const name of FIXTURES) {
    it(`${name}: packed and unpacked gives every frame, three times round the loop`, () => {
      const played = sequenceSong(fixture(name));
      const packed = packStream(played.frames, { loopFrame: played.loopFrame });
      const want = threePasses(played.frames, played.loopFrame);
      sameFrames(unpackStream(packed, want.length), want);
    });
  }

  it('random frames, which repeat nothing, round-trip too', () => {
    const frames = randomFrames(500, 7);
    const packed = packStream(frames, { loopFrame: 100 });
    sameFrames(unpackStream(packed, 900), threePasses(frames, 100).slice(0, 900));
  });

  it('masks each register to the bits the chip uses before packing', () => {
    const f = frame({ 1: 0xff, 6: 0xff, 7: 0xff, 8: 0xff, 13: 0xff });
    const out = unpackStream(packStream([f], { loopFrame: 0 }), 1)[0];
    expect([out[1], out[6], out[7], out[8]]).toEqual([0x0f, 0x1f, 0x3f, 0x1f]);
  });
});

describe('the packed form', () => {
  it('stores a frame with no changes as a Wait, never as an empty frame', () => {
    const f = frame({ 0: 5 });
    const packed = packStream([f, f, f, f], { loopFrame: 0, loops: false });
    // Full frame (#80, mask #01, value 5), Wait of 3 more frames (#02), End.
    expect(Array.from(packed.segments[0])).toEqual([0x80, 0x01, 5, 0x02, 0xff]);
  });

  it('uses an Upper frame when only R8 to R13 change', () => {
    const packed = packStream([frame({ 8: 15 })], { loopFrame: 0, loops: false });
    expect(Array.from(packed.segments[0])).toEqual([0x41, 15, 0xff]);
  });

  it('marks R13 only on frames that write it, and then always, even with the same value', () => {
    const packed = packStream([frame({ 13: 8 }), frame({ 13: 8 }), frame({})], { loopFrame: 0, loops: false });
    expect(Array.from(packed.segments[0])).toEqual([0x60, 8, 0x60, 8, 0x00, 0xff]);
  });

  it('a long silence becomes Waits of at most 64 frames', () => {
    const frames = [frame({ 0: 1 })];
    for (let i = 0; i < 100; i++) frames.push(frame({ 0: 1 }));
    const packed = packStream(frames, { loopFrame: 0, loops: false });
    expect(Array.from(packed.segments[0])).toEqual([0x80, 1, 1, 0x3f, 0x23, 0xff]);
  });

  it('replays a repeated run with a Repeat item, and is smaller for it', () => {
    const bar = [frame({ 0: 10, 8: 15 }), frame({ 0: 20, 8: 14 }), frame({ 0: 30, 8: 13 }), frame({ 0: 40, 8: 12 })];
    const frames = [].concat(bar, bar, bar, bar);
    const packed = packStream(frames, { loopFrame: 0, loops: false });
    const bytes = Array.from(packed.segments[0]);
    expect(bytes.some((b) => b >= 0xc0 && b <= 0xfd)).toBe(true);
    expect(packed.repeats).toBeGreaterThan(0);
    sameFrames(unpackStream(packed, frames.length), frames);
  });

  it('can be packed without Repeat items, giving the same frames', () => {
    const bar = [frame({ 0: 10 }), frame({ 0: 20 }), frame({ 0: 30 })];
    const frames = [].concat(bar, bar, bar);
    const plain = packStream(frames, { loopFrame: 0, loops: false, repeats: false });
    expect(plain.repeats).toBe(0);
    sameFrames(unpackStream(plain, frames.length), frames);
  });
});

describe('repeat safety (rule 5)', () => {
  it('does not replay a run whose frames match but which follows different earlier values', () => {
    // The run P, Q appears twice with the same frame values. The first time
    // R8 already holds 15, so its items do not mark R8; the second time R8
    // holds 3, so the same frames must mark it. Replaying the first items
    // there would leave R8 at 3.
    const P = frame({ 0: 10, 8: 15 });
    const Q = frame({ 0: 11, 8: 15 });
    const frames = [frame({ 8: 15 }), P, Q, P, Q, frame({ 0: 11, 8: 3 }), P, Q];
    const packed = packStream(frames, { loopFrame: 0, loops: false });
    sameFrames(unpackStream(packed, frames.length), frames);
  });

  it('refuses a Repeat item handed to it that would give the wrong frames', () => {
    const { checkRepeat } = App.formats.streamInternals;
    const P = frame({ 0: 10, 8: 15 });
    const before = frame({ 0: 11, 8: 15 });
    const later = frame({ 0: 11, 8: 3 });
    // Items for [before, P] from the start state, and P wanted again after `later`.
    expect(checkRepeat([later], [P], [[0x80, 0x01, 10]])).toBe(false);
    expect(checkRepeat([before], [P], [[0x80, 0x01, 10]])).toBe(true);
  });
});

describe('looping (section 2 and rules 6 and 7)', () => {
  it('the item at the loop point gives the right registers whether reached from the start or the end', () => {
    // R0 changes over the song and is back to 0 by the loop point the first
    // time, but is 9 at the end.
    const frames = [frame({ 0: 5 }), frame({ 0: 0, 8: 1 }), frame({ 0: 9, 8: 1 })];
    const packed = packStream(frames, { loopFrame: 1 });
    const want = threePasses(frames, 1);
    sameFrames(unpackStream(packed, want.length), want);
  });

  it('a loop point that is a frame with no changes starts its own item', () => {
    const frames = [frame({ 0: 5 }), frame({ 0: 5 }), frame({ 0: 5 }), frame({ 0: 6 })];
    const packed = packStream(frames, { loopFrame: 2 });
    const want = threePasses(frames, 2);
    sameFrames(unpackStream(packed, want.length), want);
    expect(packed.loopOffset).toBe(4);
  });

  it('a song that does not loop ends: the chip falls silent and stays so', () => {
    const frames = [frame({ 0: 5, 7: 0x3e, 8: 15 })];
    const packed = packStream(frames, { loops: false });
    const out = unpackStream(packed, 3);
    expect(out[0][8]).toBe(15);
    expect([out[1][7], out[1][8], out[1][9], out[1][10]]).toEqual([0x3f, 0, 0, 0]);
    expect(Array.from(out[2])).toEqual(Array.from(out[1]));
    expect(packed.flags & 1).toBe(0);
  });

  it('a song whose loop carries sound over (the sequencer gives the loop twice) plays as the app plays it', () => {
    const song = fixture('effects');
    // A slide that runs on over the loop point.
    song.patterns[song.positions[song.positions.length - 1]].channels['1A'][0] =
      Object.assign({}, song.patterns[song.positions[song.positions.length - 1]].channels['1A'][0] || {}, {
        note: 48, sample: 0, effects: [{ type: 'slide', delay: 1, step: 3 }],
      });
    const played = sequenceSong(song);
    const packed = packStream(played.frames, { loopFrame: played.loopFrame });
    const want = threePasses(played.frames, played.loopFrame);
    sameFrames(unpackStream(packed, want.length), want);
  });
});

describe('segments and banks (section 7)', () => {
  it('a small song is one segment with the bank byte #FF', () => {
    const played = sequenceSong(fixture('tones'));
    const packed = packStream(played.frames, { loopFrame: played.loopFrame });
    expect(packed.segments.length).toBe(1);
    expect(packed.banks).toEqual([0xff]);
    const bytes = streamBytes(packed);
    // The short header: flags, loop segment, loop offset, segment count, then the bank bytes.
    expect(Array.from(bytes.slice(0, 6))).toEqual([1, 0, packed.loopOffset & 0xff, packed.loopOffset >> 8, 1, 0xff]);
    expect(bytes.length).toBe(6 + packed.segments[0].length);
  });

  it('a long song is cut into segments of at most 16,384 bytes, in banks 0, 1, 3, 4, 6 (bank 7 is left to BASIC, v1.5)', () => {
    expect(STREAM.BANKS).toEqual([0, 1, 3, 4, 6]);
    const frames = randomFrames(4000, 3);
    const packed = packStream(frames, { loopFrame: 1000, banked: true });
    expect(packed.segments.length).toBeGreaterThan(2);
    expect(packed.banks).toEqual(STREAM.BANKS.slice(0, packed.segments.length));
    for (let i = 0; i < packed.segments.length; i++) {
      const s = packed.segments[i];
      expect(s.length).toBeLessThan(16385);
      expect(s[s.length - 1]).toBe(i === packed.segments.length - 1 ? 0xff : 0xfe);
    }
    expect(streamBytes(packed).length).toBe(5 + packed.segments.length);
    const want = threePasses(frames, 1000).slice(0, 9000);
    sameFrames(unpackStream(packed, want.length), want);
  });

  it('a song needing more than five banks (81,920 bytes) is refused', () => {
    expect(() => packStream(randomFrames(9000, 5), { loopFrame: 0, banked: true })).toThrow(/five banks/);
  });

  it('measuring packs past the five banks, for saying how much a song needs', () => {
    const packed = packStream(randomFrames(9000, 5), { loopFrame: 0, banked: true, measure: true });
    expect(packed.bytes).toBeGreaterThan(81920);
    expect(packed.segments.length).toBeGreaterThan(5);
  });
});

describe('the full header (a stream saved as a file of its own)', () => {
  it('is 16 bytes and starts with the mark, never the product name', () => {
    const played = sequenceSong(fixture('tones'));
    const packed = packStream(played.frames, { loopFrame: played.loopFrame });
    const h = App.formats.streamFileHeader(packed);
    expect(h.length).toBe(16);
    expect(String.fromCharCode(...h.slice(0, 4))).toBe('AYS1');
    expect([h[4], h[5], h[6], h[7]]).toEqual([1, 1, 1, 50]);
    expect(h[8] | (h[9] << 8) | (h[10] << 16)).toBe(played.frames.length);
  });
});

describe('event markers and the shorter Repeat (version 1.6, section 13)', () => {
  it('an Event item #FD and its value come just before the item of their frame', () => {
    const f = frame({ 0: 5 });
    const packed = packStream([f, f, f, f], { loopFrame: 0, loops: false, events: [{ frame: 2, value: 9 }] });
    // Full frame, Wait of 1 frame, the Event, Wait of 2 frames (frames 2 and 3), End.
    expect(Array.from(packed.segments[0])).toEqual([0x80, 0x01, 5, 0x00, 0xfd, 9, 0x01, 0xff]);
    const seen = [];
    sameFrames(unpackStream(packed, 4, seen), [f, f, f, f]);
    expect(seen).toEqual([{ frame: 2, value: 9 }]);
  });

  it('an event on a frame that writes registers goes before that frame', () => {
    const packed = packStream([frame({ 8: 15 })], { loopFrame: 0, loops: false, events: [{ frame: 0, value: 255 }] });
    expect(Array.from(packed.segments[0])).toEqual([0xfd, 255, 0x41, 15, 0xff]);
  });

  it('a Repeat replays at most 61 frames, so its control byte is #C0 to #FC', () => {
    const bar = [];
    for (let i = 0; i < 80; i++) bar.push(frame({ 0: i + 1 }));
    const frames = [].concat(bar, bar);
    const packed = packStream(frames, { loopFrame: 0, loops: false });
    const bytes = Array.from(packed.segments[0]);
    let repeats = 0;
    for (let i = 0; i < bytes.length;) {
      const c = bytes[i];
      if (c >= 0xc0 && c < 0xfe) { expect(c).toBeLessThan(0xfd); repeats++; i += 3; } else if (c >= 0x80) i += 3; else i += 1;
    }
    expect(repeats).toBeGreaterThan(1);
    sameFrames(unpackStream(packed, frames.length), frames);
  });

  it('a replayed run never holds an Event item, so each event fires once, on its frame', () => {
    const bar = [frame({ 0: 10, 8: 15 }), frame({ 0: 20, 8: 14 }), frame({ 0: 30, 8: 13 }), frame({ 0: 40, 8: 12 })];
    const frames = [].concat(bar, bar, bar, bar);
    const events = [{ frame: 1, value: 3 }, { frame: 9, value: 4 }];
    const packed = packStream(frames, { loopFrame: 0, loops: false, events });
    expect(packed.repeats).toBeGreaterThan(0);
    const seen = [];
    sameFrames(unpackStream(packed, frames.length, seen), frames);
    expect(seen).toEqual(events);
  });

  it('an event at the loop point fires every time round, and the fixtures keep every event', () => {
    for (const name of FIXTURES) {
      const played = sequenceSong(fixture(name));
      const events = [];
      for (let f = played.loopFrame; f < played.frames.length; f += 7) events.push({ frame: f, value: 1 + (f % 255) });
      const packed = packStream(played.frames, { loopFrame: played.loopFrame, events });
      const want = threePasses(played.frames, played.loopFrame);
      const seen = [];
      sameFrames(unpackStream(packed, want.length, seen), want);
      const loopLength = played.frames.length - played.loopFrame;
      const wanted = events.concat(events.map((e) => ({ frame: e.frame + loopLength, value: e.value })),
        events.map((e) => ({ frame: e.frame + 2 * loopLength, value: e.value })));
      expect(seen, name).toEqual(wanted);
    }
  });

  it('refuses an event outside the frames or a value outside 1 to 255', () => {
    const f = [frame({ 0: 1 })];
    expect(() => packStream(f, { loopFrame: 0, events: [{ frame: 1, value: 1 }] })).toThrow();
    expect(() => packStream(f, { loopFrame: 0, events: [{ frame: 0, value: 0 }] })).toThrow();
  });
});
