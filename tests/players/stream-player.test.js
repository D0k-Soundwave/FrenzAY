// SPDX-License-Identifier: GPL-3.0-or-later
// The stream player (src/players/stream.asm, 0BSD), run in the test-only Z80
// core: its chip writes, frame by frame, against the app's register frames.
// docs/specs/stream-player-spec.md v1.4, section 10. REQ: EXP-001, EXP-004,
// EXP-005, FMT-003, LIC-005, NFR-005.
// REUSE-IgnoreStart
// (lines below mention licence tags as text, not as this file's licence)
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readFileSync } = require('node:fs');
const z80 = require('../helpers/z80-harness.js');
const { timeReport } = require('../helpers/frame-time.js');
const { randomFrames } = require('../helpers/frames.js');

const App = load('src/formats/stream.js');
load('src/players/index.js');
load('src/players/stream-bin.js');
const { packStream, unpackStream, streamBytes } = App.formats;
const { sequenceSong } = App.core;
const player = App.players.stream;
const L = player.labels;

const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];
const MACHINES = { '128k': { machine: 'ZX128', clock: 1773400 }, pentagon: { machine: 'PENTAGON', clock: 1750000 } };
const fixture = (name, model) => {
  const song = require('../helpers/song-held.js').held(global.App.core, JSON.parse(readFileSync(`tests/golden/fixtures/${name}.song.json`, 'utf8')));
  if (model) Object.assign(song.target, { machine: MACHINES[model].machine, clock: App.core.CLOCKS[MACHINES[model].machine] });
  return song;
};
const threePasses = (frames, loopFrame) => frames.concat(frames.slice(loopFrame), frames.slice(loopFrame));

// A machine with the player and the stream loaded as the .tap export loads them.
function machineFor(packed, model) {
  const m = z80.createMachine({ model });
  m.load(player.origin, App.players.bytesOf(player));
  m.load(L.song, streamBytes(packed));
  if (packed.banks[0] !== 0xff) packed.segments.forEach((s, i) => m.loadBank(packed.banks[i], 0, s));
  // 128 BASIC's record of port #7FFD, with the 48K ROM paged in.
  m.setPaging(0x10);
  m.poke(0x5b5c, 0x10);
  return m;
}

function compare(actual, expected) {
  expect(actual.length).toBe(expected.length);
  for (let i = 0; i < expected.length; i++) {
    for (let r = 0; r < 14; r++) {
      if (actual[i][r] !== expected[i][r]) throw new Error(`frame ${i} reg ${r}: player ${actual[i][r]}, app ${expected[i][r]}`);
    }
  }
}

