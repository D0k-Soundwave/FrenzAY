// SPDX-License-Identifier: GPL-3.0-or-later
// The bank build (docs/specs/compact-player-spec.md 15.6, machine guide
// 2.4; docs/specs/mixed-player-spec.md 9: "a placement of one block") on
// the one complete player (EXP-044): the player, its song and its working
// memory in memory bank 4 or 6 at 49,152 or above, behind the same stub in
// main memory as the compact form's (src/players/bank-stub.asm). The block
// in the bank is the complete player's game build byte for byte; every
// frame equals the engine's, steady writes off and on, on both machines;
// each call costs the stub's T-states and no more; the stub keeps the
// interrupt state as it finds it, so Play may be called from the game's
// interrupt handler; the player's own bank change (a banked .tap only)
// keeps it too (9.7).
// REQ: EXP-044, EXP-013, EXP-006, FMT-006, NFR-005.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const z80 = require('../helpers/z80-harness.js');
const G = require('../helpers/foundation-guard.js');
const MS = require('../helpers/mixed-songs.js');
const { longSong } = require('../helpers/long-song.js');

const SHIPPED = G.shippedSongs();
const App = global.App;
load('src/ui/strings.js');
load('src/identity.js');
load('src/ui/strings-en.js');
load('src/ui/strings-export-en.js');
load('src/formats/mixed.js');
load('src/players/index.js');
load('src/formats/game.js');
load('src/core/effect-design.js');
load('src/core/effect-notes.js');
load('src/allocator/effect-room.js');
load('src/formats/effect-bank.js');
const F = App.formats;
const core = App.core;
const t = App.ui.t;
const FX = require('../helpers/mixed-effects-run.js');
const { MACHINES, sameFrames, schedule, reference } = FX;
const tools = [['sjasmplus', z80.assemblerPath() && ((s) => z80.assemble(s).bytes)], ['pasmo', z80.pasmoPath() && z80.assemblePasmo]];

const song = (id) => SHIPPED.find(([x]) => x === id)[1];
// Some songs of test 1 for every run here; the proof of the job ran all of
// them (the report gives the figures).
const SOME = MS.songs().filter(([id]) => ['shipped demo', 'shipped starter blues', 'fixture tones', 'fixture effects', 'pt3 moonlight.pt3'].includes(id));
const STACK = 0xbff0;

// The engine's frames, the loop three times (a song that ends, once).
function want(s, machine) {
  const p = core.sequenceSong(F.songOnMachine(JSON.parse(JSON.stringify(s)), machine));
  return p.playsOnce ? p.frames : MS.threePasses(p.frames, p.loopFrame);
}

