// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-002, FMT-008. Spec: docs/04-file-formats.md, "LHA". The LHA reader
// and writer beyond the main LHA test: exact bytes, the check value, every
// header level, every form the compressed data can take, damaged files, and
// agreement with an independent program where one is installed.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { readFileSync, readdirSync, writeFileSync, mkdtempSync, rmSync, existsSync } = require('node:fs');
const { spawnSync } = require('node:child_process');
const { tmpdir } = require('node:os');
const { createHash } = require('node:crypto');
const { join } = require('node:path');
const { makeLha } = require('../../helpers/lha-pack.js');
const { data, FIXTURES, LONG_LENGTHS } = require('../../helpers/lha-cases.js');
const { rng, randomFrames } = require('../../helpers/frames.js');
load('src/formats/pt3.js');
load('src/formats/lha.js');
const App = load('src/formats/ym.js');
const { isLha, wrapLh0, wrapLh5, packLh5, unwrapLha, crc16, importPT3, writeYM } = App.formats;
const { sequenceSong } = App.core;

const DATA = data();
const list = (bytes) => Array.from(bytes);
const ascii = (text) => Array.from(text, (c) => c.charCodeAt(0));

describe('the check value', () => {
  it('is CRC-16 with polynomial 0xA001 and start 0: "123456789" gives 0xBB3D', () => {
    // The published check value for this CRC (known as CRC-16/ARC).
    expect(crc16(Uint8Array.from(ascii('123456789')))).toBe(0xbb3d);
    expect(crc16(new Uint8Array(0))).toBe(0);
    expect(crc16(Uint8Array.from([0]))).toBe(0);
    expect(crc16(Uint8Array.from([1]))).toBe(0xc0c1);
  });
});

describe('writing', () => {
  it('writes exactly these bytes for a small file', () => {
    const bytes = wrapLh0('a.ym', Uint8Array.from([1, 2, 3]));
    const fields = [
      ...ascii('-lh0-'),
      3, 0, 0, 0,                 // size as stored
      3, 0, 0, 0,                 // size when unpacked
      0, 0, 0x21, 0,              // 1 January 1980, 00:00
      0x20,                       // an ordinary file
      0,                          // header level 0
      4, ...ascii('a.ym'),
      0x10, 0xa1,                 // check value of 1, 2, 3 (0xA110), low byte first
    ];
    expect(crc16(Uint8Array.from([1, 2, 3]))).toBe(0xa110);
    expect(list(bytes)).toEqual([
      fields.length,                                  // 26: the header from the method field on
      fields.reduce((a, b) => a + b, 0) & 0xff,       // the sum of those bytes
      ...fields,
      1, 2, 3,
      0,                                              // end of the archive
    ]);
  });

  it('gives the same bytes every time: no clock, nothing about the PC', () => {
    expect(list(wrapLh0('s.ym', DATA.frames))).toEqual(list(wrapLh0('s.ym', DATA.frames)));
  });

  it('takes a plain list of bytes, and an empty file', () => {
    expect(list(wrapLh0('x', [5, 6]))).toEqual(list(wrapLh0('x', Uint8Array.from([5, 6]))));
    const r = unwrapLha(wrapLh0('empty.bin', new Uint8Array(0)));
    expect(r).toMatchObject({ ok: true, filename: 'empty.bin', method: '-lh0-', level: 0 });
    expect(r.data.length).toBe(0);
  });

  it('keeps names to plain characters with no folder, and to what the header can hold', () => {
    const name = (n) => unwrapLha(wrapLh0(n, [1])).filename;
    expect(name('My Song (v2).ym')).toBe('My Song (v2).ym');
    expect(name('dir/sub\\c:song.ym')).toBe('dir_sub_c_song.ym');
    expect(name('caf\u00e9\n.ym')).toBe('caf__.ym');
    expect(name('')).toBe('file');
    expect(name(undefined)).toBe('file');
    const long = wrapLh0('n'.repeat(400), [1]);
    expect(long[0]).toBe(255);                        // the most the size byte can say
    expect(name('n'.repeat(400))).toBe('n'.repeat(233));
  });

  it('a large file survives', () => {
    const big = Uint8Array.from({ length: 300000 }, (_, i) => (i * 31 + (i >> 8)) & 0xff);
    const r = unwrapLha(wrapLh0('big.bin', big));
    expect(r.ok).toBe(true);
    expect(Buffer.compare(Buffer.from(r.data), Buffer.from(big))).toBe(0);
  });
});

