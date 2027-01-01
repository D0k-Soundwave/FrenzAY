// SPDX-License-Identifier: GPL-3.0-or-later
// The song bar on the listening tape's screen (EXP-015, board desktop-216c
// variant A, the shape of desktop-216d way 3): the .tap's loader sets the
// border black and loads the code, which carries the standard screen packed
// (EXP-015: the code's own unpacker unpacks it first, its colours black until
// its own come, so it shows whole at once and covers the ROM's "Bytes:"
// line; as SCREEN$, last, only where nothing is packed), with the bar's colours, centre
// line and the clock at the song's length drawn in (and, for a song that
// loops, the infinity mark right of the bar), and the player's program calls the
// bar's routine (src/players/bar.asm) once a frame. Run in the test-only
// Spectrum on the 128K and the Pentagon: no colour is ever written after the
// start; at several moments the bar's pixels and the time remaining are what
// the song's shape and the frames played say; after the song loops, the bar
// and the time are those of the loop point's frame, frame for frame; the
// clock counts down from the total (the time played once to the nearest
// second) and reaches 0:00 on the song's last frame; nothing is drawn where
// the total used to be, right of the bar, but the infinity mark of a song
// that loops; the
// chip is written exactly as by the same tape without the bar; the slowest
// frame stays inside the frame; the stack goes no deeper than the .tap's
// floor allows; the game exports are unchanged byte for byte. Three
// pictures of the screen are saved for review.
// REQ: EXP-015, EXP-008, EXP-004, ENG-010, ENG-011.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const z80 = require('../helpers/z80-harness.js');
const { firstPlayIndex } = require('../helpers/player-runs.js');
const { pt3, fixture } = require('../helpers/golden-songs.js');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { reviewDir } = require('../helpers/review-dir.js');

const App = load('src/ui/strings.js');
// the starter tunes (App.ui.startModel.buildStarterTune), as tests/players/loop-hiss-exports.test.js loads them
['src/ui/simple-model.js', 'src/ui/roll-model.js', 'src/ui/write-tools-model.js', 'src/ui/drum-model.js', 'src/ui/chord-model.js',
  'src/presets/part-sounds.js', 'src/presets/sound-library.js', 'src/ui/sounds-model.js', 'src/presets/beats.js', 'src/presets/chord-sets.js',
  'src/presets/styles.js', 'src/presets/songs.js', 'src/presets/starter-tunes.js', 'src/ui/start-model.js'].forEach((f) => load(f));
load('src/identity.js');
load('src/ui/strings-en.js');
load('src/ui/strings-export-en.js');
load('src/formats/game.js');
load('src/formats/tape.js');
load('src/formats/mixed.js');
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
// The infinity mark: 7 rows of two bytes, drawn right of the bar from x 224
// on the digits' rows 116 to 122.
const MARK = Array.from(BAR_SRC.bytes.subarray(BAR_SRC.labels.infinity - BAR_SRC.origin, BAR_SRC.labels.infinity - BAR_SRC.origin + 14));
function markPixels() {
  const out = new Set();
  for (let k = 0; k < 7; k++) for (let p = 0; p < 16; p++) if ((MARK[2 * k + (p >> 3)] << (p & 7)) & 0x80) out.add((224 + p) + ',' + (116 + k));
  return out;
}
// What either side of the bar shows: on the left the clock (m:ss, or mm:ss
// from 10 minutes) and, on the right for a song that loops, the mark.
function sidePixels(scr) {
  const out = pixelsIn(scr, 0, 39, 112, 127);
  pixelsIn(scr, 216, 255, 112, 127).forEach((k) => out.add(k));
  return out;
}
function clockPixels(seconds, long, loops) {
  const out = timePixels(seconds, long, long ? 1 : 7);
  if (loops) markPixels().forEach((k) => out.add(k));
  return out;
}
// The clock read back from a screen: 'm:ss', with ' inf' after it where the
// mark is drawn, or null where the pixels either side of the bar are neither.
function clockText(scr, total) {
  const long = total >= 600;
  const got = sidePixels(scr);
  for (let t = 0; t <= total; t++) {
    for (const loops of [false, true]) {
      if (sameSet(got, clockPixels(t, long, loops))) {
        return (long && t < 600 ? '0' : '') + Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0') + (loops ? ' inf' : '');
      }
    }
  }
  return null;
}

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

