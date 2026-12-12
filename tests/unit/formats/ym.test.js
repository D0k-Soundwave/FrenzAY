// SPDX-License-Identifier: GPL-3.0-or-later
// Spec: docs/04-file-formats.md (YM). REQ: FMT-002, FMT-008
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { writeYM, readYM } = load('src/formats/ym.js').formats;
const { randomFrames, ascii, be32, be16 } = require('../../helpers/frames.js');

const frames = randomFrames(120, 7);

describe('YM5 writer (unwrapped)', () => {
  const bytes = writeYM(frames, { lha: false, clock: 1773400, rate: 50, loopFrame: 10, title: 'T', author: 'A', comment: 'C' });

  it('has YM5 magic and check string', () => {
    expect(ascii(bytes, 0, 4)).toBe('YM5!');
    expect(ascii(bytes, 4, 8)).toBe('LeOnArD!');
  });
  it('stores header fields big-endian', () => {
    expect(be32(bytes, 12)).toBe(120);       // frames
    expect(be32(bytes, 16) & 1).toBe(1);     // interleaved
    expect(be16(bytes, 20)).toBe(0);         // digidrums
    expect(be32(bytes, 22)).toBe(1773400);   // clock
    expect(be16(bytes, 26)).toBe(50);        // rate
    expect(be32(bytes, 28)).toBe(10);        // loop frame
    expect(be16(bytes, 32)).toBe(0);         // additional data size
  });
  it('ends with End!', () => {
    expect(ascii(bytes, bytes.length - 4, 4)).toBe('End!');
  });
  it('round-trips frames and metadata', () => {
    const y = readYM(bytes);
    expect(y.version).toBe('YM5!');
    expect(y.frames.length).toBe(120);
    expect(y.clock).toBe(1773400);
    expect(y.rate).toBe(50);
    expect(y.loopFrame).toBe(10);
    expect(y.title).toBe('T');
    expect(y.author).toBe('A');
    expect(y.comment).toBe('C');
    for (let i = 0; i < 120; i++) for (let r = 0; r < 14; r++) expect(y.frames[i][r]).toBe(frames[i][r]);
  });
});

describe('YM6 and LHA wrapping', () => {
  it('writes YM6 when requested', () => {
    const b = writeYM(frames, { lha: false, version: 'YM6!' });
    expect(ascii(b, 0, 4)).toBe('YM6!');
  });
  it('wraps in a compressed LHA -lh5- archive by default and reads it back', () => {
    const b = writeYM(frames);
    expect(ascii(b, 2, 5)).toBe('-lh5-');
    const y = readYM(b);
    expect(y.frames.length).toBe(120);
    expect(y.frames[5][0]).toBe(frames[5][0]);
  });
  it('returns an error object (not a throw) for garbage input', () => {
    const r = readYM(Uint8Array.from([1, 2, 3, 4, 5]));
    expect(r.ok).toBe(false);
  });
});
