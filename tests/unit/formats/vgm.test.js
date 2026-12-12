// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-002. Spec: docs/04-file-formats.md, "VGM". The VGM writer, and
// the reader of a VGM file's AY/YM part: exact bytes, waits at every rate,
// the loop, the GD3 tag, files with other chips in them, damaged files, and
// round trips through the whole chain.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { readFileSync, readdirSync } = require('node:fs');
const { randomFrames, rng } = require('../../helpers/frames.js');
load('src/formats/psg.js');
load('src/formats/pt3.js');
const App = load('src/formats/vgm.js');
const { isVGM, importVGM, exportVGM, readVGM, writeVGM, readPSG, importPT3 } = App.formats;
const { sequenceSong } = App.core;

const NO = 0xff;
const ascii = (text) => Array.from(text, (c) => c.charCodeAt(0));
const le32 = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
const get32 = (b, at) => (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;
const asLists = (frames) => frames.map((f) => Array.from(f));
// A frame with registers 0, 8 and 13 as given and the rest 0.
const f = (r0, r8, shape = NO) => [r0, 0, 0, 0, 0, 0, 0, 0, r8, 0, 0, 0, 0, shape];
const utf16 = (text) => Array.from(text).flatMap((c) => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8]);

// A VGM file put together by hand from the layout in docs/04.
function vgm(data, o = {}) {
  const headerBytes = o.header === undefined ? 0x100 : o.header;
  const version = o.version === undefined ? 0x170 : o.version;
  const h = new Array(headerBytes).fill(0);
  const set = (at, v) => { if (at + 4 <= headerBytes) le32(v).forEach((x, i) => { h[at + i] = x; }); };
  ascii('Vgm ').forEach((x, i) => { h[i] = x; });
  const tag = o.tag || [];
  set(0x04, headerBytes + data.length + tag.length - 4);
  set(0x08, version);
  if (tag.length) set(0x14, headerBytes + data.length - 0x14);
  if (o.loopAt !== undefined) set(0x1c, headerBytes + o.loopAt - 0x1c);
  set(0x24, o.rate === undefined ? 50 : o.rate);
  if (version >= 0x150) set(0x34, headerBytes - 0x34);
  set(0x74, o.clock === undefined ? 1773400 : o.clock);
  if (headerBytes > 0x78) h[0x78] = o.type || 0;
  return Uint8Array.from([...h, ...data, ...tag]);
}
const W = (register, value) => [0xa0, register, value];
const gd3 = (texts) => {
  const body = texts.flatMap((t) => [...utf16(t), 0, 0]);
  return [...ascii('Gd3 '), 0, 1, 0, 0, ...le32(body.length), ...body];
};

