// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-001, FMT-003, LIC-005. The key end-to-end guarantee: what the
// Spectrum plays equals what the app plays. Each exported .tap file is run
// from its first block as a 128K or Pentagon would run it (the BASIC
// loader, the code it loads, the frame interrupt, the keyboard) in the
// test-only Z80 core, and every frame's chip writes are compared with the
// app's register frames. Game-safe and Showcase builds come with M5.6.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readdirSync } = require('node:fs');
const z80 = require('../helpers/z80-harness.js');
const { fixture, pt3 } = require('../helpers/golden-songs.js');
const { firstPlayIndex } = require('../helpers/player-runs.js');

const App = load('src/formats/pt3.js');
for (const f of ['src/formats/mixed.js', 'src/players/index.js', 'src/players/banks-bin.js', 'src/formats/spectrum.js', 'src/formats/tap.js']) load(f);
const { exportTap } = App.formats;
const core = App.core;

const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];
const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();
const TARGETS = [['ZX128', '128k'], ['PENTAGON', 'pentagon']];

// The app's frames on the target: the song once and the loop twice more
// (only once more if the loop does not settle).
function appFrames(song, target) {
  // The song on that machine as the app and every export play it: its
  // tempo kept there (core.onMachine, EDT-020).
  const p = core.sequenceSong(core.onMachine(song, target));
  if (!p.loop.settles) return p.frames;
  const again = p.frames.slice(p.loopFrame);
  return p.frames.concat(again, again);
}

function compare(actual, expected) {
  for (let i = 0; i < expected.length; i++) {
    for (let r = 0; r < 14; r++) {
      if (actual[i][r] !== expected[i][r]) throw new Error(`frame ${i} reg ${r}: Spectrum ${actual[i][r]}, app ${expected[i][r]}`);
    }
  }
}

function playTap(song, target, model) {
  const r = exportTap(song, { target, name: 'test' });
  if (!r.ok) throw new Error(r.error);
  const want = appFrames(song, target);
  // Since M5.11 the code block may be packed (compact-player-spec.md 15.5):
  // it unpacks itself first, with interrupts off, so the frames before the
  // player first writes the chip are left out; the music then starts on a
  // frame of its own, as before.
  const run = z80.runTap(r.bytes, { model, frames: want.length + 20 });
  // The one complete player (EXP-044) starts on its own Start writes
  // (player-runs.js firstPlayIndex).
  if (r.form === 'mixed') {
    run.frames = run.frames.slice(firstPlayIndex(run));
    expect(run.frames.length).toBeGreaterThan(want.length - 1);
    compare(run.frames, want);
    return { r, run, want };
  }
  let first = 0;
  while (first < run.frameWrites.length && !run.frameWrites[first].length) first++;
  // The frame in which the unpacking ended holds Start's writes alone,
  // ending with Stop's: R7 = #3F, then R8, R9 and R10 = 0.
  const w = run.frameWrites[first] || [];
  const tail = w.slice(-4).map((x) => x.reg + ':' + x.value).join(' ');
  if (r.packed && tail === '7:63 8:0 9:0 10:0') first++;
  if (!r.packed) expect(first).toBe(0);
  run.frames = run.frames.slice(first);
  expect(run.frames.length).toBeGreaterThan(want.length - 1);
  compare(run.frames, want);
  return { r, run, want };
}

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('the exported .tap reproduces the app, frame by frame', () => {
  for (const [target, model] of TARGETS) {
    for (const name of FIXTURES) {
      it(`${name} (.tap, ${model})`, () => { playTap(fixture(name), target, model); });
    }
    for (const file of PT3) {
      it(`${file} (.tap, ${model})`, () => {
        const { r } = playTap(pt3(file), target, model);
        // Every .tap plays the one complete player (EXP-044).
        expect(r.form).toBe('mixed');
      });
    }
  }
});

