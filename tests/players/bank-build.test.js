// SPDX-License-Identifier: GPL-3.0-or-later
// The bank build (docs/specs/compact-player-spec.md 15.6, a game-export
// option): the player, its song and its working memory in memory bank 4 or
// 6, and a stub in main memory that the game calls as it would call the
// player. Every case is run in the test-only Z80 core against the app's
// frames, on both machines. REQ: EXP-008, EXP-013, NFR-005.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readdirSync } = require('node:fs');
const z80 = require('../helpers/z80-harness.js');
const { onTarget, appFrames, same, fixture, pt3 } = require('../helpers/golden-songs.js');

const App = load('src/formats/game.js');
const F = App.formats;
const core = App.core;
const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };
const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];
const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();
const SONGS = FIXTURES.map((n) => [n, fixture(n)]).concat(PT3.map((f) => [f, pt3(f)]));

// The game's side: bank 0 in at 49,152 with a marker the stub must not
// disturb, the stub in main memory, the block loaded into its bank. Each
// call must come back with the game's paging put back.
function playBank(r, machine, frames, extra) {
  const m = z80.createMachine({ model: MODEL[machine] });
  const back = r.bankBack;
  m.setPaging(back);
  // The 128K's own record of port #7FFD, which Start reads.
  m.poke(23388, back);
  m.loadBank(r.bank, r.address - 49152, r.bin);
  if (r.songBin && r.what !== 'player') {
    if (r.songAddress >= 49152) m.loadBank(r.bank, r.songAddress - 49152, r.songBin);
    else m.load(r.songAddress, r.songBin);
  }
  m.load(r.stub.address, r.stub.bytes);
  const marker = [0x5a, 0xa5, 0x3c, 0xc3];
  m.loadBank(back & 7, 0x3ff0, marker);
  if (extra && extra.before) extra.before(m);
  const check = (what) => {
    if (m.port7ffd !== back) throw new Error(what + ': the paging was not put back: ' + m.port7ffd);
    for (let i = 0; i < 4; i++) if (m.bank(back & 7)[0x3ff0 + i] !== marker[i]) throw new Error(what + ': the game\'s bank was written');
  };
  const out = [];
  const calls = [];
  m.call(r.entries.start, { stack: 0xbff0 });
  check('Start');
  for (let i = 0; i < frames; i++) {
    if (extra && extra.each) extra.each(m, i);
    const c = m.call(r.entries.play, { stack: 0xbff0 });
    check('Play ' + i);
    calls.push(c);
    out.push(z80.snapshot(m.ay.regs, c.writes));
  }
  return { frames: out, calls, machine: m };
}

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('the bank build (15.6)', () => {
  it('every test song, both forms where they fit, in bank 4 and bank 6, plays as the app on both machines with the game\'s paging put back', () => {
    let n = 0;
    const freed = [];
    for (const [name, song] of SONGS) {
      for (const machine of ['ZX128', 'PENTAGON']) {
        const want = appFrames(song, machine);
        for (const bank of [4, 6]) {
          const r = F.buildGame(song, { target: machine, bank, stubAddress: 32768 });
          if (!r.ok) { expect(['export.game-too-big', 'export.game.past-end'], name).toContain(r.id); continue; }
          expect(r.bank).toBe(bank);
          expect(r.address).toBeGreaterThanOrEqual(49152);
          expect(r.work).toBeGreaterThanOrEqual(49152);
          expect(r.workEnd).toBeLessThanOrEqual(65536);
          expect(r.entries.play).toBe(32768 + 3);
          same(playBank(r, machine, want.length).frames, want, `${name} ${machine} bank ${bank}`);
          n++;
          if (machine === 'ZX128' && bank === 4) {
            const plain = F.buildGame(song, { target: machine, address: 32768 });
            if (plain.ok) freed.push(name + ' ' + (plain.bytes + (plain.workEnd - plain.work) - r.stub.size));
          }
        }
      }
    }
    expect(n).toBeGreaterThan(30);
    console.log('NOTE: bank build, main memory freed against the same song at 32,768 (block and working memory less the stub): ' + freed.join(', '));
  });

  it('the stub costs the T-states the time model counts, on every call', () => {
    const song = pt3('moonlight.pt3');
    for (const fade of [false, true]) {
      const r = F.buildGame(song, { target: 'ZX128', bank: 4, stubAddress: 32768, fade });
      expect(r.ok).toBe(true);
      const plain = F.buildGame(song, { target: 'ZX128', address: r.address, work: r.work, fade });
      // The same player in the same place, called directly.
      expect(Array.from(plain.bin)).toEqual(Array.from(r.bin));
      const m = z80.createMachine({ model: '128k' });
      m.setPaging(4);
      m.load(plain.address, plain.bin);
      m.call(plain.address, { stack: 0xbff0 });
      const direct = [];
      for (let i = 0; i < 40; i++) direct.push(m.call(plain.address + 3, { stack: 0xbff0 }).tstates);
      const banked = playBank(r, 'ZX128', 40).calls.map((c) => c.tstates);
      for (let i = 0; i < 40; i++) expect(banked[i] - direct[i], 'frame ' + i + (fade ? ' with the volume' : '')).toBe(r.stub.t);
      expect(r.slowestT).toBe(plain.slowestT + r.stub.t);
      console.log('NOTE: bank stub' + (fade ? ' with the music volume' : '') + ': ' + r.stub.size + ' bytes, ' + r.stub.t + ' T a call');
    }
  });

  it('the game\'s bytes work through the stub: finished, events, the music volume and fade, the song address', () => {
    // The music volume: the target written to the stub reaches the player,
    // and Volume now comes back.
    const song = pt3('moonlight.pt3');
    const r = F.buildGame(song, { target: 'ZX128', bank: 6, fade: true });
    expect(r.ok).toBe(true);
    expect(r.entries.start).toBe(32768);
    const run = playBank(r, 'ZX128', 60, { each: (m, i) => { if (i === 10) { m.poke(r.entries.volumeTarget, 0); m.poke(r.entries.fadeSpeed, 1); } } });
    const m = run.machine;
    expect(m.peek(r.entries.volumeNow)).toBe(0);
    expect(m.peek(r.entries.volumeTarget)).toBe(0);
    // Start sets them again, and the stub shows it.
    m.call(r.entries.start, { stack: 0xbff0 });
    expect(m.peek(r.entries.volumeTarget)).toBe(15);
    expect(m.peek(r.entries.volumeNow)).toBe(15);
    // Finished: the data's loop position set to "no loop" (#FF, as the
    // game build's own test does); the song ends and the stub's byte says so.
    const tones = fixture('tones');
    const r2 = F.buildGame(tones, { target: 'ZX128', bank: 4, form: 'compact' });
    expect(r2.ok).toBe(true);
    r2.bin[r2.playerBuild.size + 2] = 0xff;
    const frames = core.sequenceSong(onTarget(tones, 'ZX128')).frames.length;
    const run2 = playBank(r2, 'ZX128', frames - 10);
    expect(run2.machine.peek(r2.entries.finished)).toBe(0);
    for (let i = 0; i < 20; i++) run2.machine.call(r2.entries.play, { stack: 0xbff0 });
    expect(run2.machine.peek(r2.entries.finished)).not.toBe(0);
    // The song apart, in main memory: the stub carries its address to the player.
    const apart = F.buildGame(song, { target: 'ZX128', bank: 4, songAddress: 40000 });
    expect(apart.ok).toBe(true);
    expect(apart.entries.songAddress).toBe(32768 + 15);
    const want = appFrames(song, 'ZX128');
    same(playBank(apart, 'ZX128', want.length).frames, want, 'the song apart at 40000');
    // And moved by the game: written to the stub before Start.
    const moved = playBank(apart, 'ZX128', want.length, {
      before: (mm) => { mm.load(41000, apart.songBin); mm.poke(apart.entries.songAddress, 41000 & 0xff); mm.poke(apart.entries.songAddress + 1, 41000 >> 8); for (let a = 40000; a < 40000 + apart.songBin.length && a < 41000; a++) mm.poke(a, 0); }
    });
    same(moved.frames, want, 'the song moved by the game to 41000');
  });

  it('events come back through the stub', () => {
    const withEvents = SONGS.map(([n, s]) => [n, F.buildGame(s, { target: 'ZX128', bank: 4 })]).filter(([, r]) => r.ok && r.events);
    for (const [name, r] of withEvents) {
      const plain = F.buildGame(SONGS.find(([n]) => n === name)[1], { target: 'ZX128', address: r.address, work: r.work });
      const m = z80.createMachine({ model: '128k' });
      m.setPaging(4);
      m.load(plain.address, plain.bin);
      m.call(plain.address, { stack: 0xbff0 });
      const run = playBank(r, 'ZX128', 0);
      for (let i = 0; i < 200; i++) {
        m.call(plain.address + 3, { stack: 0xbff0 });
        run.machine.call(r.entries.play, { stack: 0xbff0 });
        for (const k of ['finished', 'event', 'eventCount']) expect(run.machine.peek(r.entries[k]), name + ' ' + k + ' frame ' + i).toBe(m.peek(plain.entries[k]));
      }
    }
  });

  it('the stub keeps interrupts as they were: off when Play is called from the interrupt, on again when they were on', () => {
    const r = F.buildGame(fixture('tones'), { target: 'ZX128', bank: 4 });
    const m = z80.createMachine({ model: '128k' });
    m.setPaging(r.bankBack);
    m.loadBank(4, r.address - 49152, r.bin);
    m.load(r.stub.address, r.stub.bytes);
    m.call(r.entries.start, { stack: 0xbff0, registers: { iff1: 1, iff2: 1 } });
    expect(!!m.state().iff1).toBe(true);
    m.call(r.entries.play, { stack: 0xbff0, registers: { iff1: 0, iff2: 0 } });
    expect(!!m.state().iff1).toBe(false);
  });

  it('the stub reads the interrupt state twice, as the players do: a first read taken as off (an NMOS Z80 interrupted during LD A,I) still returns with interrupts on', () => {
    const r = F.buildGame(fixture('tones'), { target: 'ZX128', bank: 4 });
    // The first LD A,I made to read interrupts as off: SUB A with a NOP
    // (P/V 0), as the processor reads it when an interrupt is taken during
    // it. The rest of the stub as built.
    const bytes = Uint8Array.from(r.stub.bytes);
    let at = -1;
    for (let i = 0; i + 1 < bytes.length && at < 0; i++) if (bytes[i] === 0xed && bytes[i + 1] === 0x57) at = i;
    expect(at).toBeGreaterThanOrEqual(0);
    bytes[at] = 0x97;
    bytes[at + 1] = 0x00;
    const m = z80.createMachine({ model: '128k' });
    m.setPaging(r.bankBack);
    m.poke(23388, r.bankBack);
    m.loadBank(4, r.address - 49152, r.bin);
    m.load(r.stub.address, bytes);
    for (const entry of ['start', 'play', 'stop']) {
      m.call(r.entries[entry], { stack: 0xbff0, registers: { iff1: 1, iff2: 1 } });
      expect(!!m.state().iff1, entry + ' from main code').toBe(true);
    }
    m.call(r.entries.play, { stack: 0xbff0, registers: { iff1: 0, iff2: 0 } });
    expect(!!m.state().iff1, 'Play from the interrupt').toBe(false);
  });

  it('the game\'s own paging is what the stub puts back: the screen and ROM bits kept, its bank_back byte written by the game', () => {
    const song = fixture('tones');
    const r = F.buildGame(song, { target: 'ZX128', bank: 6, bankBack: 0x18 });
    expect(r.ok).toBe(true);
    expect(r.stub.bytes[r.stub.bankBack - r.stub.address]).toBe(0x18);
    const want = appFrames(song, 'ZX128');
    same(playBank(r, 'ZX128', want.length).frames, want, 'bank_back #18');
    // A game that pages bank 3 in writes 3 to bank_back.
    const r3 = F.buildGame(song, { target: 'ZX128', bank: 4, bankBack: 0x13 });
    same(playBank(r3, 'ZX128', want.length).frames, want, 'bank_back #13');
  });

  it('Start takes the paging from the 128K\'s own record at 23,388; the game may write bank_back after', () => {
    const song = fixture('tones');
    const want = appFrames(song, 'ZX128');
    const r = F.buildGame(song, { target: 'ZX128', bank: 4 });
    const m = z80.createMachine({ model: '128k' });
    m.loadBank(4, r.address - 49152, r.bin);
    m.load(r.stub.address, r.stub.bytes);
    // The game runs with bank 3 in and the second screen shown: its record says so.
    m.setPaging(0x1b);
    m.poke(23388, 0x1b);
    m.call(r.entries.start, { stack: 0xbff0 });
    expect(m.peek(r.entries.bankBack)).toBe(0x1b);
    expect(m.port7ffd).toBe(0x1b);
    const out = [];
    for (let i = 0; i < want.length; i++) {
      // Halfway, the game pages bank 1 in and writes it to bank_back.
      if (i === 100) { m.setPaging(0x11); m.poke(r.entries.bankBack, 0x11); }
      const c = m.call(r.entries.play, { stack: 0xbff0 });
      expect(m.port7ffd, 'Play ' + i).toBe(i < 100 ? 0x1b : 0x11);
      out.push(z80.snapshot(m.ay.regs, c.writes));
    }
    same(out, want, 'paging from 23,388');
    // Start again reads the record again; Play does not.
    m.poke(23388, 0x10);
    m.setPaging(0x10);
    m.call(r.entries.play, { stack: 0xbff0 });
    expect(m.port7ffd).toBe(0x11);
    m.setPaging(0x10);
    m.call(r.entries.start, { stack: 0xbff0 });
    expect(m.peek(r.entries.bankBack)).toBe(0x10);
    expect(m.port7ffd).toBe(0x10);
  });

  it('a stub broken on purpose is caught: the paging not put back, the bank not paged in, the volume not passed in', () => {
    const song = pt3('moonlight.pt3');
    const want = appFrames(song, 'ZX128');
    const breakAt = (r, from, to, nth) => {
      const b = r.stub.bytes;
      const at = [];
      for (let i = 0; i + from.length <= b.length; i++) if (from.every((x, k) => b[i + k] === x)) at.push(i);
      const i = nth === 'last' ? at[at.length - 1] : at[0];
      expect(i === undefined).toBe(false);
      to.forEach((x, k) => { b[i + k] = x; });
    };
    const fails = (r, what) => {
      let caught = false;
      try { same(playBank(r, 'ZX128', want.length, what.extra).frames, want, what.name); } catch { caught = true; }
      expect(caught, what.name).toBe(true);
    };
    let r = F.buildGame(song, { target: 'ZX128', bank: 4 });
    breakAt(r, [0xed, 0x79], [0, 0], 'last');
    fails(r, { name: 'the paging not put back' });
    r = F.buildGame(song, { target: 'ZX128', bank: 4 });
    breakAt(r, [0xed, 0x79], [0, 0], 'first');
    fails(r, { name: 'the bank not paged in' });
    r = F.buildGame(song, { target: 'ZX128', bank: 4, fade: true });
    // ld (PLAYER+12),hl: 22 nn nn, the first store into the player.
    breakAt(r, [0x22, (r.address + 12) & 0xff, (r.address + 12) >> 8], [0, 0, 0], 'first');
    // Unbroken, a target of 3 written to the stub brings Volume now to 3
    // (the test above); broken, the player never sees it.
    const run = playBank(r, 'ZX128', 40, { each: (m, i) => { if (i === 5) m.poke(r.entries.volumeTarget, 3); } });
    expect(run.machine.peek(r.entries.volumeNow), 'the volume not passed in').toBe(15);
  });

  it('what cannot be placed is refused, never thrown', () => {
    const song = fixture('tones');
    expect(F.buildGame(song, { target: 'ZX128', bank: 5 }).id).toBe('bank-which');
    expect(F.buildGame(song, { target: 'ZX128', bank: 4, address: 32768 }).id).toBe('bank-range');
    expect(F.buildGame(song, { target: 'ZX128', bank: 4, work: 40000 }).id).toBe('bank-range');
    expect(F.buildGame(song, { target: 'ZX128', bank: 4, stubAddress: 49100 }).id).toBe('bank-stub-range');
    expect(F.buildGame(song, { target: 'ZX128', bank: 4, stubAddress: 1000 }).id).toBe('export.game.rom');
    expect(F.buildGame(song, { target: 'ZX128', bank: 4, songAddress: 32770, stubAddress: 32768 }).id).toBe('export.game.overlap');
  });
});