describe('writing', () => {
  it('writes exactly these bytes for two frames', () => {
    const bytes = writeVGM([f(10, 15, 8), f(20, 15)]);
    expect(bytes.length).toBe(0x100 + 14 * 3 + 1 + 3 + 1 + 1);
    const header = new Array(0x100).fill(0);
    const set = (at, list) => list.forEach((x, i) => { header[at + i] = x; });
    set(0x00, ascii('Vgm '));
    set(0x04, le32(bytes.length - 4));
    set(0x08, [0x70, 0x01, 0, 0]);                  // version 1.70
    set(0x18, le32(1764));                          // two frames of 882 samples
    set(0x24, le32(50));
    set(0x34, le32(0x100 - 0x34));                  // the data starts after the 256-byte header
    set(0x74, le32(1773400));                       // the 128K's chip clock
    set(0x78, [0x00, 0x01]);                        // AY8910; flags as the description's default
    expect(Array.from(bytes.slice(0, 0x100))).toEqual(header);
    expect(Array.from(bytes.slice(0x100))).toEqual([
      ...W(0, 10), ...W(1, 0), ...W(2, 0), ...W(3, 0), ...W(4, 0), ...W(5, 0), ...W(6, 0),
      ...W(7, 0), ...W(8, 15), ...W(9, 0), ...W(10, 0), ...W(11, 0), ...W(12, 0),
      ...W(13, 8),                                  // the envelope shape, asked for on frame 0
      0x63,                                         // wait 1/50 s
      ...W(0, 20),                                  // frame 1: only what changed
      0x63,
      0x66,                                         // end
    ]);
  });

  it('gives the same bytes every time', () => {
    const frames = randomFrames(50, 3);
    expect(Array.from(writeVGM(frames, { title: 'T' }))).toEqual(Array.from(writeVGM(frames, { title: 'T' })));
  });

  it('writes the envelope shape whenever a frame asks, even with the same value, and never otherwise', () => {
    const data = Array.from(writeVGM([f(1, 16, 10), f(1, 16), f(1, 16, 10)]).slice(0x100));
    const shapes = [];
    for (let i = 0; i < data.length;) {
      if (data[i] === 0xa0) { if (data[i + 1] === 13) shapes.push(data[i + 2]); i += 3; } else i += 1;
    }
    expect(shapes).toEqual([10, 10]);
    expect(data.slice(14 * 3)).toEqual([0x63, 0x63, ...W(13, 10), 0x63, 0x66]);
  });

  it('waits: the short commands for 1/50 and 1/60 s, the general one otherwise, and one byte for 16 samples or fewer', () => {
    const waits = (rate, count = 3) => Array.from(writeVGM(Array.from({ length: count }, () => f(1, 2)), { rate }).slice(0x100 + 13 * 3));
    expect(waits(50)).toEqual([0x63, 0x63, 0x63, 0x66]);
    expect(waits(60)).toEqual([0x62, 0x62, 0x62, 0x66]);
    expect(waits(100)).toEqual([0x61, 441 & 255, 441 >> 8, 0x61, 441 & 255, 441 >> 8, 0x61, 441 & 255, 441 >> 8, 0x66]);
    expect(waits(4410)).toEqual([0x79, 0x79, 0x79, 0x66]);              // 10 samples: 0x70 + 10 - 1
    expect(waits(44100)).toEqual([0x70, 0x70, 0x70, 0x66]);             // 1 sample
    expect(waits(2756.25)).toEqual([0x7f, 0x7f, 0x7f, 0x66]);           // 16 samples
    expect(waits(1, 1)).toEqual([0x61, 44100 & 255, 44100 >> 8, 0x66]); // the longest: one second
  });

  it('a rate that does not divide 44,100 does not drift: the Pentagon\'s 48.83 a second over ten minutes', () => {
    const count = 29298;                                                // C: 600 s x 48.83
    const frames = Array.from({ length: count }, () => f(1, 2));
    const bytes = writeVGM(frames, { rate: 48.83 });
    const total = Math.round(count * 44100 / 48.83);
    expect(get32(bytes, 0x18)).toBe(total);
    expect(get32(bytes, 0x24)).toBe(49);                                // the field holds whole Hz
    // Every wait is 903 or 904 samples, and they add up to the total.
    let sum = 0;
    const seen = new Set();
    for (let i = 0x100 + 13 * 3; bytes[i] !== 0x66; i += 3) {
      expect(bytes[i]).toBe(0x61);
      const n = bytes[i + 1] | (bytes[i + 2] << 8);
      seen.add(n);
      sum += n;
    }
    expect([...seen].sort()).toEqual([903, 904]);
    expect(sum).toBe(total);
  });

  it('with no loop asked for, the loop fields are 0', () => {
    const bytes = writeVGM([f(1, 2), f(3, 4)]);
    expect(get32(bytes, 0x1c)).toBe(0);
    expect(get32(bytes, 0x20)).toBe(0);
  });

  it('a loop: the loop frame writes every register again, and the header points at its first command', () => {
    const bytes = writeVGM([f(1, 2), f(1, 2), f(1, 3), f(1, 2)], { loopFrame: 2 });
    const data = Array.from(bytes.slice(0x100));
    const full = (r0, r8) => [...W(0, r0), ...W(1, 0), ...W(2, 0), ...W(3, 0), ...W(4, 0), ...W(5, 0), ...W(6, 0), ...W(7, 0), ...W(8, r8), ...W(9, 0), ...W(10, 0), ...W(11, 0), ...W(12, 0)];
    expect(data).toEqual([
      ...full(1, 2), 0x63,
      0x63,                             // frame 1: nothing changed
      ...full(1, 3), 0x63,              // frame 2, where the loop returns: everything, because the chip
      ...W(8, 2), 0x63,                 //   then holds what frame 3 left, not what frame 1 left
      0x66,
    ]);
    expect(get32(bytes, 0x1c) + 0x1c).toBe(0x100 + 13 * 3 + 1 + 1);
    expect(get32(bytes, 0x20)).toBe(2 * 882);
    expect(get32(bytes, 0x18)).toBe(4 * 882);
    // Looping to the very start.
    const start = writeVGM([f(1, 2), f(1, 3)], { loopFrame: 0 });
    expect(get32(start, 0x1c) + 0x1c).toBe(0x100);
    expect(get32(start, 0x20)).toBe(2 * 882);
  });

  it('names the chip: AY unless YM is asked for', () => {
    expect(writeVGM([f(1, 2)])[0x78]).toBe(0x00);
    expect(writeVGM([f(1, 2)], { chipType: 'AY' })[0x78]).toBe(0x00);
    expect(writeVGM([f(1, 2)], { chipType: 'YM' })[0x78]).toBe(0x10);
    expect(get32(writeVGM([f(1, 2)], { clock: 1750000 }), 0x74)).toBe(1750000);
  });

  it('no texts given: no tag at all, so nothing is put into a song that was not asked for', () => {
    const bytes = writeVGM([f(1, 2)]);
    expect(get32(bytes, 0x14)).toBe(0);
    expect(bytes[bytes.length - 1]).toBe(0x66);
    expect(get32(bytes, 0x04)).toBe(bytes.length - 4);
  });

  it('texts go in a GD3 tag after the music: eleven texts, two bytes a character, each ended by a zero', () => {
    const bytes = writeVGM([f(1, 2)], { title: 'Ti', author: 'Au', game: 'G', system: 'S', date: '2026', converter: 'C', notes: 'N' });
    const at = get32(bytes, 0x14) + 0x14;
    expect(bytes[at - 1]).toBe(0x66);
    const body = [
      ...utf16('Ti'), 0, 0, 0, 0,                   // track name, then the same in Japanese (empty)
      ...utf16('G'), 0, 0, 0, 0,                    // game
      ...utf16('S'), 0, 0, 0, 0,                    // system
      ...utf16('Au'), 0, 0, 0, 0,                   // author
      ...utf16('2026'), 0, 0,                       // date
      ...utf16('C'), 0, 0,                          // who converted it
      ...utf16('N'), 0, 0,                          // notes
    ];
    expect(Array.from(bytes.slice(at))).toEqual([...ascii('Gd3 '), 0x00, 0x01, 0x00, 0x00, ...le32(body.length), ...body]);
    expect(get32(bytes, 0x04)).toBe(bytes.length - 4);
  });

  it('keeps texts in any alphabet, and leaves out only a zero, saying so', () => {
    const r = exportVGM([f(1, 2)], { title: 'Café ♫ 日本', author: 'A\u0000B' });
    expect(r.warnings).toEqual(['A text held a character that a VGM file cannot hold. It is left out.']);
    expect(r.notes).toEqual([{ id: 'text-character', values: {} }]);
    const back = importVGM(r.bytes);
    expect(back.title).toBe('Café ♫ 日本');
    expect(back.author).toBe('AB');
    expect(exportVGM([f(1, 2)], { title: 'Plain' }).warnings).toEqual([]);
  });

  it('no frames at all is a header and the end mark', () => {
    const bytes = writeVGM([]);
    expect(bytes.length).toBe(0x101);
    expect(get32(bytes, 0x18)).toBe(0);
    expect(importVGM(bytes)).toMatchObject({ ok: true, frames: [], loopFrame: null, warnings: [] });
  });

  it('takes plain lists as well as byte arrays, and does not change them', () => {
    const frames = [f(1, 2), Uint8Array.from(f(3, 4))];
    const copy = asLists(frames);
    writeVGM(frames);
    expect(asLists(frames)).toEqual(copy);
  });

  it('refuses what cannot be written, and says why', () => {
    expect(exportVGM(null)).toEqual({ ok: false, error: 'There are no register frames to write.' });
    expect(exportVGM([[1, 2, 3]]).error).toContain('14 register values');
    expect(exportVGM([f(1, 2)], { clock: 0 }).ok).toBe(false);
    expect(exportVGM([f(1, 2)], { clock: 0x40000000 }).ok).toBe(false);   // that bit means "two chips"
    expect(exportVGM([f(1, 2)], { clock: 1.5 }).ok).toBe(false);
    expect(exportVGM([f(1, 2)], { rate: 0 }).ok).toBe(false);
    expect(exportVGM([f(1, 2)], { rate: 0.5 }).ok).toBe(false);           // a frame would not fit one wait
    expect(exportVGM([f(1, 2)], { rate: 44101 }).ok).toBe(false);         // a frame would be less than a sample
    expect(exportVGM([f(1, 2)], { rate: 'fast' }).ok).toBe(false);
    expect(exportVGM([f(1, 2)], { loopFrame: 1 }).error).toBe('The loop frame must be one of the frames of the music.');
    expect(exportVGM([f(1, 2)], { loopFrame: -1 }).ok).toBe(false);
    expect(exportVGM([], { loopFrame: 0 }).ok).toBe(false);
    expect(exportVGM([f(1, 2)], { chipType: 'SID' }).error).toBe('The chip type must be AY or YM.');
    expect(() => writeVGM([[1, 2, 3]])).toThrow('14 register values');
  });
});