describe('the prebuilt player', () => {
  it('is 0BSD, assembled from its source, and holds no text', () => {
    expect(readFileSync('src/players/stream-bin.js', 'utf8')).toMatch(/^\/\/ SPDX-License-Identifier: 0BSD/);
    expect(player.source).toBe('stream.asm');
    const text = Buffer.from(App.players.bytesOf(player)).toString('latin1');
    for (const word of ['GPL', 'BSD', 'icence', 'icense', 'http', 'opyright', '(c)', 'Spectrum', 'player']) expect(text).not.toContain(word);
  });

  it('matches a fresh assembly of stream.asm (when the assembler is installed)', () => {
    if (!z80.haveAssembler('the stream player rebuild check')) return;
    const { build, PLAYERS } = require('../../scripts/build-players.js');
    const fresh = build(PLAYERS.find((p) => p.key === 'stream'), 'x').text;
    const hexOf = (t) => t.match(/hex: \(([\s\S]*?)\),/)[1].replace(/[\s'+]/g, '');
    expect(hexOf(fresh)).toBe(player.hex);
  });

  it('starts with the chip in the starting state: R0 to R6 = 0, R7 = #3F, R8 to R12 = 0', () => {
    const packed = packStream(sequenceSong(fixture('tones')).frames, { loopFrame: 0 });
    const m = machineFor(packed);
    for (let r = 0; r < 13; r++) m.ay.regs[r] = 0x55;
    const w = m.call(L.start).writes;
    expect(w.map((x) => x.reg)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(Array.from(m.ay.regs.slice(0, 13))).toEqual([0, 0, 0, 0, 0, 0, 0, 0x3f, 0, 0, 0, 0, 0]);
  });
});

describe('player against app (section 10)', () => {
  for (const model of Object.keys(MACHINES)) {
    for (const name of FIXTURES) {
      it(`${name} on the ${model === '128k' ? '128K' : 'Pentagon'}: every frame for the song and three times round the loop`, () => {
        const played = sequenceSong(fixture(name, model));
        const packed = packStream(played.frames, { loopFrame: played.loopFrame });
        const want = threePasses(played.frames, played.loopFrame);
        compare(unpackStream(packed, want.length), want);
        const run = z80.playFrames(machineFor(packed, model), { start: L.start, play: L.play, frames: want.length });
        compare(run.frames, want);
      });
    }
  }

  it('random frames (every register changing) give the same frames', () => {
    const frames = randomFrames(600, 11);
    const packed = packStream(frames, { loopFrame: 200 });
    const want = threePasses(frames, 200);
    compare(z80.playFrames(machineFor(packed), { start: L.start, play: L.play, frames: want.length }).frames, want);
  });

  it('a song that ends: the player silences the chip and sets the finished flag', () => {
    const played = sequenceSong(fixture('tones'));
    const packed = packStream(played.frames, { loops: false });
    const m = machineFor(packed);
    const n = played.frames.length;
    const run = z80.playFrames(m, { start: L.start, play: L.play, frames: n + 3 });
    compare(run.frames.slice(0, n), played.frames);
    compare(run.frames.slice(n), unpackStream(packed, n + 3).slice(n));
    expect(m.peek(L.finished)).not.toBe(0);
    expect(run.calls[n + 2].writes).toEqual([]);
  });

  it('Stop silences the chip and Play carries on from the same place', () => {
    const played = sequenceSong(fixture('envelope-bass'));
    const packed = packStream(played.frames, { loopFrame: played.loopFrame });
    const m = machineFor(packed);
    m.call(L.start);
    for (let i = 0; i < 10; i++) m.call(L.play);
    const w = m.call(L.stop).writes;
    expect(w).toEqual([{ reg: 7, value: 0x3f }, { reg: 8, value: 0 }, { reg: 9, value: 0 }, { reg: 10, value: 0 }]);
    const pos = m.peekWord(L.read_pos);
    m.call(L.play);
    expect(m.peekWord(L.read_pos)).toBeGreaterThan(pos - 1);
  });
});

describe('bank changes (section 7)', () => {
  const frames = randomFrames(4000, 3);
  const packed = packStream(frames, { loopFrame: 1000, banked: true });
  const want = threePasses(frames, 1000).slice(0, 9000);

  it('a song in three or more segments plays every frame, across the banks and back to the loop', () => {
    expect(packed.segments.length).toBeGreaterThan(2);
    const m = machineFor(packed);
    compare(z80.playFrames(m, { start: L.start, play: L.play, frames: want.length }).frames, want);
  });

  it('selects each bank in turn and keeps the system record at #5B5C the same, other bits unchanged', () => {
    const m = machineFor(packed);
    const seen = [];
    z80.playFrames(m, {
      start: L.start, play: L.play, frames: frames.length + 10,
      onPlay: (mm) => {
        expect(mm.peek(0x5b5c)).toBe(mm.port7ffd);
        if (seen[seen.length - 1] !== mm.port7ffd) seen.push(mm.port7ffd);
      },
    });
    const order = packed.banks.map((b) => 0x10 | b);
    // From Start's first bank, through each, then back to the loop's bank.
    expect(seen.slice(0, order.length)).toEqual(order);
    expect(seen[order.length]).toBe(0x10 | packed.banks[packed.loopSegment]);
  });

  it('the program build puts the starting bank back before it returns to BASIC', () => {
    const m = machineFor(packed);
    const run = m.runProgram(L.program, { stack: 0x5fff, frames: 3000, keyAt: 2500 });
    expect(run.returned).toBe(true);
    expect(m.port7ffd).toBe(0x10);
    expect(m.peek(0x5b5c)).toBe(0x10);
    // It played, frame by frame, until the key.
    compare(run.frames.slice(0, 2400), want.slice(0, 2400));
  });
});

describe('processor state (section 5.2, point 3)', () => {
  it('Play leaves the alternate registers, IX, IY and the interrupt setting as they were, bank changes included', () => {
    const packed = packStream(randomFrames(4000, 3), { loopFrame: 1000, banked: true });
    const m = machineFor(packed);
    m.call(L.start);
    const keep = ['a_prime', 'b_prime', 'c_prime', 'd_prime', 'e_prime', 'h_prime', 'l_prime', 'ix', 'iy', 'i', 'iff1', 'iff2', 'imode'];
    m.setRegisters({ a_prime: 1, b_prime: 2, c_prime: 3, d_prime: 4, e_prime: 5, h_prime: 6, l_prime: 7, ix: 0x1234, iy: 0x5c3a, iff1: 1, iff2: 1, imode: 1 });
    const before = m.state();
    for (let i = 0; i < 5000; i++) {
      m.call(L.play);
      const after = m.state();
      for (const k of keep) if (after[k] !== before[k]) throw new Error(`frame ${i}: ${k} changed`);
      if (JSON.stringify(after.flags_prime) !== JSON.stringify(before.flags_prime)) throw new Error(`frame ${i}: F' changed`);
    }
  });
});

// Plays one frame step by step with interrupts on. With `quirk`, the first
// LD A,I of the frame reads interrupts as off, as an NMOS Z80 does when an
// interrupt is taken during it. -> { quirks, iff1 after }
function playStepped(m, quirk) {
  const cpu = m.cpu;
  const s = cpu.getState();
  // The stack below #C000, as the program build keeps it (#5FFF): a bank
  // change pages out whatever is above.
  s.sp = 0x5ff0 - 2;
  m.poke(s.sp, 0xfe);
  m.poke(s.sp + 1, 0x3f);
  s.pc = L.play;
  s.iff1 = 1;
  s.iff2 = 1;
  s.imode = 1;
  s.halted = false;
  cpu.setState(s);
  m.returned = false;
  let quirks = 0;
  while (!m.returned) {
    const pc = cpu.getState().pc;
    if (quirk && !quirks && m.peek(pc) === 0xed && m.peek(pc + 1) === 0x57) {
      const x = cpu.getState();
      x.iff2 = 0;
      cpu.setState(x);
      m.step(false);
      const y = cpu.getState();
      y.iff2 = y.iff1;
      cpu.setState(y);
      quirks++;
      continue;
    }
    m.step(false);
  }
  return { quirks, iff1: cpu.getState().iff1 };
}

describe('the bank change in Play under interrupts (section 7)', () => {
  it('interrupts are back on after a bank change even when the first read of them says off (the NMOS quirk)', () => {
    const packed = packStream(randomFrames(4000, 3), { loopFrame: 1000, banked: true });
    const m = machineFor(packed);
    m.call(L.start);
    let changes = 0;
    for (let i = 0; i < 6000; i++) {
      const run = playStepped(m, true);
      if (!run.quirks) continue;
      changes++;
      if (run.iff1 !== 1) throw new Error('frame ' + i + ': interrupts left off after the bank change');
    }
    expect(changes).toBeGreaterThan(2);
  });
});

describe('time and size (section 5.2, points 5 and 6)', () => {
  // Never fails on time (NFR-005 is a figure until the game build sets its
  // need): prints the slowest frame of every test song and of the worst case,
  // with a warning above 15% of a frame, repeated in the runner's summary.
  it('records the player size and the slowest frame of every test song', () => {
    const results = [];
    const times = [];
    for (const name of FIXTURES) {
      const played = sequenceSong(fixture(name));
      const packed = packStream(played.frames, { loopFrame: played.loopFrame });
      const run = z80.playFrames(machineFor(packed), { start: L.start, play: L.play, frames: played.frames.length * 2 });
      times.push({ song: name, machine: '128k', longest: run.longest });
      results.push(`${name} ${streamBytes(packed).length}`);
    }
    // The worst case of 5.2 point 6: random frames that change every register, across banks.
    const packed = packStream(randomFrames(4000, 3), { loopFrame: 1000, banked: true });
    const run = z80.playFrames(machineFor(packed), { start: L.start, play: L.play, frames: 5000 });
    times.push({ song: 'worst case (random frames across banks)', machine: '128k', longest: run.longest });
    const working = L.song - L.read_pos;
    console.log(`NOTE: stream player: ${player.size} bytes (code ${player.size - working}, working block ${working}); ` +
      `stream data in bytes: ${results.join(', ')}`);
    for (const line of timeReport('stream player', times)) console.log(line);
    expect(times.length).toBe(FIXTURES.length + 1);
  });
});
// REUSE-IgnoreEnd
