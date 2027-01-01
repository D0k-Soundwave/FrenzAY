// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: ENG-016, FMT-016, FMT-042, EXP-044. The .xay reader's entry
// (src/formats/xay-read.js): a file of version 2.0 or later is read by
// xay.js into the whole song; a file made before 2.0 held the song data of
// a player this app no longer has and is refused with its reason; a damaged
// head gives a plain sentence, never a throw.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { fixture } = require('../../helpers/golden-songs.js');

const App = load('src/formats/game.js');
load('src/formats/xay.js');
load('src/formats/xay-read.js');
const F = App.formats;
const fam = F.ayFamily;

describe('the .xay reader\'s entry', () => {
  it('a 2.0 file reads as xay.js reads it, on both machines', () => {
    for (const m of ['ZX128', 'PENTAGON']) {
      const x = F.writeXay(fixture('tones'), { target: m });
      expect(x.ok, m).toBe(true);
      const r = F.readXaySong(x.bytes);
      expect(r.ok, m).toBe(true);
      expect(r.machine).toBe(m);
      expect(r.version).toBe(0x20);
      expect(JSON.stringify(r)).toBe(JSON.stringify(F.readXayFile(x.bytes)));
    }
  });

  it('every version before 2.0 is refused with its reason, a whole head and data after it or not', () => {
    const old = fam.VERSIONS.filter((v) => v < 0x20);
    expect(old.length).toBeGreaterThan(0);
    for (const v of old) {
      for (const tail of [[], [0, 1, 2, 3, 0xff]]) {
        const bytes = Uint8Array.from(Array.from(fam.head('ZX128', v, 0)).concat(tail));
        expect(fam.read(bytes).ok, v.toString(16)).toBe(true);
        let r;
        expect(() => { r = F.readXaySong(bytes); }).not.toThrow();
        expect(r.ok, v.toString(16)).toBe(false);
        expect(r.error).toContain('before version 2.0');
      }
    }
  });

  it('a damaged head gives the head reader\'s sentence, never a throw', () => {
    for (const c of [null, undefined, 7, 'XAY', [], [0x58, 0x41, 0x59], [0x58, 0x42, 0x59, 0x20, 8], [0x58, 0x41, 0x59, 0x14, 0]]) {
      const input = Array.isArray(c) ? Uint8Array.from(c) : c;
      let r;
      expect(() => { r = F.readXaySong(input); }, JSON.stringify(c)).not.toThrow();
      expect(r.ok, JSON.stringify(c)).toBe(false);
      expect(typeof r.error === 'string' && r.error.length > 0, JSON.stringify(c)).toBe(true);
      expect(r.error).toBe(fam.read(input).error);
    }
  });
});
