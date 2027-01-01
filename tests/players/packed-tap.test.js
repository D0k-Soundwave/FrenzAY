// SPDX-License-Identifier: GPL-3.0-or-later
// The packed .tap (docs/specs/compact-player-spec.md 15.5 and 15.8 test 5):
// our own packed form, chosen by an exact shortest-path search; the Z80
// unpacker (src/players/unpack.asm, 0BSD) unpacks every test song's code
// block in place to exactly the bytes, touching nothing else; the packed
// form is used only when the .tap comes out smaller. Playing the packed
// .tap frame for frame is tests/players/player.test.js.
// REQ: EXP-008, FMT-003, LIC-005.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readFileSync, readdirSync } = require('node:fs');
const z80 = require('../helpers/z80-harness.js');
const { rng } = require('../helpers/frames.js');
const { longSong } = require('../helpers/long-song.js');
const { fixture, pt3 } = require('../helpers/golden-songs.js');

const App = load('src/formats/game.js');
const F = App.formats;
const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];
const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();
const SONGS = FIXTURES.map((n) => [n, fixture(n)]).concat(PT3.map((f) => [f, pt3(f)]));

// The fewest bytes any packing in this form can have, worked out here on
// its own: every earlier place is tried for every copy.
function fewest(d) {
  const n = d.length;
  const cost = new Array(n + 1).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let best = Infinity;
    for (let L = 1; L <= 128 && i + L <= n; L++) best = Math.min(best, 1 + L + cost[i + L]);
    // The near copy: 3 to 66 bytes from 1 to 256 back, two bytes; the far
    // copy: 3 to 65 bytes from 1 to 32,768 back, three bytes.
    let near = 0;
    let longest = 0;
    for (let j = Math.max(0, i - 32768); j < i; j++) {
      let l = 0;
      while (l < 66 && i + l < n && d[j + l] === d[i + l]) l++;
      longest = Math.max(longest, l);
      if (i - j <= 256) near = Math.max(near, l);
    }
    for (let C = 3; C <= near; C++) best = Math.min(best, 2 + cost[i + C]);
    for (let C = 3; C <= Math.min(longest, 65); C++) best = Math.min(best, 3 + cost[i + C]);
    cost[i] = best;
  }
  return cost[0] + 1;
}

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('the packed form (15.5)', () => {
  it('gives back exactly what was packed: random bytes, runs, repeats, and every test song\'s code block', () => {
    const next = rng(5);
    const inputs = [new Uint8Array(0), Uint8Array.from([7]), new Uint8Array(300).fill(9)];
    for (let k = 0; k < 20; k++) {
      const len = 1 + Math.floor(next() * 3000);
      const a = new Uint8Array(len);
      for (let i = 0; i < len; i++) a[i] = next() < 0.3 && i > 10 ? a[i - 1 - Math.floor(next() * 10)] : Math.floor(next() * (k % 3 ? 256 : 4));
      inputs.push(a);
    }
    for (const [, song] of SONGS) inputs.push(F.buildSpectrum(song, { target: 'ZX128' }).code);
    for (const a of inputs) {
      const p = F.packBytes(a);
      expect(Array.from(F.unpackBytes(p).bytes)).toEqual(Array.from(a));
      expect(p[p.length - 1]).toBe(0xff);
    }
  });

  it('every token is one the form has: literals of 1 to 128, near copies of 3 to 66 at 1 to 256 back, far copies of 3 to 65 at 1 to 32,768 back', () => {
    let nears = 0;
    let fars = 0;
    for (const [, song] of SONGS) {
      const p = F.packBytes(F.buildSpectrum(song, { target: 'ZX128' }).code);
      let out = 0;
      for (let i = 0; p[i] !== 0xff;) {
        const t = p[i];
        if (t < 0x80) { out += t + 1; i += t + 2; continue; }
        if (t < 0xc0) {
          const near = p[i + 1] + 1;
          expect(near).toBeLessThan(out + 1);
          out += t - 0x7d;
          i += 2;
          nears++;
          continue;
        }
        const dist = (p[i + 1] | (p[i + 2] << 8)) + 1;
        expect(dist).toBeLessThan(out + 1);
        expect(dist).toBeLessThan(32769);
        // A far copy is used only where no near one would do as well.
        expect(dist > 256 || t - 0xbd > 66).toBe(true);
        out += t - 0xbd;
        i += 3;
        fars++;
      }
    }
    expect(nears).toBeGreaterThan(0);
    expect(fars).toBeGreaterThan(0);
  });

  it('the search is exact: the packing is as small as any can be, on 40 short inputs', () => {
    const next = rng(11);
    for (let k = 0; k < 40; k++) {
      const len = 1 + Math.floor(next() * 60);
      const a = new Uint8Array(len);
      for (let i = 0; i < len; i++) a[i] = i > 3 && next() < 0.5 ? a[Math.floor(next() * i)] : Math.floor(next() * 3);
      expect(F.packBytes(a).length, 'input ' + k).toBe(fewest(a));
    }
    // Longer inputs, with repeats from further back than 256 bytes.
    for (let k = 0; k < 8; k++) {
      const len = 300 + Math.floor(next() * 500);
      const a = new Uint8Array(len);
      for (let i = 0; i < len; i++) a[i] = i > 280 && next() < 0.6 ? a[i - 257 - Math.floor(next() * 20)] : Math.floor(next() * 4);
      expect(F.packBytes(a).length, 'long input ' + k).toBe(fewest(a));
    }
  });
});

