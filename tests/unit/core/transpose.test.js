// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-009. Transpose: chosen rows, a channel, a pattern or the whole
// song, by notes or octaves; in the key with scale lock on; notes that
// would leave the range are left and reported.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { createSong, validateSong, transpose, noteRange, scaleNotes, NOTE_MIN, NOTE_MAX } = load('src/core/transpose.js').core;

// Two patterns of 8 rows. Pattern 0: C-4 E-4 G-4 on channel A, C-3 on B, a
// note stop and a cell with no note on C. Pattern 1: A-4 on A.
function song(extra) {
  const s = createSong({ rows: 8, ...extra });
  const empty = () => ({ rows: 8, channels: global.App.core.songChips.cellsFrom([new Array(8).fill(null), new Array(8).fill(null), new Array(8).fill(null)]) });
  s.patterns = [empty(), empty()];
  s.patterns[0].channels['1A'][0] = { note: 60, sample: 0, volume: 15 };
  s.patterns[0].channels['1A'][2] = { note: 64, sample: 0 };
  s.patterns[0].channels['1A'][4] = { note: 67, sample: 0, ornament: 0 };
  s.patterns[0].channels['1B'][0] = { note: 48, sample: 0 };
  s.patterns[0].channels['1C'][1] = { note: 'off' };
  s.patterns[0].channels['1C'][3] = { volume: 9 };
  s.patterns[1].channels['1A'][0] = { note: 69, sample: 0 };
  s.positions = [0, 1];
  expect(validateSong(s).errors).toEqual([]);
  return s;
}
const notes = (s, p, c) => global.App.core.positionCells(s.patterns[p])[c].map((cell) => (cell && cell.note !== undefined ? cell.note : null));

