// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NFR-001. The small helpers that several files used to carry a copy of
// each are one set in one file, and no other file defines them again.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { describe, it, expect, load } = require('../../helpers/harness.js');

const small = load('src/core/small.js').core.small;

describe('shared small helpers', () => {
  it('isInt accepts whole numbers inside the range only', () => {
    expect(small.isInt(3, 0, 5)).toBe(true);
    expect(small.isInt(5, 0, 5)).toBe(true);
    expect(small.isInt(6, 0, 5)).toBe(false);
    expect(small.isInt(2.5, 0, 5)).toBe(false);
    expect(small.isInt('3', 0, 5)).toBe(false);
  });
  it('isObject is true for plain objects, not null or arrays', () => {
    expect(small.isObject({})).toBe(true);
    expect(small.isObject(null)).toBe(false);
    expect(small.isObject([])).toBe(false);
    expect(small.isObject('x')).toBe(false);
  });
  it('rowsPerBeat and stepsPerBar read the song, with four as the default', () => {
    expect(small.rowsPerBeat({})).toBe(4);
    expect(small.rowsPerBeat({ rowsPerBeat: 3 })).toBe(3);
    expect(small.stepsPerBar({})).toBe(16);
    expect(small.stepsPerBar({ rowsPerBeat: 2, timeSignature: { beats: 3 } })).toBe(6);
  });
  it('hex2 is two capital hex digits', () => {
    expect(small.hex2(5)).toBe('05');
    expect(small.hex2(255)).toBe('FF');
    expect(small.hex2('10')).toBe('0A');
  });
  it('toBytes passes bytes through, copies array-likes, refuses the rest', () => {
    const b = new Uint8Array([1, 2]);
    expect(small.toBytes(b)).toBe(b);
    expect(Array.from(small.toBytes([3, 4]))).toEqual([3, 4]);
    expect(small.toBytes('text')).toBe(null);
    expect(small.toBytes(null)).toBe(null);
  });
  it('barText: the place as bar.beat from the start of the song (UIX-026, both ways shown)', () => {
    const song = { rowsPerBeat: 4, timeSignature: { beats: 4 }, positions: [0, 1, 0], patterns: [{ rows: 32 }, { rows: 16 }] };
    expect(small.barText(song, 0, 0)).toBe('1.1');
    expect(small.barText(song, 0, 4)).toBe('1.2');
    expect(small.barText(song, 0, 31)).toBe('2.4');
    expect(small.barText(song, 1, 0)).toBe('3.1');
    expect(small.barText(song, 2, 12)).toBe('4.4');
    const waltz = { rowsPerBeat: 2, timeSignature: { beats: 3 }, positions: [0], patterns: [{ rows: 12 }] };
    expect(small.barText(waltz, 0, 7)).toBe('2.1');
    expect(small.barText(waltz, 0, 8)).toBe('2.2');
  });
  it('no other source file defines these again', () => {
    const names = ['isInt', 'isObject', 'stepsPerBar', 'rowsPerBeat', 'toBytes', 'barText'];
    const found = [];
    const walk = (dir) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) { if (e.name !== 'vendor') walk(p); continue; }
        if (!p.endsWith('.js') || p.split(path.sep).join('/').endsWith('src/core/small.js')) continue;
        const text = fs.readFileSync(p, 'utf8');
        for (const n of names) {
          const defined = new RegExp('(function\\s+' + n + '\\s*\\(|var\\s+' + n + '\\s*=\\s*function)');
          if (defined.test(text)) found.push(p + ' ' + n);
        }
      }
    };
    walk('src');
    expect(found).toEqual([]);
  });
});

// Every display edits every song, job 5 part A: every roll opens on the block's sounding notes, centred, or
// on the octave in use when the block is empty (one rule for the Pro roll and the Timeline roll).
describe('the rows a roll opens on (rollView)', () => {
  const n = (row, note) => ({ row, note });
  it('centres the block\'s notes when they fit: the demo\'s D4 to B4 are in view, not C6', () => {
    const v = small.rollView([n(0, 62), n(2, 71), n(4, 66)], { low: 36, high: 84 }, 10).top;
    expect(v >= 71 && v - 9 <= 62).toBe(true);
    expect(v < 84).toBe(true);
  });
  it('an empty block centres the octave in use, C4 when none is given', () => {
    expect(small.rollView([], { low: 36, high: 84 }, 20).top).toBe(70);
    expect(small.rollView([], { low: 36, high: 84 }, 20, 54).top).toBe(64);
  });
  it('stays inside the range drawn', () => {
    expect(small.rollView([n(0, 84)], { low: 36, high: 86 }, 10).top).toBe(86);
    expect(small.rollView([], { low: 36, high: 84 }, 10, 30).top).toBe(45);
  });
});
