// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NOT-003, NOT-004, NOT-006. Spec: docs/15-notation-and-tab.md sections 3 and 4.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { splitDuration, splitAtBars } = load('src/notation/rhythm.js').notation;
const { spellPitch } = load('src/notation/pitch.js').notation;
const { assignFrets, TUNINGS } = load('src/notation/frets.js').notation;

describe('splitDuration (rows -> note values)', () => {
  it.each([
    [4, 4, [['quarter', 0]]],
    [6, 4, [['quarter', 1]]],          // dotted quarter
    [2, 4, [['eighth', 0]]],
    [1, 4, [['16th', 0]]],
    [16, 4, [['whole', 0]]],
    [12, 4, [['half', 1]]],            // dotted half
    [5, 4, [['quarter', 0], ['16th', 0]]],  // tied
    [28, 4, [['whole', 0], ['half', 1]]],
    [3, 4, [['eighth', 1]]],           // dotted eighth
    [2, 2, [['quarter', 0]]],          // 2 rows per beat
    [1, 8, [['32nd', 0]]],
  ])('%i rows at %i rows/beat', (rows, rpb, expected) => {
    const out = splitDuration(rows, rpb);
    expect(out.map((n) => [n.value, n.dots])).toEqual(expected);
    out.forEach((n, i) => expect(n.tieToNext).toBe(i < out.length - 1));
  });

  it('rejects lengths that are not whole rows', () => {
    expect(() => splitDuration(0, 4)).toThrow(RangeError);
    expect(() => splitDuration(1.5, 4)).toThrow(RangeError);
  });
});

describe('splitAtBars', () => {
  it('keeps a note inside one bar unchanged', () => {
    expect(splitAtBars(4, 4, 16)).toEqual([{ startRow: 4, lengthRows: 4 }]);
  });
  it('splits a note that crosses a bar line', () => {
    expect(splitAtBars(12, 8, 16)).toEqual([{ startRow: 12, lengthRows: 4 }, { startRow: 16, lengthRows: 4 }]);
  });
  it('splits across several bars', () => {
    expect(splitAtBars(8, 40, 16)).toEqual([
      { startRow: 8, lengthRows: 8 }, { startRow: 16, lengthRows: 16 }, { startRow: 32, lengthRows: 16 },
    ]);
  });
});

describe('spellPitch (MIDI -> written note)', () => {
  it.each([
    [60, 0, 'C', 0, 4],
    [61, 0, 'C', 1, 4],    // C#4 in sharp keys / C major
    [61, -1, 'D', -1, 4],  // Db4 in flat keys
    [70, 0, 'A', 1, 4],
    [70, -1, 'B', -1, 4],
    [66, 1, 'F', 1, 4],
    [74, 0, 'D', 0, 5],
    [45, 0, 'A', 0, 2],
    [72, -3, 'C', 0, 5],
  ])('midi %i with %i fifths', (midi, fifths, step, alter, octave) => {
    expect(spellPitch(midi, fifths)).toMatchObject({ step, alter, octave });
  });

  it('gives a tracker-style name too', () => {
    expect(spellPitch(61, 0).name).toBe('C#4');
    expect(spellPitch(61, -1).name).toBe('Db4');
    expect(spellPitch(60, 0).name).toBe('C4');
  });
});

describe('assignFrets (tab)', () => {
  const melody = [69, 72, 76, 74, 72, 71, 69, 67]; // A4 C5 E5 D5 C5 B4 A4 G4

  it('exports standard tunings, highest string first', () => {
    expect(TUNINGS.guitar).toEqual([64, 59, 55, 50, 45, 40]);
    expect(TUNINGS.bass4).toEqual([43, 38, 33, 28]);
  });

  it('starts at the lowest fret and then keeps the hand still', () => {
    expect(assignFrets(melody, TUNINGS.guitar)).toEqual([
      { string: 1, fret: 5 }, { string: 1, fret: 8 }, { string: 1, fret: 12 }, { string: 1, fret: 10 },
      { string: 1, fret: 8 }, { string: 1, fret: 7 }, { string: 1, fret: 5 }, { string: 1, fret: 3 },
    ]);
  });

  it('handles a bass line', () => {
    const bass = [45, 41, 48, 43]; // A2 F2 C3 G2
    expect(assignFrets(bass, TUNINGS.bass4)).toEqual([
      { string: 1, fret: 2 }, { string: 2, fret: 3 }, { string: 1, fret: 5 }, { string: 2, fret: 5 },
    ]);
  });

  it('respects a pinned choice and follows on from it', () => {
    const out = assignFrets(melody, TUNINGS.guitar, { pinned: { 3: { string: 2, fret: 15 } } });
    expect(out.slice(3)).toEqual([
      { string: 2, fret: 15 }, { string: 2, fret: 13 }, { string: 2, fret: 12 }, { string: 2, fret: 10 }, { string: 2, fret: 8 },
    ]);
  });

  it('returns null for notes the instrument cannot reach', () => {
    expect(assignFrets([30, 88, 89], TUNINGS.guitar)).toEqual([null, { string: 1, fret: 24 }, null]);
    expect(assignFrets([89], TUNINGS.guitar, { maxFret: 25 })).toEqual([{ string: 1, fret: 25 }]);
  });
});