describe('reading compressed data (-lh5-)', () => {
  it.each(Object.keys(FIXTURES))('the kept archive %s unpacks to exactly what went in', (file) => {
    const f = FIXTURES[file];
    const bytes = readFileSync('tests/fixtures/lha/' + file);
    // The kept file is what the packer makes today, so the README's account
    // of how it was made and checked stays true.
    expect(Buffer.compare(bytes, Buffer.from(makeLha(f.name, DATA[f.data], f.options)))).toBe(0);
    const r = unwrapLha(bytes);
    expect(r.ok).toBe(true);
    expect(r.filename).toBe(f.name);
    expect(r.method).toBe(f.options.method || '-lh5-');
    expect(r.level).toBe(f.options.level);
    expect(r.warnings).toEqual([]);
    expect(Buffer.compare(Buffer.from(r.data), Buffer.from(DATA[f.data]))).toBe(0);
  });

  const forms = [
    ['best packing', {}],
    ['a new block for every code (each block has a single code)', { blockCodes: 1 }],
    ['blocks of 50 codes', { blockCodes: 50 }],
    ['code lengths of 7 and more in the length alphabet', { lengthAlphabet: LONG_LENGTHS }],
  ];
  for (const [what, options] of forms) {
    it.each(Object.keys(DATA))(what + ': %s', (name) => {
      const input = options.blockCodes === 1 ? DATA[name].slice(0, 3000) : DATA[name];
      for (const level of [0, 1, 2]) {
        const r = unwrapLha(makeLha(name + '.bin', input, { level, ...options }));
        expect(r.ok, `level ${level}: ${r.error}`).toBe(true);
        expect(Buffer.compare(Buffer.from(r.data), Buffer.from(input)), `level ${level}`).toBe(0);
      }
    });
  }

  it('really is compressed: repeated data packs small, and the data covers matches at both ends of the range', () => {
    expect(packLh5(DATA.text).length).toBeLessThan(DATA.text.length / 50);
    expect(packLh5(DATA.zeros).length).toBeLessThan(100);
    // A repeat exactly one window (8,192 bytes) back, and the longest match (256).
    const random = rng(9);
    const far = Uint8Array.from({ length: 8192 + 300 }, () => Math.floor(random() * 256));
    far.set(far.slice(0, 300), 8192);
    const r = unwrapLha(makeLha('far.bin', far));
    expect(Buffer.compare(Buffer.from(r.data), Buffer.from(far))).toBe(0);
    expect(packLh5(far).length).toBeLessThan(8192 + 250);       // the last 300 bytes cost only a few
  });

  it('a match that reaches back before the start of the data reads spaces', () => {
    // Hand-made: one block of one code, the match "3 bytes from 1 back",
    // which at the very start lies wholly before the data.
    // Bits: 16 count=1 | 5+5 no length alphabet | 9 zero, 9 code 256 | 4 zero, 4 distance code 0
    const bits = '0000000000000001' + '00000' + '00000' + '000000000' + '100000000' + '0000' + '0000';
    const packed = [];
    for (let i = 0; i < bits.length; i += 8) packed.push(parseInt(bits.slice(i, i + 8).padEnd(8, '0'), 2));
    const want = [0x20, 0x20, 0x20];
    const crc = crc16(Uint8Array.from(want));
    const body = [...ascii('-lh5-'), packed.length, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0x21, 0, 0x20, 0, 1, 0x78, crc & 0xff, crc >> 8];
    const archive = Uint8Array.from([body.length, body.reduce((a, b) => a + b, 0) & 0xff, ...body, ...packed, 0]);
    const r = unwrapLha(archive);
    expect(r.ok, r.error).toBe(true);
    expect(list(r.data)).toEqual(want);
  });
});

