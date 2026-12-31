// SPDX-License-Identifier: GPL-3.0-or-later
// Spec: docs/specs/tape-files-spec.md (section 2, test 2.3; the .csw of
// section 3 is withdrawn, D0k, 7 December 2026).
// REQ: FMT-028, FMT-003
// The .tzx file is read back here by the test's own reader, written from
// the spec alone: the app writes these files and never opens them
// (import-export.md 13).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { rng } = require('../../helpers/frames.js');
const { fixture, pt3 } = require('../../helpers/golden-songs.js');

const App = load('src/formats/tape.js');
const F = App.formats;
const core = App.core;

// ---- the test's readers

function u16(b, at) { return b[at] | (b[at + 1] << 8); }
function text(b, from, n) { return String.fromCharCode(...b.slice(from, from + n)); }
function concat(list) {
  let n = 0;
  for (const x of list) n += x.length;
  const out = new Uint8Array(n);
  let at = 0;
  for (const x of list) { out.set(x, at); at += x.length; }
  return out;
}
// The .tap's blocks, each with its two-byte length.
function tapParts(tap) {
  const out = [];
  for (let at = 0; at < tap.length;) {
    const n = u16(tap, at);
    out.push(tap.slice(at, at + 2 + n));
    at += 2 + n;
  }
  return out;
}

// A .tzx read back as blocks (2.1, 2.2): each block's data with its
// length in front, as a .tap holds it; the pauses kept to check.
function readTzx(b) {
  expect(text(b, 0, 7)).toBe('ZXTape!');
  expect(b[7]).toBe(0x1a);
  expect([b[8], b[9]]).toEqual([1, 20]);
  const parts = [];
  const pauses = [];
  let at = 10;
  while (at < b.length) {
    expect(b[at]).toBe(0x10);
    pauses.push(u16(b, at + 1));
    const n = u16(b, at + 3);
    parts.push(Uint8Array.from([n & 0xff, n >> 8]), b.slice(at + 5, at + 5 + n));
    at += 5 + n;
  }
  expect(at).toBe(b.length);
  return { tap: concat(parts), pauses };
}

// ---- the tapes the tests use

function smallTap() {
  return F.buildTap([
    F.tapBlock(0x00, F.tapHeader({ type: 3, name: 'x', length: 3, param1: 32768, param2: 32768 })),
    F.tapBlock(0xff, Uint8Array.from([0x00, 0xff, 0x5a]))
  ]);
}
// A song long enough for the memory banks (the stream form).
function longSong(seed, n) {
  const song = core.createSong({ rows: 64, speed: 1 });
  const next = rng(seed);
  for (let p = 1; p < n; p++) song.patterns.push(JSON.parse(JSON.stringify(song.patterns[0])));
  song.positions = Array.from({ length: n }, (_, i) => i);
  song.patterns.forEach((pat) => App.core.positionCells(pat).forEach((list) => {
    for (let r = 0; r < 64; r++) list[r] = { note: 24 + Math.floor(next() * 90), volume: 1 + Math.floor(next() * 15), noise: Math.floor(next() * 32) };
  }));
  song.parts = [{ id: 'p1', name: 'x', priority: 0 }];
  require('../../helpers/song-held.js').held(global.App.core, song);
  return song;
}
let realTapes = null;
function tapes() {
  if (realTapes) return realTapes;
  const out = [['small', smallTap()]];
  for (const machine of ['ZX128', 'PENTAGON']) {
    for (const [name, song] of [['tones', fixture('tones')], ['moonlight', pt3('moonlight.pt3')]]) {
      const r = F.exportTap(song, { target: machine, name: 'x' });
      expect(r.ok, name + ' ' + machine).toBe(true);
      out.push([name + ' on ' + machine, r.bytes]);
    }
    const banked = F.exportTap(longSong(9, 40), { target: machine, name: 'x' });
    expect(banked.ok).toBe(true);
    expect(banked.spectrum.banks.length, 'banked on ' + machine).toBeGreaterThan(1);
    out.push(['banked on ' + machine, banked.bytes]);
  }
  realTapes = out;
  return out;
}

// ---- .tzx

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('the .tzx file (tape-files-spec.md 2)', () => {
  it('is the header, then one standard-speed block for each .tap block, its pause 1000 ms, the last included', () => {
    const tap = smallTap();
    const z = F.tzxFromTap(tap);
    expect(Array.from(z.slice(0, 10))).toEqual([0x5a, 0x58, 0x54, 0x61, 0x70, 0x65, 0x21, 0x1a, 1, 20]);
    // The header block: 19 bytes; the data block: 5.
    expect(Array.from(z.slice(10, 15))).toEqual([0x10, 0xe8, 0x03, 19, 0]);
    expect(Array.from(z.slice(15, 34))).toEqual(Array.from(tap.slice(2, 21)));
    expect(Array.from(z.slice(34, 39))).toEqual([0x10, 0xe8, 0x03, 5, 0]);
    expect(Array.from(z.slice(39))).toEqual(Array.from(tap.slice(23)));
    // Three bytes more a block, ten for the header [C].
    expect(z.length).toBe(tap.length + 10 + 3 * 2);
  });

  it('reads back as blocks to the .tap byte for byte: on the 128K and the Pentagon, and for a song in the memory banks', () => {
    for (const [name, tap] of tapes()) {
      const back = readTzx(F.tzxFromTap(tap));
      expect(Array.from(back.tap), name).toEqual(Array.from(tap));
      expect(back.pauses.length, name).toBe(tapParts(tap).length);
      expect(back.pauses.every((p) => p === 1000), name).toBe(true);
    }
  });

  it('refuses a .tap whose last block runs past its end', () => {
    const tap = smallTap();
    expect(() => F.tzxFromTap(tap.slice(0, tap.length - 1))).toThrow();
  });
});