describe('moving notes by semitones', () => {
  it('the whole song up one: every note moves, nothing else changes', () => {
    const s = song();
    const r = transpose(s, {}, { by: 1 });
    expect(r).toEqual({ moved: 5, patterns: [0, 1], outOfRange: [] });
    expect(notes(s, 0, 0)).toEqual([61, null, 65, null, 68, null, null, null]);
    expect(notes(s, 0, 1)[0]).toBe(49);
    expect(notes(s, 1, 0)[0]).toBe(70);
    expect(s.patterns[0].channels['1A'][0]).toEqual({ note: 61, sample: 0, volume: 15 });
    expect(s.patterns[0].channels['1A'][4]).toEqual({ note: 68, sample: 0, ornament: 0 });
    // A note stop and a cell with no note are left alone.
    expect(s.patterns[0].channels['1C'][1]).toEqual({ note: 'off' });
    expect(s.patterns[0].channels['1C'][3]).toEqual({ volume: 9 });
    expect(validateSong(s).errors).toEqual([]);
  });

  it('down, and by several at once', () => {
    const s = song();
    transpose(s, {}, { by: -3 });
    expect(notes(s, 0, 0)).toEqual([57, null, 61, null, 64, null, null, null]);
  });

  it('up and then down by the same amount gives the song back', () => {
    const s = song();
    const before = JSON.stringify(s);
    transpose(s, {}, { by: 7 });
    transpose(s, {}, { by: -7 });
    expect(JSON.stringify(s)).toBe(before);
  });

  it('an octave is 12 semitones', () => {
    const s = song();
    expect(transpose(s, {}, { by: 1, unit: 'octave' }).moved).toBe(5);
    expect(notes(s, 0, 0)).toEqual([72, null, 76, null, 79, null, null, null]);
    transpose(s, {}, { by: -2, unit: 'octave' });
    expect(notes(s, 0, 0)).toEqual([48, null, 52, null, 55, null, null, null]);
  });

  it('by nothing changes nothing', () => {
    const s = song();
    const before = JSON.stringify(s);
    expect(transpose(s, {}, { by: 0 })).toEqual({ moved: 0, patterns: [], outOfRange: [] });
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('what is moved', () => {
  it('one pattern', () => {
    const s = song();
    expect(transpose(s, { pattern: 1 }, { by: 2 })).toEqual({ moved: 1, patterns: [1], outOfRange: [] });
    expect(notes(s, 1, 0)[0]).toBe(71);
    expect(notes(s, 0, 0)[0]).toBe(60);
  });

  it('one channel through the whole song', () => {
    const s = song();
    expect(transpose(s, { channels: [0, 0] }, { by: 1 }).moved).toBe(4);
    expect(notes(s, 0, 0)[0]).toBe(61);
    expect(notes(s, 1, 0)[0]).toBe(70);
    expect(notes(s, 0, 1)[0]).toBe(48);
  });

  it('chosen rows and channels of one pattern, given either way round', () => {
    const s = song();
    expect(transpose(s, { pattern: 0, channels: [1, 0], rows: [2, 0] }, { by: 1 }).moved).toBe(3);
    expect(notes(s, 0, 0)).toEqual([61, null, 65, null, 67, null, null, null]);
    expect(notes(s, 0, 1)[0]).toBe(49);
  });

  it('rows past the end of the pattern are simply not there', () => {
    const s = song();
    expect(transpose(s, { pattern: 0, rows: [4, 99] }, { by: 1 }).moved).toBe(1);
    expect(notes(s, 0, 0)[4]).toBe(68);
  });

  it('only the patterns that changed are named', () => {
    const s = song();
    expect(transpose(s, { channels: [1, 1] }, { by: 1 }).patterns).toEqual([0]);
  });
});

describe('the range the song can play', () => {
  it('is the song model\'s for the app\'s own tuning, and the table\'s for a song that carries one', () => {
    expect(noteRange(createSong())).toEqual({ min: NOTE_MIN, max: NOTE_MAX });
    const s = createSong();
    s.tuning = { kind: 'table', name: 'PT3 table 1', firstNote: 24, periods: new Array(96).fill(100) };
    expect(noteRange(s)).toEqual({ min: 24, max: 119 });
  });

  it('a note that would go too high is left where it was and reported; the rest move', () => {
    const s = song();
    s.patterns[0].channels['1A'][6] = { note: 119, sample: 0 };            // B-8, the top
    const r = transpose(s, { pattern: 0 }, { by: 1 });
    expect(r.moved).toBe(4);
    expect(r.outOfRange).toEqual([{ pattern: 0, channel: 0, row: 6, note: 119, wanted: 120 }]);
    expect(notes(s, 0, 0)).toEqual([61, null, 65, null, 68, null, 119, null]);
  });

  it('and too low, by an octave', () => {
    const s = song();
    s.patterns[1].channels['1C'][7] = { note: 30, sample: 0 };
    const r = transpose(s, {}, { by: -1, unit: 'octave' });
    expect(r.outOfRange).toEqual([{ pattern: 1, channel: 2, row: 7, note: 30, wanted: 18 }]);
    expect(s.patterns[1].channels['1C'][7].note).toBe(30);
    expect(notes(s, 0, 0)[0]).toBe(48);
  });

  it('a song with a PT3 table stops at C-1', () => {
    const s = song();
    s.tuning = { kind: 'table', name: 'PT3 table 1', firstNote: 24, periods: new Array(96).fill(100) };
    s.patterns[0].channels['1B'][5] = { note: 24, sample: 0 };
    const r = transpose(s, { pattern: 0, channels: [1, 1] }, { by: -1 });
    expect(r.outOfRange.map((n) => n.row)).toEqual([5]);
    expect(notes(s, 0, 1)[0]).toBe(47);
  });
});

describe('scale lock: notes stay in the key', () => {
  it('the notes of a key: C major, G major, F major, and A minor the same as C major', () => {
    const names = (key) => scaleNotes(key).map((on, i) => (on ? i : null)).filter((i) => i !== null);
    expect(names({ fifths: 0, mode: 'major' })).toEqual([0, 2, 4, 5, 7, 9, 11]);
    expect(names({ fifths: 1, mode: 'major' })).toEqual([0, 2, 4, 6, 7, 9, 11]);       // F sharp
    expect(names({ fifths: -1, mode: 'major' })).toEqual([0, 2, 4, 5, 7, 9, 10]);      // B flat
    expect(names({ fifths: 0, mode: 'minor' })).toEqual([0, 2, 4, 5, 7, 9, 11]);
    expect(names({ fifths: 7, mode: 'major' }).length).toBe(7);
    expect(names({ fifths: -7, mode: 'major' }).length).toBe(7);
  });

  it('in C major, one step up takes C E G to D F A', () => {
    const s = song({});
    s.scaleLock = true;
    transpose(s, { pattern: 0, channels: [0, 0] }, { by: 1 });
    expect(notes(s, 0, 0)).toEqual([62, null, 65, null, 69, null, null, null]);
  });

  it('and one step down takes C E G to B D F', () => {
    const s = song();
    s.scaleLock = true;
    transpose(s, { pattern: 0, channels: [0, 0] }, { by: -1 });
    expect(notes(s, 0, 0)).toEqual([59, null, 62, null, 65, null, null, null]);
  });

  it('seven steps in a key is an octave', () => {
    const s = song();
    s.scaleLock = true;
    transpose(s, { pattern: 0, channels: [0, 0] }, { by: 7 });
    expect(notes(s, 0, 0)).toEqual([72, null, 76, null, 79, null, null, null]);
  });

  it('a note outside the key lands in it on the first step', () => {
    const s = song();
    s.scaleLock = true;
    s.patterns[0].channels['1A'][0] = { note: 61, sample: 0 };             // C sharp
    transpose(s, { pattern: 0, channels: [0, 0], rows: [0, 0] }, { by: 1 });
    expect(notes(s, 0, 0)[0]).toBe(62);                                 // D
    s.patterns[0].channels['1A'][0] = { note: 61, sample: 0 };
    transpose(s, { pattern: 0, channels: [0, 0], rows: [0, 0] }, { by: -1 });
    expect(notes(s, 0, 0)[0]).toBe(60);                                 // C
  });

  it('in G major the step above E is F sharp', () => {
    const s = song();
    s.scaleLock = true;
    s.key = { fifths: 1, mode: 'major' };
    transpose(s, { pattern: 0, channels: [0, 0], rows: [2, 2] }, { by: 1 });
    expect(notes(s, 0, 0)[2]).toBe(66);
  });

  it('an octave is still 12 semitones, and with the lock off a step is a semitone', () => {
    const s = song();
    s.scaleLock = true;
    transpose(s, { pattern: 1 }, { by: 1, unit: 'octave' });
    expect(notes(s, 1, 0)[0]).toBe(81);
    s.scaleLock = false;
    transpose(s, { pattern: 1 }, { by: 1 });
    expect(notes(s, 1, 0)[0]).toBe(82);
  });
});

describe('bad requests', () => {
  it('are refused before anything is changed', () => {
    const s = song();
    const before = JSON.stringify(s);
    expect(() => transpose(s, {}, { by: 1.5 })).toThrow(RangeError);
    expect(() => transpose(s, {}, {})).toThrow(RangeError);
    expect(() => transpose(s, {}, { by: 1, unit: 'fifth' })).toThrow(RangeError);
    expect(() => transpose(s, { pattern: 9 }, { by: 1 })).toThrow(RangeError);
    expect(JSON.stringify(s)).toBe(before);
  });
});