describe('reading headers', () => {
  it('levels 0, 1 and 2 all give the name and the data; a stored folder is left off the name', () => {
    for (const level of [0, 1, 2]) {
      for (const method of ['-lh0-', '-lh5-']) {
        const r = unwrapLha(makeLha('song.ym', DATA.frames, { level, method, folder: level ? 'music\xffold' : undefined }));
        expect(r).toMatchObject({ ok: true, filename: 'song.ym', method, level });
        expect(Buffer.compare(Buffer.from(r.data), Buffer.from(DATA.frames))).toBe(0);
      }
    }
  });

  it('a name stored with a folder in a level-0 header loses the folder', () => {
    expect(unwrapLha(makeLha('tunes\\best/song.ym', [1, 2, 3], { method: '-lh0-' })).filename).toBe('song.ym');
  });

  it('says so when the archive holds more than one file, and reads the first', () => {
    const first = wrapLh0('one.ym', [1, 2, 3]);
    const second = wrapLh0('two.ym', [4, 5]);
    const both = Uint8Array.from([...first.slice(0, -1), ...second]);
    const r = unwrapLha(both);
    expect(r).toMatchObject({ ok: true, filename: 'one.ym' });
    expect(list(r.data)).toEqual([1, 2, 3]);
    expect(r.warnings).toEqual(['The archive holds more than one file; only the first, "one.ym", was read.']);
  });

  it('reads an archive with no end mark, and one with other bytes after the end mark', () => {
    const a = wrapLh0('x.ym', [9, 8, 7]);
    expect(unwrapLha(a.slice(0, -1))).toMatchObject({ ok: true, warnings: [] });
    expect(unwrapLha(Uint8Array.from([...a, 1, 2, 3, 4]))).toMatchObject({ ok: true, warnings: [] });
  });

  it('recognises an LHA archive and refuses anything else, without throwing', () => {
    expect(isLha(wrapLh0('x', [1]))).toBe(true);
    expect(isLha(makeLha('x', [1], { level: 2 }))).toBe(true);
    expect(isLha(null)).toBe(false);
    expect(isLha('-lh0-'.padStart(7).padEnd(30))).toBe(false);
    expect(isLha(new Uint8Array(30))).toBe(false);
    expect(isLha(wrapLh0('x', [1]).slice(0, 20))).toBe(false);
    for (const junk of [null, undefined, 42, 'text', new Uint8Array(0), new Uint8Array(30), readFileSync('tests/golden/pt3/moonlight.pt3')]) {
      expect(unwrapLha(junk)).toEqual({ ok: false, error: 'The file is not an LHA archive.' });
    }
    expect(unwrapLha(list(wrapLh0('x', [1, 2]))).ok).toBe(true);        // a plain list of bytes is fine
  });

  it('refuses methods and header levels it does not read, and says which', () => {
    const other = wrapLh0('x.bin', [1, 2, 3]);
    other[5] = 0x31;                                                    // -lh1-
    other[1] = (other[1] + 1) & 0xff;                                   // keep the header sum right
    expect(unwrapLha(other)).toEqual({ ok: false, error: 'The archive is packed with a method the app does not read (-lh1-).' });
    const folder = wrapLh0('x', []);
    folder[5] = 0x64;                                                   // -lhd-
    folder[1] = (folder[1] + 0x34) & 0xff;
    expect(unwrapLha(folder).error).toBe('The archive holds a folder, not a file.');
    const level3 = wrapLh0('x', [1]);
    level3[20] = 3;
    expect(unwrapLha(level3).ok).toBe(false);
  });
});

