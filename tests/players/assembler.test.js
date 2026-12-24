// SPDX-License-Identifier: GPL-3.0-or-later
// The app's own Z80 assembler (src/formats/z80asm.js), which builds each
// export's player with only the parts its song uses (EXP-011, roadmap
// M5.9) at the address chosen (EXP-013), from the players' sources in
// src/players/sources.js. Judged against hand-worked encodings from the Z80
// instruction set, against the prebuilt players, and against sjasmplus
// (when installed) on many builds. REQ: EXP-008, EXP-011, EXP-013, LIC-005.
// REUSE-IgnoreStart
// (lines below mention licence tags as text, not as this file's licence)
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readFileSync } = require('node:fs');
const z80 = require('../helpers/z80-harness.js');

const App = load('src/formats/z80asm.js');
load('src/players/index.js');
load('src/players/sources.js');
load('src/players/stream-bin.js');
load('src/players/compact-bin.js');
load('src/players/compact-lite-bin.js');
load('src/players/banks-bin.js');
load('src/players/game-bin.js');
load('src/players/game-asm.js');
const asm = App.formats.z80asm;
const players = App.players;
const bp = require('../../scripts/build-players.js');

const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(' ');
const one = (line) => hex(asm.assemble('        org 32768\n' + line + '\n').bytes);