// The game's side (as bank-build.test.js): the game's paging in, its record
// at 23,388, a marker in the game's bank at 49,152 the stub must leave, the
// block in its bank and the stub in main memory. Each call must come back
// with the game's paging put back and the marker unchanged.
function machineFor(r, machine) {
  const m = z80.createMachine({ model: MACHINES[machine] });
  const back = r.bankBack;
  m.setPaging(back);
  m.poke(23388, back);
  m.loadBank(r.bank, r.address - 49152, r.bin);
  if (r.songBin && r.what !== 'player') {
    if (r.songAddress >= 49152) m.loadBank(r.bank, r.songAddress - 49152, r.songBin);
    else m.load(r.songAddress, r.songBin);
  }
  m.load(r.stub.address, r.stub.bytes);
  m.loadBank(back & 7, 0x3ff0, [0x5a, 0xa5, 0x3c, 0xc3]);
  return m;
}
function checkBack(m, r, what) {
  if (m.port7ffd !== r.bankBack) throw new Error(what + ': the paging was not put back: ' + m.port7ffd);
  const mk = m.bank(r.bankBack & 7);
  if (mk[0x3ff0] !== 0x5a || mk[0x3ff1] !== 0xa5 || mk[0x3ff2] !== 0x3c || mk[0x3ff3] !== 0xc3) throw new Error(what + ': the game\'s bank was written');
}
// Start, then Play `count` times through the stub; effects asked for
// before each call (calls[k], with B the shift); interrupts as `ints`.
function playStub(r, machine, count, o) {
  const opt = o || {};
  const m = machineFor(r, machine);
  const regs = opt.ints === undefined ? {} : { iff1: opt.ints, iff2: opt.ints };
  m.call(r.entries.start, { stack: STACK, registers: regs });
  checkBack(m, r, 'Start');
  const frames = [];
  const times = [];
  const game = [];
  for (let k = 0; k < count; k++) {
    for (const c of (opt.calls && opt.calls[k]) || []) {
      m.call(r.entries.effect, { stack: STACK, registers: Object.assign({ a: c, b: opt.shift || 0 }, regs) });
      checkBack(m, r, 'Effect ' + k);
    }
    const x = m.call(r.entries.play, { stack: STACK, registers: regs });
    checkBack(m, r, 'Play ' + k);
    if (opt.ints !== undefined && m.state().iff1 !== opt.ints) throw new Error('Play ' + k + ' changed the interrupt state');
    frames.push(z80.snapshot(m.ay.regs, x.writes));
    times.push(x.tstates);
    game.push([m.peek(r.entries.finished), m.peek(r.entries.event), m.peek(r.entries.eventCount), m.peek(r.entries.volumeNow), m.peek(r.entries.effectNow), m.peek(r.entries.effectChannel)].join(' '));
  }
  return { m, frames, times, game };
}
// The same block called directly, paged in for good (no stub).
function playDirect(r, machine, count, o) {
  const opt = o || {};
  const m = z80.createMachine({ model: MACHINES[machine] });
  m.setPaging(r.bank !== undefined ? r.bank : 0);
  m.load(r.address, r.bin);
  if (r.apart) m.load(r.songAddress, r.songBin);
  m.call(r.entries.start, { stack: STACK });
  const frames = [];
  const times = [];
  const game = [];
  for (let k = 0; k < count; k++) {
    for (const c of (opt.calls && opt.calls[k]) || []) m.call(r.entries.effect, { stack: STACK, registers: { a: c, b: opt.shift || 0 } });
    const x = m.call(r.entries.play, { stack: STACK });
    frames.push(z80.snapshot(m.ay.regs, x.writes));
    times.push(x.tstates);
    game.push([m.peek(r.entries.finished), m.peek(r.entries.event), m.peek(r.entries.eventCount), m.peek(r.entries.volumeNow), m.peek(r.entries.effectNow), m.peek(r.entries.effectChannel)].join(' '));
  }
  return { frames, times, game };
}