describe('the program in the .tap (stream-player-spec.md section 8)', () => {
  it('the BASIC loader clears below the code, loads it and starts it, by itself on loading', () => {
    const r = exportTap(pt3('moonlight.pt3'), { target: 'ZX128', name: 'moonlight' });
    const blocks = z80.readTap(r.bytes);
    // The loader and the code, the screen packed in it (EXP-015: unpacked
    // first by the code's own unpacker; the border black).
    expect(blocks.length).toBe(4);
    const head = z80.readHeader(blocks[0]);
    expect(head.type).toBe(0);
    expect(head.param1).toBe(10);
    expect(head.name).toBe('moonlight ');
    // Since M5.11 the code block is packed where that makes the file smaller
    // (compact-player-spec.md 15.5): it is loaded so the packed bytes end
    // past where the unpacked ones will, and USR starts the unpacker after
    // them, which unpacks to 24,576 and goes on there. CLEAR is unchanged.
    expect(r.packed).not.toBe(null);
    expect(z80.readBasic(blocks[1].data)).toEqual([{ op: 'BORDER', value: 0 }, { op: 'CLEAR', value: 24575 }, { op: 'LOADCODE' }, { op: 'USR', value: r.packed.usr }]);
    const code = z80.readHeader(blocks[2]);
    expect(code.type).toBe(3);
    expect(code.param1).toBe(r.packed.load);
    expect(code.length).toBe(r.packed.packed + r.packed.unpacker + r.packed.screen);
    // the screen's packed bytes after the unpacker unpack to the 6,912 bytes of the picture
    expect(App.formats.unpackBytes(blocks[3].data.subarray(r.packed.packed + r.packed.unpacker)).bytes.length).toBe(6912);
    expect(r.packed.usr).toBe(r.packed.load + r.packed.packed);
    expect(r.packed.load + r.packed.packed).toBe(24576 + r.spectrum.bytes + r.bar.size + r.packed.margin);   // the code: player, song, then the song bar (EXP-015)
    expect(Array.from(App.formats.unpackBytes(blocks[3].data.subarray(0, r.packed.packed)).bytes)).toEqual(Array.from(r.spectrum.code));
  });

  it('a key ends it: the chip is silenced and it goes back to BASIC', () => {
    const r = exportTap(pt3('summer.pt3'), { target: 'ZX128' });
    const run = z80.runTap(r.bytes, { frames: 400, keyAt: 300 });
    expect(run.returned).toBe(true);
    expect(run.frames.length).toBeGreaterThan(301);
    const last = run.frames[run.frames.length - 1];
    expect([last[7], last[8], last[9], last[10]]).toEqual([0x3f, 0, 0, 0]);
  });

  it('a key still held when it starts (ENTER from LOAD "" with instant loading) does not end it: it waits for no key, then for a press', () => {
    // The one complete player (EXP-044); the compact and stream forms it was run on before retired.
    const r = exportTap(pt3('summer.pt3'), { target: 'ZX128' });
    expect(r.form).toBe('mixed');
    const run = z80.runTap(r.bytes, { frames: 400, keys: [[0, 6], [300, 306]] });
    expect(run.returned).toBe(true);
    expect(run.frames.length).toBeGreaterThan(304);
    expect(run.frames.length).toBeLessThan(310);
    // Held all the way: it plays on.
    const still = z80.runTap(r.bytes, { frames: 200, keys: [[0, 400]] });
    expect(still.returned).toBe(false);
  });

  // The one complete player's banks (mixed-player-spec.md 9; EXP-044).
  it('a long song loads its segments into the banks and plays across them, then puts the bank back', () => {
    const song = core.createSong({ rows: 64, speed: 1 });
    const { rng } = require('../helpers/frames.js');
    const next = rng(9);
    for (let p = 1; p < 40; p++) song.patterns.push(JSON.parse(JSON.stringify(song.patterns[0])));
    song.positions = Array.from({ length: 40 }, (_, i) => i);
    song.patterns.forEach((pat) => App.core.positionCells(pat).forEach((list) => {
      for (let r = 0; r < 64; r++) list[r] = { note: 24 + Math.floor(next() * 90), volume: 1 + Math.floor(next() * 15), noise: Math.floor(next() * 32) };
    }));
    song.parts = [{ id: 'p1', name: 'x', priority: 0 }];
    require('../helpers/song-held.js').held(core, song);
    const r = exportTap(song, { target: 'ZX128' });
    expect(r.form).toBe('mixed');
    expect(r.spectrum.banks.length).toBeGreaterThan(1);
    const blocks = z80.readTap(r.bytes);
    expect(blocks.length).toBe(4 + r.spectrum.banks.length);   // the loader, the code with the screen packed in it (EXP-015), the banks
    // USR starts the unpacker where the first code block is packed (since M5.11);
    // a banked song prints "Needs a 128K" where there is no 128K paging (mixed-player-spec.md 9.9).
    expect(r.packed.screen).toBeGreaterThan(0);
    expect(z80.readBasic(blocks[1].data)).toEqual([{ op: 'BORDER', value: 0 }, { op: 'CLEAR', value: 24319 }, { op: 'LOADCODE' }, { op: 'USR', value: r.packed.usr, print: 'Needs a 128K' }]);
    const want = appFrames(song, 'ZX128');
    // Since the bank blocks may be packed (compact-player-spec.md 15.5),
    // the bank loader unpacks them first: the frames before the music
    // starts hold nothing, then Start's alone (the chip silenced).
    const music = (run) => {
      let first = 0;
      while (first < run.frameWrites.length && !run.frameWrites[first].length) first++;
      if (first > 0) {
        expect(run.frameWrites[first].every((x) => x.value === 0 || x.reg === 7)).toBe(true);
        first++;
      }
      return run.frames.slice(first);
    };
    const run = z80.runTap(r.bytes, { frames: want.length + 60, keyAt: want.length + 55 });
    expect(run.loads.filter((l) => l.bank !== null).map((l) => l.bank)).toEqual(r.spectrum.banks.map((b) => b.bank));
    expect(run.loads.every((l) => l.ok)).toBe(true);
    compare(music(run), want);
    expect(run.returned).toBe(true);
    expect(run.machine.port7ffd).toBe(0x10);
    expect(run.machine.peek(0x5b5c)).toBe(0x10);
    // An address chosen for the player is kept where the banks are needed:
    // the bank loader and its table go straight below the player (the one
    // player, EXP-044), so the ready check drops nothing; it still plays as the app.
    const at = exportTap(song, { target: 'ZX128', tapAddress: 30000 });
    expect(at.spectrum.banks.length).toBeGreaterThan(1);
    expect(at.spectrum.origin).toBe(30000);
    expect(at.notes.some((n) => n.id === 'address-dropped')).toBe(false);
    compare(music(z80.runTap(at.bytes, { frames: want.length + 60, keyAt: want.length + 55 })), want);
    expect(exportTap(pt3('summer.pt3'), { target: 'ZX128', tapAddress: 30000 }).notes.some((n) => n.id === 'address-dropped')).toBe(false);
  });
});

describe('the size of every test song on the one player', () => {
  it('are measured and recorded', () => {
    const rows = [];
    for (const [name, song] of [...FIXTURES.map((n) => [n, fixture(n)]), ...PT3.map((f) => [f.replace('.pt3', ''), pt3(f)])]) {
      const r = exportTap(song, { target: 'ZX128' });
      const sp = r.spectrum;
      expect(sp.form, name).toBe('mixed');
      rows.push(`${name}: ${sp.bytes}, .tap ${r.bytes.length}`);
    }
    console.log('NOTE: whole sizes in bytes (player and data), 128K: ' + rows.join('; '));
    expect(rows.length).toBe(11);
  });
});