describe('damaged files', () => {
  const good = makeLha('song.ym', DATA.text);
  const stored = wrapLh0('song.ym', DATA.text);

  it('a changed byte in the header is caught by the header sum', () => {
    const b = Uint8Array.from(stored);
    b[12] ^= 1;
    expect(unwrapLha(b)).toEqual({ ok: false, error: 'The archive\'s header is damaged (its check value does not match).' });
  });

  it('a changed byte in a stored file is caught by the check value', () => {
    const b = Uint8Array.from(stored);
    b[100] ^= 0x40;
    expect(unwrapLha(b)).toEqual({ ok: false, error: 'The file inside the archive is damaged (its check value does not match).' });
  });

  it('a changed byte anywhere in compressed data is caught, unless it changes nothing', () => {
    const start = 2 + good[0];
    let refused = 0;
    for (let at = start; at < good.length - 1; at++) {
      const b = Uint8Array.from(good);
      b[at] ^= 0x10;
      const r = unwrapLha(b);
      if (!r.ok) { refused += 1; continue; }
      // The one change that can pass: a block's count of codes made larger,
      // which is harmless because unpacking stops when the file is complete.
      expect(at, `byte ${at}`).toBe(start);
      expect(Buffer.compare(Buffer.from(r.data), Buffer.from(DATA.text))).toBe(0);
    }
    expect(refused).toBe(good.length - 1 - start - 1);
  });

  it('an archive cut short says so', () => {
    expect(unwrapLha(stored.slice(0, 500)).error).toBe('The archive is cut short: part of the file inside it is missing.');
    expect(unwrapLha(good.slice(0, good.length - 20)).error).toBe('The archive is cut short: part of the file inside it is missing.');
    expect(unwrapLha(stored.slice(0, 25)).error).toBe('The archive ends in the middle of its header.');
    expect(unwrapLha(makeLha('s.ym', [1, 2, 3], { level: 2 }).slice(0, 30)).error).toBe('The archive ends in the middle of its header.');
  });

  it('compressed data that stops before the file is complete says so', () => {
    // The header is honest about a shorter length; the data simply runs out.
    const b = Uint8Array.from(good.slice(0, good.length - 30));
    b[7] -= 29;                                                         // stored size, 29 less (the end mark was 1)
    b[1] = (b[1] - 29) & 0xff;
    expect(unwrapLha(b)).toEqual({ ok: false, error: 'The compressed data in the archive ends too soon.' });
  });

  it('a header that claims an impossible size is refused before any memory is taken', () => {
    const size = (packed, unpacked) => {
      const b = Uint8Array.from(good);
      const before = b[11] + b[12] + b[13] + b[14];
      b[11] = unpacked & 0xff; b[12] = (unpacked >>> 8) & 0xff; b[13] = (unpacked >>> 16) & 0xff; b[14] = (unpacked >>> 24) & 0xff;
      b[1] = (b[1] - before + b[11] + b[12] + b[13] + b[14]) & 0xff;
      return unwrapLha(b);
    };
    const packed = good.length - 2 - good[0] - 1;
    const wrong = 'The archive\'s header is damaged (the size it gives cannot be right).';
    // One code is at least one bit and gives at most 256 bytes.
    expect(size(packed, packed * 2048 + 1).error).toBe(wrong);
    expect(size(packed, 0xffffffff).error).toBe(wrong);
    expect(size(packed, 64 * 1024 * 1024 + 1).error).toBe(wrong);
    // A believable but wrong size fails the check value instead.
    expect(size(packed, DATA.text.length + 5).ok).toBe(false);
    const s = Uint8Array.from(stored);
    s[11] += 1; s[1] = (s[1] + 1) & 0xff;                               // stored: the two sizes must agree
    expect(unwrapLha(s).error).toBe(wrong);
  });

  it('2,000 archives with random bytes changed never crash the reader, and never give wrong data as right', () => {
    const random = rng(123);
    const sources = [good, stored, makeLha('f.bin', DATA.frames, { level: 1, folder: 'm' }), makeLha('f.bin', DATA.frames, { level: 2 })];
    const inside = [DATA.text, DATA.text, DATA.frames, DATA.frames];
    let refused = 0;
    for (let n = 0; n < 2000; n++) {
      const which = n % sources.length;
      const b = Uint8Array.from(sources[which]);
      for (let k = 0; k < 3; k++) b[Math.floor(random() * b.length)] = Math.floor(random() * 256);
      const r = unwrapLha(b);
      expect(typeof r.ok).toBe('boolean');
      if (!r.ok) { refused += 1; expect(typeof r.error).toBe('string'); continue; }
      // Accepted: then the change did not touch the data (it fell on the
      // name, the date or the end mark), or the reader would be passing damage.
      expect(Buffer.compare(Buffer.from(r.data), Buffer.from(inside[which])), `try ${n}`).toBe(0);
    }
    expect(refused).toBeGreaterThan(1500);
  });

  it('pure noise after a valid-looking header never crashes or hangs', () => {
    const random = rng(321);
    for (let n = 0; n < 300; n++) {
      const noise = Array.from({ length: 200 }, () => Math.floor(random() * 256));
      const body = [...ascii('-lh5-'), 200, 0, 0, 0, 0x50, 0xc3, 0, 0, 0, 0, 0x21, 0, 0x20, 0, 1, 0x78, 0, 0];
      const r = unwrapLha(Uint8Array.from([body.length, body.reduce((a, b) => a + b, 0) & 0xff, ...body, ...noise, 0]));
      expect(typeof r.ok).toBe('boolean');
    }
  });
});