describe('reading what the app writes', () => {
  for (const rate of [50, 60, 48.83, 50.02, 100, 7, 1000, 44100]) {
    it(`300 random frames at ${rate} a second come back the same, with clock, chip and loop`, () => {
      const frames = randomFrames(300, 21);
      const r = importVGM(writeVGM(frames, { rate, clock: 1750000, chipType: 'YM', loopFrame: 123 }), { rate });
      expect(r.ok).toBe(true);
      expect(r.frames.length).toBe(300);
      expect(asLists(r.frames)).toEqual(asLists(frames));
      expect(r).toMatchObject({ version: '1.70', clock: 1750000, chipType: 'YM', loopFrame: 123, second: null, otherChips: false, crowded: 0, warnings: [] });
    });
  }

  // ENG-011: a song is written at its machine's real frame rate, which the
  // header cannot hold (whole Hz only). The waits carry it, and the reader
  // finds it there without being told.
  for (const [machine, real, whole] of [['a 128K', 3546900 / 70908, 50], ['a Pentagon', 3500000 / 71680, 49]]) {
    it(`a file at the real rate of ${machine} is read back the same without being told the rate`, () => {
      const frames = randomFrames(5000, 21);
      const bytes = writeVGM(frames, { rate: real, loopFrame: 1234 });
      expect(get32(bytes, 0x24)).toBe(whole);
      expect(get32(bytes, 0x18)).toBe(Math.round(5000 * 44100 / real));
      const r = importVGM(bytes);
      expect(r.frames.length).toBe(5000);
      expect(asLists(r.frames)).toEqual(asLists(frames));
      expect(r).toMatchObject({ rateFromWaits: true, rateAssumed: false, loopFrame: 1234, crowded: 0, warnings: [] });
      // Whole samples over 5000 frames give the rate to better than one part in a million.
      expect(Math.abs(r.rate / real - 1)).toBeLessThan(1e-6);
    });
  }

  it('a file at a whole rate is not taken for one: its waits are all one length', () => {
    expect(importVGM(writeVGM(randomFrames(50, 3), { rate: 50 }))).toMatchObject({ rate: 50, rateFromWaits: false });
    expect(importVGM(writeVGM(randomFrames(50, 3), { rate: 60 }))).toMatchObject({ rate: 60, rateFromWaits: false });
  });

  it('the rate comes from the header when it is a whole number', () => {
    const r = importVGM(writeVGM(randomFrames(20, 2), { rate: 60 }));
    expect(r).toMatchObject({ rate: 60, rateAssumed: false });
    expect(r.frames.length).toBe(20);
  });

  it('no loop is no loop; a loop to the start is frame 0', () => {
    expect(importVGM(writeVGM(randomFrames(5, 1))).loopFrame).toBe(null);
    expect(importVGM(writeVGM(randomFrames(5, 1), { loopFrame: 0 })).loopFrame).toBe(0);
    expect(importVGM(writeVGM(randomFrames(5, 1), { loopFrame: 4 })).loopFrame).toBe(4);
  });

  it('readVGM gives the frames, or throws', () => {
    const frames = randomFrames(10, 4);
    expect(asLists(readVGM(writeVGM(frames)))).toEqual(asLists(frames));
    expect(() => readVGM([1, 2, 3])).toThrow('not a VGM file');
  });

  const fixtures = readdirSync('tests/golden/fixtures').filter((x) => x.endsWith('.psg')).map((x) => x.replace('.psg', ''));
  it.each(fixtures)('the fixture song %s, as a reference player recorded it, goes through a VGM file unchanged', (name) => {
    const recorded = readPSG(readFileSync(`tests/golden/fixtures/${name}.psg`));
    const r = importVGM(writeVGM(recorded, { title: name }));
    expect(asLists(r.frames)).toEqual(asLists(recorded));
    expect(r.title).toBe(name);
    expect(r.warnings).toEqual([]);
  });

  const songs = readdirSync('tests/golden/pt3').filter((x) => x.endsWith('.pt3'));
  it.each(songs)('the real song %s: imported, sequenced, written as VGM and read back, every frame is the same', (file) => {
    // A PT3 file is set on the Pentagon; on the 128K it keeps its tempo
    // (core.onMachine, EDT-020) and plays at the 128K's clock.
    const song = App.core.onMachine(importPT3(readFileSync('tests/golden/pt3/' + file)).song, 'ZX128');
    const played = sequenceSong(song);
    const loopFrame = played.loop.carried ? played.loopFrame : null;
    // At the 128K's real frame rate (ENG-011), carried by the waits.
    const real = App.core.rateOf(song);
    expect(real).toBe(3546900 / 70908);
    const bytes = writeVGM(played.frames, { clock: song.target.clock, rate: real, loopFrame, title: song.title, author: song.author });
    const r = importVGM(bytes);
    expect(r.frames.length).toBe(played.frames.length);
    expect(asLists(r.frames)).toEqual(asLists(played.frames));
    expect(r).toMatchObject({ clock: 1773400, rateFromWaits: true, loopFrame, title: song.title, author: song.author, warnings: [] });
    expect(Math.abs(r.rate / real - 1)).toBeLessThan(1e-6);
    expect(get32(bytes, 0x24)).toBe(50);
    expect(get32(bytes, 0x18)).toBe(Math.round(played.frames.length * 44100 / real));
  });

  it('a held note costs one byte a frame: only changes are written', () => {
    const frames = Array.from({ length: 100 }, () => f(10, 15));
    expect(writeVGM(frames).length).toBe(0x100 + 13 * 3 + 100 + 1);
  });
});