// Macro arguments (the mixed player's Quick build, mixed-player-spec.md 13).
const ARGS = [
  '        org 32768',
  '        macro PUT qr, qv',
  'at_qr:  ld a,qv',
  '        ld (qr+1),a',
  '        ld hl,qrx',
  '        endm',
  '        macro BOTH qn',
  '        PUT qn, 2*qn+1',
  'end_qn_x:',
  '        endm',
  'qrx     equ 7',
  '        BOTH 3',
  '        PUT 40000, (5)',
].join('\n');
describe('instructions, as the Z80 encodes them', () => {
  // Worked out by hand from the Z80 instruction set (opcode tables of the
  // main, CB, ED, DD and FD groups).
  const CASES = [
    ['nop', '00'], ['halt', '76'], ['ei', 'fb'], ['di', 'f3'], ['scf', '37'], ['cpl', '2f'], ['rla', '17'], ['rra', '1f'],
    ['ldir', 'ed b0'], ['neg', 'ed 44'], ['ex de,hl', 'eb'], ["ex af,af'", '08'], ['ld sp,hl', 'f9'],
    ['ld a,(de)', '1a'], ['ld (de),a', '12'], ['ld a,(bc)', '0a'], ['ld (hl),b', '70'], ['ld h,(hl)', '66'], ['ld e,c', '59'],
    ['ld (hl),#2A', '36 2a'], ['ld a,%1010', '3e 0a'], ['ld a,0x1F', '3e 1f'], ['ld a,$1F', '3e 1f'], ['ld a,-1', '3e ff'],
    ['ld hl,#1234', '21 34 12'], ['ld bc,#FFFD', '01 fd ff'], ['ld hl,(#5B5C)', '2a 5c 5b'], ['ld (#5B5C),hl', '22 5c 5b'],
    ['ld de,(#C062)', 'ed 5b 62 c0'], ['ld (#C062),de', 'ed 53 62 c0'], ['ld bc,(#4000)', 'ed 4b 00 40'],
    ['ld a,(#5B5C)', '3a 5c 5b'], ['ld (#5B5C),a', '32 5c 5b'], ['ld a,i', 'ed 57'], ['ld r,a', 'ed 4f'],
    ['add a,(hl)', '86'], ['add a,e', '83'], ['adc a,0', 'ce 00'], ['sub d', '92'], ['sbc a,a', '9f'], ['and #1F', 'e6 1f'],
    ['and a', 'a7'], ['xor a', 'af'], ['or e', 'b3'], ['cp (hl)', 'be'], ['cp 16', 'fe 10'],
    ['add hl,de', '19'], ['add hl,hl', '29'], ['sbc hl,de', 'ed 52'], ['sbc hl,bc', 'ed 42'], ['adc hl,de', 'ed 5a'],
    ['inc (hl)', '34'], ['dec (hl)', '35'], ['inc de', '13'], ['dec l', '2d'], ['inc a', '3c'],
    ['bit 7,h', 'cb 7c'], ['bit 4,a', 'cb 67'], ['set 4,c', 'cb e1'], ['set 7,l', 'cb fd'], ['res 0,(hl)', 'cb 86'],
    ['sla c', 'cb 21'], ['srl e', 'cb 3b'], ['rl (hl)', 'cb 16'],
    ['out (c),a', 'ed 79'], ['out (c),d', 'ed 51'], ['in a,(#FE)', 'db fe'], ['out (#FE),a', 'd3 fe'], ['in e,(c)', 'ed 58'],
    ['push af', 'f5'], ['push bc', 'c5'], ['pop hl', 'e1'], ['pop de', 'd1'],
    ['jp #8000', 'c3 00 80'], ['jp pe,#8000', 'ea 00 80'], ['jp m,#8000', 'fa 00 80'], ['jp po,#8000', 'e2 00 80'],
    ['jp p,#8000', 'f2 00 80'], ['jp nc,#8000', 'd2 00 80'], ['jp (hl)', 'e9'], ['call #8000', 'cd 00 80'],
    ['call nz,#8000', 'c4 00 80'], ['ret', 'c9'], ['ret nz', 'c0'], ['ret z', 'c8'], ['ret c', 'd8'], ['rst #38', 'ff'], ['im 1', 'ed 56'],
    ['ld ix,#1234', 'dd 21 34 12'], ['ld a,(ix+5)', 'dd 7e 05'], ['ld (iy-2),a', 'fd 77 fe'], ['ld (ix+1),7', 'dd 36 01 07'],
    ['inc (ix+0)', 'dd 34 00'], ['bit 3,(iy+4)', 'fd cb 04 5e'], ['ld ixh,a', 'dd 67'], ['add ix,ix', 'dd 29'], ['add ix,de', 'dd 19'],
    ['push ix', 'dd e5'], ['ld h,(ix+2)', 'dd 66 02'],
  ];
  for (const [line, bytes] of CASES) {
    it(`${line} -> ${bytes}`, () => { expect(one('        ' + line)).toBe(bytes); });
  }

  it('relative jumps count from the next instruction; labels may come later; a bracket around a sum is a number, not memory', () => {
    const r = asm.assemble([
      '        org 32768',
      'here:   jr here',
      '        djnz here',
      '        jr nz,ahead',
      '        add a,(low & #FF) + 8',
      'ahead:  ld a,(here)',
      'low     equ #C0E0',
    ].join('\n'));
    expect(hex(r.bytes)).toBe('18 fe 10 fc 20 02 c6 e8 3a 00 80');
    expect(r.labels.ahead).toBe(32776);
    expect(r.labels.low).toBe(0xc0e0);
  });

  it('IFDEF, IFNDEF, ELSE, DEFINE with and without a value, MACRO, DUP and local labels', () => {
    const src = [
      '        ifndef ORIGIN',
      'ORIGIN  equ #6000',
      '        endif',
      '        macro TWICE',
      '        dup 2',
      '        inc a',
      '        edup',
      '        endm',
      '        org ORIGIN',
      'start:',
      '        ifdef FAST',
      '        TWICE',
      '        else',
      '        ifndef SLOW',
      '        nop',
      '        endif',
      '        endif',
      '.loop:  jr .loop',
      'next:',
      '.loop:  jp start.loop',
    ].join('\n');
    const plain = asm.assemble(src);
    expect(plain.origin).toBe(0x6000);
    expect(hex(plain.bytes)).toBe('00 18 fe c3 01 60');
    expect(plain.labels['start.loop']).toBe(0x6001);
    expect(plain.labels['next.loop']).toBe(0x6003);
    expect(hex(asm.assemble(src, { defines: ['FAST'] }).bytes)).toBe('3c 3c 18 fe c3 02 60');
    expect(hex(asm.assemble(src, { defines: { SLOW: true, ORIGIN: 40000 } }).bytes)).toBe('18 fe c3 40 9c');
    expect(asm.assemble(src, { defines: { ORIGIN: 40000 } }).origin).toBe(40000);
  });

  it('MACRO with arguments: each put in where its name is a word (an underscore ends a word, letters do not), nested, in labels', () => {
    const r = asm.assemble(ARGS);
    // (5) is memory here, as sjasmplus reads it: ld a,(5)
    expect(hex(r.bytes)).toBe('3e 07 32 04 00 21 07 00 3a 05 00 32 41 9c 21 07 00');
    expect(r.labels.at_3).toBe(32768);
    expect(r.labels.end_3_x).toBe(32776);
    expect(r.labels.at_40000).toBe(32776);
  });

  it('refuses what it cannot assemble rightly, rather than guessing', () => {
    const refuses = (text, why) => {
      let err = null;
      try { asm.assemble('        org 32768\n' + text); } catch (e) { err = e; }
      expect(err, text).not.toBe(null);
      expect(String(err.message), text).toMatch(why);
    };
    refuses('here: jr there\n ds 200\nthere: nop', /out of range/);
    refuses(' ld a,256', /byte/);
    refuses(' ld a,nowhere', /unknown name/);
    refuses(' ld (hl),(hl)', /not an instruction/);
    refuses(' frob a', /not an instruction/);
    refuses(' ifdef X\n nop', /not closed/);
    refuses('a: nop\na: nop', /twice/);
    refuses(' jr nc', /not an instruction|unknown name/);
    refuses(' macro M qa\n nop\n endm\n M 1, 2', /arguments/);
    refuses(' macro M qa\n.x: nop\n endm\n M 1', /local label/);
  });
});

