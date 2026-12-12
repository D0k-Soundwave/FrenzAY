// SPDX-License-Identifier: GPL-3.0-or-later
// Spec: docs/02-architecture.md (formats/lha.js). Own implementation (no third-party code). REQ: FMT-002, FMT-008
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { wrapLh0, unwrapLha } = load('src/formats/lha.js').formats;

describe('LHA level-0 -lh0-', () => {
  const data = Uint8Array.from({ length: 1000 }, (_, i) => (i * 7) & 0xff);

  it('writes a level-0 header with method -lh0-', () => {
    const a = wrapLh0('song.bin', data);
    expect(String.fromCharCode(...a.slice(2, 7))).toBe('-lh0-');
    expect(a[20]).toBe(0); // header level 0
  });
  it('round-trips stored data and filename', () => {
    const r = unwrapLha(wrapLh0('song.bin', data));
    expect(r.ok).toBe(true);
    expect(r.filename).toBe('song.bin');
    expect(Array.from(r.data)).toEqual(Array.from(data));
  });
  it('rejects non-LHA input gracefully', () => {
    expect(unwrapLha(new Uint8Array(30)).ok).toBe(false);
  });
  it('decodes -lh5- archives', () => {
    // The archive is kept in tests/fixtures/lha/ (see the README there for
    // how it was made and checked). It holds one sentence 400 times over.
    const { readFileSync } = require('node:fs');
    const r = unwrapLha(readFileSync('tests/fixtures/lha/text-level0.lzh'));
    expect(r.ok).toBe(true);
    expect(r.method).toBe('-lh5-');
    expect(r.filename).toBe('text.bin');
    expect(Buffer.from(r.data).toString('latin1')).toBe('the quick brown fox jumps over the lazy dog. '.repeat(400));
  });
});