describe('the bank build on the one complete player (15.6, EXP-044)', () => {
  for (const [id, s] of SOME) {
    for (const machine of Object.keys(MACHINES)) {
      it(`${id}, ${machine}: banks 4 and 6, steady off and on: every frame the engine's, the loop three times; the block the game build's bytes; each call the stub's T more than the player called directly`, () => {
        const w = want(s, machine);
        for (const [bank, steady] of [[4, false], [6, true]]) {
          const r = F.buildGame(s, { target: machine, form: 'mixed', bank, stubAddress: 32768, steady, effects: false });
          expect(r.ok, id).toBe(true);
          expect(r.form).toBe('mixed');
          expect(r.bank).toBe(bank);
          expect(r.address).toBe(49152);
          expect(r.workEnd).toBeLessThanOrEqual(65536);
          expect(r.entries.play).toBe(32768 + 3);
          // One source: the block is the game build at the same place.
          const plain = F.buildGame(s, { target: machine, form: 'mixed', address: r.address, work: r.work, steady, effects: false });
          expect(Array.from(r.bin)).toEqual(Array.from(plain.bin));
          // Steady writes send the chip's values first in each call: the
          // music one frame later (help text, steady chip timing).
          const lag = steady ? 1 : 0;
          const n = w.length + lag;
          const got = playStub(r, machine, n);
          sameFrames(got.frames.slice(lag), w, `${id} ${machine} bank ${bank}${steady ? ' steady' : ''}`);
          const direct = playDirect(Object.assign({}, plain, { bank }), machine, n);
          for (let k = 0; k < n; k++) if (got.times[k] - direct.times[k] !== r.stub.t) throw new Error(`${id}: Play ${k} took ${got.times[k] - direct.times[k]} T more through the stub, the model says ${r.stub.t}`);
          expect(got.game).toEqual(direct.game);
          expect(r.slowestT).toBe(plain.slowestT + r.stub.t);
          expect(r.mainMemory).toBe(r.stub.size);
        }
      });
    }
  }

  it('the stub has every game byte of the block (6.1): Volume target and fade speed in, Volume now, Event and Event count back, the song address and the song number', () => {
    const s = song('demo');
    const r = F.buildGame(s, { target: 'ZX128', form: 'mixed', bank: 4, effects: false });
    expect(r.ok).toBe(true);
    const d = r.stub.defines;
    for (const k of ['VOLUME', 'SONG_ADDR', 'SONG_SET', 'EFFECTS', 'PITCH']) expect(d[k], k).toBe(true);
    expect(r.entries.songAddress).toBe(r.stub.address + 15);
    expect(r.entries.songNumber).toBe(r.stub.address + 17);
    expect(r.entries.effect).toBe(r.stub.address + 18);
    expect(r.entries.effectNow).toBe(r.stub.address + 21);
    expect(r.entries.effectChannel).toBe(r.stub.address + 22);
    // The music volume moved by the game through the stub.
    const plain = F.buildGame(s, { target: 'ZX128', form: 'mixed', address: r.address, work: r.work, effects: false });
    const w = want(s, 'ZX128').length;
    const each = (m, e, k) => { if (k === 30) { m.poke(e.volumeTarget, 4); m.poke(e.fadeSpeed, 2); } };
    const viaStub = machineFor(r, 'ZX128');
    const direct = z80.createMachine({ model: '128k' });
    direct.setPaging(4);
    direct.load(plain.address, plain.bin);
    viaStub.call(r.entries.start, { stack: STACK });
    direct.call(plain.entries.start, { stack: STACK });
    for (let k = 0; k < Math.min(w, 200); k++) {
      each(viaStub, r.entries, k);
      each(direct, plain.entries, k);
      const a = viaStub.call(r.entries.play, { stack: STACK });
      const b = direct.call(plain.entries.play, { stack: STACK });
      expect(z80.snapshot(viaStub.ay.regs, a.writes), 'frame ' + k).toEqual(z80.snapshot(direct.ay.regs, b.writes));
      expect(viaStub.peek(r.entries.volumeNow), 'Volume now ' + k).toBe(direct.peek(plain.entries.volumeNow));
    }
    expect(viaStub.peek(r.entries.volumeNow)).toBe(4);
    // The song apart in main memory, its address carried by the stub.
    const apart = F.buildGame(s, { target: 'ZX128', form: 'mixed', bank: 6, songAddress: 40000, effects: false });
    expect(apart.ok).toBe(true);
    expect(apart.stub.defines.SONG).toBe(40000);
    sameFrames(playStub(apart, 'ZX128', w).frames, want(s, 'ZX128'), 'the song apart at 40000');
  });

  it('events come back through the stub, every call as the player called directly', () => {
    const s = JSON.parse(JSON.stringify(song('demo')));
    (s.patterns || []).forEach((p, i) => { p.events = [{ row: 0, value: 1 + (i % 250) }]; });
    const r = F.buildGame(s, { target: 'PENTAGON', form: 'mixed', bank: 4, effects: false });
    expect(r.ok).toBe(true);
    expect(r.events).toBe(true);
    expect(r.stub.defines.EVENTS).toBe(true);
    const plain = F.buildGame(s, { target: 'PENTAGON', form: 'mixed', address: r.address, work: r.work, effects: false });
    const n = want(s, 'PENTAGON').length;
    const got = playStub(r, 'PENTAGON', n);
    const direct = playDirect(Object.assign({}, plain, { bank: 4 }), 'PENTAGON', n);
    expect(got.game).toEqual(direct.game);
    expect(got.game.some((g) => g.split(' ')[2] !== '0')).toBe(true);
  });

  for (const machine of Object.keys(MACHINES)) {
    it(`${machine}: game effects through the stub's Effect entry, the shift in B kept across the paging: every frame the song with the effect over it, Effect now and Effect channel as the player called directly`, () => {
      const EFFECTS = [
        { id: 'r1', name: 'r1', frames: core.effects.randomise(1).frames },
        { id: 'slide', name: 'slide', frames: [0, 1, 2, 3, 4, 5].map((k) => ({ volume: 15 - k, tone: 200 + 10 * k })) },
        { id: 'hiss', name: 'hiss', frames: [3, 4, 5, 6, 8].map((n, k) => ({ volume: 12 - k, noise: n })) }
      ];
      const s = F.songOnMachine(JSON.parse(JSON.stringify(song('starter blues'))), machine);
      s.effects = EFFECTS;
      const r = F.buildGame(s, { target: machine, form: 'mixed', bank: 4 });
      expect(r.ok).toBe(true);
      expect(r.effects.count).toBe(3);
      const p = core.sequenceSong(s);
      const b = { played: p, loops: !p.playsOnce, effects: s.effects, ranges: s.effects.map(() => null), fx: r.mixed.effects, where: F.effectListsFor(s, p, {}), table: F.fullNoteTable(s) };
      const count = Math.min(300, p.frames.length + 40);
      const calls = schedule(b, 0, 7, count);
      const ref = reference(b, count, calls);
      const got = playStub(r, machine, count, { calls });
      sameFrames(got.frames, ref.frames, 'effects through the stub ' + machine);
      const plain = F.buildGame(s, { target: machine, form: 'mixed', address: r.address, work: r.work });
      const direct = playDirect(Object.assign({}, plain, { bank: 4 }), machine, count, { calls });
      expect(got.game).toEqual(direct.game);
    });
  }

  // With effects (EXP-017): the stub's cost on every Play call, an effect
  // playing or not, is the T the time model adds, and the slowest frame
  // counts it; a stub broken on purpose (its Effect entry sent to Play) is
  // caught by the frames.
  it('with effects: every Play call through the stub costs the stub\'s T more than the player called directly, and the slowest frame counts it; a stub with its Effect jump sent to Play is caught', () => {
    const EFFECTS = [
      { id: 'slide', name: 'slide', frames: [0, 1, 2, 3, 4, 5].map((k) => ({ volume: 15 - k, tone: 200 + 10 * k })) },
      { id: 'hiss', name: 'hiss', frames: [3, 4, 5, 6, 8].map((n, k) => ({ volume: 12 - k, noise: n })) }
    ];
    const s = F.songOnMachine(JSON.parse(JSON.stringify(song('starter blues'))), 'ZX128');
    s.effects = EFFECTS;
    for (const fade of [false, true]) {
      const r = F.buildGame(s, { target: 'ZX128', form: 'mixed', bank: 4, stubAddress: 32768, fade });
      expect(r.ok).toBe(true);
      expect(r.effects.count).toBe(2);
      const plain = F.buildGame(s, { target: 'ZX128', form: 'mixed', address: r.address, work: r.work, fade });
      expect(Array.from(r.bin)).toEqual(Array.from(plain.bin));
      const calls = { 5: [1], 30: [2], 33: [1] };
      const got = playStub(r, 'ZX128', 60, { calls });
      const direct = playDirect(Object.assign({}, plain, { bank: 4 }), 'ZX128', 60, { calls });
      for (let k = 0; k < 60; k++) if (got.times[k] - direct.times[k] !== r.stub.t) throw new Error(`Play ${k}${fade ? ' (fade)' : ''}: ${got.times[k] - direct.times[k]} T more through the stub, the model says ${r.stub.t}`);
      expect(got.game).toEqual(direct.game);
      expect(r.slowestT).toBe(plain.slowestT + r.stub.t);
    }
    const r = F.buildGame(s, { target: 'ZX128', form: 'mixed', bank: 4, stubAddress: 32768 });
    const p = core.sequenceSong(s);
    const b = { played: p, loops: !p.playsOnce, effects: s.effects, ranges: s.effects.map(() => null), fx: r.mixed.effects, where: F.effectListsFor(s, p, {}), table: F.fullNoteTable(s) };
    const calls = schedule(b, 0, 7, 60);
    const ref = reference(b, 60, calls);
    sameFrames(playStub(r, 'ZX128', 60, { calls }).frames, ref.frames, 'the stub as built');
    const at = r.entries.effect - r.stub.address;
    expect(r.stub.bytes[at]).toBe(0xc3);
    const bytes = Uint8Array.from(r.stub.bytes);
    bytes[at + 1] = r.entries.play & 0xff;
    bytes[at + 2] = r.entries.play >> 8;
    const broken = Object.assign({}, r, { stub: Object.assign({}, r.stub, { bytes }) });
    expect(() => sameFrames(playStub(broken, 'ZX128', 60, { calls }).frames, ref.frames, 'Effect sent to Play')).toThrow();
  });

  it('an effect of changeable pitch: the shift given in B reaches the player through the stub (the frames as the player called directly with the same B)', () => {
    const s = F.songOnMachine(JSON.parse(JSON.stringify(song('starter blues'))), 'ZX128');
    s.effects = [{ id: 'up', name: 'up', frames: [0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({ volume: 15 - k, tone: 400 - 20 * k })) }];
    const r = F.buildGame(s, { target: 'ZX128', form: 'mixed', bank: 6, pitch: { up: { low: -5, high: 7 } } });
    expect(r.ok, r.id).toBe(true);
    const plain = F.buildGame(s, { target: 'ZX128', form: 'mixed', address: r.address, work: r.work, pitch: { up: { low: -5, high: 7 } } });
    const calls = [];
    calls[3] = [1];
    calls[20] = [1];
    const shifted = [];
    for (const shift of [0, 3]) {
      const got = playStub(r, 'ZX128', 40, { calls, shift });
      const direct = playDirect(Object.assign({}, plain, { bank: 6 }), 'ZX128', 40, { calls, shift });
      sameFrames(got.frames, direct.frames, 'shift ' + shift);
      shifted.push(got.frames.map((f) => Array.from(f).join(' ')).join('|'));
    }
    // The shift made a difference: B was not lost on the way.
    expect(shifted[0] === shifted[1]).toBe(false);
  });
});

