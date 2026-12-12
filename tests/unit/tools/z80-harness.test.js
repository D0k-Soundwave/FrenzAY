// SPDX-License-Identifier: GPL-3.0-or-later
// The test-only Z80 processor core and the harness that runs a player in it
// and records its chip writes frame by frame (NFR-008: never in the app).
// The programs here are written as bytes by hand, so the harness is proven
// without the assembler.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const { existsSync, readFileSync } = require('node:fs');
const z80 = require('../../helpers/z80-harness.js');

// LD BC,#FFFD; LD A,reg; OUT (C),A; LD B,#BF; LD A,value; OUT (C),A
const ayWrite = (reg, value) => [0x01, 0xfd, 0xff, 0x3e, reg, 0xed, 0x79, 0x06, 0xbf, 0x3e, value, 0xed, 0x79];
const RET = 0xc9;

describe('the processor core', () => {
  it('is the MIT-licensed file kept unchanged in tests/vendor, with its licence beside it', () => {
    const src = readFileSync('tests/vendor/z80.js', 'utf8');
    expect(src).toContain('released under the MIT license');
    expect(readFileSync('tests/vendor/z80-LICENSE.md', 'utf8')).toContain('The MIT License (MIT)');
  });

  it('is never part of the app: nothing under src names it', () => {
    const { readdirSync, statSync } = require('node:fs');
    const bad = [];
    const walk = (d) => {
      for (const n of readdirSync(d)) {
        const p = d + '/' + n;
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(js|html|json)$/.test(n) && /z80-harness|tests\/vendor\/z80|Z80\(/.test(readFileSync(p, 'utf8'))) bad.push(p);
      }
    };
    walk('src');
    expect(bad).toEqual([]);
    expect(readFileSync('index.html', 'utf8')).not.toContain('z80');
  });
});

describe('calling a routine', () => {
  it('runs it to its RET and counts the T-states', () => {
    const m = z80.createMachine();
    // LD A,5; ADD A,A; LD (#9000),A; RET  = 7 + 4 + 13 + 10 T-states
    m.load(0x8000, [0x3e, 0x05, 0x87, 0x32, 0x00, 0x90, RET]);
    const r = m.call(0x8000);
    expect(m.peek(0x9000)).toBe(10);
    expect(r.tstates).toBe(34);
  });

  it('records each chip write with the register it went to', () => {
    const m = z80.createMachine();
    m.load(0x8000, [...ayWrite(7, 0x38), ...ayWrite(13, 8), RET]);
    const r = m.call(0x8000);
    expect(r.writes).toEqual([{ reg: 7, value: 0x38 }, { reg: 13, value: 8 }]);
    expect(m.ay.regs[7]).toBe(0x38);
  });

  // OUTI and OUTD put B on the address bus after decrementing it (Z80
  // instruction set reference, World of Spectrum, read 3 December 2026).
  // The vendored core puts B there before; the harness corrects those two
  // routines as it loads the file, which itself stays unchanged. With B at
  // #C0, the port is #BFFD (the chip's data port), not #C0FD (its select).
  for (const [name, op, step] of [['OUTI', 0xa3, 1], ['OUTD', 0xab, -1]]) {
    it(`${name}: the port's high byte is B after it is decremented`, () => {
      const m = z80.createMachine();
      // LD BC,#FFFD; LD A,8; OUT (C),A; LD HL,#9000; LD B,#C0; OUTI or OUTD; RET
      m.load(0x8000, [0x01, 0xfd, 0xff, 0x3e, 0x08, 0xed, 0x79, 0x21, 0x00, 0x90, 0x06, 0xc0, 0xed, op, RET]);
      m.poke(0x9000, 0x0d);
      const r = m.call(0x8000);
      expect(r.writes).toEqual([{ reg: 8, value: 0x0d }]);
      expect(m.ay.selected).toBe(8);
      const s = m.state();
      expect(s.b).toBe(0xbf);
      expect((s.h << 8) | s.l).toBe(0x9000 + step);
      // LD BC,#FFFD + LD A,n + OUT (C),A + LD HL,nn + LD B,n + OUTI + RET
      expect(r.tstates).toBe(10 + 7 + 12 + 10 + 7 + 16 + 10);
    });
  }

  it('gives back the processor state for the checks on what a routine may change', () => {
    const m = z80.createMachine();
    m.load(0x8000, [0xd9, 0x21, 0x34, 0x12, 0xd9, RET]);   // EXX; LD HL,#1234; EXX
    const before = m.state();
    m.call(0x8000);
    const after = m.state();
    expect(after.h_prime).toBe(0x12);
    expect(before.ix).toBe(after.ix);
  });

  it('stops a routine that never returns', () => {
    const m = z80.createMachine();
    m.load(0x8000, [0x18, 0xfe]);   // JR $
    expect(() => m.call(0x8000, { maxT: 10000 })).toThrow(/did not return/);
  });
});