describe('the unpacker in the test-only Z80 core (15.8 test 5)', () => {
  const times = [];
  for (const [name, song] of SONGS) {
    for (const target of ['ZX128', 'PENTAGON']) {
      it(`${name} on the ${target}: unpacked in place to exactly the code block; nothing else in memory changes`, () => {
        const r = F.exportTap(song, { target, name: 'x' });
        const sp = r.spectrum;
        const start = sp.banks.length ? sp.origin - (sp.origin - App.players.banks.origin) : sp.origin;
        const code = z80.readTap(F.exportTap(song, { target, name: 'x', pack: false }).bytes)[3].data;   // after the loader, before the screen (EXP-015)
        const packed = F.packBytes(code);
        const margin = F.packMargin(packed, code.length);
        const loadAt = start + code.length + margin - packed.length;
        const at = loadAt + packed.length;
        // The unpacker as the export assembles it, but going back to the test at the end.
        const stub = F.z80asm.assemble(App.players.sources.unpack, { defines: { ORIGIN: at, PACKED: loadAt, DEST: start, GO: 0x3ffe } }).bytes;
        const m = z80.createMachine({ model: target === 'ZX128' ? '128k' : 'pentagon' });
        for (let a = 0x5c00; a < 0xc000; a++) m.poke(a, (a * 7) & 0xff);
        m.load(loadAt, packed);
        m.load(at, stub);
        const before = [];
        for (let a = 0x4000; a < 0x10000; a++) before.push(m.peek(a));
        const run = m.call(at, { stack: 0x5c00, maxT: 20000000 });
        for (let i = 0; i < code.length; i++) if (m.peek(start + i) !== code[i]) throw new Error('byte ' + i + ' differs');
        let changed = 0;
        for (let a = 0x4000; a < 0x10000; a++) {
          const inOutput = a >= start && a < start + code.length;
          const inBlock = a >= loadAt && a < at + stub.length;
          const onStack = a >= 0x5c00 - 6 && a < 0x5c00;   // the return address and its two pushes
          if (!inOutput && !inBlock && !onStack && m.peek(a) !== before[a - 0x4000]) changed++;
        }
        expect(changed).toBe(0);
        if (r.packed) {
          expect(r.packed.margin).toBe(margin);
          expect(r.packed.load).toBe(loadAt);
        }
        times.push({ name, target, t: run.tstates, bytes: code.length });
      });
    }
  }

  it('the unpacking time is recorded', () => {
    const worst = times.reduce((a, b) => (b.t > a.t ? b : a), { t: 0 });
    console.log('NOTE: packed .tap, unpacking time: at most ' + worst.t.toLocaleString('en-GB') + ' T (' + worst.name + ', ' +
      (worst.t / 70908).toFixed(1) + ' frames of a 128K), once before the music starts');
    expect(times.length).toBe(SONGS.length * 2);
  });
});