describe('interrupts: the stub and the player keep the state they find (15.6, 9.7)', () => {
  const s = song('starter blues');
  const r = F.buildGame(s, { target: 'ZX128', form: 'mixed', bank: 4, effects: false });

  it('called from the game\'s interrupt handler (interrupts off), Start, Play, Stop and Effect leave them off; from main code (on), they are on again; the frames the same either way', () => {
    expect(r.ok).toBe(true);
    const n = 120;
    const off = playStub(r, 'ZX128', n, { ints: 0, calls: { 10: [1] } });
    const on = playStub(r, 'ZX128', n, { ints: 1, calls: { 10: [1] } });
    sameFrames(off.frames, on.frames, 'interrupts off against on');
    for (const [ints, run] of [[0, off], [1, on]]) {
      for (const entry of ['stop', 'start', 'effect']) {
        run.m.call(r.entries[entry], { stack: STACK, registers: { a: 0, iff1: ints, iff2: ints } });
        expect(run.m.state().iff1, entry + ' with interrupts ' + ints).toBe(ints);
      }
    }
  });

  it('the stub reads the interrupt state twice: a first read taken as off (an NMOS Z80 interrupted during LD A,I) still returns with interrupts on', () => {
    const bytes = Uint8Array.from(r.stub.bytes);
    let at = -1;
    for (let i = 0; i + 1 < bytes.length && at < 0; i++) if (bytes[i] === 0xed && bytes[i + 1] === 0x57) at = i;
    expect(at).toBeGreaterThanOrEqual(0);
    bytes[at] = 0x97;
    bytes[at + 1] = 0x00;
    const m = machineFor(r, 'ZX128');
    m.load(r.stub.address, bytes);
    for (const entry of ['start', 'play', 'stop']) {
      m.call(r.entries[entry], { stack: STACK, registers: { iff1: 1, iff2: 1 } });
      expect(!!m.state().iff1, entry + ' from main code').toBe(true);
    }
    m.call(r.entries.play, { stack: STACK, registers: { iff1: 0, iff2: 0 } });
    expect(!!m.state().iff1, 'Play from the interrupt').toBe(false);
  });

  it('the player\'s own bank change inside Play (a banked song, 9.7) leaves interrupts off when Play is called with them off, on when on, at every cut and at the loop', () => {
    const banked = longSong(App.core, 21, 2);
    const frames = core.sequenceSong(F.songOnMachine(JSON.parse(JSON.stringify(banked)), 'ZX128')).frames;
    const loopFrame = 10;
    // at most 400 bytes a segment (the packer's test setting): several cuts
    const packed = F.packMixed(frames, { loopFrame, loops: true, banked: 400 });
    expect(packed.segments.length).toBeGreaterThan(2);
    const pl = F.mixedPlayer(packed, { prog: true, origin: 0x6000, work: 0xbd00 });
    for (const ints of [0, 1]) {
      const m = z80.createMachine({ model: '128k' });
      m.load(pl.origin, pl.bytes);
      m.load(pl.songAt, pl.song);
      packed.segments.forEach((sg, i) => m.loadBank(packed.banks[i], 0, sg));
      m.poke(0x5b5c, 0x10);
      m.setPaging(0x10);
      m.call(pl.start, { registers: { iff1: ints, iff2: ints } });
      m.call(pl.labels.page, { registers: { a: 0, iff1: ints, iff2: ints } });
      expect(m.state().iff1, 'the first page').toBe(ints);
      let switched = 0;
      for (let k = 0; k < 2 * frames.length; k++) {
        m.pagings = [];
        m.call(pl.play, { registers: { iff1: ints, iff2: ints } });
        switched += m.pagings.length;
        if (m.state().iff1 !== ints || m.state().iff2 !== ints) throw new Error(`Play ${k} with interrupts ${ints} left them ${m.state().iff1}`);
      }
      // every cut, then the loop's page, then the cuts again
      expect(switched).toBeGreaterThan(packed.cuts.length);
    }
  });
});