// Archives made by a real program, not by the test packer: the five fixture
// songs saved as .ym by a reference player (tests/fixtures/ym/README.md).
// The sizes and hashes are of the unpacked data, recorded when 7-Zip gave
// the same bytes.
const REAL = {
  'effects': { packed: 381, unpacked: 1465, frames: 84, sha256: 'e77732593c1a8a4cd63d641d953e1fb5f2de234e7a9b855570913b1da6126c38' },
  'envelope-bass': { packed: 266, unpacked: 1663, frames: 96, sha256: 'c830079d1626d7d7290d88c76719300e587a50b9259943d393d42ae02cbb4e9c' },
  'noise-drums': { packed: 315, unpacked: 893, frames: 48, sha256: '2f870e158f90bbf8be9e8d7ed257062bbf9308185716ba7b3f8df397828dedb4' },
  'ornaments': { packed: 266, unpacked: 1659, frames: 96, sha256: '0b1ac20174891ffe11be0efa48a9cf56930579b0519d80157925b25f330e882e' },
  'tones': { packed: 264, unpacked: 1655, frames: 96, sha256: '867d296d38575aba5c3229610b5e083fa2e0090729df712dac23923c4744557a' },
};

describe('archives made by a real program', () => {
  it.each(Object.keys(REAL))('%s.ref.ym unpacks to the bytes recorded for it', (name) => {
    const bytes = readFileSync(`tests/fixtures/ym/${name}.ref.ym`);
    const want = REAL[name];
    expect(bytes.length).toBe(want.packed);
    expect(isLha(bytes)).toBe(true);
    const r = unwrapLha(bytes);
    expect(r).toMatchObject({ ok: true, method: '-lh5-', level: 0, filename: 'Ay_Emul.ym', warnings: [] });
    expect(r.data.length).toBe(want.unpacked);
    expect(createHash('sha256').update(r.data).digest('hex')).toBe(want.sha256);
    // What is inside is a YM6 register file with the frame count the song has.
    expect(String.fromCharCode(...r.data.slice(0, 12))).toBe('YM6!LeOnArD!');
    expect(((r.data[12] << 24) | (r.data[13] << 16) | (r.data[14] << 8) | r.data[15]) >>> 0).toBe(want.frames);
  });

  it('a changed byte anywhere in the packed data is noticed', () => {
    const bytes = Uint8Array.from(readFileSync('tests/fixtures/ym/tones.ref.ym'));
    let refused = 0;
    for (let at = 40; at < bytes.length - 1; at += 7) {
      const b = Uint8Array.from(bytes);
      b[at] ^= 0x04;
      if (!unwrapLha(b).ok) refused += 1;
    }
    expect(refused).toBe(Math.ceil((bytes.length - 1 - 40) / 7));
  });
});