// The song's own timing: it plays its frames once (N), then from its loop
// point on, again and again: the loop is frames.length - loopFrame frames
// (the sequencer's frames), so the loop point is that many frames before N.
function loopOf(r) {
  const N = r.bar.frames;
  const round = r.spectrum.frames.length - r.spectrum.loopFrame;
  return { N, round, point: N - round };
}
// The song's frame heard on the bar's c-th call (counted from 0): the frames
// played once, then the loop point's frame on, round and round.
function songFrame(loop, c) {
  return c < loop.N ? c : loop.point + ((c - loop.N) % loop.round);
}
// What the bar shows after c calls of the routine, worked out here from the
// shape, the song's own timing and the two clocks' pairs: the columns drawn
// by the frame of the song heard on the last call, and the time remaining
// then: the total less the time played by then, to the nearest second (the
// seconds clock starts at half its number).
function expected(bar, c, loop) {
  const { add: a, cmp: b } = bar.columns;
  const g = c ? songFrame(loop, c - 1) : -1;
  const shown = g < 0 ? 0 : Math.ceil(((g + 1) * a) / b);
  const played = g < 0 ? 0 : Math.floor(((g + 1) * bar.seconds.add + bar.seconds.start) / bar.seconds.cmp);
  const seconds = bar.total - played;
  const bars = new Set();
  for (let x = 41; x <= 214; x++) bars.add(x + ',119');
  for (let i = 0; i < shown; i++) {
    const h = bar.heights[i];
    for (let y = 120 - h; y <= 119 + h; y++) bars.add((41 + i) + ',' + y);
  }
  return { bars, seconds, shown };
}

// The screen block of a .tap: the data after the CODE header for 6,912 bytes at 16,384.
function screenBlock(bytes) {
  const blocks = z80.readTap(bytes);
  const at = blocks.findIndex((b) => b.flag === 0 && b.data.length === 17 && z80.readHeader(b).param1 === 16384 && z80.readHeader(b).length === 6912);
  return blocks[at + 1].data;
}
// The picture a tape shows: the screen memory when its program starts (the
// screen packed in the code unpacked by then, EXP-015; or loaded as SCREEN$).
function shownScreen(r, target) {
  const run = z80.runTap(r.bytes, { model: MODEL[target], frames: 30, snapAt: r.spectrum.entries.program });
  expect(run.snap === null, 'the program never started').toBe(false);
  return run.snap;
}
const starter = (id) => App.ui.startModel.buildStarterTune(App.presets.starterTunes.list.find((d) => d.id === id));

// Runs a .tap, keeping the screen after every frame (its 6,912 bytes) and
// how many times the bar's routine has been called by then; an end key
// held from frame keyAt, if given (EXP-015).
function runWithScreens(r, target, frames, keyAt) {
  const screens = [];
  const calls = [];
  const run = z80.runTap(r.bytes, { model: MODEL[target], frames, keyAt, lowestStack: true, countAt: r.bar.at,
    onFrame: (m, n, count) => { screens.push(Uint8Array.from(m.bank(5).subarray(0, 6912))); calls.push(count); } });
  return { run, screens, calls };
}
// The first frame of the music (the frame of Play's first call), as
// tests/players/player.test.js finds it: a packed tape unpacks first. The
// one complete player (EXP-044): from its first Play, as player-runs.js finds it.
function firstFrame(run, packed, form) {
  if (form === 'mixed') return firstPlayIndex(run);
  let f = 0;
  while (f < run.frameWrites.length && !run.frameWrites[f].length) f++;
  const w = run.frameWrites[f] || [];
  if (packed && w.slice(-4).map((x) => x.reg + ':' + x.value).join(' ') === '7:63 8:0 9:0 10:0') f++;
  // the mixed player's Start (mixed-player-spec.md 6.2): R0 to R12 in order, R7 = #3F, the rest 0
  // (then, as there, a frame with no writes before the first Play)
  else if (packed && w.map((x) => x.reg + ':' + x.value).join(' ') === Array.from({ length: 13 }, (_, r) => r + ':' + (r === 7 ? 63 : 0)).join(' ')) {
    f++;
    while (f < run.frameWrites.length && !run.frameWrites[f].length) f++;
  }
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
  ['the song apart at 50,000 (Pro placement)', () => pt3('summer.pt3'), { songAddress: 50000 }],
  // a starter with an intro: Metal loops back to its verse, 300 frames in on the 128K (0:06)
  ['the Metal starter (loops to a point after its start)', () => starter('metal'), {}],
  // a starter that loops to its start: 46.06 s once through on the 128K, shown as 0:46
  ['the Reggae and ska starter (loops to its start)', () => starter('reggaeSka'), {}],
  // the mixed form's program build (mixed-player-spec.md 10.1; test-only, EXP-017)
  ['summer.pt3 (mixed)', () => pt3('summer.pt3'), { form: 'mixed' }],
  ['moonlight.pt3, played once (mixed)', () => once(pt3('moonlight.pt3')), { form: 'mixed' }],
  ['the song apart at 50,000 (mixed)', () => pt3('summer.pt3'), { form: 'mixed', songAddress: 50000 }],
  ['the Metal starter (mixed)', () => starter('metal'), { form: 'mixed' }]
];

