// SPDX-License-Identifier: GPL-3.0-or-later
// The song bar on the listening tape's screen (EXP-015, board desktop-216c
// variant A, the shape of desktop-216d way 3): the .tap loads the standard
// screen as SCREEN$, with the bar's colours, centre line, total length and
// 0:00 drawn in, and the player's program calls the bar's routine
// (src/players/bar.asm) once a frame. Run in the test-only Spectrum on the
// 128K and the Pentagon: no colour is ever written after the start; at three
// moments the bar's pixels and the time played are what the song's shape
// and the frames played say; the chip is written exactly as by the same tape
// without the bar; the slowest frame stays inside the frame; the stack goes
// no deeper than the .tap's floor allows; the game exports are unchanged
// byte for byte. Three pictures of the screen are saved for review.
// REQ: EXP-015, EXP-008, EXP-004, ENG-010, ENG-011.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const z80 = require('../helpers/z80-harness.js');
const { pt3, fixture } = require('../helpers/golden-songs.js');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const { reviewDir } = require('../helpers/review-dir.js');

const App = load('src/ui/strings.js');
load('src/identity.js');
load('src/ui/strings-en.js');
load('src/ui/strings-export-en.js');
load('src/formats/game.js');
load('src/formats/tape.js');
const F = App.formats;
const core = App.core;
const t = App.ui.t;
const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };
const TARGETS = ['ZX128', 'PENTAGON'];

// The bar's digits and colon, from its own source (the data the screen is drawn with).
const BAR_SRC = F.z80asm.assemble(App.players.sources.bar, { defines: {} });
const glyphAt = (label) => Array.from(BAR_SRC.bytes.subarray(BAR_SRC.labels[label] - BAR_SRC.origin, BAR_SRC.labels[label] - BAR_SRC.origin + 7));
const FONT = Array.from({ length: 10 }, (_, d) => Array.from(BAR_SRC.bytes.subarray(BAR_SRC.labels.font - BAR_SRC.origin + 7 * d, BAR_SRC.labels.font - BAR_SRC.origin + 7 * d + 7)));
const COLON = glyphAt('colon');

