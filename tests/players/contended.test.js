// SPDX-License-Identifier: GPL-3.0-or-later
// Contended memory counted in the slowest frame (EXP-013,
// docs/specs/compact-player-spec.md 15.10.1 and 15.9.5): on the 128K the
// memory from 16,384 to 32,767 is held up while the screen is drawn. Play
// is called at the frame interrupt, so the T-states before the first held
// up one (14,361 on the 128K and the +2A/+3, World of Spectrum's 128K
// reference, read from the machine table) are never held up; past them
// each 4 T of work may wait up to 6 T more. The slowest frame of a
// block, song or working memory in that memory counts those waits, as an
// upper bound; the Pentagon has none. REQ: EXP-013, NFR-005, ENG-010.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readdirSync } = require('node:fs');
const { pt3 } = require('../helpers/golden-songs.js');

const App = load('src/formats/game.js');
const F = App.formats;
const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();

describe('the waits of contended memory', () => {
  it('nothing before the screen starts; two and a half times the work past it; nothing on the Pentagon or above 32,767', () => {
    // The first held-up T-state, from the machine table [P: World of
    // Spectrum, 128K reference]; the Pentagon has none.
    const M = App.core.machines;
    expect(M.machine('ZX128').contendedFrom).toBe(14361);
    expect(M.machine('ZX2A').contendedFrom).toBe(14361);
    expect(M.machine('PENTAGON').contendedFrom).toBe(null);
    const free = M.machine('ZX128').contendedFrom;
    const low = [[24576, 27000]];
    expect(F.gameContendedT(10000, 'ZX128', low)).toBe(0);
    expect(F.gameContendedT(free, 'ZX128', low)).toBe(0);
    expect(F.gameContendedT(free + 1, 'ZX128', low)).toBe(2);
    expect(F.gameContendedT(20000, 'ZX128', low)).toBe(Math.ceil((20000 - free) * 1.5));
    expect(F.gameContendedT(20000, 'PENTAGON', low)).toBe(0);
    expect(F.gameContendedT(20000, 'ZX128', [[32768, 40000]])).toBe(0);
    // The working memory or the song apart in it counts as much as the block.
    expect(F.gameContendedT(20000, 'ZX128', [[40000, 42000], [30000, 30704]])).toBe(Math.ceil((20000 - free) * 1.5));
  });

  it('the test songs placed at 24,576 on the 128K: the slowest frame ends before the screen, so no wait is counted, and it is said', () => {
    for (const f of PT3) {
      const g = F.buildGame(pt3(f), { target: 'ZX128', address: 24576 });
      expect(g.ok, f).toBe(true);
      expect(g.slowestT, f).toBeLessThan(App.core.machines.machine('ZX128').contendedFrom + 1);
      expect(g.contendedT, f).toBe(0);
      expect(g.warnings, f).toContain('slow-memory');
    }
  });
});