describe('the players built in the app are the prebuilt players', () => {
  const S = players.sources;
  const program = (key, defines) => asm.assemble(S[key], { defines: defines || [] });
  it('the program builds: stream, compact, lite compact (its five rarer effects left out) and the bank loader', () => {
    const lite = bp.PLAYERS.find((p) => p.key === 'compactLite').defines;
    for (const [key, src, defines] of [['stream', 'stream', []], ['compact', 'compact', []], ['compactLite', 'compact', lite], ['banks', 'banks', []]]) {
      const made = program(src, defines);
      const p = players[key];
      expect(made.origin, key).toBe(p.origin);
      expect(hex(made.bytes.subarray(0, p.size)), key).toBe(hex(players.bytesOf(p)));
      for (const [name, at] of Object.entries(p.labels)) expect(made.labels[name], key + ' ' + name).toBe(at);
    }
  });

  it('every game build, at its origin and with its working memory, and placed elsewhere', () => {
    for (const g of bp.GAME) {
      const p = players.game[g.key];
      for (const [origin, work] of [[p.origin, p.work], [33333, 0xd000], [24576 + 1234, 0xe100]]) {
        const d = { GAME: true, ORIGIN: origin, WORK: work };
        g.defines.forEach((n) => { d[n] = true; });
        const made = asm.assemble(S[g.player === 'stream' ? 'stream' : 'compact'], { defines: d });
        expect(hex(made.bytes.subarray(0, p.size)), g.key + ' at ' + origin).toBe(hex(players.placeGame(p, origin, work)));
      }
    }
  });

  it('the .asm text of every game build is the one the export has carried (help text S.5, game-export.md section 4)', () => {
    for (const g of bp.GAME) {
      const p = players.game[g.key];
      const lines = asm.portable(S[g.player === 'stream' ? 'stream' : 'compact'], { defines: ['GAME'].concat(g.defines), rename: bp.RENAME });
      expect(lines.join('\n'), g.key).toBe(players.gameAsmText(p));
    }
  });

  it('sources.js is the players\' sources without their comments, written by the build script', () => {
    const text = readFileSync('src/players/sources.js', 'utf8');
    expect(text).toMatch(/^\/\/ SPDX-License-Identifier: 0BSD/);
    for (const [key, file] of [['compact', 'compact.asm'], ['stream', 'stream.asm'], ['banks', 'banks.asm']]) {
      expect(S[key], key).toBe(bp.sourceText(file));
      expect(S[key]).not.toMatch(/;/);
    }
  });
});

describe('against sjasmplus, on many builds (when it is installed)', () => {
  const head = (d) => Object.keys(d).map((k) => '        define  ' + k + (d[k] === true ? '' : ' ' + d[k]) + '\n').join('');
  const same = (file, key, d) => {
    const want = z80.assemble(head(d) + readFileSync('src/players/' + file, 'utf8'));
    const got = asm.assemble(players.sources[key], { defines: d });
    expect(hex(got.bytes), file + ' ' + JSON.stringify(d)).toBe(hex(want.bytes));
    for (const [name, v] of Object.entries(want.labels)) expect(got.labels[name] >>> 0, file + ' ' + name).toBe(v >>> 0);
  };

  it('macro arguments as sjasmplus puts them in', () => {
    if (!z80.haveAssembler('the app assembler against sjasmplus')) return;
    const want = z80.assemble(ARGS);
    const got = asm.assemble(ARGS);
    expect(hex(got.bytes)).toBe(hex(want.bytes));
    for (const [name, v] of Object.entries(want.labels)) expect(got.labels[name] >>> 0, name).toBe(v >>> 0);
  });

  it('every switch of the compact player on its own, in the program and the game build', () => {
    if (!z80.haveAssembler('the app assembler against sjasmplus')) return;
    for (const n of bp.COMPACT_SWITCHES) {
      same('compact.asm', 'compact', { [n]: true });
      same('compact.asm', 'compact', { GAME: true, EVENTS: true, ORIGIN: 33333, WORK: 0xd000, [n]: true });
    }
  });

  it('120 combinations of the compact player\'s switches and parts, at addresses chosen at random', () => {
    if (!z80.haveAssembler('the app assembler against sjasmplus')) return;
    let seed = 20261125;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let k = 0; k < 120; k++) {
      const d = {};
      bp.COMPACT_SWITCHES.forEach((n) => { if (rnd() < 0.4) d[n] = true; });
      if (rnd() < 0.5) {
        d.GAME = true;
        if (rnd() < 0.5) d.EVENTS = true;
        if (rnd() < 0.5) d.VOLUME = true;
        d.ORIGIN = 16384 + Math.floor(rnd() * 40000);
        d.WORK = 0xc000 + 256 * Math.floor(rnd() * 60);
      }
      same('compact.asm', 'compact', d);
    }
  });

  it('every combination of the stream player\'s switches and parts', () => {
    if (!z80.haveAssembler('the app assembler against sjasmplus')) return;
    const names = bp.STREAM_SWITCHES.concat(['GAME', 'EVENTS', 'VOLUME']);
    for (let mask = 0; mask < 1 << names.length; mask++) {
      const d = {};
      names.forEach((n, i) => { if (mask & (1 << i)) d[n] = true; });
      if (!d.GAME && (d.EVENTS || d.VOLUME)) continue;
      if (d.GAME) { d.ORIGIN = 40000; d.WORK = 0xe000; }
      same('stream.asm', 'stream', d);
    }
  });
});
// REUSE-IgnoreEnd
