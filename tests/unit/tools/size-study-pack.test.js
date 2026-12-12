// SPDX-License-Identifier: GPL-3.0-or-later
// The size study's own packer (scripts/size-study/lz.js) and its Z80
// unpackers: a measuring tool only, not used by any export. Proves the
// figures of the study rest on a packing that gives back every byte.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const { readFileSync } = require('node:fs');
const z80 = require('../../helpers/z80-harness.js');
const lz = require('../../../scripts/size-study/lz.js');

// Bytes with repeats in them, as song data has.
function sample(n, seed) {
  let s = seed;
  const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s >> 8; };
  const out = [];
  while (out.length < n) {
    if (out.length > 8 && rnd() % 3 === 0) {
      const back = 1 + (rnd() % Math.min(out.length, 3000));
      const len = 3 + (rnd() % 40);
      for (let k = 0; k < len && out.length < n; k++) out.push(out[out.length - back]);
    } else out.push(rnd() & 0xff);
  }
  return Uint8Array.from(out);
}
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

describe('size study packer', () => {
  it('gives back every byte, whole and ring forms', () => {
    for (const [n, seed] of [[0, 1], [1, 2], [300, 3], [5000, 4]]) {
      const data = sample(n, seed);
      expect(same(lz.unpack(lz.pack(data)).bytes, data)).toBe(true);
      expect(same(lz.unpack(lz.pack(data, { mode: 'ring' }), { mode: 'ring' }).bytes, data)).toBe(true);
    }
  });

  it('packs repeats smaller and never reaches back more than 256 bytes in the ring form', () => {
    const data = sample(5000, 7);
    const packed = lz.pack(data, { mode: 'ring' });
    expect(lz.pack(data).length < data.length).toBe(true);
    // Walk the ring form: every distance fits one byte, 1 to 256, by its layout.
    let i = 0;
    let copies = 0;
    while (i < packed.length) {
      const t = packed[i++];
      if (t < 0x80) i += t + 1; else { i += 1; copies++; }
    }
    expect(i).toBe(packed.length);
    expect(copies > 0).toBe(true);
  });

  it('the one-shot Z80 unpacker gives the same bytes, in place', () => {
    if (!z80.haveAssembler('the size study unpacker test')) return;
    const asm = z80.assemble('        define  ORIGIN #BD00\n' + readFileSync('scripts/size-study/unpack.asm', 'utf8'));
    const data = sample(4000, 9);
    const packed = lz.pack(data);
    const margin = lz.inPlaceMargin(packed);
    const dst = 0x6000;
    const src = dst + data.length + margin - packed.length;
    const m = z80.createMachine({ model: '128k' });
    m.load(asm.labels.entry, asm.bytes);
    m.load(src, packed);
    m.load(asm.labels.args, [src & 0xff, src >> 8, dst & 0xff, dst >> 8]);
    m.call(asm.labels.entry, { maxT: 50000000 });
    const out = [];
    for (let k = 0; k < data.length; k++) out.push(m.peek(dst + k));
    expect(same(Uint8Array.from(out), data)).toBe(true);
  });

  it('the ring Z80 unpacker gives the same bytes one at a time', () => {
    if (!z80.haveAssembler('the size study ring unpacker test')) return;
    const asm = z80.assemble('        define  ORIGIN #6000\n        define  RING #6100\n' + readFileSync('scripts/size-study/stream-unpack.asm', 'utf8'));
    const data = sample(1500, 11);
    const packed = lz.pack(data, { mode: 'ring' });
    const m = z80.createMachine({ model: '128k' });
    m.load(0x6000, asm.bytes);
    m.load(0x6200, packed);
    m.load(asm.labels.args, [0x00, 0x62]);
    m.call(asm.labels.entry_restart);
    let ok = true;
    for (let k = 0; k < data.length; k++) {
      m.call(asm.labels.entry_get);
      if (m.peek(asm.labels.result) !== data[k]) ok = false;
    }
    expect(ok).toBe(true);
  });
});