// What the app compresses, and the data the tests of it share: the test
// data, the five fixture songs and six real songs as YM files, and random
// bytes of many lengths and spreads.
const SONGS = readdirSync('tests/golden/pt3').filter((x) => x.endsWith('.pt3')).map((x) => x.replace('.pt3', ''));
const songAsYm = (name) => {
  const song = importPT3(readFileSync(`tests/golden/pt3/${name}.pt3`)).song;
  return writeYM(sequenceSong(song).frames, { lha: false, clock: song.target.clock, rate: song.target.rate, title: song.title, author: song.author });
};
const fixtureAsYm = (name) => unwrapLha(readFileSync(`tests/fixtures/ym/${name}.ref.ym`)).data;
const randomData = (count, seed) => {
  const r = rng(seed);
  return Array.from({ length: count }, () => {
    const spread = 1 + Math.floor(r() * 256);
    return Uint8Array.from({ length: Math.floor(r() * 4000) }, () => Math.floor(r() * spread));
  });
};
const sameBytes = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
// The start of the SHA-256 of what the packer makes of four of the test
// data, recorded on 15 November 2026 when 7-Zip unpacked each correctly.
const RECORDED_HASHES = { text: '668334018f6ac70d', zeros: '0dcd0d52762990ed', random: '79989f1b8314b16a', frames: '5622aab76c98dc9a' };

