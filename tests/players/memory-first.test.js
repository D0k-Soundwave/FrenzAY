// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-008. Memory first, everywhere a search chooses a build: the
// memory taken while playing (the player, the song's data and the player's
// working memory) is made the smallest possible, and the file's size only
// breaks a tie. Checked on every place that chooses: the form of a .tap,
// the form of a game build, the stream with and without repeated runs, the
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
// The song whose two forms disagree: the compact form is the smaller file,
// the stream form takes less memory while playing.
const SPLIT = 'four parts, two blocks played twice';

// x is not beaten by y in EXP-008's order.
const notBeaten = (x, y) => x.memory < y.memory || (x.memory === y.memory && x.file <= y.file);
const tapOf = (r) => ({ memory: r.bytes + r.playerBuild.workSize, file: r.bytes });
const gameOf = (r) => ({ memory: r.bin.length + (r.apart && r.what === 'both' ? r.songBin.length : 0) + r.workSize, file: r.bin.length });

describe('memory first: the form of a .tap', () => {
  for (const [name, song] of SONGS) {
    it(`${name}: neither form asked for takes less memory than the one chosen`, () => {
      const chosen = F.buildSpectrum(song, {});
      expect(chosen.ok).toBe(true);
      for (const form of ['compact', 'stream']) {
        const other = F.buildSpectrum(song, { form });
        if (!other.ok || other.form !== form) continue;
        expect(notBeaten(tapOf(chosen), tapOf(other)), `${name} ${chosen.form} ${JSON.stringify(tapOf(chosen))} against ${form} ${JSON.stringify(tapOf(other))}`).toBe(true);
      }
      // What each form takes is given with the result, for the ready check.
      expect(chosen.memory[chosen.form]).toBe(tapOf(chosen).memory);
    });
  }

  it('the larger file is chosen where it takes less memory, and the note gives the memory saved', () => {
    const song = SONGS.find((s) => s[0] === SPLIT)[1];
    const compact = F.buildSpectrum(song, { form: 'compact' });
    const stream = F.buildSpectrum(song, { form: 'stream' });
    // The premise: the two orders disagree on this song.
    expect(tapOf(compact).file).toBeLessThan(tapOf(stream).file);
    expect(tapOf(stream).memory).toBeLessThan(tapOf(compact).memory);
    const chosen = F.buildSpectrum(song, {});
    expect(chosen.form).toBe('stream');
    expect(chosen.why).toBe('smaller');
    const tap = F.exportTap(song, {});
    // The ready check says so: the memory saved, and the extra bytes of the file.
    const note = tap.notes.find((n) => n.id === 'form-memory');
    expect(note.values).toEqual({ form: 'stream', n: tapOf(compact).memory - tapOf(stream).memory, file: tapOf(stream).file - tapOf(compact).file });
    expect(note.values.n).toBeGreaterThan(0);
    expect(tap.notes.some((n) => n.id === 'form-stream' || n.id === 'form-compact')).toBe(false);
    load('src/ui/export-model.js');
    const said = App.ui.exportModel.sentence('tap', note, 'pro');
    expect(said.text.includes(String(note.values.n)) && said.text.includes(String(note.values.file))).toBe(true);
    expect(App.ui.exportModel.sentence('tap', note, 'simple')).toBe(null);
  });
});

describe('memory first: the form of a game build', () => {
  for (const [name, song] of SONGS) {
    it(`${name}: neither form asked for takes less memory than the one chosen`, () => {
      const chosen = F.buildGame(song, {});
      expect(chosen.ok).toBe(true);
      for (const form of ['compact', 'stream']) {
        const other = F.buildGame(song, { form });
        if (!other.ok || other.form !== form) continue;
        expect(notBeaten(gameOf(chosen), gameOf(other)), `${name} ${chosen.form} ${JSON.stringify(gameOf(chosen))} against ${form} ${JSON.stringify(gameOf(other))}`).toBe(true);
      }
      expect(chosen.memory[chosen.form]).toBe(gameOf(chosen).memory);
    });
  }

  it('the song kept apart is chosen the same way', () => {
    const song = SONGS.find((s) => s[0] === SPLIT)[1];
    const chosen = F.buildGame(song, { songAddress: 0xa000 });
    expect(chosen.ok).toBe(true);
    for (const form of ['compact', 'stream']) {
      const other = F.buildGame(song, { form, songAddress: 0xa000 });
      if (!other.ok || other.form !== form) continue;
      expect(notBeaten(gameOf(chosen), gameOf(other)), form).toBe(true);
    }
  });

  it('the larger file is chosen where it takes less memory', () => {
    const song = SONGS.find((s) => s[0] === SPLIT)[1];
    const compact = F.buildGame(song, { form: 'compact' });
    const stream = F.buildGame(song, { form: 'stream' });
    expect(gameOf(compact).file).toBeLessThan(gameOf(stream).file);
    expect(gameOf(stream).memory).toBeLessThan(gameOf(compact).memory);
    const chosen = F.buildGame(song, {});
    expect(chosen.form).toBe('stream');
    expect(chosen.why).toBe('smaller');
    const asm = F.exportGame(song, { t: (id) => id });
    const note = asm.notes.find((n) => n.id === 'form-memory');
    expect(note.values).toEqual({ form: 'stream', n: chosen.memory.compact - chosen.memory.stream, file: chosen.sizes.stream - chosen.sizes.compact });
  });
});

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
