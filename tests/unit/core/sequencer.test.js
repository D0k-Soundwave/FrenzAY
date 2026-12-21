// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: ENG-008. Spec: docs/specs/pt3-spec.md sections 5 to 9. The sequencer:
// each rule of how a song plays, checked against register values worked out
// by hand from the specification (the working is in the comments).
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { readFileSync, readdirSync } = require('node:fs');
const { withoutInstruments } = require('../../helpers/instrument-ids.js');
const App = load('src/core/sequencer.js');
const { createSong, renderRegisterFrames, sequenceSong, scaleVolume, CLOCKS } = App.core;

// Tone periods on a 128K: round(1773400 / (16 x frequency)).
const P = { 36: 1695, 57: 504, 60: 424, 64: 336, 67: 283, 69: 252, 72: 212, 119: 14, 21: 4030 };
const NO_WRITE = 0xff;

const frame = (o) => ({ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0, ...o });
// A song of one pattern; cells are [channel, row, cell].
function make(cells, o = {}) {
  const s = createSong({ rows: o.rows || 8, speed: o.speed || 2, target: o.target });
  if (o.samples) s.samples = o.samples;
  if (o.ornaments) s.ornaments = [s.ornaments[0], ...o.ornaments];
  for (const [ch, row, cell] of cells) App.core.positionCells(s.patterns[0])[ch][row] = cell;
  if (o.change) o.change(s);
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}
const tone = (f, ch = 0) => f[ch * 2] | (f[ch * 2 + 1] << 8);
const vol = (f, ch = 0) => f[8 + ch];
const envelope = (f) => f[11] | (f[12] << 8);
const play = (cells, o) => renderRegisterFrames(make(cells, o));
// The frames of the song played once. (When sound carries over the loop
// point the result also holds the loop's second pass: see "looping".)
const firstPass = (r) => (r.loop.carried ? r.frames.slice(0, r.loopFrame) : r.frames);
const tones = (frames, ch = 0) => frames.map((f) => tone(f, ch));
const vols = (frames, ch = 0) => frames.map((f) => vol(f, ch));

