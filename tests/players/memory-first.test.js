// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-008. Memory first, everywhere a search chooses a build: the
// memory taken while playing (the player, the song's data and the player's
// working memory) is made the smallest possible, and the file's size only
// breaks a tie. Checked on every place that chooses (the form of a .tap
// and of a game build is no longer chosen, EXP-044): the stream with and without repeated runs, the
// .xay file's sounds started at a line, and the way a song with parts is
// fitted to the compact form. The combination search of the XAY 1.5 items
// has its own test (search.test.js).
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readFileSync, readdirSync } = require('node:fs');
const simple = require('../helpers/simple-songs.js');
const { fixture } = require('../helpers/golden-songs.js');

const App = load('src/formats/game.js');
load('src/formats/compact-fit.js');
load('src/presets/sound-library.js');
const F = App.formats;
const core = App.core;

const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];
const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();
const SONGS = FIXTURES.map((n) => [n, fixture(n)])
  .concat(PT3.map((f) => [f, F.importPT3(readFileSync('tests/golden/pt3/' + f)).song]))
  .concat(Object.keys(simple.SONGS).map((k) => [k, simple.simpleSong(App, simple.SONGS[k])]));

// x is not beaten by y in EXP-008's order.
const notBeaten = (x, y) => x.memory < y.memory || (x.memory === y.memory && x.file <= y.file);
const tapOf = (r) => ({ memory: r.bytes + r.playerBuild.workSize, file: r.bytes });

// Retired with the choice of form (EXP-044): every .tap plays the one
// complete player, so no search chooses between the compact and stream forms.
// Retired with the choice of form (EXP-044): every game build plays the one
// complete player, so no search chooses between the compact and stream forms.

describe('memory first: the stream with and without repeated runs', () => {
  // The player's part that plays a repeated run costs bytes of its own: the
  // runs are kept only where the player and the data together take less.
  for (const [name, song] of SONGS) {
    it(`${name}: the stream form never takes more with its repeated runs than without`, () => {
      const r = F.buildSpectrum(song, { form: 'stream' });
      if (!r.ok || r.form !== 'stream' || r.report.banked) return;
      const played = core.sequenceSong(song);
      let plain;
      try {
        plain = F.packStream(played.frames, { loopFrame: played.loopFrame, repeats: false, segmentLimit: 0x8000 });
      } catch (e) {
        if (!(e instanceof RangeError)) throw e;
        return;             // without its repeated runs it does not fit in one block
      }
      const p = F.buildPlayer('stream', { switches: F.streamSwitches({ repeats: 0, banked: false, events: false }) });
      const without = { memory: p.size + F.streamBytes(plain).length + p.workSize, file: p.size + F.streamBytes(plain).length };
      expect(notBeaten(tapOf(r), without), `${name} ${JSON.stringify(tapOf(r))} against ${JSON.stringify(without)}`).toBe(true);
    });
  }
});

describe('memory first: the .xay file', () => {
  for (const [name, song] of SONGS) {
    it(`${name}: sounds started at a line are kept only where the memory is no larger`, () => {
      const x = F.exportXay(song, { target: 'ZX128' });
      const plain = F.exportXay(song, { target: 'ZX128', lineStarts: false });
      expect(x.ok).toBe(true);
      // The memory a player made for the file takes with it.
      expect(typeof x.memory).toBe('number');
      expect(notBeaten({ memory: x.memory, file: x.bytes.length }, { memory: plain.memory, file: plain.bytes.length }), name).toBe(true);
      if (x.lineStarts) expect(x.memory <= plain.memory).toBe(true);
    });
  }
});

describe('memory first: a song with parts fitted to the compact form', () => {
  for (const name of Object.keys(simple.SONGS)) {
    it(`${name}: of the ways that play it exactly, the one kept takes the least memory`, () => {
      const song = simple.simpleSong(App, simple.SONGS[name]);
      if (!F.compactNeedsFit(song)) return;
      const fit = F.fitCompactSong(song);
      expect(fit.ok).toBe(true);
      const ways = fit.report.ways;
      expect(ways.length).toBeGreaterThan(0);
      const mine = ways.find((w) => w.way === fit.report.way);
      // The figure is the real one: the player made for that data, the data
      // and its working memory.
      const built = F.buildCompact(fit.song, { target: song.target.machine });
      const uses = F.compactUses(built.data, built.report.form);
      const p = F.buildPlayer('compact', { switches: F.compactSwitches(uses, { game: false, events: false }).concat(F.compactItems(uses)) });
      expect(mine.bytes).toBe(built.data.length);
      expect(mine.memory).toBe(p.size + built.data.length + p.workSize);
      for (const w of ways) expect(notBeaten({ memory: mine.memory, file: mine.bytes }, { memory: w.memory, file: w.bytes }), name + ' ' + w.way).toBe(true);
    });
  }
});