describe('reading files made elsewhere', () => {
  const two = [...W(0, 10), ...W(8, 15), 0x63, ...W(0, 20), ...W(13, 9), 0x63, 0x66];
  const want = [f(10, 15), f(20, 15, 9)];

  it('a plain file', () => {
    const r = importVGM(vgm(two));
    expect(r).toMatchObject({ ok: true, version: '1.70', clock: 1773400, rate: 50, chipType: 'AY', loopFrame: null, warnings: [] });
    expect(asLists(r.frames)).toEqual(want);
    expect(isVGM(vgm(two))).toBe(true);
  });

  it('version 1.51 with a 128-byte header: the fields a short header lacks count as 0', () => {
    const r = importVGM(vgm(two, { header: 0x80, version: 0x151, type: 0x10 }));
    expect(r).toMatchObject({ ok: true, version: '1.51', chipType: 'YM', warnings: [] });
    expect(asLists(r.frames)).toEqual(want);
  });

  it('a header that stops before the chip type: the chip is taken as AY', () => {
    const r = importVGM(vgm(two, { header: 0x78, version: 0x151 }));
    expect(r).toMatchObject({ ok: true, chipType: 'AY' });
    expect(asLists(r.frames)).toEqual(want);
  });

  it('every chip type the description lists is AY or YM', () => {
    for (const [type, chip] of [[0x00, 'AY'], [0x01, 'AY'], [0x02, 'AY'], [0x03, 'AY'], [0x10, 'YM'], [0x11, 'YM'], [0x12, 'YM'], [0x13, 'YM']]) {
      expect(importVGM(vgm(two, { type })).chipType, 'type ' + type).toBe(chip);
    }
  });

  it('a file with no AY or YM in it is refused: an older version, a header too short, or a clock of 0', () => {
    const other = 'This VGM file holds music for other sound chips, not for the AY or YM.';
    expect(importVGM(vgm(two, { clock: 0 })).error).toBe(other);
    expect(importVGM(vgm(two, { version: 0x150 })).error).toBe(other);       // the chip came in with 1.51
    expect(importVGM(vgm(two, { header: 0x40, version: 0x151 })).error).toBe(other);
  });

  it('steps over every other chip\'s commands by the published lengths', () => {
    const others = [
      [0x30, 1], [0x3f, 1], [0x40, 1, 2], [0x4e, 1, 2], [0x4f, 1], [0x50, 1], [0x51, 1, 2], [0x5f, 1, 2],
      [0x64, 0x62, 1, 2], [0x90, 1, 2, 3, 4], [0x91, 1, 2, 3, 4], [0x92, 1, 2, 3, 4, 5], [0x93, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      [0x94, 1], [0x95, 1, 2, 3, 4], [0xa1, 1, 2], [0xaf, 1, 2], [0xb0, 1, 2], [0xbf, 1, 2], [0xc0, 1, 2, 3], [0xcf, 1, 2, 3],
      [0xd0, 1, 2, 3], [0xdf, 1, 2, 3], [0xe0, 1, 2, 3, 4], [0xff, 1, 2, 3, 4],
      [0x67, 0x66, 0x00, ...le32(5), 0xa0, 0xa0, 0xa0, 0x66, 0x63],           // a data block that looks like commands
      [0x68, 0x66, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    ];
    // Operand bytes are chosen to look like AY writes and waits where they
    // can, so a wrong length shows up as wrong music.
    for (const command of others) {
      const data = [...W(0, 10), ...W(8, 15), ...command, 0x63, ...W(0, 20), ...W(13, 9), 0x63, 0x66];
      const r = importVGM(vgm(data));
      expect(r.ok, 'command ' + command[0].toString(16)).toBe(true);
      expect(asLists(r.frames), 'command ' + command[0].toString(16)).toEqual(want);
      expect(r.otherChips, 'command ' + command[0].toString(16)).toBe(command[0] !== 0x64);
      expect(r.warnings, 'command ' + command[0].toString(16))
        .toEqual(command[0] === 0x64 ? [] : ['The file also holds music for other sound chips. Only the AY or YM part is read.']);
    }
  });

  it('commands 0x40 to 0x4E take one byte in files before version 1.61 and two from then on', () => {
    const data = [...W(0, 10), ...W(8, 15), 0x40, 0x63, 0x63, ...W(0, 20), ...W(13, 9), 0x63, 0x66];
    expect(importVGM(vgm(data, { version: 0x160 })).frames.length).toBe(2);   // 0x40 0x63, then a wait
    expect(importVGM(vgm(data, { version: 0x161 })).frames.length).toBe(1);   // 0x40 0x63 0x63: no wait before the next writes
  });

  it('the YM2612 sample commands 0x80 to 0x8F wait n samples, not n + 1', () => {
    // 882 samples made of 58 x 15 and one of 12; 0x80 waits nothing.
    const waits = [...new Array(58).fill(0x8f), 0x8c, 0x80];
    const r = importVGM(vgm([...W(0, 10), ...W(8, 15), ...waits, ...W(0, 20), ...W(13, 9), 0x63, 0x66]));
    expect(asLists(r.frames)).toEqual(want);
  });

  it('waits of every kind add up: 0x61, 0x62, 0x63 and 0x70 to 0x7F', () => {
    const r = importVGM(vgm([...W(0, 1), 0x61, 0x70, 0x03, 0x7f, 0x7f, 0x62, 0x61, 115, 0, ...W(0, 2), 0x63, 0x66]));
    // 880 + 16 + 16 + 735 + 115 = 1,762 samples: 2 short of two frames of
    // 882, so the second write still falls in frame 1. Then one frame more.
    expect(asLists(r.frames).map((x) => x[0])).toEqual([1, 2, 2]);
    // Two samples more and it falls on frame 2.
    const later = importVGM(vgm([...W(0, 1), 0x61, 0x70, 0x03, 0x7f, 0x7f, 0x62, 0x61, 117, 0, ...W(0, 2), 0x63, 0x66]));
    expect(asLists(later.frames).map((x) => x[0])).toEqual([1, 1, 2]);
  });

  it('a command the description gives no length for stops the reading there, and it says which', () => {
    for (const unknown of [0x00, 0x2f, 0x60, 0x65, 0x69, 0x6f, 0x96, 0x9f]) {
      const r = importVGM(vgm([...W(0, 10), ...W(8, 15), 0x63, unknown, ...W(0, 20), 0x63, 0x66]));
      expect(r.ok).toBe(true);
      expect(asLists(r.frames)).toEqual([f(10, 15)]);
      expect(r.warnings).toEqual([`The file holds a command the app does not know (0x${unknown.toString(16).toUpperCase().padStart(2, '0')}). Everything before it is read.`]);
    }
  });

  it('two chips: bit 30 of the clock, and bit 7 of the register picks the second', () => {
    const data = [...W(0, 10), ...W(0x80, 77), ...W(8, 15), ...W(0x88, 3), 0x63, ...W(0x8d, 12), 0x63, 0x66];
    const r = importVGM(vgm(data, { clock: 1773400 + 0x40000000 }));
    expect(r.clock).toBe(1773400);
    expect(asLists(r.frames)).toEqual([f(10, 15), f(10, 15)]);
    expect(asLists(r.second)).toEqual([f(77, 3), f(77, 3, 12)]);
    expect(r.warnings).toEqual([]);
    // The same writes in a file that says it has one chip: they are left out.
    const one = importVGM(vgm(data));
    expect(one.second).toBe(null);
    expect(asLists(one.frames)).toEqual([f(10, 15), f(10, 15)]);
    expect(one.warnings).toEqual(['3 writes are not to a sound register of a chip the file has. They are left out.']);
  });

  it('writes to the chip\'s ports (registers 14 and 15) are left out, and it says so', () => {
    const r = importVGM(vgm([...W(0, 10), ...W(14, 1), ...W(8, 15), 0x63, 0x66]));
    expect(asLists(r.frames)).toEqual([f(10, 15)]);
    expect(r.warnings).toEqual(['1 write is not to a sound register of a chip the file has. It is left out.']);
  });

  it('more than one write to a register within a frame: the last is kept, and it says how many were not', () => {
    const r = importVGM(vgm([...W(8, 1), 0x61, 100, 0, ...W(8, 2), 0x61, 100, 0, ...W(8, 3), 0x61, 682 & 255, 682 >> 8, ...W(8, 4), 0x63, 0x66]));
    expect(asLists(r.frames).map((x) => x[8])).toEqual([3, 4]);
    expect(r.crowded).toBe(2);
    expect(r.warnings).toEqual(['2 chip writes are followed by another to the same register within one frame. Only the last in each frame is kept.']);
    // The envelope shape written twice in a frame counts too.
    const twice = importVGM(vgm([...W(13, 1), ...W(13, 2), 0x63, 0x66]));
    expect(twice.frames[0][13]).toBe(2);
    expect(twice.warnings[0]).toContain('1 chip write is followed');
  });

  it('a shape written as 0xFF is kept to the chip\'s four bits, so it is not taken for "not written"', () => {
    expect(importVGM(vgm([...W(13, 0xff), 0x63, 0x66])).frames[0][13]).toBe(0x0f);
  });

  it('a file that does not give its rate: 60 if every wait is sixtieths of a second, otherwise 50, and it says so', () => {
    const sixty = importVGM(vgm([...W(0, 1), 0x62, ...W(0, 2), 0x61, 1470 & 255, 1470 >> 8, 0x66], { rate: 0 }));
    expect(sixty).toMatchObject({ rate: 60, rateAssumed: true });
    expect(asLists(sixty.frames).map((x) => x[0])).toEqual([1, 2, 2]);
    expect(sixty.warnings).toEqual(['The file does not say how many frames a second it was made for. 60 is assumed.']);
    const fifty = importVGM(vgm(two, { rate: 0 }));
    expect(fifty).toMatchObject({ rate: 50, rateAssumed: true });
    expect(asLists(fifty.frames)).toEqual(want);
    // 22,050 samples is both 25 fiftieths and 30 sixtieths: 50 is kept.
    expect(importVGM(vgm([...W(0, 1), 0x61, 22050 & 255, 22050 >> 8, 0x66], { rate: 0 })).rate).toBe(50);
    expect(importVGM(vgm([0x66], { rate: 0 })).rate).toBe(50);
  });

  it('can be read at a rate the caller gives, whatever the header says', () => {
    const r = importVGM(vgm([...W(0, 1), 0x63, ...W(0, 2), 0x63, 0x66]), { rate: 100 });
    expect(r).toMatchObject({ rate: 100, rateAssumed: false });
    expect(asLists(r.frames).map((x) => x[0])).toEqual([1, 1, 2, 2]);
  });

  it('the loop point becomes the frame it falls in', () => {
    const r = importVGM(vgm([...W(0, 1), 0x63, ...W(0, 2), 0x63, ...W(0, 3), 0x63, 0x66], { loopAt: 4 }));
    expect(r.loopFrame).toBe(1);
    // A loop point at the end mark: the last frame.
    expect(importVGM(vgm([...W(0, 1), 0x63, ...W(0, 2), 0x63, 0x66], { loopAt: 8 })).loopFrame).toBe(1);
  });

  it('reads the GD3 tag, taking the Japanese text where there is no English one, and stops the music at the tag', () => {
    const tag = gd3(['', '日本', 'Game', '', 'ZX Spectrum 128', '', 'Someone', 'ignored', '2026/11', 'Me', 'Line 1\nLine 2']);
    const r = importVGM(vgm([...W(0, 10), ...W(8, 15), 0x63, 0x66], { tag }));
    expect(r).toMatchObject({ title: '日本', game: 'Game', system: 'ZX Spectrum 128', author: 'Someone', date: '2026/11', converter: 'Me', notes: 'Line 1\nLine 2', warnings: [] });
    expect(asLists(r.frames)).toEqual([f(10, 15)]);
    // A tag cut short gives the texts it has.
    const cut = importVGM(vgm([0x66], { tag: tag.slice(0, 24) }));
    expect(cut.ok).toBe(true);
    expect(cut.title).toBe('日本');
    expect(cut.game).toBe('Ga');
  });

  it('a file with no end mark is read all the same, and it says so', () => {
    const r = importVGM(vgm([...W(0, 10), ...W(8, 15), 0x63]));
    expect(asLists(r.frames)).toEqual([f(10, 15)]);
    expect(r.warnings).toEqual(['The file does not end with an end mark. The music is read all the same.']);
  });

  it('a file cut in the middle of a command gives what came before', () => {
    const r = importVGM(vgm([...W(0, 10), ...W(8, 15), 0x63, 0xa0, 0]));
    expect(asLists(r.frames)).toEqual([f(10, 15)]);
    expect(r.warnings).toEqual(['The file ends in the middle of a command. Everything before it is read.']);
  });

  it('writes after the last wait make one more frame', () => {
    const r = importVGM(vgm([...W(0, 1), 0x63, ...W(0, 2), 0x66]));
    expect(asLists(r.frames).map((x) => x[0])).toEqual([1, 2]);
  });

  it('a file that would come to more frames than the app can hold is refused before any are made', () => {
    // 65,535 samples a command: 74.3 frames for 3 bytes.
    const waits = [];
    for (let i = 0; i < 66000; i++) waits.push(0x61, 0xff, 0xff);
    const r = importVGM(vgm([...W(0, 1), ...waits, 0x66]));
    expect(r.ok).toBe(false);
    expect(r.error).toBe('The VGM file is longer than the app can hold (more than 4793490 frames).');
  });
});

describe('what is not a VGM file, and damage', () => {
  it('says what is wrong', () => {
    for (const junk of [null, undefined, 'Vgm ', 42, {}, [], new Uint8Array(0), new Uint8Array(100), Uint8Array.from(ascii('Vgm '))]) {
      expect(importVGM(junk)).toEqual({ ok: false, error: 'The file is not a VGM file.' });
      expect(isVGM(junk)).toBe(false);
    }
    expect(importVGM(Uint8Array.from([0x1f, 0x8b, 8, 0, 0, 0])).error).toBe('This is a compressed VGM file (.vgz), which the app does not read yet.');
    const bad = vgm([0x66]);
    bad[0x34] = 0xff; bad[0x35] = 0xff;
    expect(importVGM(bad).error).toBe('The VGM file\'s header is damaged: the music does not start inside the file.');
  });

  it('never throws, whatever is cut off or changed', () => {
    const good = writeVGM(randomFrames(40, 5), { title: 'Title', author: 'Author', loopFrame: 7 });
    for (let n = 0; n <= good.length; n += 1) {
      const r = importVGM(good.slice(0, n));
      expect(typeof r.ok, `cut at ${n}`).toBe('boolean');
    }
    const r = rng(12);
    for (let i = 0; i < 3000; i++) {
      const b = Uint8Array.from(good);
      const changes = 1 + Math.floor(r() * 4);
      for (let c = 0; c < changes; c++) b[Math.floor(r() * b.length)] = Math.floor(r() * 256);
      const out = importVGM(b);
      expect(typeof out.ok, `try ${i}`).toBe('boolean');
      if (out.ok) expect(Array.isArray(out.frames)).toBe(true);
      else expect(typeof out.error).toBe('string');
    }
  });

  it('random bytes after a good header never throw either', () => {
    const r = rng(13);
    for (let i = 0; i < 500; i++) {
      const data = Array.from({ length: 200 }, () => Math.floor(r() * 256));
      const out = importVGM(vgm(data));
      expect(typeof out.ok).toBe('boolean');
    }
  });
});
