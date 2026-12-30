// SPDX-License-Identifier: GPL-3.0-or-later
// The machine mark (FMT-043): every Spectrum export records the machine it
// is made for, at no cost in playing memory. On a tape, every CODE
// header's second parameter (32768 on the 128K, as every tape had before;
// 32769 on the Pentagon), in the .tap and the .tzx alike; in the one-block
// tape the run line (tests 16 and 17 of mixed-player-spec.md, in
// mixed-one-block.test.js); in the .asm the "Made for" comment and one
// machine EQU (0 the 128K, 1 the Pentagon), which assembles to no bytes;
// the binary's file name (tests/unit/ui/export-game.test.js). REQ: FMT-043.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const z80 = require('../helpers/z80-harness.js');
const { pt3 } = require('../helpers/golden-songs.js');

const App = load('src/ui/strings.js');
load('src/identity.js');
load('src/ui/strings-en.js');
load('src/ui/strings-export-en.js');
load('src/formats/pt3.js');
load('src/formats/game.js');
load('src/formats/tape.js');
load('src/formats/mixed.js');
const F = App.formats;
const t = App.ui.t;
const CODE = { ZX128: 32768, PENTAGON: 32769 };

// The tape's headers, as the ROM reads them.
const headers = (bytes) => z80.readTap(bytes).filter((b) => b.flag === 0 && b.data.length === 17).map((b) => z80.readHeader(b));
// A .tzx read back as its .tap (every block ID #10 after the 10-byte header).
function tapOfTzx(tzx) {
  const parts = [];
  let at = 10;
  while (at < tzx.length) {
    const n = tzx[at + 3] | (tzx[at + 4] << 8);
    parts.push(Buffer.from([n & 0xff, n >> 8]), Buffer.from(tzx.subarray(at + 5, at + 5 + n)));
    at += 5 + n;
  }
  return Uint8Array.from(Buffer.concat(parts));
}

describe('the machine mark on a tape (FMT-043)', () => {
  for (const machine of Object.keys(CODE)) {
    it(`${machine}: every CODE header of every form holds ${CODE[machine]} as its second parameter, in the .tap and the .tzx`, () => {
      expect(F.machineMark(machine).code).toBe(CODE[machine]);
      const song = pt3('summer.pt3');
      const cases = [{ form: 'compact' }, { form: 'stream' }, { form: 'mixed' }, { form: 'compact', pack: false }, { form: 'stream', songAddress: 50000 }, { form: 'compact', bar: false }];
      for (const c of cases) {
        const r = F.exportTap(song, Object.assign({ target: machine, name: 'x' }, c));
        expect(r.ok, JSON.stringify(c) + ': ' + r.error).toBe(true);
        for (const bytes of [r.bytes, tapOfTzx(F.tzxFromTap(r.bytes))]) {
          const hs = headers(bytes);
          const codes = hs.filter((h) => h.type === 3);
          expect(codes.length, JSON.stringify(c)).toBeGreaterThan(0);
          for (const h of codes) expect(h.param2, JSON.stringify(c)).toBe(CODE[machine]);
          // the program header keeps its line 10 and its length
          expect(hs[0].type).toBe(0);
          expect(hs[0].param1).toBe(10);
        }
      }
    });
  }
  it('the +2A and +3 play as the 128K, and carry its mark', () => {
    expect(F.machineMark('ZX2A')).toEqual(F.machineMark('ZX128'));
  });
});

describe('the machine mark in the .asm (FMT-043)', () => {
  for (const [machine, n] of [['ZX128', 0], ['PENTAGON', 1]]) {
    it(`${machine}: one machine EQU (${n}) beside the work EQU, the "Made for" line naming the machine`, () => {
      const r = F.exportGame(pt3('summer.pt3'), { target: machine, t, title: 'x', prefix: 'music_' });
      expect(r.ok, r.error).toBe(true);
      const text = typeof r.asm === 'string' ? r.asm : Buffer.from(r.asm).toString('latin1');
      const lines = text.split('\n');
      expect(lines.filter((l) => /^music_machine EQU /.test(l))).toEqual(['music_machine EQU ' + n]);
      // the machine EQU, then the working-memory comment, which sits directly above the work EQU
      const w = lines.findIndex((l) => /^music_work EQU /.test(l));
      expect(lines[w - 2]).toBe('music_machine EQU ' + n);
      expect(lines[w - 1].startsWith('; ')).toBe(true);
      expect(lines.find((l) => l.startsWith('; Made for the '))).toContain(t(machine === 'ZX128' ? 'export.target.128k' : 'export.target.pentagon'));
    });
  }
});