describe('the compressing writer (-lh5-)', () => {
  it('writes a level-0 header that says -lh5-, both sizes and the check value of the data before packing', () => {
    const input = Uint8Array.from(ascii('abcabcabcabcabcabc'));
    const packed = packLh5(input);
    const bytes = wrapLh5('a.ym', input);
    const crc = crc16(input);
    const fields = [
      ...ascii('-lh5-'),
      packed.length, 0, 0, 0,     // size as stored
      18, 0, 0, 0,                // size when unpacked
      0, 0, 0x21, 0,              // 1 January 1980, 00:00
      0x20,                       // an ordinary file
      0,                          // header level 0
      4, ...ascii('a.ym'),
      crc & 0xff, crc >> 8,
    ];
    expect(list(bytes)).toEqual([fields.length, fields.reduce((a, b) => a + b, 0) & 0xff, ...fields, ...packed, 0]);
    expect(unwrapLha(bytes)).toMatchObject({ ok: true, method: '-lh5-', level: 0, filename: 'a.ym', warnings: [] });
  });

  it('writes exactly these bits for the bytes 1, 2, 3 (worked out by hand from the layout in docs/04)', () => {
    // The main codes: byte 3 gets a 1-bit code (0), bytes 1 and 2 get 2 bits
    // (10, 11). Their lengths 0, 2, 2, 1 are written as "one zero", 4, 4, 3
    // in the length alphabet, whose own codes are 0 (1 bit) for the value
    // 4, and 10 and 11 for the values 0 and 3.
    const bits = [
      '0000000000000011',         // 3 codes in this block
      '00101',                    // the length alphabet: 5 lengths follow
      '010', '000', '000',        //   values 0, 1, 2: lengths 2, 0, 0
      '00',                       //   then no further zeros to skip
      '010', '001',               //   values 3, 4: lengths 2, 1
      '000000100',                // the main codes: 4 lengths follow
      '10', '0', '0', '11',       //   one zero; 2; 2; 1
      '0000', '0000',             // distances: none used
      '10', '11', '0',            // the data: 1, 2, 3
    ].join('');
    const bytes = bits.padEnd(Math.ceil(bits.length / 8) * 8, '0').match(/.{8}/g).map((b) => parseInt(b, 2));
    expect(bytes).toEqual([0, 3, 42, 0, 68, 9, 24, 5, 128]);
    expect(list(packLh5(Uint8Array.from([1, 2, 3])))).toEqual(bytes);
    expect(list(packLh5([1, 2, 3]))).toEqual(bytes);            // a plain list is fine
    const again = unwrapLha(wrapLh5('x', [1, 2, 3]));
    expect(list(again.data)).toEqual([1, 2, 3]);
    expect(packLh5([]).length).toBe(0);
    expect(list(unwrapLha(wrapLh5('empty.bin', [])).data)).toEqual([]);
  });

  it('gives the same bytes every time for the same input', () => {
    for (const name of Object.keys(DATA)) {
      expect(sameBytes(wrapLh5('s.ym', DATA[name]), wrapLh5('s.ym', DATA[name])), name).toBe(true);
    }
    // And not only within one run: these were recorded when the packer was
    // first checked against an independent program.
    const hash = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 16);
    expect({ text: hash(packLh5(DATA.text)), zeros: hash(packLh5(DATA.zeros)), random: hash(packLh5(DATA.random)), frames: hash(packLh5(DATA.frames)) })
      .toEqual(RECORDED_HASHES);
  });

  it.each(Object.keys(DATA))('test data "%s" unpacks to what went in', (name) => {
    const r = unwrapLha(wrapLh5(name + '.bin', DATA[name]));
    expect(r.ok, r.error).toBe(true);
    expect(sameBytes(r.data, DATA[name])).toBe(true);
  });

  // How many bytes larger the app's archive is than the one the reference
  // player made of the same bytes under the same name (measured 15 November
  // 2026). The player's packer finds slightly better matches.
  const LARGER_BY = { 'effects': 7, 'envelope-bass': 7, 'noise-drums': 7, 'ornaments': 1, 'tones': 2 };

  it.each(Object.keys(REAL))('the fixture song %s as a YM file unpacks to what went in, and packs within a few bytes of the archive a reference player made', (name) => {
    const input = fixtureAsYm(name);
    const bytes = wrapLh5('Ay_Emul.ym', input);
    const r = unwrapLha(bytes);
    expect(r.ok, r.error).toBe(true);
    expect(sameBytes(r.data, input)).toBe(true);
    expect(bytes.length - REAL[name].packed).toBe(LARGER_BY[name]);
  });

  it.each(SONGS)('the real song %s as a YM file unpacks to what went in, and is smaller packed than not', (name) => {
    const input = songAsYm(name);
    const bytes = wrapLh5(name + '.ym', input);
    const r = unwrapLha(bytes);
    expect(r.ok, r.error).toBe(true);
    expect(r.data.length).toBe(input.length);
    expect(sameBytes(r.data, input)).toBe(true);
    expect(bytes.length).toBeLessThan(input.length);
  });

  it('500 lots of random bytes, of many lengths and spreads, unpack to what went in', () => {
    const lots = randomData(500, 31);
    expect(lots.length).toBe(500);
    for (let i = 0; i < lots.length; i++) {
      const r = unwrapLha(wrapLh5('r.bin', lots[i]));
      expect(r.ok, `lot ${i}: ${r.error}`).toBe(true);
      expect(sameBytes(r.data, lots[i]), `lot ${i}`).toBe(true);
    }
  });

  it('data that cannot be made smaller grows by very little', () => {
    // 6,000 random bytes: nothing repeats. The cost is the tables of each block.
    expect(packLh5(DATA.random).length).toBeLessThan(6000 * 1.02);
  });

  it('chip registers stored register by register pack well: a held note is almost nothing', () => {
    const held = writeYM(Array.from({ length: 3000 }, () => [10, 1, 0, 0, 0, 0, 0, 0x3e, 15, 0, 0, 0, 0, 0xff]), { lha: false });
    expect(held.length).toBe(48041);
    expect(wrapLh5('held.ym', held).length).toBeLessThan(200);
    expect(sameBytes(unwrapLha(wrapLh5('held.ym', held)).data, held)).toBe(true);
    // And random frames, which hardly pack at all, still come back whole.
    const noisy = writeYM(randomFrames(500, 3), { lha: false });
    expect(sameBytes(unwrapLha(wrapLh5('noisy.ym', noisy)).data, noisy)).toBe(true);
  });
});

