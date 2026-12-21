// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-002, ENG-008. Spec: docs/04-file-formats.md, "PSG". The PSG reader
// and writer beyond the main PSG test: exact bytes, the envelope shape
// register, every marker, files from other tools, damaged files, and real
// songs through the whole chain.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { readFileSync, readdirSync } = require('node:fs');
const { randomFrames, toneFrame, rng } = require('../../helpers/frames.js');
const App = load('src/formats/psg.js');
const { isPSG, importPSG, exportPSG, readPSG, writePSG } = App.formats;
const { sequenceSong } = App.core;

const HEADER = [0x50, 0x53, 0x47, 0x1a, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const file = (body) => Uint8Array.from([...HEADER, ...body]);
const asLists = (frames) => frames.map((f) => Array.from(f));
const NO = 0xff;
// A frame with registers 0 and 8 set, the rest 0, and the envelope shape as given.
const f = (r0, r8, shape = NO) => [r0, 0, 0, 0, 0, 0, 0, 0, r8, 0, 0, 0, 0, shape];

describe('writing', () => {
  it('writes the 16-byte header, every register of the first frame, then only what changes', () => {
    const bytes = writePSG([f(10, 15), f(10, 12), f(10, 12)]);
    expect(Array.from(bytes)).toEqual([
      ...HEADER,
      // frame 0: registers 0 to 12, whatever they hold
      0, 10, 1, 0, 2, 0, 3, 0, 4, 0, 5, 0, 6, 0, 7, 0, 8, 15, 9, 0, 10, 0, 11, 0, 12, 0, 0xff,
      // frame 1: only register 8 changed
      8, 12, 0xff,
      // frame 2: nothing changed
      0xff,
      0xfd,
    ]);
  });

  it('writes the envelope shape whenever a frame asks, even with the same value, and never otherwise', () => {
    const bytes = writePSG([f(1, 16, 8), f(1, 16), f(1, 16, 8), f(1, 16, 8)]);
    const body = Array.from(bytes.slice(16 + 26));       // after the first frame's thirteen writes
    expect(body).toEqual([13, 8, 0xff, /* frame 1: no shape */ 0xff, /* frame 2 */ 13, 8, 0xff, /* frame 3 */ 13, 8, 0xff, 0xfd]);
  });

  it('an empty list of frames is a header and the end mark', () => {
    expect(Array.from(writePSG([]))).toEqual([...HEADER, 0xfd]);
    expect(readPSG(writePSG([]))).toEqual([]);
  });

  it('takes plain lists as well as byte arrays, and does not change them', () => {
    const frames = [f(1, 2), f(3, 4)];
    const copy = JSON.stringify(frames);
    expect(Array.from(writePSG(frames))).toEqual(Array.from(writePSG(frames.map((x) => Uint8Array.from(x)))));
    expect(JSON.stringify(frames)).toBe(copy);
  });

  it('refuses frames that are not 14 values, without throwing; writePSG throws', () => {
    expect(exportPSG([[1, 2, 3]])).toEqual({ ok: false, error: 'Frame 0 does not hold 14 register values.' });
    expect(exportPSG('frames').ok).toBe(false);
    expect(exportPSG(null).ok).toBe(false);
    expect(() => writePSG([[1, 2, 3]])).toThrow('14 register values');
    expect(exportPSG([f(1, 2)])).toMatchObject({ ok: true, warnings: [] });
  });
});

describe('reading', () => {
  it('registers keep their values from frame to frame', () => {
    const frames = readPSG(file([0, 10, 8, 15, 0xff, 8, 12, 0xff, 0xff, 0xfd]));
    expect(asLists(frames)).toEqual([f(10, 15), f(10, 12), f(10, 12)]);
  });

  it('the envelope shape belongs only to the frame it was written on', () => {
    const frames = readPSG(file([13, 8, 0xff, 0xff, 13, 8, 0xff, 13, 0, 0xff, 0xfd]));
    expect(frames.map((x) => x[13])).toEqual([8, NO, 8, 0]);
  });

  it('0xFE n is n x 4 more frames with nothing changed', () => {
    expect(readPSG(file([0, 7, 0xff, 0xfe, 3, 0xfd])).length).toBe(1 + 12);
    expect(readPSG(file([0xfe, 0, 0, 7, 0xff, 0xfd])).length).toBe(1);        // n = 0 adds nothing
    const frames = readPSG(file([0, 7, 0xff, 0xfe, 1, 0, 9, 0xff, 0xfd]));
    expect(frames.map((x) => x[0])).toEqual([7, 7, 7, 7, 7, 9]);
  });

  it('writes read before a skip, with no end of frame between, land on the first skipped frame', () => {
    const frames = readPSG(file([0, 7, 13, 10, 0xfe, 1, 0xfd]));
    expect(frames.map((x) => [x[0], x[13]])).toEqual([[7, 10], [7, NO], [7, NO], [7, NO]]);
  });

  it('stops at the end mark and ignores anything after it', () => {
    expect(readPSG(file([0, 1, 0xff, 0xfd, 0, 2, 0xff, 0, 3, 0xff])).length).toBe(1);
  });

  it('a file with no end mark ends at its last byte', () => {
    expect(readPSG(file([0, 1, 0xff, 0, 2, 0xff])).map((x) => x[0])).toEqual([1, 2]);
  });

  it('writes after the last end of frame make one more frame', () => {
    expect(readPSG(file([0, 1, 0xff, 0, 2])).map((x) => x[0])).toEqual([1, 2]);
    expect(readPSG(file([0, 1, 0xff, 0, 2, 0xfd])).map((x) => x[0])).toEqual([1, 2]);
  });

  it('says which way the file marks its frames', () => {
    expect(importPSG(file([0, 5, 0xff, 0xfd])).frameMarks).toBe('end');
    expect(importPSG(file([0xff, 0, 5, 0xfd])).frameMarks).toBe('start');
    expect(importPSG(file([0xfe, 1, 0, 5, 0xff, 0xfd])).frameMarks).toBe('end');     // only 0xFF first counts
    expect(importPSG(file([])).frameMarks).toBe('end');
    expect(importPSG(writePSG([f(1, 2)])).frameMarks).toBe('end');
  });
});

describe('reading a file that begins with a frame mark: the marks start frames', () => {
  it('has no empty frame in front, and the last mark makes a last frame', () => {
    const frames = readPSG(file([0xff, 0, 5, 0xff, 0xfd]));
    expect(frames.map((x) => x[0])).toEqual([5, 5]);
    expect(readPSG(file([0xff, 0, 5, 0xff, 0, 6, 0xff])).map((x) => x[0])).toEqual([5, 6, 6]);   // no end mark
    expect(readPSG(file([0xff, 0xfd])).length).toBe(1);
    expect(readPSG(file([0xff])).length).toBe(1);
  });

  it('0xFE n starts n x 4 frames: the writes that follow land on the last of them', () => {
    // The shape of a reference player's file: a note held for 12 frames, another for 12.
    const frames = readPSG(file([0xff, 0, 0xdf, 8, 15, 0xfe, 3, 0, 0x7b, 0xfe, 2, 0xff, 0xff, 0xff]));
    expect(frames.length).toBe(24);
    expect(frames.map((x) => x[0])).toEqual([...Array(12).fill(0xdf), ...Array(12).fill(0x7b)]);
    expect(frames.every((x) => x[8] === 15)).toBe(true);
    expect(readPSG(file([0xff, 0, 1, 0xfe, 0, 0, 2, 0xfd])).map((x) => x[0])).toEqual([2]);    // n = 0 starts nothing
  });

  it('the envelope shape belongs to the frame whose mark it follows', () => {
    const frames = readPSG(file([0xff, 13, 8, 0xff, 0xff, 13, 8, 0xfe, 1, 13, 0, 0xfd]));
    expect(frames.map((x) => x[13])).toEqual([8, NO, 8, NO, NO, NO, 0]);
  });

  it('gives exactly the frames that went in, for random streams written both ways', () => {
    const frames = randomFrames(200, 21);
    const startForm = [];
    const last = new Array(13).fill(-1);
    for (const fr of frames) {
      startForm.push(0xff);
      for (let r = 0; r < 13; r++) if (fr[r] !== last[r]) { startForm.push(r, fr[r]); last[r] = fr[r]; }
      if (fr[13] !== NO) startForm.push(13, fr[13]);
    }
    const viaStart = importPSG(file(startForm));
    const viaEnd = importPSG(writePSG(frames));
    expect(viaStart.frameMarks).toBe('start');
    expect(viaStart.frames.length).toBe(200);
    expect(asLists(viaStart.frames)).toEqual(asLists(frames));
    expect(asLists(viaStart.frames)).toEqual(asLists(viaEnd.frames));
  });

  it('a file cut off in the middle of a write still gives its frames', () => {
    const r = importPSG(file([0xff, 0, 1, 0xff, 8]));
    expect(r.frames.map((x) => x[0])).toEqual([1, 1]);
    expect(r.warnings[0]).toContain('register write');
  });
});

describe('reading: faults', () => {

  it('leaves out writes to the chip\'s ports (registers 14 and up), and says so', () => {
    const r = importPSG(file([14, 0xaa, 0, 5, 15, 0xbb, 0xff, 0xfd]));
    expect(r.ok).toBe(true);
    expect(asLists(r.frames)).toEqual([f(5, 0)]);
    expect(r.warnings.length).toBe(1);
    expect(r.warnings[0]).toContain('2 write(s)');
  });

  it('a file cut off in the middle of a write or a skip mark is read up to there, and says so', () => {
    const write = importPSG(file([0, 1, 0xff, 8]));
    expect(write.frames.map((x) => x[0])).toEqual([1]);
    expect(write.warnings[0]).toContain('register write');
    const skip = importPSG(file([0, 1, 0xff, 0xfe]));
    expect(skip.frames.length).toBe(1);
    expect(skip.warnings[0]).toContain('skip frames');
  });

  it('a header with nothing after it holds no frames, and says so', () => {
    const r = importPSG(file([]));
    expect(r).toMatchObject({ ok: true, frames: [] });
    expect(r.warnings).toEqual(['The file holds no frames.']);
    expect(importPSG(file([0xfd])).warnings).toEqual([]);
  });

  it('recognises a PSG file and refuses anything else, without throwing; readPSG throws', () => {
    expect(isPSG(file([0xfd]))).toBe(true);
    expect(isPSG(Uint8Array.from(HEADER.slice(0, 10)))).toBe(false);          // shorter than the header
    expect(isPSG(Uint8Array.from([0x50, 0x53, 0x47, 0x00, ...HEADER.slice(4)]))).toBe(false);
    expect(isPSG(null)).toBe(false);
    for (const junk of [null, undefined, 'PSG\x1a' + ' '.repeat(20), 42, new Uint8Array(40), readFileSync('tests/golden/pt3/moonlight.pt3')]) {
      expect(importPSG(junk)).toEqual({ ok: false, error: 'The file is not a PSG register stream.' });
    }
    expect(() => readPSG(new Uint8Array(40))).toThrow('not a PSG');
    expect(importPSG(Array.from(file([0, 3, 0xff, 0xfd]))).frames.length).toBe(1);   // a plain list of bytes is fine
  });

  it('500 real files with random bytes changed never crash the reader', () => {
    const good = writePSG(randomFrames(60, 9));
    const random = rng(77);
    for (let n = 0; n < 500; n++) {
      const copy = Uint8Array.from(good);
      for (let k = 0; k < 4; k++) copy[Math.floor(random() * copy.length)] = Math.floor(random() * 256);
      const r = importPSG(copy);
      expect(typeof r.ok).toBe('boolean');
      if (r.ok) for (const frame of r.frames) expect(frame.length).toBe(14);
    }
  });
});

describe('a file that asks for more frames than can be held', () => {
  // Each "skip" mark (0xFE n) makes n x 4 frames from two bytes, so a small
  // file can ask for a great many.
  const skips = (count) => { const body = []; for (let i = 0; i < count; i++) body.push(0xfe, 0xff); return file(body); };

  it('is refused with a clear sentence, quickly, however small the file is', () => {
    // 10,000 marks of 1,020 frames: 10,200,000 frames from a 20 kB file [C: 10,000 x 255 x 4].
    const small = skips(10000);
    expect(small.length).toBe(20016);
    const started = Date.now();
    const r = importPSG(small);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/longer than the app can hold/);
    expect(Date.now() - started).toBeLessThan(3000);
    expect(() => readPSG(small)).toThrow(/longer than the app can hold/);
  });

  it('the limit is the same 64 MB of register data the other readers allow', () => {
    expect(App.formats.PSG_MOST_FRAMES).toBe(Math.floor(64 * 1024 * 1024 / 14));
  });

  it('a file with marks at the start of frames is held to the same limit', () => {
    const body = [0xff];
    for (let i = 0; i < 10000; i++) body.push(0xfe, 0xff);
    expect(importPSG(file(body)).ok).toBe(false);
  });

  it('a long but ordinary file still reads', () => {
    // 100 marks: 102,000 frames, about 34 minutes at 50 a second [C: 100 x 1,020; 102,000 / 50 / 60].
    const r = importPSG(skips(100));
    expect(r.ok).toBe(true);
    expect(r.frames.length).toBe(102000);
  });
});

