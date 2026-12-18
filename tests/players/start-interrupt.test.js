// SPDX-License-Identifier: GPL-3.0-or-later
// Start under a running interrupt (docs/design/game-export.md section 3):
// a game may call Start while its frame interrupt keeps calling Play. Start
// turns interrupts off on entry and back on at the end only if they were
// on, so Play never runs on a half-made start. Each of 120 random songs is
// built for a game in both forms; Start is called with interrupts on in
// mode 2 and a frame interrupt raised at points through it; the handler
// calls Play. Play must never begin before Start has returned, and every
// Play from then on gives the app's frames. Run in the test-only Z80 core.
// REQ: EXP-006, NFR-005.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readFileSync, readdirSync } = require('node:fs');
const z80 = require('../helpers/z80-harness.js');

const App = load('src/formats/game.js');
const F = App.formats;
const core = App.core;
const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();
const SOURCES = PT3.map((f) => F.importPT3(readFileSync('tests/golden/pt3/' + f)).song);

// A small random song made from a test song's sounds and ornaments.
function randomSong(seed) {
  let x = seed * 2654435761 >>> 0;
  const rnd = (n) => { x = (x * 1103515245 + 12345) >>> 0; return (x >>> 8) % n; };
  const from = SOURCES[rnd(SOURCES.length)];
  const song = core.createSong({ rows: 16 + rnd(17), speed: 2 + rnd(4) });
  song.samples = JSON.parse(JSON.stringify(from.samples));
  song.ornaments = JSON.parse(JSON.stringify(from.ornaments));
  const patterns = 1 + rnd(3);
  for (let p = 1; p < patterns; p++) song.patterns.push(JSON.parse(JSON.stringify(song.patterns[0])));
  for (const pat of song.patterns) {
    for (let k = 0; k < 3; k++) {
      const rows = App.core.positionCells(pat)[k];
      for (let r = 0; r < rows.length; r++) {
        if (rnd(3)) continue;
        const cell = { note: 36 + rnd(48), sample: rnd(song.samples.length), volume: 8 + rnd(8) };
        if (song.ornaments.length && !rnd(3)) cell.ornament = rnd(song.ornaments.length);
        rows[r] = cell;
      }
    }
  }
  song.positions = [];
  for (let i = 0, n = 1 + rnd(4); i < n; i++) song.positions.push(rnd(patterns));
  song.loopPosition = rnd(song.positions.length);
  const check = core.validateSong(song);
  if (!check.ok) throw new Error('random song ' + seed + ' is not valid: ' + check.errors[0]);
  return song;
}

const HANDLER = 0xf000;   // push af, bc, de, hl; call play; pop them; ei; reti
const VECTOR_I = 0xfd;    // the mode 2 vector at #FDFF (the bus reads #FF)

function machineFor(g) {
  const m = z80.createMachine({ model: '128k' });
  m.load(g.address, g.bin);
  const play = g.entries.play;
  m.load(HANDLER, [0xf5, 0xc5, 0xd5, 0xe5, 0xcd, play & 0xff, play >> 8, 0xe1, 0xd1, 0xc1, 0xf1, 0xfb, 0xed, 0x4d]);
  m.poke(VECTOR_I * 256 + 0xff, HANDLER & 0xff);
  m.poke(VECTOR_I * 256 + 0x100, HANDLER >> 8);
  return m;
}

