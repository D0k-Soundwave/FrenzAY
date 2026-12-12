// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-028. The scene's features, job 2: the clash report naming a
// feature a clash changes (a restarted note whose slide starts again, a
// feature lost), and, played exactly as a PT3 player plays them
// (pt3-spec.md sections 3, 6 and 7; scene-features spec 2 and 3), the
// portamento in period steps on a note, the volume slide in a sound and
// the accumulating pitch in a sound, on the 128K and on the Pentagon: a
// PT3 file made here byte by byte, read by our own reader and played by
// our own sequencer in the machine's own tuning, gives channel A's
// registers frame for frame as the planner does for the same notes.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/allocator/planner.js');
const App = load('src/formats/pt3.js');
const { core, formats, allocator } = App;

const text = (s, n) => Array.from({ length: n }, (_, i) => (i < s.length ? s.charCodeAt(i) : 32));
const word = (v) => [v & 255, (v >> 8) & 255];

// One sample line (pt3-spec section 3): tone on, noise and envelope off;
// `v` the volume, `slide` -1, 0 or 1 (byte 0 bits 7 and 6), `tone` the
// tone offset (bytes 2 and 3), `acc` the tone offset accumulating (byte 1
// bit 6).
function line(x) {
  const l = typeof x === 'number' ? { v: x } : x;
  const b0 = 0x01 | (l.slide ? 0x80 : 0) | (l.slide > 0 ? 0x40 : 0);
  const b1 = 0x80 | (l.acc ? 0x40 : 0) | l.v;
  return [b0, b1].concat(word((l.tone || 0) & 0xffff));
}