// An independent program, where one is installed: 7-Zip reads LHA archives
// and checks their check values. It is not needed to run the app or the
// other tests.
const SEVEN_ZIP = ['C:/Program Files/7-Zip/7z.exe', '/usr/bin/7z', '/usr/local/bin/7z'].find((p) => existsSync(p));

describe.skipIf(!SEVEN_ZIP)('agreement with an independent program (7-Zip)', () => {
  const unpack = (bytes) => {
    const dir = mkdtempSync(join(tmpdir(), 'lha-check-'));
    try {
      const path = join(dir, 'a.lzh');
      writeFileSync(path, bytes);
      const r = spawnSync(SEVEN_ZIP, ['e', '-so', path], { maxBuffer: 1 << 26 });
      return { status: r.status, data: r.stdout };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  it('it unpacks what the app writes, and finds the check value right', () => {
    for (const name of ['frames', 'text', 'one', 'empty']) {
      const r = unpack(wrapLh0(name + '.ym', DATA[name]));
      expect(r.status, name).toBe(0);
      expect(Buffer.compare(r.data, Buffer.from(DATA[name])), name).toBe(0);
    }
  });

  it('it unpacks what the app compresses: the test data', () => {
    for (const name of Object.keys(DATA)) {
      const r = unpack(wrapLh5(name + '.bin', DATA[name]));
      expect(r.status, name).toBe(0);
      expect(sameBytes(r.data, DATA[name]), name).toBe(true);
    }
  });

  it.each(Object.keys(REAL))('it unpacks what the app compresses: the fixture song %s', (name) => {
    const input = fixtureAsYm(name);
    const r = unpack(wrapLh5(name + '.ym', input));
    expect(r.status).toBe(0);
    expect(sameBytes(r.data, input)).toBe(true);
  });

  it.each(SONGS)('it unpacks what the app compresses: the real song %s', (name) => {
    const input = songAsYm(name);
    const r = unpack(wrapLh5(name + '.ym', input));
    expect(r.status).toBe(0);
    expect(sameBytes(r.data, input)).toBe(true);
  });

  it('it unpacks what the app compresses: 40 lots of random bytes', () => {
    const lots = randomData(40, 32).filter((d) => d.length > 0);
    for (let i = 0; i < lots.length; i++) {
      const r = unpack(wrapLh5('r.bin', lots[i]));
      expect(r.status, `lot ${i}`).toBe(0);
      expect(sameBytes(r.data, lots[i]), `lot ${i}`).toBe(true);
    }
  });

  it.each(Object.keys(FIXTURES))('it unpacks the kept archive %s to the same bytes the app does', (file) => {
    const bytes = readFileSync('tests/fixtures/lha/' + file);
    const r = unpack(bytes);
    expect(r.status).toBe(0);
    expect(Buffer.compare(r.data, Buffer.from(unwrapLha(bytes).data))).toBe(0);
  });

  it.each(Object.keys(REAL))('it unpacks the real archive %s.ref.ym to the same bytes the app does', (name) => {
    const bytes = readFileSync(`tests/fixtures/ym/${name}.ref.ym`);
    const r = unpack(bytes);
    expect(r.status).toBe(0);
    expect(Buffer.compare(r.data, Buffer.from(unwrapLha(bytes).data))).toBe(0);
  });

  it('it refuses a damaged archive that the app also refuses', () => {
    const b = Uint8Array.from(readFileSync('tests/fixtures/lha/text-level0.lzh'));
    b[60] ^= 0x10;
    expect(unwrapLha(b).ok).toBe(false);
    expect(unpack(b).status).not.toBe(0);
  });
});