// Calls Start with interrupts on (mode 2) and raises the frame interrupt
// at T-state `at` of it, held for 32 T-states as the 128K's is. Gives the
// frames of every Play that ran (from the interrupt and then once a frame)
// and whether Play began while Start was still running.
function startUnderInterrupt(g, at, frames) {
  const m = machineFor(g);
  const cpu = m.cpu;
  const s = cpu.getState();
  s.sp = 0xfff0 - 2;
  m.poke(s.sp, 0xfe);
  m.poke(s.sp + 1, 0x3f);  // returns to the harness's return trap at #3FFE
  s.pc = g.entries.start;
  s.imode = 2;
  s.i = VECTOR_I;
  s.iff1 = 1;
  s.iff2 = 1;
  s.halted = false;
  cpu.setState(s);
  m.writes = [];
  m.returned = false;
  const out = [];
  let early = false;
  let t = 0;
  let raised = false;
  let inPlay = -1;
  let back = false;
  while (!m.returned) {
    if (cpu.getState().pc === 0x3ffe) back = true;
    if (!raised && t >= at && t < at + 32 && cpu.getState().iff1) {
      cpu.interrupt(false, 0xff);
      raised = true;
    }
    const pc = cpu.getState().pc;
    // Start has returned once the return trap is reached (an interrupt
    // may still be taken there, before the trap runs).
    if (pc === 0x3ffe) back = true;
    if (pc === g.entries.play && inPlay < 0) { if (!back) early = true; inPlay = m.writes.length; }
    if (pc === HANDLER + 7 && inPlay >= 0) { out.push(z80.snapshot(m.ay.regs, m.writes.slice(inPlay))); inPlay = -1; }
    t += m.step(false);
    if (t > 5000000) throw new Error('Start did not return');
  }
  // An interrupt held to the end is taken after Start's last instruction.
  if (!raised && t >= at && t < at + 32 && cpu.getState().iff1) {
    const before = out.length;
    cpu.interrupt(false, 0xff);
    m.returned = false;
    while (!m.returned) {
      const pc = cpu.getState().pc;
      if (pc === g.entries.play && inPlay < 0) inPlay = m.writes.length;
      if (pc === HANDLER + 7 && inPlay >= 0) { out.push(z80.snapshot(m.ay.regs, m.writes.slice(inPlay))); inPlay = -1; }
      m.step(false);
    }
    if (out.length === before) throw new Error('the held interrupt did not run Play');
  }
  while (out.length < frames) {
    const c = m.call(g.entries.play, { stack: 0xfff0 });
    out.push(z80.snapshot(m.ay.regs, c.writes));
  }
  return { frames: out, early, iffAfter: cpu.getState().iff1 };
}

function appFrames(song) {
  const p = core.sequenceSong(song);
  if (!p.loop.settles) return p.frames;
  const again = p.frames.slice(p.loopFrame);
  return p.frames.concat(again);
}
function same(actual, expected, what) {
  for (let i = 0; i < expected.length; i++) {
    for (let r = 0; r < 14; r++) if (actual[i][r] !== expected[i][r]) throw new Error(`${what} frame ${i} reg ${r}: player ${actual[i][r]}, app ${expected[i][r]}`);
  }
}

describe('Start under a running interrupt (game-export.md section 3)', () => {
  it('120 random songs, both forms: Play never begins inside Start, and every Play after it gives the app\'s frames', () => {
    let points = 0;
    let longest = 0;
    for (let n = 1; n <= 120; n++) {
      const song = randomSong(n);
      const want = appFrames(song).slice(0, 40);
      for (const form of ['compact', 'stream']) {
        const g = F.buildGame(song, { target: 'ZX128', address: 32768, form });
        if (!g.ok) continue;
        // How long Start takes with nothing interrupting it.
        const quiet = machineFor(g).call(g.entries.start, { stack: 0xfff0 }).tstates;
        longest = Math.max(longest, quiet);
        for (const share of [0, 0.2, 0.4, 0.6, 0.8, 0.99]) {
          const at = Math.max(40, Math.floor(quiet * share));
          const run = startUnderInterrupt(g, at, want.length);
          points++;
          expect(run.early, 'song ' + n + ' ' + form + ': Play ran inside Start at T ' + at).toBe(false);
          expect(run.iffAfter, 'song ' + n + ' ' + form + ': interrupts back on').toBe(1);
          same(run.frames, want, 'song ' + n + ' ' + form + ' interrupt at T ' + at);
        }
      }
    }
    expect(points).toBeGreaterThan(1000);
    console.log('NOTE: Start under an interrupt: ' + points + ' points; the longest Start ' + longest + ' T');
  });

  it('called with interrupts off, Start leaves them off (as from inside the game\'s own interrupt routine)', () => {
    const song = randomSong(7);
    for (const form of ['compact', 'stream']) {
      const g = F.buildGame(song, { target: 'ZX128', address: 32768, form });
      expect(g.ok, form).toBe(true);
      const m = machineFor(g);
      m.setRegisters({ iff1: 0, iff2: 0, imode: 2, i: VECTOR_I });
      m.call(g.entries.start, { stack: 0xfff0 });
      expect(m.state().iff1, form).toBe(0);
      expect(m.state().iff2, form).toBe(0);
    }
  });
});