// A PT3 file of version 3.6 (pt3-spec sections 2 to 5): one pattern, one
// sample (the given lines, looping at `loop`), the empty ornament;
// channel A's stream as given, B and C silent; `speed` frames a line.
function pt3File(streamA, lines, loop, speed) {
  const head = [].concat(text('ProTracker 3.6 compilation of ', 30), text('scene features', 32), text(' by ', 4), text('test', 32), [32, 2, speed, 1, 0]);
  expect(head.length).toBe(0x67);
  const positions = [0, 0xff];
  const patternTable = 0xc9 + positions.length;
  const sample = patternTable + 6;
  const sampleBytes = [loop, lines.length].concat(...lines.map(line));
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
// Effect 2's parameters (pt3-spec 6): the delay, two bytes not used, the step size.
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

// A chord held over a Kick on its channel: the Kick keeps its first frames,
// then the chord starts again (planner-rules 02).
const KIT = { kick: { role: 'kick', frames: [{ level: 15, hz: 80, noise: null }, { level: 13, hz: 70, noise: null }, { level: 11, hz: 60, noise: null }] } };
function chordOverKick(chord, sound) {
  return allocator.plan({
    machine: 'ZX128',
    length: 48,
    ways: { sharedChordNotes: false, doubledNotes: false },
    parts: {
      chords: { sound: sound || { volume: 'F' }, chords: [Object.assign({ notes: [60, 64, 67], on: 0, off: 48 }, chord)] },
      drums: { kit: KIT, hits: [{ drum: 'kick', on: 16 }] }
    }
  });
}

describe('the clash report names a feature a clash changes', () => {
  it('a restarted note whose tone slide starts again: its turn says so', () => {
    const r = chordOverKick({ toneSlide: { delay: 2, step: 3 } });
    const turns = r.report.decisions.filter((d) => d.what === 'turn');
    expect(turns.length).toBe(1);
    expect(turns[0].restart).toBe(18);
    expect(turns[0].again).toEqual(['toneSlide']);
    // And it does: the period on the restart frame is the chord's first note's, unslid.
    const plain = chordOverKick({});
    expect(plain.frames[18][2] | (plain.frames[18][3] << 8)).toBe(r.frames[18][2] | (r.frames[18][3] << 8));
  });

  it('a sound\'s own tone slide starting again is named too', () => {
    const r = chordOverKick({}, { volume: 'F', toneSlide: { delay: 1, step: -1 } });
    const turn = r.report.decisions.filter((d) => d.what === 'turn')[0];
    expect(turn.again).toEqual(['toneSlide']);
  });

  it('a turn of a note without one is as before: no again, no lost', () => {
    const turn = chordOverKick({}).report.decisions.filter((d) => d.what === 'turn')[0];
    expect(turn).toEqual({ part: 'chords', what: 'turn', hit: 0, frames: [16, 17], restart: 18 });
  });
});

describe('the planner plays the portamento in period steps as PT3 does', () => {
  ['ZX128', 'PENTAGON'].forEach((machine) => {
    it(machine + ': from the note before with its slide left over, a glide not finished when the next starts, a chained glide from its first note, every frame of channel A', () => {
      // Speed 16: each line a note of 16 frames. The sample: 15, 13, 11, then 9 held.
      const A = [].concat(
        [0xb1, 1, 0xd1, 0xcf, 0x01, NOTE(60)], slideFx(2, 3),            // a tone slide, left over for the next
        [0x02, NOTE(64)], portaFx(1, 20),                               // up to E4, 20 a frame: arrives
        [0x02, NOTE(67)], portaFx(3, 7),                                // up to G4, 7 every 3 frames: not there in 16
        [0xca, 0x02, NOTE(62)], portaFx(2, 9),                          // from E4 still (the glide's own start), vol 10
        [NOTE(72)],                                                     // a plain note ends it
        [0x00]);
      const want = sequenced(pt3File(A, [15, 13, 11, 9], 3, 16), machine, 80);
      const got = planned(machine, 80, {
        sound: { volume: 'FDB|9' },
        notes: [
          { note: 60, on: 0, off: 16, toneSlide: { delay: 2, step: 3 } },
          { note: 64, on: 16, off: 32, portamento: { delay: 1, step: 20 } },
          { note: 67, on: 32, off: 48, portamento: { delay: 3, step: 7 } },
          { note: 62, on: 48, off: 64, loudness: 10, portamento: { delay: 2, step: 9 } },
          { note: 72, on: 64, off: 80, loudness: 10 }
        ]
      });
      same(got, want);
      // It glided: the first frame of E4 is C4's period with its slide left over, the last is E4's.
      const plainE = planned(machine, 16, { sound: { volume: 'F' }, notes: [{ note: 64, on: 0, off: 16 }] });
      expect(chA(got[16])[0]).not.toBe(chA(plainE[0])[0]);
      expect(chA(got[31])[0]).toBe(chA(plainE[0])[0]);
    });

    it(machine + ': a glide down after a rest of the written notes, on a sound\'s own tone slide, which the glide replaces', () => {
      const A = [].concat(
        [0xb1, 1, 0xd1, 0xcf, 0x01, NOTE(72)], slideFx(4, -1),
        [0x02, NOTE(65)], portaFx(1, 30),
        [0x01, NOTE(67)], slideFx(4, -1),
        [0x00]);
      const want = sequenced(pt3File(A, [15, 14, 13, 12], 0, 16), machine, 48);
      const got = planned(machine, 48, {
        sound: { volume: 'FEDC|FEDC', toneSlide: { delay: 4, step: -1 } },
        notes: [{ note: 72, on: 0, off: 10 }, { note: 65, on: 16, off: 32, portamento: { delay: 1, step: 30 } }, { note: 67, on: 32, off: 48 }]
      });
      // The written rest is silent in the app (no fade) where the file's
      // sample sounds on; every sounding frame is the same, the slide left
      // over through the rest included.
      same(got.slice(0, 10), want.slice(0, 10));
      same(got.slice(16), want.slice(16));
      expect(got.slice(10, 16).every((r) => r[8] === 0)).toBe(true);
    });
  });
});

describe('the portamento in the planner', () => {
  it('moves the tone only: a buzz sound\'s buzz period is its note\'s all through the glide', () => {
    const sound = { volume: 'F', buzz: { shape: 10, tone: true }, lite: { volume: 'F' } };
    const plain = planned('ZX128', 32, { sound, notes: [{ note: 48, on: 0, off: 16 }, { note: 50, on: 16, off: 32 }] });
    const glid = planned('ZX128', 32, { sound, notes: [{ note: 48, on: 0, off: 16 }, { note: 50, on: 16, off: 32, portamento: { delay: 4, step: 2 } }] });
    const env = (r) => r[11] | (r[12] << 8);
    for (let f = 0; f < 32; f++) expect(env(glid[f]), 'frame ' + f).toBe(env(plain[f]));
    expect(chA(glid[16])[0]).toBe(chA(plain[15])[0]);
  });

  it('the first note of a block has no note before to glide from: it plays its own note, and the report names the portamento lost', () => {
    const r = allocator.plan({ machine: 'ZX128', length: 16, parts: { tune: { sound: { volume: 'F' }, notes: [{ note: 60, on: 0, off: 16, portamento: { delay: 1, step: 5 } }] } } });
    const plain = planned('ZX128', 16, { sound: { volume: 'F' }, notes: [{ note: 60, on: 0, off: 16 }] });
    expect(r.frames.map(chA)).toEqual(plain.map(chA));
    expect(r.report.decisions.filter((d) => d.what === 'lost')).toEqual([{ part: 'tune', what: 'lost', feature: 'portamento', note: 0, why: 'no-note-before' }]);
  });

  it('a Bass note that starts again after the drums is played from there without its glide, and its turn names the portamento lost', () => {
    const r = allocator.plan({
      machine: 'ZX128',
      length: 48,
      ways: { drumsOnBass: true },
      parts: {
        bass: { sound: { volume: 'F' }, notes: [{ note: 40, on: 0, off: 16 }, { note: 45, on: 16, off: 48, portamento: { delay: 8, step: 3 } }] },
        drums: { kit: KIT, hits: [{ drum: 'kick', on: 24 }] }
      }
    });
    const turns = r.report.decisions.filter((d) => d.what === 'turn');
    expect(turns.length).toBe(1);
    expect(turns[0].lost).toEqual(['portamento']);
    expect(turns[0].again).toBe(undefined);
    const plain = allocator.plan({ machine: 'ZX128', length: 48, parts: { bass: { sound: { volume: 'F' }, notes: [{ note: 45, on: 0, off: 48 }] } } });
    const at = turns[0].restart;
    const tone = (x) => x[4] | (x[5] << 8);
    expect(tone(r.frames[at])).toBe(tone(plain.frames[0]));
    expect(tone(r.frames[17])).not.toBe(tone(plain.frames[0]));
  });

  it('a portamento out of range, or held with a tone slide on the same note, is refused', () => {
    const bad = (n) => () => planned('ZX128', 16, { sound: { volume: 'F' }, notes: [{ note: 60, on: 0, off: 8 }, Object.assign({ note: 62, on: 8, off: 16 }, n)] });
    expect(bad({ portamento: { delay: 0, step: 1 } })).toThrow(RangeError);
    expect(bad({ portamento: { delay: 1, step: 0 } })).toThrow(RangeError);
    expect(bad({ portamento: { delay: 1, step: -4 } })).toThrow(RangeError);
    expect(bad({ portamento: { delay: 1, step: 32768 } })).toThrow(RangeError);
    expect(bad({ portamento: { delay: 1, step: 4 }, toneSlide: { delay: 1, step: 4 } })).toThrow(RangeError);
    expect(bad({ portamento: { delay: 1, step: 4 } })).not.toThrow();
  });
});

// As `same`, where a frame the volume makes silent counts by its volume
// alone (the planner leaves a silent channel's tone switched off; PT3's
// sample sounds on at volume 0, unheard).
function sameHeard(a, b) {
  expect(a.length).toBe(b.length);
  for (let f = 0; f < a.length; f++) {
    if (chA(a[f])[1] === 0 && chA(b[f])[1] === 0) continue;
    expect(chA(a[f]), 'frame ' + f).toEqual(chA(b[f]));
  }
}

describe('the planner plays a sound\'s volume slide as PT3 does', () => {
  ['ZX128', 'PENTAGON'].forEach((machine) => {
    it(machine + ': a running offset a level a marked frame, held to -15 to +15, added to the frame\'s level and held to 0 to 15, then scaled by the channel volume; it starts again with each note', () => {
      // The sample: 12, 12 (down), 12 (down), then a loop of 12 (down), 10 (down), 14 (up): the offset walks down a level each turn of the loop.
      const lines = [12, { v: 12, slide: -1 }, { v: 12, slide: -1 }, { v: 12, slide: -1 }, { v: 10, slide: -1 }, { v: 14, slide: 1 }];
      const A = [].concat([0xb1, 1, 0xd1, 0xcf, NOTE(60)], [0xc9, NOTE(64)], [0xcf, NOTE(55)], [0x00]);
      const want = sequenced(pt3File(A, lines, 3, 40), machine, 120);
      const got = planned(machine, 120, {
        sound: { volume: 'CCC|CAE', volumeSlide: [0, -1, -1, -1, -1, 1] },
        notes: [{ note: 60, on: 0, off: 40 }, { note: 64, on: 40, off: 80, loudness: 9 }, { note: 55, on: 80, off: 120 }]
      });
      sameHeard(got, want);
      // The level fell to silence by the note's end, and the next note started again at 12.
      expect(chA(got[39])[1]).toBe(0);
      expect(chA(got[80])[1]).toBe(12);
      expect(chA(got[2])[1]).toBe(10);
    });

    it(machine + ': a slide up past 15 held there, the offset kept to +15 however many frames mark it', () => {
      const lines = [{ v: 3, slide: 1 }, { v: 0, slide: 1 }];
      const A = [].concat([0xb1, 1, 0xd1, 0xcf, NOTE(60)], [0x00]);
      const want = sequenced(pt3File(A, lines, 0, 48), machine, 48);
      const got = planned(machine, 48, { sound: { volume: '|30', volumeSlide: [1, 1] }, notes: [{ note: 60, on: 0, off: 48 }] });
      sameHeard(got, want);
      expect(chA(got[47])[1]).toBe(15);
    });
  });
});

describe('the planner plays a sound\'s accumulating pitch as PT3 does', () => {
  ['ZX128', 'PENTAGON'].forEach((machine) => {
    it(machine + ': each frame\'s period offset plus the running total, the sum kept as the new total on a marked frame, so the pitch walks on each turn of the loop; with a tone slide and a portamento on top', () => {
      const lines = [{ v: 15, tone: 4 }, { v: 14, tone: -3, acc: true }, { v: 13, tone: 0 }, { v: 12, tone: 1, acc: true }];
      const A = [].concat(
        [0xb1, 1, 0xd1, 0xcf, NOTE(60)],
        [0x01, NOTE(62)], slideFx(2, -1),
        [0x02, NOTE(57)], portaFx(1, 6),
        [0x00]);
      const want = sequenced(pt3File(A, lines, 1, 30), machine, 90);
      const got = planned(machine, 90, {
        sound: { volume: 'F|EDC', toneOffsets: [{ by: 4 }, { by: -3, accumulates: true }, { by: 0 }, { by: 1, accumulates: true }] },
        notes: [{ note: 60, on: 0, off: 30 }, { note: 62, on: 30, off: 60, toneSlide: { delay: 2, step: -1 } }, { note: 57, on: 60, off: 90, portamento: { delay: 1, step: 6 } }]
      });
      same(got, want);
      // It walked: two turns of the loop apart, the period has moved by the loop's total (-3 + 1).
      expect(chA(got[7])[0] - chA(got[4])[0]).toBe(-2);
    });
  });
});

describe('the volume slide and the accumulating pitch in the planner', () => {
  it('during the fade the level falls from the last level heard, the offset held', () => {
    const got = planned('ZX128', 12, { sound: { volume: 'F', volumeSlide: [-1], fade: 1 }, notes: [{ note: 60, on: 0, off: 4 }] });
    expect(got.slice(0, 8).map((r) => r[8])).toEqual([14, 13, 12, 11, 10, 9, 8, 7]);
  });

  it('a buzz sound\'s buzz period does not follow the tone offsets', () => {
    const sound = { volume: 'F', buzz: { shape: 10, tone: true }, lite: { volume: 'F' } };
    // Played whatever its tuning (anyTuning), so the buzz is heard, not its Lite version.
    const buzzed = (snd) => allocator.plan({ machine: 'ZX128', length: 8, anyTuning: true, parts: { tune: { sound: snd, notes: [{ note: 48, on: 0, off: 8 }] } } }).frames;
    const plain = buzzed(sound);
    const walk = buzzed(Object.assign({ toneOffsets: [{ by: 2, accumulates: true }] }, sound));
    expect(plain[0][8]).toBe(16);
    const env = (r) => r[11] | (r[12] << 8);
    for (let f = 0; f < 8; f++) {
      expect(env(walk[f])).toBe(env(plain[f]));
      expect(chA(walk[f])[0] - chA(plain[f])[0]).toBe(2 * (f + 1));
    }
  });

  it('marks that do not match the volume line, or out of range, are refused', () => {
    const bad = (extra) => () => planned('ZX128', 8, { sound: Object.assign({ volume: 'FE|D' }, extra), notes: [{ note: 60, on: 0, off: 8 }] });
    expect(bad({ volumeSlide: [0, -1] })).toThrow(RangeError);
    expect(bad({ volumeSlide: [0, -2, 1] })).toThrow(RangeError);
    expect(bad({ toneOffsets: [{ by: 1 }, { by: 2 }] })).toThrow(RangeError);
    expect(bad({ toneOffsets: [{ by: 1 }, { by: 40000 }, { by: 0 }] })).toThrow(RangeError);
    expect(bad({ toneOffsets: [{ by: 1 }, { by: 0, accumulates: 1 }, { by: 0 }] })).toThrow(RangeError);
    expect(bad({ volumeSlide: [0, -1, 1], toneOffsets: [{ by: 1 }, { by: 0, accumulates: true }, {}] })).toThrow(RangeError);
    expect(bad({ volumeSlide: [0, -1, 1], toneOffsets: [{ by: 1 }, { by: 0, accumulates: true }, { by: -1 }] })).not.toThrow();
  });
});

describe('the clash report names the features a Lite version plays without', () => {
  const buzz = (extra, lite) => Object.assign({ volume: 'FE|D', buzz: { shape: 10, tone: true }, lite: lite || { volume: 'FE|D' } }, extra);
  const both = (tuneSound) => allocator.plan({
    machine: 'ZX128',
    length: 16,
    anyTuning: true,
    parts: {
      tune: { sound: tuneSound, notes: [{ note: 60, on: 0, off: 16 }] },
      bass: { sound: buzz({}), notes: [{ note: 36, on: 0, off: 16 }] }
    }
  });
  const lites = (r) => r.report.decisions.filter((d) => d.what === 'lite' && d.part === 'tune');

  it('the Tune losing the buzz to the Bass plays its Lite version: its volume slide, walking pitch and own tone slide are named lost', () => {
    const r = both(buzz({ volumeSlide: [0, -1, 0], toneOffsets: [{ by: 0 }, { by: 1, accumulates: true }, { by: 0 }], toneSlide: { delay: 2, step: 1 } }));
    const l = lites(r);
    expect(l.length).toBe(1);
    expect(l[0].lost).toEqual(['toneSlide', 'volumeSlide', 'toneOffsets']);
  });

  it('a Lite version with its own volume slide keeps it: only what it lacks is named; with none, the entry is as before', () => {
    const r = both(buzz({ volumeSlide: [0, -1, 0], toneOffsets: [{ by: 0 }, { by: 1, accumulates: true }, { by: 0 }] }, { volume: 'FE|D', volumeSlide: [0, 0, -1] }));
    expect(lites(r)[0].lost).toEqual(['toneOffsets']);
    const plain = lites(both(buzz({})));
    expect(plain.length).toBe(1);
    expect(plain[0].lost).toBe(undefined);
    expect(Object.keys(plain[0]).sort()).toEqual(['channel', 'frames', 'part', 'to', 'what']);
  });
});