describe('used only when the .tap comes out smaller', () => {
  it('every test song: the .tap is never larger than unpacked, and is packed whenever packing makes it smaller', () => {
    const rows = [];
    for (const [name, song] of SONGS) {
      for (const target of ['ZX128', 'PENTAGON']) {
        const packed = F.exportTap(song, { target, name: 'x' });
        const plain = F.exportTap(song, { target, name: 'x', pack: false });
        expect(packed.bytes.length, name).toBeLessThan(plain.bytes.length + 1);
        if (packed.packed) {
          expect(packed.packed.saved).toBe(plain.bytes.length - packed.bytes.length);
          expect(packed.notes.find((x) => x.id === 'packed')).toEqual({ id: 'packed', values: { n: packed.packed.saved } });
        } else expect(packed.notes.some((x) => x.id === 'packed')).toBe(false);
        if (target === 'ZX128') rows.push(name + ' ' + plain.bytes.length + ' -> ' + packed.bytes.length);
      }
    }
    console.log('NOTE: packed .tap sizes on the 128K: ' + rows.join(', '));
  });
});

// The bank blocks of a long stream (15.5: "and each bank block"): each
// packed where that is smaller, loaded into main memory past the player
// (free until the music starts) and unpacked from there into its bank by
// the bank loader before the music starts.
describe('the bank blocks of a long stream, packed (15.5)', () => {
  const core = App.core;
  const long = (seed, n) => longSong(core, seed, n);
  // The song on the 128K, its tempo kept there (core.onMachine, EDT-020).
  function appFrames(song) {
    const p = core.sequenceSong(core.onMachine(song, 'ZX128'));
    if (!p.loop.settles) return p.frames;
    const again = p.frames.slice(p.loopFrame);
    return p.frames.concat(again, again);
  }

  // A real song played twice: moonlight twice through, the
  // second time a semitone higher (scripts/measure-packed-banks.js).
  function twice(song0) {
    const s = JSON.parse(JSON.stringify(song0));
    const count = s.patterns.length;
    const order = s.positions.slice();
    for (let p = 0; p < count; p++) {
      const c = JSON.parse(JSON.stringify(s.patterns[p]));
      global.App.core.positionCells(c).forEach((list) => list.forEach((cell) => { if (cell && typeof cell.note === 'number' && cell.note < 95) cell.note += 1; }));
      s.patterns.push(c);
    }
    order.forEach((q) => s.positions.push(q + count));
    s.parts = [{ id: 'p1', name: 'x', priority: 0 }];
    return s;
  }

  // A real song in three banks was a test of the stream form, gone with
  // the one complete player (EXP-044): moonlight twice through fits main
  // memory there [M: .tap 6,994 bytes, no bank, 1 January 2027], so it
  // loads with no bank block; random notes still fill two and three banks.
  it('a real song, moonlight twice through, fits main memory on the one complete player: no bank block, the .tap packed', () => {
    const r = F.exportTap(twice(pt3('moonlight.pt3')), { target: 'ZX128', name: 'x' });
    expect(r.ok).toBe(true);
    expect(r.spectrum.banks.length).toBe(0);
    expect(r.packed.banks || 0).toBe(0);
  });

  it('random notes in two and three banks: each block packed, loaded past the player and unpacked into its bank; the .tap smaller; every frame as the app; the bank put back', () => {
    for (const [seed, n] of [[9, 40], [5, 60]]) {
      const song = long(seed, n);
      const r = F.exportTap(song, { target: 'ZX128', name: 'x' });
      const plain = F.exportTap(song, { target: 'ZX128', name: 'x', pack: false });
      const banks = r.spectrum.banks;
      expect(banks.length, 'seed ' + seed).toBeGreaterThan(1);
      expect(r.packed.banks).toBe(banks.length);
      expect(r.bytes.length).toBeLessThan(plain.bytes.length);
      expect(r.packed.saved).toBe(plain.bytes.length - r.bytes.length);
      expect(r.notes.find((x) => x.id === 'packed')).toEqual({ id: 'packed', values: { n: r.packed.saved } });
      const want = appFrames(song);
      // Unpacking the banks takes frames of its own before the music starts.
      const run = z80.runTap(r.bytes, { frames: want.length + 60, keyAt: want.length + 55 });
      const bankLoads = run.loads.filter((l) => l.bank !== null);
      expect(bankLoads.map((l) => l.bank)).toEqual(banks.map((b) => b.bank));
      expect(run.loads.every((l) => l.ok)).toBe(true);
      // Each block loads into main memory past the player and the stream's
      // header, and is unpacked from there into its bank (a full bank too).
      banks.forEach((b, i) => {
        expect(bankLoads[i].length).toBe(F.packBytes(b.bytes).length);
        expect(bankLoads[i].address).toBe(r.spectrum.origin + r.spectrum.code.length);
      });
      // The frames, after the unpacking frames (the music starts on a frame of its own).
      let first = 0;
      while (first < run.frameWrites.length && !run.frameWrites[first].length) first++;
      const w = run.frameWrites[first] || [];
      // The frame the unpacking ended in holds Start's writes alone: the chip silenced.
      expect(w.length > 0 && w.every((x) => x.value === 0 || x.reg === 7)).toBe(true);
      first++;
      const frames = run.frames.slice(first);
      for (let i = 0; i < want.length; i++) for (let k = 0; k < 14; k++) if (frames[i][k] !== want[i][k]) throw new Error(`seed ${seed} frame ${i} reg ${k}: ${frames[i][k]}, the app ${want[i][k]}`);
      expect(run.returned).toBe(true);
      expect(run.machine.port7ffd).toBe(0x10);
      console.log(`NOTE: packed bank blocks, ${banks.length} banks: .tap ${plain.bytes.length} -> ${r.bytes.length} bytes; blocks ` +
        bankLoads.map((l, i) => banks[i].bytes.length + ' -> ' + l.length).join(', ') + `; the music starts ${first} frames after the program`);
    }
  });

  it('the bank loader unpacks only the blocks packed: a block left as it is loads at #C000 and is not touched; a load that fails returns to BASIC', () => {
    const plainBlock = Uint8Array.from({ length: 300 }, (_, i) => (i * 37 + 11) & 0xff);
    const unpacked = Uint8Array.from({ length: 2000 }, (_, i) => [1, 2, 3, 4, 200][i % 5] ^ (i >> 9));
    const p = F.packBytes(unpacked);
    const at = 0xc000 + unpacked.length + F.packMargin(p, unpacked.length) - p.length;
    const L = F.z80asm.assemble(App.players.sources.banks, { defines: { PACKED: true, ORIGIN: App.players.banks.origin, PLAYER: 0x6000 } });
    const table = [2, 3, plainBlock.length & 0xff, plainBlock.length >> 8, 0x00, 0xc0, 6, p.length & 0xff, p.length >> 8, at & 0xff, at >> 8];
    for (const fail of [false, true]) {
      const m = z80.createMachine({ model: '128k' });
      m.setPaging(0x10);
      m.poke(0x5b5c, 0x10);
      m.load(L.origin, L.bytes);
      m.load(L.labels.table, Uint8Array.from(table));
      m.load(0x6000, Uint8Array.from([0xc9]));      // the player's program: back at once
      const blocks = [plainBlock, p];
      const loads = [];
      m.setTrap(0x0556, (mm) => {
        const s = mm.cpu.getState();
        const want = s.d * 256 + s.e;
        const data = blocks[loads.length];
        const ok = !(fail && loads.length === 1) && data.length === want;
        if (ok) mm.load(s.ix, data);
        loads.push({ address: s.ix, bank: mm.port7ffd & 7, ok });
        s.flags.C = ok ? 1 : 0;
        s.pc = mm.peek(s.sp) | (mm.peek(s.sp + 1) << 8);
        s.sp = (s.sp + 2) & 0xffff;
        mm.cpu.setState(s);
      });
      m.call(L.labels.program, { stack: 0x5e00, maxT: 50000000 });
      // The app's assembler gives sjasmplus's bytes for this loader.
      if (!fail && z80.assemblerPath()) {
        const head = `        define PACKED
        define ORIGIN ${App.players.banks.origin}
        define PLAYER 24576
`;
        expect(Array.from(z80.assemble(head + readFileSync('src/players/banks.asm', 'utf8')).bytes)).toEqual(Array.from(L.bytes));
      }
      expect(loads.map((l) => [l.address, l.bank])).toEqual([[0xc000, 3], [at, 6]]);
      expect(Array.from(m.bank(3).slice(0, 300))).toEqual(Array.from(plainBlock));
      if (!fail) expect(Array.from(m.bank(6).slice(0, unpacked.length))).toEqual(Array.from(unpacked));
      expect(m.port7ffd).toBe(0x10);
    }
  });
});