// Stop under a running interrupt: the same safety as Start. A game may call
// Stop while its frame interrupt keeps calling Play; Stop's register writes
// (select, then value) must not be split by Play's. Stop is called with
// interrupts on and the frame interrupt raised at points through it.
function stopUnderInterrupt(g, at) {
  const m = machineFor(g);
  m.call(g.entries.start, { stack: 0xfff0 });
  for (let i = 0; i < 3; i++) m.call(g.entries.play, { stack: 0xfff0 });
  const cpu = m.cpu;
  const s = cpu.getState();
  s.sp = 0xfff0 - 2;
  m.poke(s.sp, 0xfe);
  m.poke(s.sp + 1, 0x3f);
  s.pc = g.entries.stop;
  s.imode = 2;
  s.i = VECTOR_I;
  s.iff1 = 1;
  s.iff2 = 1;
  s.halted = false;
  cpu.setState(s);
  m.returned = false;
  let t = 0;
  let raised = false;
  let back = false;
  let early = false;
  while (!m.returned) {
    const pc = cpu.getState().pc;
    if (pc === 0x3ffe) back = true;
    if (!raised && t >= at && t < at + 32 && cpu.getState().iff1) {
      cpu.interrupt(false, 0xff);
      raised = true;
    }
    if (cpu.getState().pc === g.entries.play && !back) early = true;
    t += m.step(false);
    if (t > 1000000) throw new Error('Stop did not return');
  }
  return { early, iffAfter: cpu.getState().iff1 };
}

describe('Stop under a running interrupt (game-export.md section 3)', () => {
  it('20 random songs, both forms: Play never begins inside Stop, and interrupts are back on after it', () => {
    let points = 0;
    let longest = 0;
    for (let n = 1; n <= 20; n++) {
      const song = randomSong(n);
      for (const form of ['compact', 'stream']) {
        const g = F.buildGame(song, { target: 'ZX128', address: 32768, form });
        if (!g.ok) continue;
        const m = machineFor(g);
        m.call(g.entries.start, { stack: 0xfff0 });
        const quiet = m.call(g.entries.stop, { stack: 0xfff0 }).tstates;
        longest = Math.max(longest, quiet);
        for (const share of [0, 0.2, 0.4, 0.6, 0.8, 0.99]) {
          // From T 40, as for Start: an interrupt before Stop's first few
          // instructions runs Play before Stop has written anything.
          const at = Math.max(40, Math.floor(quiet * share));
          const run = stopUnderInterrupt(g, at);
          points++;
          expect(run.early, 'song ' + n + ' ' + form + ': Play ran inside Stop at T ' + at).toBe(false);
          expect(run.iffAfter, 'song ' + n + ' ' + form + ': interrupts back on').toBe(1);
        }
      }
    }
    expect(points).toBeGreaterThan(200);
    console.log('NOTE: Stop under an interrupt: ' + points + ' points; the longest Stop ' + longest + ' T');
  });

  it('called with interrupts off, Stop leaves them off', () => {
    const song = randomSong(7);
    for (const form of ['compact', 'stream']) {
      const g = F.buildGame(song, { target: 'ZX128', address: 32768, form });
      const m = machineFor(g);
      m.call(g.entries.start, { stack: 0xfff0 });
      m.setRegisters({ iff1: 0, iff2: 0, imode: 2, i: VECTOR_I });
      m.call(g.entries.stop, { stack: 0xfff0 });
      expect(m.state().iff1, form).toBe(0);
      expect(m.state().iff2, form).toBe(0);
    }
  });
});
