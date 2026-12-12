// SPDX-License-Identifier: GPL-3.0-or-later
// docs/design/game-export.md section 7, on the files the export writes: the
// .bin made for three addresses, loaded there and run in the test-only Z80
// core (Start once, then Play once a frame), gives every frame the app
// gives, for every test song on both machines, with the smallest player and
// with the quickest; Play leaves the alternate registers, IX, IY and the
// interrupt setting as they were and never writes port #7FFD.
// REQ: FMT-006, EXP-001, EXP-002, EXP-005, NFR-005.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readdirSync } = require('node:fs');
const z80 = require('../helpers/z80-harness.js');
const { fixture, pt3 } = require('../helpers/golden-songs.js');

const App = load('src/formats/pt3.js');
for (const f of ['src/formats/compact.js', 'src/formats/stream.js', 'src/players/index.js', 'src/players/game-bin.js',
  'src/players/game-asm.js', 'src/formats/game.js']) load(f);
const { buildGame } = App.formats;
const core = App.core;

const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];
const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();
const SONGS = FIXTURES.map((n) => [n, fixture(n)]).concat(PT3.map((f) => [f, pt3(f)]));
const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };
const ADDRESSES = [24576, 32768 + 1, 45000];

function appFrames(song, machine) {
  // The song on that machine as the app and every export play it: its
  // tempo kept there (core.onMachine, EDT-020).
  const p = core.sequenceSong(core.onMachine(song, machine));
  if (!p.loop.settles) return p.frames;
  const again = p.frames.slice(p.loopFrame);
  return p.frames.concat(again, again);
}

const KEPT = { a_prime: 0x12, b_prime: 0x34, c_prime: 0x56, d_prime: 0x78, e_prime: 0x9a, h_prime: 0xbc, l_prime: 0xde,
  ix: 0x2468, iy: 0x5c3a, imode: 1, iff1: 1, iff2: 1, i: 0x3f };

describe('the exported binary, at three addresses, plays as the app (section 7)', () => {
  for (const [name, song] of SONGS) {
    for (const machine of ['ZX128', 'PENTAGON']) {
      for (const player of ['smallest', 'quickest']) {
        it(`${name} on the ${machine}, ${player}`, () => {
          const want = appFrames(song, machine);
          let ran = 0;
          for (const address of ADDRESSES) {
            const r = buildGame(song, { target: machine, address, player });
            if (!r.ok) { expect(['export.game-too-big', 'export.game.past-end']).toContain(r.id); continue; }
            const m = z80.createMachine({ model: MODEL[machine] });
            m.load(address, r.bin);
            // Nothing else is needed: the working memory is cleared by Start.
            for (let a = r.work; a < r.workEnd; a++) m.poke(a, 0x5a);
            const look = () => { const s = m.state(); const o = {}; for (const k of Object.keys(KEPT)) o[k] = s[k]; return o; };
            m.call(r.entries.start, { registers: KEPT });
            for (let i = 0; i < want.length; i++) {
              const c = m.call(r.entries.play, { registers: KEPT });
              const got = z80.snapshot(m.ay.regs, c.writes);
              for (let k = 0; k < 14; k++) {
                if (got[k] !== want[i][k]) throw new Error(`at ${address}, frame ${i} reg ${k}: player ${got[k]}, app ${want[i][k]}`);
              }
              if (i % 97 === 0) expect(look(), `registers after frame ${i}`).toEqual(KEPT);
            }
            expect(look()).toEqual(KEPT);
            expect(m.pagings).toEqual([]);
            expect(m.peek(r.entries.finished)).toBe(0);
            ran++;
          }
          expect(ran).toBeGreaterThan(0);
        });
      }
    }
  }
});