describe('the 128K memory banks', () => {
  it('pages a bank in at #C000 through port #7FFD', () => {
    const m = z80.createMachine();
    m.loadBank(3, 0, [0x77]);
    m.loadBank(0, 0, [0x11]);
    expect(m.peek(0xc000)).toBe(0x11);
    // LD BC,#7FFD; LD A,3; OUT (C),A; RET
    m.load(0x8000, [0x01, 0xfd, 0x7f, 0x3e, 0x03, 0xed, 0x79, RET]);
    m.call(0x8000);
    expect(m.peek(0xc000)).toBe(0x77);
    expect(m.port7ffd).toBe(3);
    expect(m.pagings).toEqual([3]);
  });

  it('keeps banks 5 and 2 at #4000 and #8000', () => {
    const m = z80.createMachine();
    m.load(0x4000, [1]);
    m.load(0x8000, [2]);
    expect(m.bank(5)[0]).toBe(1);
    expect(m.bank(2)[0]).toBe(2);
  });
});

describe('playing frames', () => {
  it('gives one frame per Play call: R0 to R12 as the chip holds them, R13 only when written', () => {
    const m = z80.createMachine();
    // Start at #8000 writes R0 = 1; Play at #8100 adds 1 to (#9000) and
    // writes it to R8, and writes R13 = 14 on the second call only.
    m.load(0x8000, [...ayWrite(0, 1), RET]);
    m.load(0x8100, [
      0x3a, 0x00, 0x90, 0x3c, 0x32, 0x00, 0x90,           // LD A,(#9000); INC A; LD (#9000),A
      0x01, 0xfd, 0xff, 0x16, 0x08, 0xed, 0x51,           // LD BC,#FFFD; LD D,8; OUT (C),D
      0x06, 0xbf, 0xed, 0x79,                             // LD B,#BF; OUT (C),A
      0xfe, 0x02, 0xc0,                                   // CP 2; RET NZ
      ...ayWrite(13, 14), RET]);
    const out = z80.playFrames(m, { start: 0x8000, play: 0x8100, frames: 3 });
    expect(out.frames.length).toBe(3);
    expect(Array.from(out.frames[0])).toEqual([1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0xff]);
    expect(out.frames[1][13]).toBe(14);
    expect(out.frames[2][13]).toBe(0xff);
    expect(out.frames[2][8]).toBe(3);
    expect(out.longest).toBeGreaterThan(0);
  });

  it('knows the frame length of each machine', () => {
    expect(z80.FRAME_T['128k']).toBe(70908);
    expect(z80.FRAME_T.pentagon).toBe(71680);
  });
});

describe('a .tap file', () => {
  const { tapFile, basicLoader } = z80.testTap;

  it('is run as a Spectrum would: the BASIC loader, the code it loads, and frame interrupts', () => {
    // Code at 32768: EI; loop: HALT; LD A,(#9000); INC A; LD (#9000),A;
    // write it to R8; CP 5; JR NZ,loop; RET
    const code = [0xfb, 0x76, 0x3a, 0x00, 0x90, 0x3c, 0x32, 0x00, 0x90,
      0x01, 0xfd, 0xff, 0x16, 0x08, 0xed, 0x51, 0x06, 0xbf, 0xed, 0x79, 0xfe, 0x05, 0x20, 0xe9, RET];
    const tap = tapFile(basicLoader(32767, 32768), 32768, code);
    const run = z80.runTap(tap, { model: '128k', frames: 100 });
    expect(run.returned).toBe(true);
    expect(run.frames.map((f) => f[8])).toEqual([1, 2, 3, 4, 5]);
  });

  it('answers the ROM tape loader from the next block of the file', () => {
    // LD IX,#C000; LD DE,2; LD A,#FF; SCF; CALL #0556; RET
    const code = [0xdd, 0x21, 0x00, 0xc0, 0x11, 0x02, 0x00, 0x3e, 0xff, 0x37, 0xcd, 0x56, 0x05, RET];
    const extra = z80.testTap.dataBlock([9, 8]);
    const tap = tapFile(basicLoader(32767, 32768), 32768, code, [extra]);
    const run = z80.runTap(tap, { model: '128k', frames: 10 });
    expect(run.returned).toBe(true);
    expect(run.machine.peek(0xc000)).toBe(9);
    expect(run.machine.peek(0xc001)).toBe(8);
  });

  it('refuses a loader it cannot read', () => {
    const tap = tapFile([1, 2, 3], 32768, [RET]);
    expect(() => z80.runTap(tap, { frames: 1 })).toThrow();
  });
});

describe('the assembler (a build tool only)', () => {
  const tool = z80.assemblerPath();
  it.skipIf(!tool)('is sjasmplus 1.24.0', () => {
    expect(z80.assemblerVersion()).toContain('v1.24.0');
  });
  it.skipIf(!tool)('assembles a routine the harness can run', () => {
    const { bytes } = z80.assemble('  org #8000\n  ld a,7\n  ld (#9000),a\n  ret\n');
    const m = z80.createMachine();
    m.load(0x8000, bytes);
    m.call(0x8000);
    expect(m.peek(0x9000)).toBe(7);
  });
  it('is recorded with its version and licence in the notices file', () => {
    const notices = readFileSync('THIRD_PARTY_NOTICES.md', 'utf8');
    expect(notices).toMatch(/sjasmplus 1\.24\.0 \(BSD-3-Clause\)/);
    expect(notices).toMatch(/Z80\.js[^\n]*MIT/);
    expect(existsSync('tests/vendor/z80.js')).toBe(true);
  });
});