describe('round trips', () => {
  it('all 14 registers of every frame survive, including which frames write the envelope shape', () => {
    const frames = randomFrames(300, 5);
    expect(asLists(readPSG(writePSG(frames)))).toEqual(asLists(frames));
  });

  it('a second trip gives the same bytes', () => {
    const once = writePSG(randomFrames(100, 6));
    expect(Array.from(writePSG(readPSG(once)))).toEqual(Array.from(once));
  });

  const fixtures = readdirSync('tests/golden/fixtures').filter((x) => x.endsWith('.song.json'));
  it.each(fixtures)('the fixture song %s: sequenced, written as PSG and read back, every frame is the same', (name) => {
    const frames = sequenceSong(require('../../helpers/song-held.js').held(global.App.core, JSON.parse(readFileSync('tests/golden/fixtures/' + name, 'utf8')))).frames;
    const bytes = writePSG(frames);
    expect(asLists(readPSG(bytes))).toEqual(asLists(frames));
    // Writing only what changes keeps it small: well under 14 bytes a frame.
    expect(bytes.length).toBeLessThan(16 + frames.length * 14);
  });

  it('a real PT3 song: imported, sequenced, written as PSG and read back, every frame is the same', () => {
    const { parsePT3 } = load('src/formats/pt3.js').formats;
    const frames = sequenceSong(parsePT3(readFileSync('tests/golden/pt3/moonlight.pt3'))).frames;
    expect(frames.length).toBe(7680);
    const bytes = writePSG(frames);
    expect(asLists(readPSG(bytes))).toEqual(asLists(frames));
  });

  it('a held note costs one byte a frame', () => {
    const held = writePSG(Array.from({ length: 501 }, () => toneFrame(252)));
    expect(held.length).toBe(16 + 26 + 501 + 1);         // header, first frame's writes, an end mark per frame, end of music
  });
});