// The approved digits and colon (the test tapes D0k approved by eye, read
// from the list of the test rig's bar tape): 5 pixels by 7 rows, '#' lit.
const APPROVED = ['.###.#...##..###.#.###..##...#.###.', '..#...##....#....#....#....#...###.', '.###.#...#....#..##..#...#....#####',
  '.###.#...#....#..##.....##...#.###.', '...#...##..#.#.#..#.#####...#....#.', '######....####.....#....##...#.###.',
  '.###.#...##....####.#...##...#.###.', '#####....#...#...#...#....#....#...', '.###.#...##...#.###.#...##...#.###.',
  '.###.#...##...#.####....#...#..##..'];

describe('the tape: the code with the bar after it, and the screen packed in it', () => {
  it('the loader is BORDER 0, CLEAR, LOAD "" CODE, RANDOMIZE USR; the screen shown is the picture with the bar drawn in, nothing else changed', () => {
    const picture = App.presets.tapeScreen();
    expect(picture.length).toBe(6912);
    for (const target of TARGETS) {
      const r = F.exportTap(pt3('summer.pt3'), { target, name: 'x' });
      const blocks = z80.readTap(r.bytes);
      const basic = z80.readBasic(blocks[1].data);
      expect(basic.map((s) => s.op)).toEqual(['BORDER', 'CLEAR', 'LOADCODE', 'USR']);
      // the border black (the approved tapes)
      expect(basic[0].value).toBe(0);
      expect(z80.runTap(r.bytes, { model: MODEL[target], frames: 2 }).border).toBe(0);
      expect(blocks.length).toBe(4);
      const c = z80.readHeader(blocks[2]);
      expect([c.type, c.param1]).toEqual([3, r.packed.load]);
      // the code block ends with the screen packed by our own packer (EXP-015)
      const packedScreen = F.packBytes(screenBlock(F.exportTap(pt3('summer.pt3'), { target, name: 'x', pack: false }).bytes));
      expect(r.packed.screen).toBe(packedScreen.length);
      expect(Array.from(blocks[3].data.subarray(blocks[3].data.length - packedScreen.length))).toEqual(Array.from(packedScreen));
      const scr = shownScreen(r, target);
      // outside character rows 14 and 15 (pixel rows 112 to 127), the picture as it is
      for (let y = 0; y < 192; y++) {
        if (y >= 112 && y < 128) continue;
        for (let x = 0; x < 256; x += 8) expect(scr[pixelAt(x, y)], 'pixel byte ' + x + ',' + y).toBe(picture[pixelAt(x, y)]);
      }
      for (let i = 0; i < 768; i++) if (i < 14 * 32 || i >= 16 * 32) expect(scr[6144 + i]).toBe(picture[6144 + i]);
      // rows 14 and 15: bright white, black, bright blue, black, white, all
      // on black; columns 28 and 29 bright white for the infinity mark
      // (summer loops); column 4 black, as before the mark moved
      expect(r.bar.loops).toBe(true);
      for (const row of [14, 15]) {
        const at = (c) => scr[6144 + row * 32 + c];
        for (let c = 0; c <= 3; c++) expect(at(c)).toBe(0x47);
        expect(at(4)).toBe(0);
        for (let c = 5; c <= 26; c++) expect(at(c)).toBe(0x41);
        expect(at(27)).toBe(0);
        for (let c = 28; c <= 29; c++) expect(at(c)).toBe(0x47);
        for (let c = 30; c <= 31; c++) expect(at(c)).toBe(0x07);
      }
      // the centre line, the clock at the total (to the nearest second) and the mark, and nothing else
      const want = clockPixels(r.bar.total, false, true);
      for (let x = 41; x <= 214; x++) want.add(x + ',119');
      expect(sameSet(pixelsIn(scr, 0, 255, 112, 127), want)).toBe(true);
      // summer.pt3 once through: 4,334 frames on the 128K, 4,224 on the Pentagon, 1:27 on both
      expect(r.bar.total).toBe(87);
      expect(clockText(scr, r.bar.total)).toBe('1:27 inf');
      // the code block: the player, its song data, then the bar, its shape each height less one in 3 bits: three bytes for each
      // screen byte from x 40, the highest bit first, each column's bit at its pixel
      const plain = F.exportTap(pt3('summer.pt3'), { target, name: 'x', pack: false });
      const code = z80.readTap(plain.bytes)[3].data;
      expect(z80.readHeader(z80.readTap(plain.bytes)[2]).param1).toBe(plain.spectrum.origin);
      expect(code.length).toBe(plain.bar.at + plain.bar.size - plain.spectrum.origin);
      const shapeAt = plain.bar.labels.shape - plain.spectrum.origin;
      const shapeBit = (x, b) => (code[shapeAt + 3 * ((x >> 3) - 5) + b] >> (7 - (x & 7))) & 1;
      for (let i = 0; i < 174; i++) expect(1 + 4 * shapeBit(41 + i, 0) + 2 * shapeBit(41 + i, 1) + shapeBit(41 + i, 2)).toBe(plain.bar.heights[i]);
    }
  });

  it('the .tzx is the same tape: the code block with the screen and the bar rides along unchanged', () => {
    const tap = F.exportTap(pt3('summer.pt3'), { target: 'ZX128', name: 'x' }).bytes;
    const blocks = F.tapeBlocks(tap);
    expect(blocks.length).toBe(4);
    const tzx = F.tzxFromTap(tap);
    expect(tzx.length).toBe(10 + tap.length + 3 * blocks.length);
    // every block as in the .tap, in its order
    let at = 10;
    for (let i = 0; i < blocks.length; i++) {
      const len = tzx[at + 3] | (tzx[at + 4] << 8);
      expect(Array.from(tzx.subarray(at + 5, at + 5 + len)), 'block ' + i).toEqual(Array.from(blocks[i]));
      at += 5 + len;
    }
    expect(at).toBe(tzx.length);
  });

  // The order of every listening tape (EXP-015): the loader, the code with
  // the screen packed in it (and the song's own block where it is placed
  // apart), then any bank blocks, which the code loads itself, headerless;
  // the screen unpacks after every block with a header has loaded, so
  // nothing the ROM prints is left on it. Where nothing is packed the
  // screen is a block of its own, the last block with a header. The .tzx
  // holds the same blocks in the same order. (A tape of several songs is
  // not made yet, J17j; each song's tape is this one.)
  it('every listening .tap and .tzx: the code first, the screen in it or last of the blocks BASIC loads', () => {
    const SONGS = CASES.concat([['summer.pt3, not packed', () => pt3('summer.pt3'), { pack: false }],
      ['the song apart, not packed', () => pt3('summer.pt3'), { songAddress: 50000, pack: false }]]);
    let n = 0;
    for (const [name, make, opts] of SONGS) {
      for (const target of TARGETS) {
        const r = F.exportTap(make(), Object.assign({ target, name: 'x' }, opts));
        const what = name + ' on the ' + target;
        expect(r.ok && r.bar.made, what).toBe(true);
        const blocks = z80.readTap(r.bytes);
        const heads = blocks.map((b, i) => (b.flag === 0 ? i : -1)).filter((i) => i >= 0);
        const codes = r.spectrum.songBlock ? 2 : 1;
        // packed: the screen in the code block; only where nothing is packed a block of its own
        const inCode = !!(r.packed && r.packed.screen);
        expect(inCode, what).toBe(opts.pack !== false);
        const screens = inCode ? 0 : 1;
        expect(heads.length, what).toBe(1 + codes + screens);
        // the loader, then each CODE header with its block straight after it
        expect(heads, what).toEqual(Array.from({ length: 1 + codes + screens }, (_, i) => 2 * i));
        expect(z80.readHeader(blocks[0]).type, what).toBe(0);
        const ops = z80.readBasic(blocks[1].data).map((s) => s.op);
        expect(ops, what).toEqual(['BORDER', 'CLEAR'].concat(Array(codes).fill('LOADCODE'), inCode ? [] : ['LOADSCREEN'], ['USR']));
        for (let k = 1; k <= codes; k++) expect(z80.readHeader(blocks[2 * k]).param1, what + ' code ' + k).not.toBe(16384);
        if (!inCode) {
          const last = z80.readHeader(blocks[2 * (1 + codes)]);
          expect([last.type, last.length, last.param1], what).toEqual([3, 6912, 16384]);
        }
        expect(blocks.length, what).toBe(2 * (1 + codes + screens) + r.spectrum.banks.length);
        // the .tzx: the same blocks, in the same order
        const tzx = F.tzxFromTap(r.bytes);
        const raw = F.tapeBlocks(r.bytes);
        let at = 10;
        raw.forEach((b, i) => {
          const len = tzx[at + 3] | (tzx[at + 4] << 8);
          expect(Array.from(tzx.subarray(at + 5, at + 5 + len)), what + ' .tzx block ' + i).toEqual(Array.from(b));
          at += 5 + len;
        });
        expect(at, what).toBe(tzx.length);
        // loaded in that order: the code, then the screen where it is a block of its own
        const run = z80.runTap(r.bytes, { model: MODEL[target], frames: 1 });
        const loads = run.loads.filter((l) => l.bank === null || l.screen);
        expect(loads.map((l) => !!l.screen), what).toEqual(Array(codes).fill(false).concat(inCode ? [] : [true]));
        expect(run.border, what).toBe(0);
        // the picture shown is the same either way
        const plain = F.exportTap(make(), Object.assign({ target, name: 'x' }, opts, { pack: false }));
        expect(Array.from(shownScreen(r, target)), what + ': the picture shown').toEqual(Array.from(screenBlock(plain.bytes)));
        n++;
      }
    }
    expect(n).toBe(2 * (CASES.length + 2));
  });

  it('the digits and the colon are those of the approved tapes', () => {
    APPROVED.forEach((g, d) => {
      const rows = Array.from({ length: 7 }, (_, r) => parseInt(g.slice(5 * r, 5 * r + 5).replace(/#/g, '1').replace(/\./g, '0'), 2) << 3);
      expect(FONT[d], 'digit ' + d).toEqual(rows);
    });
    // the colon: one dot on row 118 and one on row 121, two pixels right of where it starts
    expect(COLON).toEqual([0, 0, 0x40, 0, 0, 0x40, 0]);
    // the infinity mark: the digits' one-pixel stroke and their full 7 rows
    // (116 to 122), 13 pixels wide, two rounds crossing on the middle row;
    // right of the bar from x 224 to x 236, where the total was: the first
    // byte the loop's clear (to x 223) never reaches; inside character
    // columns 28 and 29
    const rows = ['.###.....###.', '#...#...#...#', '#....#.#....#', '#.....#.....#', '#....#.#....#', '#...#...#...#', '.###.....###.'];
    const drawn = markPixels();
    rows.forEach((row, k) => { for (let p = 0; p < 13; p++) expect(drawn.has((224 + p) + ',' + (116 + k)), 'mark ' + p + ',' + k).toBe(row[p] === '#'); });
    expect(drawn.size).toBe(rows.join('').split('#').length - 1);
    const xs = [...drawn].map((k) => Number(k.split(',')[0]));
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([224, 236]);
    // the clock ends left of the bar, for m:ss and mm:ss
    for (const long of [false, true]) expect(Math.max(...[...clockPixels(long ? 5999 : 599, long, false)].map((k) => Number(k.split(',')[0])))).toBeLessThan(40);
  });

  it('the clocks: 174 columns over the song\'s frames played once; the seconds by each machine\'s own frame rate', () => {
    const z = F.exportTap(pt3('summer.pt3'), { target: 'ZX128' }).bar;
    const p = F.exportTap(pt3('summer.pt3'), { target: 'PENTAGON' }).bar;
    expect([z.columns.add, z.columns.cmp, z.frames]).toEqual([174, 4334, 4334]);
    expect([p.columns.add, p.columns.cmp, p.frames]).toEqual([174, 4224, 4224]);
    // 3,546,900 / 70,908 frames a second on the 128K: 2,351 / 47 drifts 0.73 frames in 100 minutes;
    // 3,500,000 / 71,680 = 3,125 / 64 exactly on the Pentagon (ENG-011)
    // each starting at half its number: the time shown is rounded to the nearest second
    expect(z.seconds).toEqual({ add: 47, cmp: 2351, start: 1175 });
    expect(p.seconds).toEqual({ add: 64, cmp: 3125, start: 1562 });
    expect(z.heights).toEqual(core.songShape(F.exportTap(pt3('summer.pt3'), { target: 'ZX128', bar: false }).spectrum.frames.slice(0, 4334)));
  });

  it('the total is the time played once to the nearest second, where the clock starts', () => {
    // the Reggae and ska starter: 2,304 frames on the 128K, 46.06 s, shown as 0:46 (not 0:47)
    const r = F.exportTap(starter('reggaeSka'), { target: 'ZX128' });
    expect(r.bar.frames).toBe(2304);
    expect(r.bar.total).toBe(46);
    // summer.pt3: 4,334 frames, 86.64 s on the 128K; 4,224 frames, 86.51 s on the Pentagon: 1:27 on both
    for (const target of TARGETS) {
      const b = F.exportTap(pt3('summer.pt3'), { target }).bar;
      const row = core.machines.machine(target);
      const exact = (b.frames * row.frameT) / row.cpuClock;
      expect(b.total).toBe(Math.round(exact));
    }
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
        // a song that plays once waits silent at its end for an end key (EXP-015)
        const keyAt = plays ? N + 20 : undefined;
        const { run, screens, calls } = runWithScreens(r, target, frames, keyAt);
        const run0 = z80.runTap(r0.bytes, { model: MODEL[target], frames, keyAt });
        const f = firstFrame(run, r.packed, r.form);
        const f0 = firstFrame(run0, r0.packed, r0.form);

        // the chip: written exactly as without the bar, frame for frame
        const a = run.frameWrites.slice(f);
        const b = run0.frameWrites.slice(f0);
        // before the frame the end key is read in (the frame before keyAt):
        // the two tapes unpack for different times, so one key frame falls on
        // a different frame of each one's music
        const n = Math.min(a.length, b.length, plays ? keyAt - 1 - Math.max(f, f0) : Infinity);
        expect(n).toBeGreaterThan(plays ? N - 1 : N + 20);
        for (let k = 0; k < n; k++) expect(JSON.stringify(a[k]), 'frame ' + k).toBe(JSON.stringify(b[k]));
        expect(run.returned).toBe(run0.returned);

        // the colours: the attributes of rows 14 and 15 as shown when the
        // program starts, at every frame of the music
        const loaded = shownScreen(r, target);
        const rows = Array.from(loaded.subarray(6144 + 14 * 32, 6144 + 16 * 32)).join(',');
        for (let k = f; k < screens.length; k++) expect(Array.from(screens[k].subarray(6144 + 14 * 32, 6144 + 16 * 32)).join(','), 'frame ' + k).toBe(rows);
        // the picture shown is today's: the screen of the same tape with nothing packed
        expect(Array.from(loaded), name + ': the picture shown').toEqual(Array.from(screenBlock(F.exportTap(song, Object.assign({ target, name: 'x', pack: false }, opts)).bytes)));
        // shown at once (EXP-015): while it unpacks, every colour byte is black
        // on black (0) or the picture's own, so no part of it shows in other colours
        for (let k = 0; k < f; k++) {
          for (let i = 6144; i < 6912; i++) if (screens[k][i] !== 0 && screens[k][i] !== loaded[i]) { expect(i, 'frame ' + k + ': a colour byte neither black nor the picture\'s').toBe(-1); break; }
        }
        expect(Array.from(screens[screens.length - 1].subarray(6144)).join(',')).toBe(Array.from(loaded.subarray(6144)).join(','));

        // the song's own timing: where it loops back to, and the bar's figure for it
        const loop = loopOf(r);
        expect(bar.loop.frame, name + ': the loop point').toBe(loop.point);
        // the clock starts at the total and is at 0:00 at the end; the mark only for a song that loops
        expect(expected(bar, 0, loop).seconds, name + ': the time at the start').toBe(bar.total);
        expect(expected(bar, N, loop).seconds, name + ': the time at the end').toBe(0);
        expect(bar.loops, name + ': loops').toBe(!plays);
        // rows 14 and 15's colour cells: the bar's, with columns 28 and 29
        // bright white for the mark only where the song loops (else white, as
        // without a mark); column 4 always black
        for (const row of [14, 15]) {
          const want = Array.from({ length: 32 }, (_, c) => (c <= 3 ? 0x47 : c === 4 ? 0 : c <= 26 ? 0x41 : c === 27 ? 0 : 0x07));
          if (!plays) want[28] = want[29] = 0x47;
          expect(Array.from(loaded.subarray(6144 + row * 32, 6144 + row * 32 + 32)), name + ': the colours of row ' + row).toEqual(want);
        }
        expect(sameSet(sidePixels(loaded), clockPixels(bar.total, bar.total >= 600, !plays)), name + ': the clock and mark as loaded').toBe(true);

        // moments: near the start, the middle, near the end; and, for a song
        // that loops, once it has begun again, and near the end of its loop
        const long = bar.total >= 600;
        const moments = [Math.max(1, Math.ceil(N / 20)), Math.floor(N / 2), N - 1, N];
        if (!plays) moments.push(N + 1, N + 2, N + Math.min(20, N), N + loop.round - 1, N + loop.round, N + loop.round + 1);
        // the bar is called once a frame from its first call (for a song that
        // plays once, until its last frame)
        const s0 = calls.findIndex((x) => x > 0);
        expect(calls[s0]).toBe(1);
        for (let k = s0 + 1; k < calls.length; k++) expect(calls[k] - calls[k - 1], 'calls by frame ' + k).toBe(plays && calls[k - 1] === N ? 0 : 1);
        for (const c of moments) {
          const k = calls.indexOf(c);          // the frame whose end has seen c calls
          if (k < 0) continue;
          const scr = screens[k];
          const want = expected(bar, c, loop);
          expect(sameSet(pixelsIn(scr, 40, 215, 112, 127), want.bars), name + ': the bar after ' + c + ' frames (' + want.shown + ' columns)').toBe(true);
          expect(sameSet(pixelsIn(scr, 0, 39, 112, 127), clockPixels(want.seconds, long, false)), name + ': the time after ' + c + ' frames, ' + want.seconds + ' s left').toBe(true);
          // right of the bar: the mark for a song that loops, else nothing (no total)
          expect(sameSet(pixelsIn(scr, 216, 255, 112, 127), plays ? new Set() : markPixels()), name + ': right of the bar after ' + c + ' frames').toBe(true);
          // nothing drawn outside the bar's two character rows
          for (let i = 0; i < 6144; i++) {
            const y = ((i >> 8) & 7) | ((i >> 2) & 0x38) | ((i >> 5) & 0xc0);
            if (y < 112 || y >= 128) { if (scr[i] !== loaded[i]) { expect(i, 'a pixel byte changed outside the bar').toBe(-1); break; } }
          }
        }
        // the clock read off the screen, for the two starters: at the start
        // (as loaded), on the last frame before the song begins again (N
        // calls), on the frame it begins again (N + 1, the loop point's
        // frame: the time remaining from there) and 59 frames after it
        const TEXT = {
          metal: ['1:18 inf', '0:00 inf', '1:12 inf', '1:11 inf'],
          reggaeSka: ['0:46 inf', '0:00 inf', '0:46 inf', '0:45 inf']
        };
        const which = name.startsWith('the Metal') ? 'metal' : name.startsWith('the Reggae') ? 'reggaeSka' : null;
        if (which) {
          const read = [N, N + 1, N + 60].map((c) => clockText(screens[calls.indexOf(c)], bar.total));
          expect([clockText(loaded, bar.total)].concat(read), name + ': the clock at the start, N, N + 1 and N + 60 calls').toEqual(TEXT[which]);
          // and as worked out from the song's timing
          [N, N + 1, N + 60].forEach((c, i) => expect(TEXT[which][i + 1].startsWith(Math.floor(expected(bar, c, loop).seconds / 60) + ':' + String(expected(bar, c, loop).seconds % 60).padStart(2, '0'))).toBe(true));
        }

        // the end of a song that plays once: every column, the time at its end, and the screen left as it is
        if (plays) {
          const last = screens[screens.length - 1];
          const want = expected(bar, N, loop);
          expect(want.shown).toBe(174);
          expect(sameSet(pixelsIn(last, 40, 215, 112, 127), want.bars)).toBe(true);
          // the clock stopped at 0:00, with no mark
          expect(clockText(last, bar.total), name + ': the clock at the end').toBe(long ? '00:00' : '0:00');
          expect(run.returned).toBe(true);
        }

        // after the loop, frame for frame: the bar and the time are as they
        // were on the same frame of the song the first time through (the
        // columns before the loop point drawn, the rest back to the centre
        // line, the loop point's time); where the loop plays the same
        // frames again (not carried over), the chip is the same too
        if (!plays) {
          let compared = 0;
          for (let c = N + 1; ; c++) {
            const kA = calls.indexOf(c);
            if (kA < 0) break;
            const kB = calls.indexOf(songFrame(loop, c - 1) + 1);
            const region = (scr) => Array.from(scr.subarray(0, 6144)).join(',');
            if (region(screens[kA]) !== region(screens[kB])) { expect(c, name + ': the screen after ' + c + ' calls differs from the song\'s frame ' + songFrame(loop, c - 1)).toBe(-1); break; }
            if (!r.spectrum.loop.carried && JSON.stringify(Array.from(run.frames[kA])) !== JSON.stringify(Array.from(run.frames[kB]))) {
              expect(c, name + ': the chip after ' + c + ' calls differs from the song\'s frame ' + songFrame(loop, c - 1)).toBe(-1);
              break;
            }
            compared++;
          }
          expect(compared, name + ': frames compared after the loop').toBeGreaterThan(Math.min(loop.round, frames - N - 100));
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
      const back = require('../helpers/png-grey.js').decode(fs.readFileSync(file));
      expect([back.width, back.height]).toEqual([512, 384]);
    }
  });
});

describe('the frame time', () => {
  // Each frame's work from the interrupt to the HALT, with and without the
  // bar, and the bar's own: the program run in the test-only Spectrum (no
  // contended memory there; the 128K's upper bound for it is added as the
  // game export counts it, formats.gameContendedT).
  function measure(r, target, frames) {
    const m = z80.createMachine({ model: MODEL[target] });
    const sp = r.spectrum;
    if (r.bar.made) m.load(16384, screenBlock(r.bytes));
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
        for (const form of ['compact', 'stream', 'mixed']) {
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
  const rgb = Buffer.alloc(W * 3 * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const px = x / scale | 0;
      const py = y / scale | 0;
      const attr = scr[6144 + (py >> 3) * 32 + (px >> 3)];
      const c = lit(scr, px, py) ? attr & 7 : (attr >> 3) & 7;
      const v = attr & 0x40 ? 255 : 215;
      const o = (y * W + x) * 3;
      rgb[o] = c & 2 ? v : 0;
      rgb[o + 1] = c & 4 ? v : 0;
      rgb[o + 2] = c & 1 ? v : 0;
    }
  }
  return require('../helpers/png-grey.js').encode(W, H, rgb);
}
