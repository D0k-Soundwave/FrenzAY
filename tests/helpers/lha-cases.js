// SPDX-License-Identifier: GPL-3.0-or-later
// Test helper: the data inside the LHA test archives in tests/fixtures/lha/,
// made the same way every time, and how each archive is packed. The data is
// our own (made by formula) and released CC0.
'use strict';
const { rng, randomFrames } = require('./frames.js');

function data() {
  const r = rng(5);
  return {
    // Words that repeat: long matches, short distances.
    text: Uint8Array.from(Buffer.from('the quick brown fox jumps over the lazy dog. '.repeat(400))),
    // One value throughout: a block with a single distance code.
    zeros: new Uint8Array(70000),
    // Nothing repeats: literal bytes only, every code about the same length.
    random: Uint8Array.from({ length: 6000 }, () => Math.floor(r() * 256)),
    // Shaped like chip registers: many small values, some repeats.
    frames: Uint8Array.from(randomFrames(800, 2).flatMap((f) => Array.from(f, (v, i) => (i < 6 ? v & 0x0f : v)))),
    one: Uint8Array.from([65]),
    two: Uint8Array.from([1, 2]),
    empty: new Uint8Array(0),
  };
}

// Code lengths for the length alphabet that include lengths of 7 and more,
// which are stored in a longer form the best packing rarely needs.
const LONG_LENGTHS = [2, 2, 2, 3, 4, 5, 6, 7, 8, 9, 10, 13, 13, 13, 13, 13, 13, 13, 13];

// The archives kept in tests/fixtures/lha/: file name -> what is inside and how it was packed.
const FIXTURES = {
  'text-level0.lzh': { data: 'text', name: 'text.bin', options: { level: 0 } },
  'frames-level1.lzh': { data: 'frames', name: 'frames.bin', options: { level: 1, folder: 'music' } },
  'frames-level2.lzh': { data: 'frames', name: 'frames.bin', options: { level: 2, folder: 'music' } },
  'zeros-level0.lzh': { data: 'zeros', name: 'zeros.bin', options: { level: 0 } },
  'random-small-blocks.lzh': { data: 'random', name: 'random.bin', options: { level: 0, blockCodes: 700 } },
  'text-long-code-lengths.lzh': { data: 'text', name: 'text.bin', options: { level: 0, lengthAlphabet: LONG_LENGTHS } },
  'one-byte.lzh': { data: 'one', name: 'one.bin', options: { level: 0 } },
  'stored-level2.lzh': { data: 'two', name: 'two.bin', options: { level: 2, method: '-lh0-' } },
};

module.exports = { data, LONG_LENGTHS, FIXTURES };