describe('the bank build exported on the complete player (help text AO)', () => {
  it('two parts, each plain assembler that assembles to its binary; the block\'s binary the game build\'s', () => {
    const s = song('demo');
    let checked = 0;
    for (const o of [{}, { songAddress: 52000, steady: true }]) {
      const x = F.exportGame(s, Object.assign({ target: 'ZX128', form: 'mixed', bank: 4, stubAddress: 30001, prefix: 'm_', title: 'Demo', t, effects: false }, o));
      expect(x.ok, JSON.stringify(o)).toBe(true);
      expect(x.game.bank).toBe(4);
      expect(Array.from(x.bin)).toEqual(Array.from(x.game.stub.bytes));
      expect(Array.from(x.bank.bin)).toEqual(Array.from(x.game.bin));
      expect(x.notes.some((n) => n.id === 'bank-frees')).toBe(true);
      const text = new TextDecoder().decode(x.asm);
      for (const label of ['m_start:', 'm_play:', 'm_stop:', 'm_song_number:', 'm_effect:', 'm_bank_back:']) expect(text.includes(label), label).toBe(true);
      for (const [tool, assemble] of tools) {
        if (!assemble) continue;
        expect(Array.from(assemble('        ORG 30001\n' + text)), tool + ' main ' + JSON.stringify(o)).toEqual(Array.from(x.bin));
        const bank = Array.from(assemble(`        ORG ${x.game.address}\n` + new TextDecoder().decode(x.bank.asm)));
        const wantB = Array.from(x.bank.bin);
        if (o.songAddress) { bank[15] = wantB[15]; bank[16] = wantB[16]; }
        expect(bank, tool + ' bank ' + JSON.stringify(o)).toEqual(wantB);
        checked++;
      }
    }
    if (z80.assemblerPath()) expect(checked).toBeGreaterThan(1);
  });

  it('what cannot be placed is refused with the same reasons as the compact form\'s bank build, never thrown', () => {
    const s = song('demo');
    expect(F.buildGame(s, { form: 'mixed', bank: 5 }).id).toBe('bank-which');
    expect(F.buildGame(s, { form: 'mixed', bank: 4, address: 40000 }).id).toBe('bank-range');
    expect(F.buildGame(s, { form: 'mixed', bank: 4, stubAddress: 100 }).id).toBe('export.game.rom');
    expect(F.buildGame(s, { form: 'mixed', bank: 4, stubAddress: 49100 }).id).toBe('bank-stub-range');
    expect(F.buildGame(s, { form: 'mixed', bank: 4, address: 65000 }).id).toBe('export.game.past-end');
  });
});