describe('timing', () => {
  it('a row lasts `speed` frames and the first row is read on the first frame', () => {
    const frames = play([[0, 0, { note: 69 }]], { rows: 4, speed: 3 });
    expect(frames.length).toBe(12);
    expect(tone(frames[0])).toBe(P[69]);
  });

  it('gives one frame of 14 register values per tick, as bytes', () => {
    const frames = play([], { rows: 2, speed: 1 });
    expect(frames.length).toBe(2);
    for (const f of frames) { expect(f instanceof Uint8Array).toBe(true); expect(f.length).toBe(14); }
  });

  it('an empty song is silence: every volume 0, mixer bits clear, no envelope write', () => {
    // A channel that is not sounding has volume 0 and both its mixer bits
    // clear, as a reference player leaves them (specification section 17.2).
    for (const f of play([], { rows: 2, speed: 2 })) {
      expect(Array.from(f)).toEqual([0, 0, 0, 0, 0, 0, 0, 0x00, 0, 0, 0, 0, 0, NO_WRITE]);
    }
  });

  it('plays the positions in order and says where each row and the loop begin', () => {
    const s = make([[0, 0, { note: 69 }]], { rows: 4, speed: 3 });
    s.patterns.push({ rows: 2, channels: App.core.songChips.cellsFrom([0, 1, 2].map(() => [null, null])) });
    s.positions = [0, 1, 0];
    s.loopPosition = 1;
    const r = sequenceSong(heldSong(s));
    expect(r.frames.length).toBe(12 + 6 + 12);
    expect(r.loopFrame).toBe(12);
    expect(r.rows.length).toBe(4 + 2 + 4);
    expect(r.rows[0]).toEqual({ frame: 0, position: 0, pattern: 0, row: 0 });
    expect(r.rows[4]).toEqual({ frame: 12, position: 1, pattern: 1, row: 0 });
    expect(r.rows[6]).toEqual({ frame: 18, position: 2, pattern: 0, row: 0 });
    expect(r.frames).toBe(r.chips[0]);
  });

  it('a speed effect applies to the line it is on and stays', () => {
    // rows last 2, 3, 3, 3 frames the first time through
    const r = sequenceSong(make([[1, 1, { effects: [{ type: 'speed', frames: 3 }] }]], { rows: 4, speed: 2 }));
    expect(firstPass(r).length).toBe(2 + 3 + 3 + 3);
    expect(r.rows.slice(0, 4).map((x) => x.frame)).toEqual([0, 2, 5, 8]);
  });

  it('gives the same frames every time and does not change the song', () => {
    const s = require('../../helpers/song-held.js').held(global.App.core, JSON.parse(readFileSync('tests/golden/fixtures/effects.song.json', 'utf8')));
    const before = JSON.stringify(s);
    const a = renderRegisterFrames(heldSong(s)).map((f) => Array.from(f));
    const b = renderRegisterFrames(heldSong(s)).map((f) => Array.from(f));
    expect(a).toEqual(b);
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('looping: sound carries over the loop point (pt3-spec section 15)', () => {
  const same = (a, b) => JSON.stringify(a.map((f) => Array.from(f))) === JSON.stringify(b.map((f) => Array.from(f)));

  it('a song that ends in silence loops by going back to the loop point', () => {
    // A note, then note off before the end: the second time through is the same.
    const r = sequenceSong(make([[0, 0, { note: 69 }], [0, 2, { note: 'off' }]], { rows: 4, speed: 2 }));
    expect(r.loop).toEqual({ carried: false, settles: true });
    expect(r.frames.length).toBe(8);
    expect(r.loopFrame).toBe(0);
    expect(r.rows.length).toBe(4);
  });

  it('a note still sounding at the end carries into the loop, so the loop is played a second time', () => {
    // The note starts on row 2 and is never switched off. The first time,
    // rows 0 and 1 are silent; from the second time on, the note is still
    // sounding there.
    const r = sequenceSong(make([[0, 2, { note: 69 }]], { rows: 4, speed: 2 }));
    expect(r.loop).toEqual({ carried: true, settles: true });
    expect(r.frames.length).toBe(16);
    expect(r.loopFrame).toBe(8);                 // loop on the second copy
    expect(vols(r.frames)).toEqual([0, 0, 0, 0, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15]);
    expect(r.rows.length).toBe(8);
    expect(r.rows[4]).toEqual({ frame: 8, position: 0, pattern: 0, row: 0 });
  });

  it('the second copy really is what repeats: playing on gives it again', () => {
    const s = make([[0, 2, { note: 69 }], [1, 0, { note: 60 }], [1, 3, { note: 'off' }]], { rows: 4, speed: 2 });
    const r = sequenceSong(heldSong(s));
    expect(r.loop.carried).toBe(true);
    // Write the song out twice as long by hand (positions 0, 0, 0) and compare.
    const long = JSON.parse(JSON.stringify(s));
    long.positions = [0, 0, 0];
    long.loopPosition = 2;
    const three = sequenceSong(heldSong(long));
    expect(same(three.frames.slice(0, 16), r.frames)).toBe(true);
    expect(same(three.frames.slice(16, 24), r.frames.slice(8, 16))).toBe(true);
  });

  it('only the loop is repeated, not what comes before the loop position', () => {
    const s = make([[0, 0, { note: 69 }]], { rows: 2, speed: 2 });
    s.patterns.push({ rows: 2, channels: App.core.songChips.cellsFrom([0, 1, 2].map(() => [null, null])) });
    s.positions = [0, 1];
    s.loopPosition = 1;
    // Position 0 starts the note; position 1 (the loop) is empty, so the
    // note just carries on: every time through the loop is the same.
    const r = sequenceSong(heldSong(s));
    expect(r.loop).toEqual({ carried: false, settles: true });
    expect(r.frames.length).toBe(8);
    expect(r.loopFrame).toBe(4);
  });

  it('a speed change carries over the loop', () => {
    // Speed 2, then 3 from row 1. The second time through, row 0 lasts 3 too.
    const r = sequenceSong(make([[1, 1, { effects: [{ type: 'speed', frames: 3 }] }]], { rows: 4, speed: 2 }));
    expect(r.loop).toEqual({ carried: true, settles: true });
    expect(r.loopFrame).toBe(11);
    expect(r.frames.length).toBe(11 + 12);
    expect(r.rows.slice(4).map((x) => x.frame)).toEqual([11, 14, 17, 20]);
  });

  it('says so when the loop never repeats exactly', () => {
    // A slide started before the loop and never ended: the pitch is
    // different every time round.
    const s = make([[0, 0, { note: 69, effects: [{ type: 'slide', delay: 1, step: 1 }] }]], { rows: 2, speed: 2 });
    s.patterns.push({ rows: 2, channels: App.core.songChips.cellsFrom([0, 1, 2].map(() => [null, null])) });
    s.positions = [0, 1];
    s.loopPosition = 1;
    const r = sequenceSong(heldSong(s));
    expect(r.loop).toEqual({ carried: true, settles: false });
    // Still gives the nearest thing: once through, then the loop a second time.
    expect(tones(r.frames)).toEqual([252, 253, 254, 255, 256, 257, 258, 259, 260, 261, 262, 263]);
    expect(r.loopFrame).toBe(8);
  });

  it('renderRegisterFrames gives the same frames as sequenceSong, second copy included', () => {
    const s = make([[0, 2, { note: 69 }]], { rows: 4, speed: 2 });
    expect(same(renderRegisterFrames(heldSong(s)), sequenceSong(heldSong(s)).frames)).toBe(true);
  });

  it('the fixture songs all settle', () => {
    for (const f of readdirSync('tests/golden/fixtures').filter((x) => x.endsWith('.song.json'))) {
      const r = sequenceSong(heldSong(JSON.parse(readFileSync('tests/golden/fixtures/' + f, 'utf8'))));
      expect(r.loop.settles, f).toBe(true);
    }
  });
});

describe('the mixer bits of a channel that is not sounding (specification section 17.2)', () => {
  // The three cases measured in the reference player: before a channel's
  // first note, and after a note-off on two different channels.
  const frames = play([
    [0, 0, { note: 60 }], [1, 0, { note: 48 }],
    [2, 1, { note: 72 }],
    [0, 2, { note: 'off' }],
    [1, 3, { note: 'off' }],
  ], { rows: 4, speed: 1 });

  it('are both clear, with the volume at 0', () => {
    expect(frames.slice(0, 4).map((f) => f[7])).toEqual([
      0x18,        // A and B play (tone on, noise off); C has not started
      0x38,        // all three play
      0x30,        // A stopped: its two bits are clear
      0x20,        // B stopped too
    ]);
    expect(vols(frames, 2)[0]).toBe(0);
    expect(vols(frames, 0).slice(2, 4)).toEqual([0, 0]);
    expect(vols(frames, 1)[3]).toBe(0);
  });
});

describe('notes', () => {
  it('a note sets the tone period, turns the tone on and sounds at full volume', () => {
    const f = play([[0, 0, { note: 69 }], [1, 0, { note: 60 }], [2, 0, { note: 72 }]])[0];
    expect([tone(f, 0), tone(f, 1), tone(f, 2)]).toEqual([P[69], P[60], P[72]]);
    expect(f[7]).toBe(0x38);                     // three tones on, noise off
    expect([vol(f, 0), vol(f, 1), vol(f, 2)]).toEqual([15, 15, 15]);
  });

  it('a note carries on until something changes it', () => {
    const frames = play([[0, 0, { note: 69 }], [0, 3, { note: 60 }]], { rows: 6, speed: 2 });
    expect(tones(frames)).toEqual([252, 252, 252, 252, 252, 252, 424, 424, 424, 424, 424, 424]);
  });

  it('note off silences the channel; the tone period register keeps its value', () => {
    const frames = play([[0, 0, { note: 69 }], [0, 1, { note: 'off' }]], { rows: 3, speed: 2 });
    expect(vols(frames)).toEqual([15, 15, 0, 0, 0, 0]);
    expect(frames[0][7]).toBe(0x08);             // A: tone on, noise off; B and C not sounding
    expect(frames[2][7]).toBe(0x00);             // nothing sounding: every bit clear
    expect(tone(frames[2])).toBe(P[69]);
  });

  it('the lowest and highest notes the model holds', () => {
    const f = play([[0, 0, { note: 21 }], [1, 0, { note: 119 }]])[0];
    expect([tone(f, 0), tone(f, 1)]).toEqual([P[21], P[119]]);
  });

  it('uses the machine clock: A4 on a Pentagon is period 249', () => {
    const f = play([[0, 0, { note: 69 }]], { target: { machine: 'PENTAGON' } })[0];
    expect(tone(f)).toBe(Math.round(CLOCKS.PENTAGON / (16 * 440)));
    expect(tone(f)).toBe(249);
  });
});

describe('volume', () => {
  it('channel volume times line volume, over 15, to the nearest step', () => {
    expect(scaleVolume(15, 15)).toBe(15);
    expect(scaleVolume(15, 7)).toBe(7);
    expect(scaleVolume(10, 15)).toBe(10);
    expect(scaleVolume(10, 8)).toBe(5);      // 80 / 15 = 5.33
    expect(scaleVolume(8, 8)).toBe(4);       // 64 / 15 = 4.27
    expect(scaleVolume(1, 1)).toBe(0);       // 1 / 15 = 0.07
    expect(scaleVolume(1, 8)).toBe(1);       // 8 / 15 = 0.53
    expect(scaleVolume(0, 15)).toBe(0);
    // A song can carry its own table (a PT3 saved before 3.5 does): then that is used.
    const s = createSong({ rows: 1, speed: 1 });
    s.samples = [{ name: '', loop: 0, frames: [frame({ volume: 4 })] }];
    s.patterns[0].channels['1A'][0] = { note: 60, volume: 2 };
    expect(renderRegisterFrames(heldSong(s))[0][8]).toBe(1);             // 2 x 4 / 15 = 0.53
    s.volumeTable = { name: 'test', levels: Array.from({ length: 16 }, (_, cv) => Array.from({ length: 16 }, (_, lv) => (cv === 2 && lv === 4 ? 9 : 0))) };
    expect(renderRegisterFrames(heldSong(s))[0][8]).toBe(9);
  });

  it('a volume command stays for later notes on that channel', () => {
    const frames = play([[0, 0, { note: 69, volume: 10 }], [0, 1, { note: 60 }], [0, 2, { volume: 4 }]], { rows: 3, speed: 1 });
    expect(vols(frames)).toEqual([10, 10, 4]);
  });

  it('a sample plays one line per frame and goes back to its loop line', () => {
    const samples = [{ name: '', loop: 1, frames: [15, 10, 5].map((v) => frame({ volume: v })) }];
    expect(vols(play([[0, 0, { note: 69 }]], { samples, rows: 4, speed: 2 }))).toEqual([15, 10, 5, 10, 5, 10, 5, 10]);
  });

  it('a new note starts the sample again from its first line', () => {
    const samples = [{ name: '', loop: 2, frames: [15, 10, 5].map((v) => frame({ volume: v })) }];
    expect(vols(play([[0, 0, { note: 69 }], [0, 2, { note: 60 }]], { samples, rows: 4, speed: 2 }))).toEqual([15, 10, 5, 5, 15, 10, 5, 5]);
  });

  it('a volume slide moves one step a frame and stops at the ends', () => {
    const down = [{ name: '', loop: 0, frames: [frame({ volume: 3, volumeSlide: -1 })] }];
    expect(vols(play([[0, 0, { note: 69 }]], { samples: down, rows: 3, speed: 2 }))).toEqual([2, 1, 0, 0, 0, 0]);
    const up = [{ name: '', loop: 0, frames: [frame({ volume: 13, volumeSlide: 1 })] }];
    expect(vols(play([[0, 0, { note: 69 }]], { samples: up, rows: 2, speed: 2 }))).toEqual([14, 15, 15, 15]);
  });

  it('the running volume offset is cleared by a new note', () => {
    const s = [{ name: '', loop: 0, frames: [frame({ volume: 15, volumeSlide: -1 })] }];
    expect(vols(play([[0, 0, { note: 69 }], [0, 1, { note: 69 }]], { samples: s, rows: 2, speed: 3 }))).toEqual([14, 13, 12, 14, 13, 12]);
  });
});

describe('samples: tone, noise and pitch', () => {
  it('each line switches tone and noise in the mixer', () => {
    const samples = [{ name: '', loop: 3, frames: [
      frame({ tone: true, noise: false }), frame({ tone: false, noise: true }),
      frame({ tone: true, noise: true }), frame({ tone: false, noise: false })] }];
    const frames = play([[0, 0, { note: 69 }]], { samples, rows: 2, speed: 2 });
    // bit 0 = tone A off, bit 3 = noise A off; B and C are not sounding, so their bits are clear
    expect(frames.map((f) => f[7])).toEqual([0x08, 0x01, 0x00, 0x09]);
  });

  it('a line\'s pitch is added to the tone period for that frame only', () => {
    const samples = [{ name: '', loop: 0, frames: [0, 5, -3].map((p) => frame({ pitch: p })) }];
    expect(tones(play([[0, 0, { note: 69 }]], { samples, rows: 2, speed: 2 }))).toEqual([252, 257, 249, 252]);
  });

  it('an accumulating pitch builds up frame by frame', () => {
    const samples = [{ name: '', loop: 0, frames: [frame({ pitch: 2, pitchAccumulates: true })] }];
    expect(tones(play([[0, 0, { note: 69 }]], { samples, rows: 2, speed: 2 }))).toEqual([254, 256, 258, 260]);
  });

  it('the tone period wraps within 12 bits', () => {
    const samples = [{ name: '', loop: 0, frames: [frame({ pitch: 100 })] }];
    // 4030 + 100 = 4130 = 4096 + 34
    expect(tone(play([[0, 0, { note: 21 }]], { samples })[0])).toBe(34);
  });

  it('a sample or ornament position past the end is held at the last line or step', () => {
    const samples = [{ name: '', loop: 0, frames: [15, 9].map((v) => frame({ volume: v })) }];
    const ornaments = [{ name: '', loop: 0, steps: [0, 12] }];
    const frames = play([[0, 0, { note: 60, ornament: 1, effects: [{ type: 'samplePosition', line: 40 }, { type: 'ornamentPosition', step: 40 }] }]],
      { samples, ornaments, rows: 1, speed: 1 });
    expect([vol(frames[0]), tone(frames[0])]).toEqual([9, P[72]]);
  });

  it('changing to a shorter sample in the middle of a note carries on from its loop line', () => {
    // The first sample has reached its fourth line when the channel is given
    // a sample of two lines, with no new note.
    const samples = [
      { name: '', loop: 3, frames: [15, 14, 13, 12].map((v) => frame({ volume: v })) },
      { name: '', loop: 1, frames: [9, 5].map((v) => frame({ volume: v })) },
    ];
    const frames = play([[0, 0, { note: 69, sample: 0 }], [0, 1, { sample: 1 }]], { samples, rows: 2, speed: 4 });
    expect(vols(frames)).toEqual([15, 14, 13, 12, 5, 5, 5, 5]);
  });

  it('the sample position effect starts the sample part-way through', () => {
    const samples = [{ name: '', loop: 3, frames: [15, 12, 9, 6].map((v) => frame({ volume: v })) }];
    const frames = play([[0, 0, { note: 69, effects: [{ type: 'samplePosition', line: 2 }] }]], { samples, rows: 2, speed: 2 });
    expect(vols(frames)).toEqual([9, 6, 6, 6]);
  });
});

describe('ornaments', () => {
  const arp = [{ name: 'major', loop: 0, steps: [0, 4, 7] }];

  it('one step a frame, added to the note in semitones, looping', () => {
    const frames = play([[0, 0, { note: 60, ornament: 1 }]], { ornaments: arp, rows: 3, speed: 2 });
    expect(tones(frames)).toEqual([P[60], P[64], P[67], P[60], P[64], P[67]]);
  });

  it('loops back to its loop step, not always to the start', () => {
    const o = [{ name: '', loop: 1, steps: [12, 0, 7] }];
    expect(tones(play([[0, 0, { note: 60, ornament: 1 }]], { ornaments: o, rows: 3, speed: 2 }))).toEqual([P[72], P[60], P[67], P[60], P[67], P[60]]);
  });

  it('ornament 0 is no ornament', () => {
    const frames = play([[0, 0, { note: 60, ornament: 1 }], [0, 1, { note: 60, ornament: 0 }]], { ornaments: arp, rows: 2, speed: 3 });
    expect(tones(frames)).toEqual([P[60], P[64], P[67], P[60], P[60], P[60]]);
  });

  it('changing the ornament during a note starts it from its first step', () => {
    const o = [...arp, { name: 'minor', loop: 0, steps: [0, 3, 7] }];
    const frames = play([[0, 0, { note: 57, ornament: 1 }], [0, 1, { ornament: 2 }]], { ornaments: o, rows: 2, speed: 2 });
    // major: A3, C#4 ; then minor from its start: A3, C4
    expect(tones(frames)).toEqual([P[57], 400, P[57], P[60]]);
  });

  it('a note pushed past the top of the table is held at the top', () => {
    const o = [{ name: '', loop: 0, steps: [12] }];
    expect(tone(play([[0, 0, { note: 119, ornament: 1 }]], { ornaments: o })[0])).toBe(P[119]);
  });

  it('the ornament position effect starts the ornament part-way through', () => {
    const frames = play([[0, 0, { note: 60, ornament: 1, effects: [{ type: 'ornamentPosition', step: 2 }] }]], { ornaments: arp, rows: 2, speed: 2 });
    expect(tones(frames)).toEqual([P[67], P[60], P[64], P[67]]);
  });
});

describe('the hardware envelope', () => {
  const buzz = [{ name: '', loop: 0, frames: [frame({ tone: false, env: true })] }];

  it('an envelope command sets the period, marks the channel, and writes the shape on that frame only', () => {
    const frames = play([[0, 0, { note: 36, envelope: { shape: 8, period: 106 } }]], { samples: buzz, rows: 2, speed: 2 });
    expect(frames.map((f) => f[13])).toEqual([8, NO_WRITE, NO_WRITE, NO_WRITE]);
    expect(frames.map(envelope)).toEqual([106, 106, 106, 106]);
    expect(vols(frames)).toEqual([31, 31, 31, 31]);          // volume 15 with the "use envelope" bit
    expect(frames[0][7]).toBe(0x09);                          // A's tone and noise off: the buzz alone
  });

  it('the same shape given again restarts it; a new note without one does not', () => {
    const frames = play([
      [0, 0, { note: 36, envelope: { shape: 8, period: 106 } }],
      [0, 1, { note: 36, envelope: { shape: 8, period: 106 } }],
      [0, 2, { note: 39 }],
    ], { samples: buzz, rows: 3, speed: 2 });
    expect(frames.map((f) => f[13])).toEqual([8, NO_WRITE, 8, NO_WRITE, NO_WRITE, NO_WRITE]);
  });

  it('envelope off removes the bit; a sample line can also hold it back', () => {
    const frames = play([[0, 0, { note: 36, envelope: { shape: 10, period: 50 } }], [0, 1, { envelope: 'off' }]], { samples: buzz, rows: 2, speed: 1 });
    expect(vols(frames)).toEqual([31, 15]);
    expect(frames[1][13]).toBe(NO_WRITE);
    const plain = play([[0, 0, { note: 36, envelope: { shape: 10, period: 50 } }]], { rows: 1, speed: 1 });
    expect(vol(plain[0])).toBe(15);                          // the default sample does not use the envelope
  });

  it('the envelope is shared: a second channel can use it without a command of its own', () => {
    const samples = [buzz[0], { name: '', loop: 0, frames: [frame({ env: true })] }];
    const frames = play([
      [0, 0, { note: 36, sample: 0, envelope: { shape: 12, period: 80 } }],
      [1, 0, { note: 60, sample: 1 }],
      [1, 1, { note: 60, sample: 1, envelope: { shape: 12, period: 90 } }],
    ], { samples, rows: 2, speed: 1 });
    expect(vol(frames[0], 1)).toBe(15);                      // B has not switched its envelope on
    expect(vol(frames[1], 1)).toBe(31);
    expect(envelope(frames[1])).toBe(90);                    // one period for the whole chip
  });

  it('an envelope offset in a sample line is added to the period, when noise is off', () => {
    const s = [{ name: '', loop: 0, frames: [frame({ env: true, envOffset: 3 }), frame({ env: true, envOffset: -2 })] }];
    const frames = play([[0, 0, { note: 36, envelope: { shape: 8, period: 100 } }]], { samples: s, rows: 2, speed: 2 });
    expect(frames.map(envelope)).toEqual([103, 98, 103, 98]);
  });

  it('an accumulating envelope offset builds up', () => {
    const s = [{ name: '', loop: 0, frames: [frame({ env: true, envOffset: 3, offsetAccumulates: true })] }];
    const frames = play([[0, 0, { note: 36, envelope: { shape: 8, period: 100 } }]], { samples: s, rows: 2, speed: 2 });
    expect(frames.map(envelope)).toEqual([103, 106, 109, 112]);
  });

  it('an envelope slide adds its step every `delay` frames', () => {
    const frames = play([[0, 0, { note: 36, envelope: { shape: 8, period: 200 }, effects: [{ type: 'envelopeSlide', delay: 2, step: 3 }] }]],
      { samples: buzz, rows: 3, speed: 2 });
    expect(frames.map(envelope)).toEqual([200, 200, 203, 203, 206, 206]);
  });

  it('a new envelope command clears an envelope slide', () => {
    const frames = play([
      [0, 0, { note: 36, envelope: { shape: 8, period: 200 }, effects: [{ type: 'envelopeSlide', delay: 1, step: -5 }] }],
      [0, 2, { envelope: { shape: 8, period: 300 } }],
    ], { samples: buzz, rows: 4, speed: 1 });
    expect(frames.map(envelope)).toEqual([200, 195, 300, 300]);
  });
});

describe('noise', () => {
  const noisy = (offset, extra) => ({ name: '', loop: 0, frames: [frame({ tone: false, noise: true, noiseOffset: offset, ...(extra || {}) })] });

  it('the base noise period plus the sample line\'s offset', () => {
    const frames = play([[0, 0, { note: 60, noise: 8 }]], { samples: [noisy(2)], rows: 1, speed: 2 });
    expect(frames.map((f) => f[6])).toEqual([10, 10]);
    expect(frames[0][7]).toBe(0x01);                         // noise A on, tone A off; B and C not sounding
  });

  it('is held within 5 bits', () => {
    expect(play([[0, 0, { note: 60, noise: 31 }]], { samples: [noisy(3)], rows: 1, speed: 1 })[0][6]).toBe(2);
    expect(play([[0, 0, { note: 60, noise: 1 }]], { samples: [noisy(-3)], rows: 1, speed: 1 })[0][6]).toBe(30);
  });

  it('when several channels have noise on, the last of A, B, C sets the offset', () => {
    const samples = [noisy(1), noisy(5), noisy(9)];
    const ac = play([[0, 0, { note: 60, sample: 0 }], [2, 0, { note: 60, sample: 2 }]], { samples, rows: 1, speed: 1 });
    expect(ac[0][6]).toBe(9);
    const ab = play([[0, 0, { note: 60, sample: 0 }], [1, 0, { note: 60, sample: 1 }]], { samples, rows: 1, speed: 1 });
    expect(ab[0][6]).toBe(5);
  });

  it('an accumulating noise offset builds up', () => {
    const frames = play([[0, 0, { note: 60 }]], { samples: [noisy(2, { offsetAccumulates: true })], rows: 2, speed: 2 });
    expect(frames.map((f) => f[6])).toEqual([2, 4, 6, 8]);
  });

  it('the noise offset stays as it was left when no channel has noise on', () => {
    // Frame 0: base 8 + offset 2. Then the note is switched off: nothing
    // sets the offset again, so the register still reads 10.
    const frames = play([[0, 0, { note: 60, noise: 8 }], [0, 1, { note: 'off' }]], { samples: [noisy(2)], rows: 2, speed: 2 });
    expect(frames.map((f) => f[6])).toEqual([10, 10, 10, 10]);
    expect(frames[2][7]).toBe(0x00);
  });

  it('a line uses its noise offset when noise is on and its envelope offset when it is off, never both', () => {
    const samples = [{ name: '', loop: 0, frames: [
      frame({ noise: true, env: true, noiseOffset: 4, envOffset: 9 }),
      frame({ noise: false, env: true, noiseOffset: 7, envOffset: 9 })] }];
    const frames = play([[0, 0, { note: 60, noise: 1, envelope: { shape: 8, period: 100 } }]], { samples, rows: 1, speed: 2 });
    // frame 0, noise on: noise 1 + 4, envelope untouched
    expect([frames[0][6], envelope(frames[0])]).toEqual([5, 100]);
    // frame 1, noise off: envelope 100 + 9, noise register left as it was
    expect([frames[1][6], envelope(frames[1])]).toEqual([5, 109]);
  });

  it('the base noise period goes back to 0 at the start of each pattern', () => {
    const s = make([[0, 0, { note: 60, noise: 8 }]], { samples: [noisy(2)], rows: 2, speed: 1 });
    s.patterns.push({ rows: 2, channels: App.core.songChips.cellsFrom([0, 1, 2].map(() => [null, null])) });
    s.positions = [0, 1];
    // The note carries on into the second pattern; only the base is reset.
    expect(renderRegisterFrames(heldSong(s)).map((f) => f[6])).toEqual([10, 10, 2, 2]);
  });
});

describe('tone slide', () => {
  it('adds its step to the period every `delay` frames, from the next frame on', () => {
    const up = play([[0, 0, { note: 69, effects: [{ type: 'slide', delay: 1, step: -4 }] }]], { rows: 2, speed: 2 });
    expect(tones(up)).toEqual([252, 248, 244, 240]);
    const slow = play([[0, 0, { note: 69, effects: [{ type: 'slide', delay: 2, step: 6 }] }]], { rows: 3, speed: 2 });
    expect(tones(slow)).toEqual([252, 252, 258, 258, 264, 264]);
  });

  it('can start on a line with no new note', () => {
    const frames = play([[0, 0, { note: 69 }], [0, 1, { effects: [{ type: 'slide', delay: 1, step: 10 }] }]], { rows: 2, speed: 2 });
    expect(tones(frames)).toEqual([252, 252, 252, 262]);
  });

  it('is cleared by a new note', () => {
    const frames = play([[0, 0, { note: 69, effects: [{ type: 'slide', delay: 1, step: 10 }] }], [0, 1, { note: 69 }]], { rows: 2, speed: 2 });
    expect(tones(frames)).toEqual([252, 262, 252, 252]);
  });

  it('with a delay of 0 it never moves', () => {
    expect(tones(play([[0, 0, { note: 69, effects: [{ type: 'slide', delay: 0, step: 10 }] }]], { rows: 2, speed: 2 }))).toEqual([252, 252, 252, 252]);
  });
});

describe('portamento', () => {
  it('glides from the previous note to the new one and stops there', () => {
    // From C4 (424) to G4 (283): the distance is -141, so the step of 20
    // becomes -20. The glide passes -141 on its eighth step and lands.
    const frames = play([[0, 0, { note: 60 }], [0, 1, { note: 67, effects: [{ type: 'portamento', delay: 1, step: 20 }] }]], { rows: 7, speed: 2 });
    expect(tones(frames)).toEqual([424, 424, 424, 404, 384, 364, 344, 324, 304, 284, 283, 283, 283, 283]);
  });

  it('glides downwards in pitch too (the period rises)', () => {
    // From G4 (283) to C4 (424): distance +141, step +50: 50, 100, 150 -> lands.
    const frames = play([[0, 0, { note: 67 }], [0, 1, { note: 60, effects: [{ type: 'portamento', delay: 1, step: 50 }] }]], { rows: 4, speed: 2 });
    expect(tones(frames)).toEqual([283, 283, 283, 333, 383, 424, 424, 424]);
  });

  it('with a delay of 2 it moves every second frame', () => {
    const frames = play([[0, 0, { note: 67 }], [0, 1, { note: 60, effects: [{ type: 'portamento', delay: 2, step: 100 }] }]], { rows: 4, speed: 2 });
    expect(tones(frames)).toEqual([283, 283, 283, 283, 383, 383, 424, 424]);
  });

  it('starts from the slide the previous note had reached', () => {
    // C4 slid up by 3 x -10 = -30 (period 394). The glide to G4 has
    // -141 - (-30) = -111 to go, so the step is negative, and it starts
    // from -30: 394, 344, 294, then -180 passes -141 and it lands on 283.
    const frames = play([
      [0, 0, { note: 60, effects: [{ type: 'slide', delay: 1, step: -10 }] }],
      [0, 1, { note: 67, effects: [{ type: 'portamento', delay: 1, step: 50 }] }],
    ], { rows: 3, speed: 3 });
    expect(tones(frames)).toEqual([424, 414, 404, 394, 344, 294, 283, 283, 283]);
  });
});

describe('on/off', () => {
  it('sounds for `on` frames, is silent for `off` frames, and repeats', () => {
    const frames = play([[0, 0, { note: 69, effects: [{ type: 'onOff', on: 2, off: 1 }] }]], { rows: 4, speed: 2 });
    expect(vols(frames)).toEqual([15, 15, 0, 15, 15, 0, 15, 15]);
    expect(frames[1][7]).toBe(0x08);
    expect(frames[2][7]).toBe(0x00);                          // in its "off" time the channel is not sounding
  });

  it('is cancelled by a new note, and by a tone slide', () => {
    const byNote = play([[0, 0, { note: 69, effects: [{ type: 'onOff', on: 1, off: 1 }] }], [0, 2, { note: 69 }]], { rows: 4, speed: 2 });
    expect(vols(byNote)).toEqual([15, 0, 15, 0, 15, 15, 15, 15]);
    // The slide arrives on frame 2, while the channel is still in its "on" time.
    const bySlide = play([[0, 0, { note: 69, effects: [{ type: 'onOff', on: 3, off: 2 }] }], [0, 1, { effects: [{ type: 'slide', delay: 1, step: 1 }] }]], { rows: 3, speed: 2 });
    expect(vols(bySlide)).toEqual([15, 15, 15, 15, 15, 15]);
  });

  it('cancelled during its "off" time, the channel stays silent until the next note', () => {
    // on 2, off 2: the channel goes silent at the end of frame 1. The slide
    // on frame 2 stops the on/off counter, and nothing turns the sound back on.
    const frames = play([
      [0, 0, { note: 69, effects: [{ type: 'onOff', on: 2, off: 2 }] }],
      [0, 1, { effects: [{ type: 'slide', delay: 1, step: 1 }] }],
      [0, 3, { note: 69 }],
    ], { rows: 4, speed: 2 });
    expect(vols(frames)).toEqual([15, 15, 0, 0, 0, 0, 15, 15]);
  });
});

describe('tuning and chips', () => {
  it('a song with its own note table takes its periods from that table', () => {
    const table = { kind: 'table', name: 'test', firstNote: 24, periods: Array.from({ length: 96 }, (_, i) => 1000 - i) };
    const frames = play([[0, 0, { note: 24 }], [1, 0, { note: 30 }], [2, 0, { note: 119 }]], { change: (s) => { s.tuning = table; } });
    expect([tone(frames[0], 0), tone(frames[0], 1), tone(frames[0], 2)]).toEqual([1000, 994, 905]);
  });

  it('with its own table, a note below the table is held at its first entry', () => {
    const table = { kind: 'table', name: 'test', firstNote: 24, periods: Array.from({ length: 96 }, (_, i) => 1000 - i) };
    expect(tone(play([[0, 0, { note: 21 }]], { change: (s) => { s.tuning = table; } })[0])).toBe(1000);
  });

  it('each chip of a three-chip song has its own channels, noise and envelope', () => {
    const s = createSong({ rows: 2, speed: 1, target: { machine: 'NEXT' } });
    s.samples = [{ name: '', loop: 0, frames: [frame({ env: true, noise: true, noiseOffset: 1 })] }];
    s.patterns[0].channels['1A'][0] = { note: 69, noise: 3 };                                   // chip 0, channel A
    s.patterns[0].channels['2B'][0] = { note: 60, envelope: { shape: 10, period: 77 } };        // chip 1, channel B
    const all = sequenceSong(heldSong(s));
    expect(all.chips.length).toBe(3);
    const [c0, c1, c2] = [0, 1, 2].map((chipIndex) => renderRegisterFrames(heldSong(s), { chipIndex })[0]);
    expect([tone(c0, 0), c0[6], c0[13], envelope(c0)]).toEqual([252, 4, NO_WRITE, 0]);
    expect([tone(c1, 1), c1[6], c1[13], envelope(c1), vol(c1, 1)]).toEqual([424, 1, 10, 77, 31]);
    expect(Array.from(c2)).toEqual([0, 0, 0, 0, 0, 0, 0, 0x00, 0, 0, 0, 0, 0, NO_WRITE]);
    expect(Array.from(renderRegisterFrames(heldSong(s))[0])).toEqual(Array.from(c0));
  });

  it('a speed change on any chip applies to the whole song', () => {
    const s = createSong({ rows: 2, speed: 2, target: { machine: 'NEXT' } });
    s.patterns[0].channels['3B'][0] = { effects: [{ type: 'speed', frames: 5 }] };
    for (const chipIndex of [0, 1, 2]) expect(renderRegisterFrames(heldSong(s), { chipIndex }).length).toBe(10);
  });

  it('refuses a chip the song does not have, and a song that is not valid', () => {
    const s = createSong();
    expect(() => renderRegisterFrames(heldSong(s), { chipIndex: 1 })).toThrow(RangeError);
    expect(() => renderRegisterFrames(heldSong(s), { chipIndex: -1 })).toThrow(RangeError);
    s.speed = 0;
    expect(() => renderRegisterFrames(heldSong(s))).toThrow(RangeError);
    expect(() => sequenceSong(null)).toThrow(RangeError);
  });
});

describe('a song with no instruments', () => {
  // A valid song may have an empty instrument list (a PT3 with no notes
  // imports as one, and a user may delete them all). A note then has
  // nothing to play with.
  const bare = () => {
    const s = withoutInstruments(createSong({ rows: 4, speed: 2 }));
    s.patterns[0].channels['1A'][0] = { note: 60, volume: 15 };
    s.patterns[0].channels['1B'][1] = { note: 64, effects: [{ type: 'samplePosition', line: 3 }] };
    expect(App.core.validateSong(heldSong(s)).errors).toEqual([]);
    return s;
  };

  it('plays without failing, and a note with no instrument is silent', () => {
    const frames = sequenceSong(bare()).frames;
    expect(frames.length).toBe(8);                         // [C: 4 rows x 2 frames]
    for (const f of frames) expect([f[8], f[9], f[10]]).toEqual([0, 0, 0]);
  });

  it('the same note sounds once the song has an instrument', () => {
    const s = bare();
    App.core.instrumentAdd(s, { name: '', loop: 0, frames: [frame({})] });
    expect(sequenceSong(heldSong(s)).frames[0][8]).toBe(15);
  });
});

describe('a song too long to hold', () => {
  it('the most frames a song may come to is the 64 MB of register data the file readers also allow', () => {
    expect(App.core.MOST_FRAMES).toBe(Math.floor(64 * 1024 * 1024 / 14));     // [C: 4,793,490 frames, about 26.6 hours at 50 a second]
  });

  it('a song over the limit is refused with a clear error, and no frames are made for it', () => {
    // 80 positions of 256 rows at speed 255: 5,222,400 frames [C: 80 x 256 x 255].
    const s = createSong({ rows: 256, speed: 255 });
    s.positions = new Array(80).fill(0);
    expect(App.core.validateSong(heldSong(s)).errors).toEqual([]);
    const started = Date.now();
    expect(() => sequenceSong(heldSong(s))).toThrow(/too long/);
    expect(Date.now() - started).toBeLessThan(2000);           // refused from the song's lengths, not by trying
  });

  it('a speed effect counts towards the length', () => {
    const s = createSong({ rows: 256, speed: 1 });
    s.positions = new Array(80).fill(0);
    s.patterns[0].channels['1A'][0] = { effects: [{ type: 'speed', frames: 255 }] };
    expect(() => sequenceSong(heldSong(s))).toThrow(/too long/);
  });

  it('a long but ordinary song still plays', () => {
    const s = createSong({ rows: 64, speed: 6 });
    s.positions = new Array(255).fill(0);
    expect(sequenceSong(heldSong(s)).frames.length).toBe(97920);         // [C: 255 x 64 x 6]
  });
});

describe('the fixture songs', () => {
  const read = (name) => require('../../helpers/song-held.js').held(global.App.core, JSON.parse(readFileSync(`tests/golden/fixtures/${name}.song.json`, 'utf8')));
  const names = readdirSync('tests/golden/fixtures').filter((f) => f.endsWith('.song.json')).map((f) => f.replace('.song.json', ''));

  it.each(names)('%s plays, and every register value is one the chip has', (name) => {
    const frames = renderRegisterFrames(read(name));
    expect(frames.length).toBeGreaterThan(0);
    let sounding = 0;
    for (const f of frames) {
      expect(f[1] <= 15 && f[3] <= 15 && f[5] <= 15).toBe(true);
      expect(f[6]).toBeLessThanOrEqual(31);
      expect(f[7]).toBeLessThanOrEqual(0x3f);
      expect(f[8] <= 31 && f[9] <= 31 && f[10] <= 31).toBe(true);
      expect(f[13] === NO_WRITE || (f[13] >= 1 && f[13] <= 14)).toBe(true);
      if (f[8] || f[9] || f[10]) sounding += 1;
    }
    expect(sounding).toBeGreaterThan(frames.length / 4);
  });

  it('each lasts as long as its rows and speeds say', () => {
    const length = (name) => firstPass(sequenceSong(read(name))).length;
    expect(length('tones')).toBe(16 * 6);
    expect(length('noise-drums')).toBe(16 * 3);
    expect(length('envelope-bass')).toBe(16 * 6);
    expect(length('ornaments')).toBe(16 * 6);
    // effects: rows 0 to 7 at speed 6, rows 8 to 11 at 3, rows 12 to 15 at 6
    expect(length('effects')).toBe(8 * 6 + 4 * 3 + 4 * 6);
  });

  it('tones: the first frame is what the first row asks for', () => {
    const f = renderRegisterFrames(read('tones'))[0];
    // The fixtures are in PT3 note table 1: C-4 (note 60) is 479, C-2 is 1916.
    expect([tone(f, 0), vol(f, 0)]).toEqual([479, 15]);
    expect([tone(f, 1), vol(f, 1)]).toEqual([1916, 12]);
    expect(vol(f, 2)).toBe(0);                               // C does not start until row 1
    expect(f[7]).toBe(0x18);                                 // tones A and B on, their noise off; C not sounding (the reference player writes 0x18 here too)
  });

  it('envelope-bass: the shape is written exactly where the song gives an envelope command', () => {
    const frames = firstPass(sequenceSong(read('envelope-bass')));
    const writes = frames.map((f, i) => [i, f[13]]).filter(([, v]) => v !== NO_WRITE);
    // Channel A rows 0, 2, 4, 8 and 12, six frames a row. Row 6 (a new note
    // with no command) and channel B's "envelope off" write nothing.
    expect(writes).toEqual([[0, 8], [12, 8], [24, 10], [48, 12], [72, 14]]);
  });

  it('noise-drums: the noise period follows the pattern and the samples', () => {
    const frames = renderRegisterFrames(read('noise-drums'));
    expect(frames[0][6]).toBe(8);                            // kick: base 8, offset 0, noise on in its first frame
    // Row 4 (frame 12): the snare sets base 14; its lines add 0, 2, 4.
    expect([frames[12][6], frames[13][6], frames[14][6]]).toEqual([14, 16, 18]);
  });
});

describe('with the sound engine', () => {
  it('a sequenced song renders to sound of the right length that is not silence', () => {
    const { renderOffline } = load('src/engine/render.js').engine;
    const frames = firstPass(sequenceSong(require('../../helpers/song-held.js').held(global.App.core, JSON.parse(readFileSync('tests/golden/fixtures/tones.song.json', 'utf8')))));
    const { left } = renderOffline(frames, { clock: 1773400, sampleRate: 44100, rate: 50, stereo: 'MONO' });
    expect(left.length).toBe(Math.round(96 * 44100 / 50));
    let peak = 0;
    for (const v of left) peak = Math.max(peak, Math.abs(v));
    expect(peak).toBeGreaterThan(0.1);
    expect(peak).toBeLessThanOrEqual(1);
  });

  it('clear mixer bits on a channel at volume 0 make no sound: the samples are the same as with the bits set', () => {
    const { renderOffline } = load('src/engine/render.js').engine;
    const options = { clock: 1773400, sampleRate: 44100, rate: 50, stereo: 'ABC' };
    let changed = 0;
    for (const name of ['tones', 'noise-drums', 'envelope-bass']) {
      const frames = firstPass(sequenceSong(require('../../helpers/song-held.js').held(global.App.core, JSON.parse(readFileSync(`tests/golden/fixtures/${name}.song.json`, 'utf8')))));
      const bitsSet = frames.map((f) => {
        const g = Uint8Array.from(f);
        for (let ch = 0; ch < 3; ch++) if (g[8 + ch] === 0) g[7] |= (1 << ch) | (8 << ch);
        if (g[7] !== f[7]) changed += 1;
        return g;
      });
      const a = renderOffline(frames, options);
      const b = renderOffline(bitsSet, options);
      expect(Array.from(a.left)).toEqual(Array.from(b.left));
      expect(Array.from(a.right)).toEqual(Array.from(b.right));
    }
    expect(changed).toBeGreaterThan(50);                     // the comparison is not empty
    // And a song with nothing in it is exact silence.
    const silence = renderOffline(play([], { rows: 2, speed: 2 }), options);
    expect(silence.left.every((v) => v === 0) && silence.right.every((v) => v === 0)).toBe(true);
  });
});

// REQ: PLT-018, ENG-011. How long a song plays, as "Restore your work" shows
// it (docs/design/saving.md 15, reading 9): the frames of the song played
// once, at the machine's real frame rate, never a round 50.
describe('how long a song plays', () => {
  const { playingSeconds, frameRate } = App.core;
  it('is the frames of the song played once over the real frame rate', () => {
    // 8 rows at speed 2: 16 frames.
    const s = make([], { rows: 8, speed: 2 });
    expect(playingSeconds(s)).toBe(16 / frameRate('ZX128'));
    expect(playingSeconds(s)).not.toBe(16 / 50);
  });
  it('counts speed changes, and each position of the order', () => {
    // Rows 0 at speed 2, rows 1 to 3 at speed 3: 2 + 9 = 11 frames, twice.
    const s = make([[1, 1, { effects: [{ type: 'speed', frames: 3 }] }]], { rows: 4, speed: 2 });
    s.positions = [0, 0];
    // The second time the pattern starts at speed 3 (the speed carries on).
    expect(playingSeconds(s) * frameRate('ZX128')).toBeCloseTo(11 + 12, 9);
  });
  it('does not count the loop played a second time', () => {
    // A note still sounding at the end carries into the loop, so the
    // sequencer plays the loop a second time (16 frames in all): 8 count.
    const s = make([[0, 2, { note: 69 }]], { rows: 4, speed: 2 });
    expect(sequenceSong(heldSong(s)).frames.length).toBe(16);
    expect(playingSeconds(s) * frameRate('ZX128')).toBeCloseTo(8, 9);
  });
  it('uses the Pentagon frame rate on a Pentagon', () => {
    const s = make([], { rows: 8, speed: 2, target: { machine: 'PENTAGON' } });
    expect(playingSeconds(s)).toBe(16 / frameRate('PENTAGON'));
  });
});

describe('event markers (EXP-009, docs/design/game-extras.md section 3)', () => {
  it('fire on the frame their row starts, with their value, in play order', () => {
    // 8 rows at speed 2; a speed change on row 4 makes later rows 3 frames long.
    const s = make([[0, 4, { effects: [{ type: 'speed', frames: 3 }] }]], {
      change: (x) => { x.patterns[0].events = [{ row: 0, value: 1 }, { row: 5, value: 0xff }, { row: 7, value: 9 }]; },
    });
    const r = sequenceSong(heldSong(s));
    expect(r.events.slice(0, 3)).toEqual([{ frame: 0, value: 1 }, { frame: 11, value: 255 }, { frame: 17, value: 9 }]);
    // The speed change carries over the loop, so the loop is played a second time, events and all.
    expect(r.loop.carried).toBe(true);
    expect(r.events.slice(3).map((e) => e.frame - r.loopFrame)).toEqual([0, 15, 21]);
  });

  it('fire each time their pattern plays, and in the loop played a second time', () => {
    const s = make([[0, 0, { note: 60, sample: 0 }]], {
      rows: 4,
      change: (x) => {
        x.patterns.push({ rows: 4, channels: App.core.songChips.cellsFrom([[null, null, null, null], [null, null, null, null], [null, null, null, null]]), events: [{ row: 2, value: 7 }] });
        x.positions = [1, 0, 1];
        x.loopPosition = 1;
      },
    });
    const r = sequenceSong(heldSong(s));
    const at = r.events.map((e) => e.frame);
    expect(at.slice(0, 2)).toEqual([4, 20]);
    for (const e of r.events) expect(r.rows.some((x) => x.frame === e.frame && x.row === 2 && x.pattern === 1)).toBe(true);
  });

  it('a song with none has an empty list', () => {
    expect(sequenceSong(make([])).events).toEqual([]);
  });
});