// The screen, as the test reads it: a pixel's byte and bit.
const pixelAt = (x, y) => ((y & 0xc0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | (x >> 3);
const lit = (scr, x, y) => (scr[pixelAt(x, y)] >> (7 - (x & 7))) & 1;

// The pixels of a time, m:ss or mm:ss, drawn from x on rows 116 to 122: a set of 'x,y'.
function timePixels(seconds, long, x) {
  const m = Math.floor(seconds / 60);
  const ss = seconds % 60;
  const text = (long && m < 10 ? '0' : '') + m + ':' + String(ss).padStart(2, '0');
  const out = new Set();
  for (const ch of text) {
    const g = ch === ':' ? COLON : FONT[Number(ch)];
    g.forEach((row, k) => { for (let b = 0; b < 8; b++) if (row & (0x80 >> b)) out.add((x + b) + ',' + (116 + k)); });
    x += ch === ':' ? 4 : 6;
  }
  return out;
}
const pixelsIn = (scr, x0, x1, y0, y1) => {
  const out = new Set();
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (lit(scr, x, y)) out.add(x + ',' + y);
  return out;
};
const sameSet = (a, b) => a.size === b.size && [...a].every((k) => b.has(k));

// What the bar shows after c calls of the routine, worked out here from the
// shape, the song's frames and the two clocks' pairs: the columns drawn this
// time through the song and the time played.
function expected(bar, c) {
  const { add: a, cmp: b } = bar.columns;
  const D = c ? Math.ceil((a * c) / b) : 0;                // columns due so far
  const shown = D ? ((D - 1) % 174) + 1 : 0;
  const resets = D ? Math.floor((D - 1) / 174) : 0;
  const since = resets ? c - (Math.floor((174 * resets * b) / a) + 1) + 1 : c;
  const seconds = Math.floor((bar.seconds.add * since) / bar.seconds.cmp);
  const bars = new Set();
  for (let x = 41; x <= 214; x++) bars.add(x + ',119');
  for (let i = 0; i < shown; i++) {
    const h = bar.heights[i];
    for (let y = 120 - h; y <= 119 + h; y++) bars.add((41 + i) + ',' + y);
  }
  return { bars, seconds, shown };
}

// Runs a .tap, keeping the screen after every frame (its 6,912 bytes) and
// how many times the bar's routine has been called by then.
function runWithScreens(r, target, frames) {
  const screens = [];
  const calls = [];
  const run = z80.runTap(r.bytes, { model: MODEL[target], frames, lowestStack: true, countAt: r.bar.at,
    onFrame: (m, n, count) => { screens.push(Uint8Array.from(m.bank(5).subarray(0, 6912))); calls.push(count); } });
  return { run, screens, calls };
}
// The first frame of the music (the frame of Play's first call), as
// tests/players/player.test.js finds it: a packed tape unpacks first.
function firstFrame(run, packed) {
  let f = 0;
  while (f < run.frameWrites.length && !run.frameWrites[f].length) f++;
  const w = run.frameWrites[f] || [];
  if (packed && w.slice(-4).map((x) => x.reg + ':' + x.value).join(' ') === '7:63 8:0 9:0 10:0') f++;
  return f;
}

// A song that plays once (no loop point).
function once(song) {
  const s = JSON.parse(JSON.stringify(song));
  core.setPlaysOnce(s, true);
  return s;
}
// A stream long enough for the memory banks (as tests/players/player.test.js makes one).
function longStream() {
  const song = core.createSong({ rows: 64, speed: 1 });
  const { rng } = require('../helpers/frames.js');
  const next = rng(9);
  for (let p = 1; p < 40; p++) song.patterns.push(JSON.parse(JSON.stringify(song.patterns[0])));
  song.positions = Array.from({ length: 40 }, (_, i) => i);
  song.patterns.forEach((pat) => core.positionCells(pat).forEach((list) => {
    for (let r = 0; r < 64; r++) list[r] = { note: 24 + Math.floor(next() * 90), volume: 1 + Math.floor(next() * 15), noise: Math.floor(next() * 32) };
  }));
  song.parts = [{ id: 'p1', name: 'x', priority: 0 }];
  require('../helpers/song-held.js').held(core, song);
  return song;
}

const CASES = [
  // a looping song shorter than 174 frames once through: several columns a frame
  ['tones (loops, 96 frames once)', () => fixture('tones'), {}],
  ['summer.pt3 (compact)', () => pt3('summer.pt3'), { form: 'compact' }],
  ['summer.pt3 (stream)', () => pt3('summer.pt3'), { form: 'stream' }],
  ['moonlight.pt3, played once', () => once(pt3('moonlight.pt3')), {}],
  ['a stream in the memory banks', longStream, {}],
  ['the song apart at 50,000 (Pro placement)', () => pt3('summer.pt3'), { songAddress: 50000 }]
];

describe('the tape: the screen loaded as SCREEN$ before the code, then the code with the bar after it', () => {
  it('the loader is CLEAR, LOAD "" SCREEN$, LOAD "" CODE, RANDOMIZE USR; the screen is the picture with the bar drawn in, nothing else changed', () => {
    const picture = App.presets.tapeScreen();
    expect(picture.length).toBe(6912);
    for (const target of TARGETS) {
      const r = F.exportTap(pt3('summer.pt3'), { target, name: 'x' });
      const blocks = z80.readTap(r.bytes);
      expect(z80.readBasic(blocks[1].data).map((s) => s.op)).toEqual(['CLEAR', 'LOADSCREEN', 'LOADCODE', 'USR']);
      const h = z80.readHeader(blocks[2]);
      expect([h.type, h.length, h.param1]).toEqual([3, 6912, 16384]);
      const scr = blocks[3].data;
      // outside character rows 14 and 15 (pixel rows 112 to 127), the picture as it is
      for (let y = 0; y < 192; y++) {
        if (y >= 112 && y < 128) continue;
        for (let x = 0; x < 256; x += 8) expect(scr[pixelAt(x, y)], 'pixel byte ' + x + ',' + y).toBe(picture[pixelAt(x, y)]);
      }
      for (let i = 0; i < 768; i++) if (i < 14 * 32 || i >= 16 * 32) expect(scr[6144 + i]).toBe(picture[6144 + i]);
      // rows 14 and 15: bright white, black, bright blue, black, white, all on black
      for (const row of [14, 15]) {
        const at = (c) => scr[6144 + row * 32 + c];
        for (let c = 0; c <= 3; c++) expect(at(c)).toBe(0x47);
        expect(at(4)).toBe(0);
        for (let c = 5; c <= 26; c++) expect(at(c)).toBe(0x41);
        expect(at(27)).toBe(0);
        for (let c = 28; c <= 31; c++) expect(at(c)).toBe(0x07);
      }
      // the centre line, 0:00 and the total length (rounded up), and nothing else
      const want = new Set([...timePixels(0, false, 7), ...timePixels(r.bar.total, false, 227)]);
      for (let x = 41; x <= 214; x++) want.add(x + ',119');
      expect(sameSet(pixelsIn(scr, 0, 255, 112, 127), want)).toBe(true);
      // summer.pt3 once through: 4,334 frames on the 128K, 4,224 on the Pentagon, 1:27 on both
      expect(r.bar.total).toBe(87);
      // the code block: the player, its song data, then the bar, its shape two heights a byte
      const plain = F.exportTap(pt3('summer.pt3'), { target, name: 'x', pack: false });
      const code = z80.readTap(plain.bytes)[5].data;
      expect(z80.readHeader(z80.readTap(plain.bytes)[4]).param1).toBe(plain.spectrum.origin);
      expect(code.length).toBe(plain.bar.at + plain.bar.size - plain.spectrum.origin);
      const shapeAt = plain.bar.labels.shape - plain.spectrum.origin;
      for (let i = 0; i < 174; i++) expect((code[shapeAt + (i >> 1)] >> (4 * (i & 1))) & 15).toBe(plain.bar.heights[i]);
    }
  });

  it('the .tzx is the same tape: the screen block and the bar ride along unchanged', () => {
    const tap = F.exportTap(pt3('summer.pt3'), { target: 'ZX128', name: 'x' }).bytes;
    const blocks = F.tapeBlocks(tap);
    expect(blocks.length).toBe(6);
    const tzx = F.tzxFromTap(tap);
    expect(tzx.length).toBe(10 + tap.length + 3 * blocks.length);
    // the screen's two blocks, third and fourth, as in the .tap
    let at = 10;
    for (let i = 0; i < 4; i++) {
      const len = tzx[at + 3] | (tzx[at + 4] << 8);
      if (i === 3) expect(Array.from(tzx.subarray(at + 5, at + 5 + len))).toEqual(Array.from(blocks[3]));
      at += 5 + len;
    }
  });

  it('the clocks: 174 columns over the song\'s frames played once; the seconds by each machine\'s own frame rate', () => {
    const z = F.exportTap(pt3('summer.pt3'), { target: 'ZX128' }).bar;
    const p = F.exportTap(pt3('summer.pt3'), { target: 'PENTAGON' }).bar;
    expect([z.columns.add, z.columns.cmp, z.frames]).toEqual([174, 4334, 4334]);
    expect([p.columns.add, p.columns.cmp, p.frames]).toEqual([174, 4224, 4224]);
    // 3,546,900 / 70,908 frames a second on the 128K: 2,351 / 47 drifts 0.73 frames in 100 minutes;
    // 3,500,000 / 71,680 = 3,125 / 64 exactly on the Pentagon (ENG-011)
    expect(z.seconds).toEqual({ add: 47, cmp: 2351 });
    expect(p.seconds).toEqual({ add: 64, cmp: 3125 });
    expect(z.heights).toEqual(core.songShape(F.exportTap(pt3('summer.pt3'), { target: 'ZX128', bar: false }).spectrum.frames.slice(0, 4334)));
  });

  it('a tape asked for without the bar is the tape as it was: no screen, no call', () => {
    const r = F.exportTap(pt3('summer.pt3'), { target: 'ZX128', bar: false });
    expect(r.bar).toEqual({ made: false, why: 'asked' });
    const blocks = z80.readTap(r.bytes);
    expect(blocks.length).toBe(4);
    expect(z80.readBasic(blocks[1].data).map((s) => s.op)).toEqual(['CLEAR', 'LOADCODE', 'USR']);
  });
});

describe('played in the test-only Spectrum', () => {
  const pictures = {};
  for (const [name, make, opts] of CASES) {
    for (const target of TARGETS) {
      it(`${name} on the ${target}`, () => {
        const song = make();
        const r = F.exportTap(song, Object.assign({ target, name: 'x' }, opts));
        const r0 = F.exportTap(song, Object.assign({ target, name: 'x', bar: false }, opts));
        expect(r.ok && r0.ok).toBe(true);
        const bar = r.bar;
        expect(bar.made, name).toBe(true);
        const N = bar.frames;
        const plays = song.loopPosition === undefined;
        const frames = plays ? N + 30 : Math.min(2 * N + 40, N + 3000);
        const { run, screens, calls } = runWithScreens(r, target, frames);
        const run0 = z80.runTap(r0.bytes, { model: MODEL[target], frames });
        const f = firstFrame(run, r.packed);
        const f0 = firstFrame(run0, r0.packed);

        // the chip: written exactly as without the bar, frame for frame
        const a = run.frameWrites.slice(f);
        const b = run0.frameWrites.slice(f0);
        const n = Math.min(a.length, b.length);
        expect(n).toBeGreaterThan(plays ? N - 1 : N + 20);
        for (let k = 0; k < n; k++) expect(JSON.stringify(a[k]), 'frame ' + k).toBe(JSON.stringify(b[k]));
        expect(run.returned).toBe(run0.returned);

        // the colours: the attributes of rows 14 and 15 as loaded, at every frame
        const loaded = z80.readTap(r.bytes)[3].data;
        const rows = Array.from(loaded.subarray(6144 + 14 * 32, 6144 + 16 * 32)).join(',');
        for (let k = 0; k < screens.length; k++) expect(Array.from(screens[k].subarray(6144 + 14 * 32, 6144 + 16 * 32)).join(','), 'frame ' + k).toBe(rows);
        expect(Array.from(screens[screens.length - 1].subarray(6144)).join(',')).toBe(Array.from(loaded.subarray(6144)).join(','));

        // three moments: near the start, the middle, near the end; and, for a
        // song that loops, once it has begun again
        const total = timePixels(bar.total, bar.total >= 600, 227);
        const long = bar.total >= 600;
        const moments = [Math.max(1, Math.ceil(N / 20)), Math.floor(N / 2), N - 1, N];
        if (!plays) moments.push(N + 1, N + Math.min(20, N));
        // the bar is called once a frame from its first call (for a song that
        // plays once, until its last frame)
        const s0 = calls.findIndex((x) => x > 0);
        expect(calls[s0]).toBe(1);
        for (let k = s0 + 1; k < calls.length; k++) expect(calls[k] - calls[k - 1], 'calls by frame ' + k).toBe(plays && calls[k - 1] === N ? 0 : 1);
        for (const c of moments) {
          const k = calls.indexOf(c);          // the frame whose end has seen c calls
          if (k < 0) continue;
          const scr = screens[k];
          const want = expected(bar, c);
          expect(sameSet(pixelsIn(scr, 40, 215, 112, 127), want.bars), name + ': the bar after ' + c + ' frames (' + want.shown + ' columns)').toBe(true);
          expect(sameSet(pixelsIn(scr, 0, 31, 112, 127), timePixels(want.seconds, long, long ? 1 : 7)), name + ': the time after ' + c + ' frames, ' + want.seconds + ' s').toBe(true);
          expect(sameSet(pixelsIn(scr, 216, 255, 112, 127), total)).toBe(true);
          // nothing drawn outside the bar's two character rows
          for (let i = 0; i < 6144; i++) {
            const y = ((i >> 8) & 7) | ((i >> 2) & 0x38) | ((i >> 5) & 0xc0);
            if (y < 112 || y >= 128) { if (scr[i] !== loaded[i]) { expect(i, 'a pixel byte changed outside the bar').toBe(-1); break; } }
          }
        }
        // the end of a song that plays once: every column, the time at its end, and the screen left as it is
        if (plays) {
          const last = screens[screens.length - 1];
          const want = expected(bar, N);
          expect(want.shown).toBe(174);
          expect(sameSet(pixelsIn(last, 40, 215, 112, 127), want.bars)).toBe(true);
          expect(run.returned).toBe(true);
        }

        // the stack: no deeper than the floor counts (BAR_STACK, tap.js)
        expect(run.clear - run.lowest).toBeLessThan(bar.stack + 1);

        if (name.startsWith('summer.pt3 (compact)') && target === 'ZX128') {
          pictures.start = screens[calls.indexOf(Math.ceil(N / 20))];
          pictures.middle = screens[calls.indexOf(Math.floor(N / 2))];
          pictures.end = screens[calls.indexOf(N - 1)];
        }
      });
    }
  }

  it('three pictures of the screen for review: start, middle and end (summer.pt3 on the 128K)', () => {
    if (!pictures.start) return;
    const dir = reviewDir();
    for (const k of ['start', 'middle', 'end']) {
      const file = path.join(dir, 'song-bar-' + k + '.png');
      fs.writeFileSync(file, png(pictures[k], 2));
      expect(fs.statSync(file).size).toBeGreaterThan(1000);
    }
  });
});

describe('the frame time', () => {
  // Each frame's work from the interrupt to the HALT, with and without the
  // bar, and the bar's own: the program run in the test-only Spectrum (no
  // contended memory there; the 128K's upper bound for it is added as the
  // game export counts it, formats.gameContendedT).
  function measure(r, target, frames) {
    const blocks = z80.readTap(r.bytes);
    const m = z80.createMachine({ model: MODEL[target] });
    const sp = r.spectrum;
    if (r.bar.made) m.load(16384, blocks[3].data);
    m.load(sp.origin, sp.code);
    sp.banks.forEach((bk) => m.loadBank(bk.bank, 0, bk.bytes));
    m.setPaging(0x10);
    m.poke(0x5b5c, 0x10);
    const s = m.cpu.getState();
    s.sp = sp.origin - 3;
    m.poke(s.sp, 0xfe);
    m.poke(s.sp + 1, 0x3f);
    Object.assign(s, { pc: sp.entries.program, imode: 1, iff1: 1, iff2: 1, iy: 0x5c3a, halted: false });
    m.cpu.setState(s);
    let frame = 0;
    let begun = 0;
    let slowest = 0;
    let barMost = 0;
    let inBar = null;
    let back = null;
    m.onFrame = () => { frame++; begun = null; };
    while (frame < frames && !m.returned) {
      const st = m.cpu.getState();
      if (begun === null) begun = m.t;
      if (r.bar.made && st.pc === r.bar.at && inBar === null) { inBar = m.t; back = m.peekWord(st.sp); }
      if (inBar !== null && st.pc === back) { barMost = Math.max(barMost, m.t - inBar); inBar = null; }
      m.step(true);
      if (frame && m.cpu.getState().halted && begun !== null) slowest = Math.max(slowest, m.t - begun);
    }
    return { slowest, barMost, frameT: m.frameT };
  }
  const SONGS = [['tones', () => fixture('tones')], ['summer.pt3', () => pt3('summer.pt3')], ['moonlight.pt3', () => pt3('moonlight.pt3')]];
  for (const [name, make] of SONGS) {
    for (const target of TARGETS) {
      it(`${name} on the ${target}: the slowest frame with the bar, through the loop, stays inside the frame`, () => {
        for (const form of ['compact', 'stream']) {
          const r = F.exportTap(make(), { target, form });
          const N = r.bar.frames;
          const got = measure(r, target, 2 * N + 10);
          const ranges = [[r.spectrum.origin, r.bar.at + r.bar.size], [16384, 16384 + 6912]];
          const held = F.gameContendedT(got.slowest, target, ranges);
          expect(got.slowest + held, name + ' ' + form + ': ' + got.slowest + ' T, ' + held + ' held up at most').toBeLessThan(got.frameT);
          // the bar's own most in a frame [M: 23 December 2026, this test]: the frame the song begins again
          expect(got.barMost).toBeGreaterThan(0);
          expect(got.barMost).toBeLessThan(26000);
        }
      });
    }
  }
});

describe('the game exports', () => {
  it('the .asm and binary of every game build are unchanged byte for byte', () => {
    const before = JSON.parse(fs.readFileSync('tests/fixtures/song-bar/game-before.json', 'utf8'));
    const sha = (b) => (b ? crypto.createHash('sha256').update(Buffer.from(b)).digest('hex') : null);
    const songs = { tones: fixture('tones'), 'noise-drums': fixture('noise-drums'), 'envelope-bass': fixture('envelope-bass'), ornaments: fixture('ornaments'),
      effects: fixture('effects'), 'summer.pt3': pt3('summer.pt3'), 'moonlight.pt3': pt3('moonlight.pt3') };
    const ways = { default: {}, fade: { fade: true }, 'song-apart': { songAddress: 50000 }, address: { address: 40000 } };
    let n = 0;
    for (const key of Object.keys(before)) {
      const [song, target, way] = key.split(' ');
      if (F.forgetCompactData) F.forgetCompactData();
      const r = F.exportGame(songs[song], Object.assign({ target, t, title: 'x' }, ways[way]));
      const got = { asm: sha(r.asm), bin: sha(r.bin), song: r.song ? sha(r.song.bin || r.song) : null };
      expect(got, key).toEqual(before[key]);
      n++;
    }
    expect(n).toBe(56);
  });
});

// A screen as a PNG, each pixel `scale` times: the Spectrum's colours (bright
// 255, else 215 [P: World of Spectrum, the ULA's colours]), no flashing.
function png(scr, scale) {
  const W = 256 * scale;
  const H = 192 * scale;
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) {
    raw[y * (W * 3 + 1)] = 0;
    for (let x = 0; x < W; x++) {
      const px = x / scale | 0;
      const py = y / scale | 0;
      const attr = scr[6144 + (py >> 3) * 32 + (px >> 3)];
      const c = lit(scr, px, py) ? attr & 7 : (attr >> 3) & 7;
      const v = attr & 0x40 ? 255 : 215;
      const o = y * (W * 3 + 1) + 1 + x * 3;
      raw[o] = c & 2 ? v : 0;
      raw[o + 1] = c & 4 ? v : 0;
      raw[o + 2] = c & 1 ? v : 0;
    }
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlib.crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(W, 0);
  head.writeUInt32BE(H, 4);
  head[8] = 8;
  head[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
