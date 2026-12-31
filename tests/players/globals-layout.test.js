// SPDX-License-Identifier: GPL-3.0-or-later
// The song-wide values in a game build's own layout (docs/specs/
// compact-player-spec.md 15.10.3 and 15.6): the exporter lays out only the
// values the build keeps in its working memory, each at its own place, so
// a build holding its state in its code (SELFSTATE) needs fewer bytes; the
// places never overlap and stay inside the globals' run, which never
// crosses a page; the scratch bytes lent to the game (15.9.4) are one run
// where the build keeps them and absent where they are held in the code.
// The frames are proven in selfstate, placement and sets tests, which play
// every game build laid out this way. REQ: EXP-008, EXP-013, NFR-005.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readFileSync } = require('node:fs');

const App = load('src/formats/game.js');
const F = App.formats;

const SIZES = { pattab: 2, sndtab: 2, orntab: 2, notetab: 2, volrows: 2, envperiod: 2, envslideamt: 2, envslidestep: 2, envtotal: 2,
  fxstart: 2, lowest: 2, patterns3: 2, songbase: 2, posbase: 2, hdr: 16 };
const sizeOf = (k) => SIZES[k] || 1;
const NOT_FIELDS = /^(W_|ROWS_K|G_PACKED)/;
const places = (L, w) => Object.entries(L.defines).filter(([k]) => !NOT_FIELDS.test(k)).map(([k, e]) => [k, w + Number(e.replace('WORK+', ''))]);

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('the song-wide values laid out for the build (15.10.3)', () => {
  const SETS = [[], ['SONG_ADDR'], ['SONG_ADDR', 'NUMBERED'], ['SONG_ADDR', 'LAYOUTS', 'NUMBERED', 'VOLUME'], ['NO_VOLSLIDE', 'NO_OFFSETS'], ['VOLRULE', 'NO_ORN']];
  it('every value at its own place, inside the globals run on one page, at every low byte, with and without SELFSTATE', () => {
    for (const base of SETS) {
      for (const sw of [base, base.concat(['SELFSTATE'])]) {
        for (let low = 0; low < 256; low += 5) {
          const w = 0x9000 + low;
          const L = F.compactLayout(sw, w);
          expect(L.defines.G_PACKED, sw.join()).toBe(true);
          const g = w + Number(L.defines.W_GLOB.replace('WORK+', ''));
          expect(g >> 8, sw + ' ' + low).toBe((g + L.globals - 1) >> 8);
          const p = places(L, w).sort((a, b) => a[1] - b[1]);
          let total = 0;
          for (let i = 0; i < p.length; i++) {
            const [k, a] = p[i];
            total += sizeOf(k);
            expect(a >= g && a + sizeOf(k) <= g + L.globals, sw + ' ' + k).toBe(true);
            if (i) expect(p[i - 1][1] + sizeOf(p[i - 1][0]), sw + ' ' + k).toBeLessThan(a + 1);
          }
          expect(total, sw.join()).toBe(L.globals);
        }
      }
    }
  });

  // 18 values and 24 bytes since 3 December 2026, when Play stopped keeping
  // a row-due value (19 and 25 before), and the fixed layout's byte for it
  // became free (63 bytes, 62 used).
  it('SELFSTATE leaves out the 18 values held in the code, 24 bytes; a build without the song address has no copy of the header', () => {
    const sw = ['SONG_ADDR', 'NUMBERED'];
    expect(F.compactLayout(sw, 0x9000).globals - F.compactLayout(sw.concat(['SELFSTATE']), 0x9000).globals).toBe(24);
    // The fixed layout's 63 bytes less its free byte and finished, which a
    // game build keeps in its game extras (start + 9).
    expect(F.compactLayout(['SONG_ADDR', 'NUMBERED', 'LAYOUTS', 'VOLUME'], 0x9000).globals).toBe(61);
    // Without the music volume, tracks numbered or the song address: no
    // fade count, track table, song base, positions base, header copy or layout byte.
    expect(F.compactLayout([], 0x9000).globals).toBe(61 - 1 - 2 - 2 - 2 - 16 - 1);
    // b1 written but never read keeps its byte.
    expect(F.compactLayout(['SELFSTATE', 'NO_VOLSLIDE', 'NO_OFFSETS'], 0x9000).defines.b1 === undefined).toBe(false);
    expect(F.compactLayout(['SELFSTATE'], 0x9000).defines.b1 === undefined).toBe(true);
  });

  it('the scratch bytes: one run of 10 where the state is in the working memory, none where it is in the code', () => {
    const song = F.importPT3(readFileSync('tests/golden/pt3/moonlight.pt3')).song;
    const own = F.exportGame(song, { target: 'ZX128', form: 'compact', t: (id) => id });
    const rom = F.exportGame(song, { target: 'ZX128', form: 'compact', romSafe: true, t: (id) => id });
    expect(own.game.items).toContain('selfState');
    expect(own.game.scratch).toBe(null);
    expect(own.notes.some((n) => n.id === 'scratch')).toBe(false);
    expect(new TextDecoder().decode(own.asm)).not.toMatch(/scratch EQU/);
    expect(rom.game.scratch.size).toBe(10);
    const L = F.compactLayout(rom.game.playerBuild.switches.concat(rom.game.playerBuild.parts), rom.game.work);
    expect(rom.game.scratch.from).toBe(rom.game.work + Number(L.defines.envtotal.replace('WORK+', '')));
    expect(rom.game.scratch.to).toBe(rom.game.work + Number(L.defines.b1.replace('WORK+', '')));
  });
});
