// SPDX-License-Identifier: GPL-3.0-or-later
// Spec: docs/04-file-formats.md (TAP). REQ: FMT-003
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { tapBlock, tapHeader, buildTap } = load('src/formats/tap.js').formats;

describe('tapBlock', () => {
  it('writes length, flag, data and XOR checksum', () => {
    expect(Array.from(tapBlock(0xff, Uint8Array.from([0x10, 0x20])))).toEqual([4, 0, 0xff, 0x10, 0x20, 0xcf]);
  });
});

describe('tapHeader', () => {
  it('builds a 17-byte CODE header', () => {
    const h = tapHeader({ type: 3, name: 'music', length: 1000, param1: 32768, param2: 32768 });
    expect(h.length).toBe(17);
    expect(h[0]).toBe(3);
    expect(String.fromCharCode(...h.slice(1, 11))).toBe('music     ');
    expect([h[11], h[12]]).toEqual([0xe8, 0x03]);
    expect([h[13], h[14]]).toEqual([0x00, 0x80]);
    expect([h[15], h[16]]).toEqual([0x00, 0x80]);
  });
  it('truncates names longer than 10 characters', () => {
    const h = tapHeader({ type: 3, name: 'averyverylongname', length: 1, param1: 0, param2: 0 });
    expect(String.fromCharCode(...h.slice(1, 11))).toBe('averyveryl');
  });
  it('becomes a 19-byte block with flag 0x00', () => {
    const b = tapBlock(0x00, tapHeader({ type: 0, name: 'loader', length: 50, param1: 10, param2: 50 }));
    expect(b[0] | (b[1] << 8)).toBe(19);
    expect(b[2]).toBe(0x00);
  });
});

describe('buildTap', () => {
  it('concatenates blocks in order', () => {
    const a = tapBlock(0x00, tapHeader({ type: 3, name: 'x', length: 2, param1: 0, param2: 32768 }));
    const b = tapBlock(0xff, Uint8Array.from([1, 2]));
    const t = buildTap([a, b]);
    expect(t.length).toBe(a.length + b.length);
    expect(t[a.length + 2]).toBe(0xff);
  });
});
