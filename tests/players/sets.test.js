// SPDX-License-Identifier: GPL-3.0-or-later
// Song sets and the scratch bytes lent to the game, on the one player
// (docs/specs/mixed-player-spec.md section 11 and 6.3; EXP-044). A set of
// two or more songs gives each song exactly the frames it gives alone; the
// scratch range, overwritten with random bytes between every Play call,
// changes nothing; the song in bank 7 above the second screen is
// tests/players/mixed-game.test.js. REQ: EXP-008, EXP-013, FMT-006.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readdirSync } = require('node:fs');
const z80 = require('../helpers/z80-harness.js');
const { rng } = require('../helpers/frames.js');
const { same, fixture, pt3 } = require('../helpers/golden-songs.js');

const App = load('src/formats/game.js');
const F = App.formats;
const core = App.core;
const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];
const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();

function appFrames(song) {
  // The song on the 128K as the app and every export play it: its tempo
  // kept there (core.onMachine, EDT-020).
  const p = core.sequenceSong(core.onMachine(song, 'ZX128'));
  if (!p.loop.settles) return p.frames;
  const again = p.frames.slice(p.loopFrame);
  return p.frames.concat(again, again);
}

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('a song set (section 11)', () => {
  const sets = [['four small songs', FIXTURES.slice(0, 4).map(fixture)], ['two PT3 songs', [pt3('moonlight.pt3'), pt3('under_the_sun.pt3')]],
    ['every effect with the tones', [fixture('effects'), fixture('tones'), pt3('summer.pt3')]]];
  for (const [name, songs] of sets) {
    it(`${name}: each song, chosen by its number at start + 17, plays exactly as it does alone`, () => {
      const g = F.buildGameSet(songs, { target: 'ZX128', address: 30000 });
      expect(g.ok, g.error).toBe(true);
      expect(g.set[0]).toBe(songs.length);
      expect(g.entries.songNumber).toBe(30000 + 17);
      songs.forEach((song, n) => {
        const want = appFrames(song);
        const m = z80.createMachine({ model: '128k' });
        m.load(30000, g.bin);
        m.poke(g.entries.songNumber, n);
        same(z80.playFrames(m, { start: 30000, play: 30003, frames: want.length }).frames, want, name + ', song ' + n);
      });
    });
  }

  it('a working memory it cannot use is refused with the same words as one game, never thrown; any byte in RAM is used (6.3)', () => {
    const songs = [pt3('moonlight.pt3'), pt3('under_the_sun.pt3')];
    const odd = F.buildGameSet(songs, { target: 'ZX128', work: 50001 });
    expect(odd.ok).toBe(true);
    expect(odd.work).toBe(50001);
    songs.forEach((song, n) => {
      const want = appFrames(song);
      const m = z80.createMachine({ model: '128k' });
      m.load(odd.address, odd.bin);
      m.poke(odd.entries.songNumber, n);
      same(z80.playFrames(m, { start: odd.address, play: odd.address + 3, frames: want.length }).frames, want, 'working memory at 50001, song ' + n);
    });
    expect(F.buildGameSet(songs, { target: 'ZX128', work: 100 })).toEqual({ ok: false, id: 'export.game.rom', values: {} });
    expect(F.buildGameSet(songs, { target: 'ZX128', work: 'x' })).toEqual({ ok: false, id: 'export.game.rom', values: {} });
    expect(F.buildGameSet(songs, { target: 'ZX128', work: 50176 }).ok).toBe(true);
  });

  it('one player for the set is smaller than a player for each song', () => {
    const g = F.buildGameSet(FIXTURES.slice(0, 4).map(fixture), { target: 'ZX128' });
    expect(g.sizes.together).toBeLessThan(g.sizes.separate);
    console.log('NOTE: song set of four small songs: ' + g.sizes.separate + ' bytes each with its own player, ' + g.sizes.together + ' as a set');
    const two = F.buildGameSet([pt3('moonlight.pt3'), pt3('under_the_sun.pt3')], { target: 'ZX128' });
    console.log('NOTE: song set of two PT3 songs: ' + two.sizes.separate + ' bytes apart, ' + two.sizes.together + ' as a set');
  });

  // The set's data (section 11, point 2): the number of songs, one offset
  // for each song after the first, then each song's own data, never larger
  // than the songs apart. The sets above are played song by song; here, the
  // sizes.
  it('the set\'s data is its header and each song\'s own data, never larger than the songs apart; the same song twice plays twice', () => {
    for (const songs of [FIXTURES.slice(0, 4).map(fixture), [pt3('moonlight.pt3'), pt3('under_the_sun.pt3')]]) {
      const g = F.buildGameSet(songs, { target: 'ZX128' });
      const own = songs.map((song) => F.buildGame(song, { target: 'ZX128', what: 'data' }).data.length);
      expect(g.set.length).toBe(1 + 2 * (songs.length - 1) + g.songs.reduce((n, x) => n + x.bytes.length, 0));
      expect(g.set.length).toBeLessThan(own.reduce((n, x) => n + x, 0) + 2 * songs.length);
      console.log('NOTE: set data: ' + g.set.length + ' bytes, the songs apart ' + own.join(' + ') + ' (' + songs.length + ' songs)');
    }
    const n = 2;
    const g = F.buildGameSet([pt3('moonlight.pt3'), pt3('moonlight.pt3')], { target: 'ZX128', address: 30000 });
    const want = appFrames(pt3('moonlight.pt3'));
    for (let k = 0; k < n; k++) {
      const m = z80.createMachine({ model: '128k' });
      m.load(30000, g.bin);
      m.poke(g.entries.songNumber, k);
      same(z80.playFrames(m, { start: 30000, play: 30003, frames: want.length }).frames, want, 'the same song twice, song ' + k);
    }
  });

  it('a set of one song is refused: a single song is never stored as a set', () => {
    expect(F.buildGameSet([fixture('tones')], { target: 'ZX128' }).ok).toBe(false);
  });
});

// Calls across songs (mixed-player-spec 11 point 4): a call in one song may
// replay a run stored in an earlier song of the set, so what the songs share
// is stored once. The player is the one complete player, the same bytes in
// every export (EXP-044); only the set's data changes.
describe('calls across songs in a set (section 11 point 4)', () => {
  const TARGETS = [['ZX128', '128k'], ['PENTAGON', 'pentagon']];
  // The frames the app plays for a song on the machine, the loop three times.
  const heard = (song, machine) => {
    const p = core.sequenceSong(core.onMachine(song, machine));
    if (!p.loop.settles) return p.frames;
    const again = p.frames.slice(p.loopFrame);
    return p.frames.concat(again, again);
  };
  const plays = (g, songs, machine, model, what) => songs.forEach((song, n) => {
    const want = heard(song, machine);
    const m = z80.createMachine({ model });
    m.load(g.address, g.bin);
    m.poke(g.entries.songNumber, n);
    same(z80.playFrames(m, { start: g.address, play: g.address + 3, frames: want.length }).frames, want, what + ', song ' + n);
  });

  for (const [machine, model] of TARGETS) {
    it(`on the ${model === '128k' ? '128K' : 'Pentagon'}: a song twice in a set is stored once, and both play every frame as the app`, () => {
      const song = pt3('moonlight.pt3');
      const alone = F.buildGame(song, { target: machine, what: 'data' }).data.length;
      const g = F.buildGameSet([song, song], { target: machine, address: 30000 });
      expect(g.ok, g.error).toBe(true);
      plays(g, [song, song], machine, model, 'the same song twice');
      // The second copy is its description, its own header and note table
      // (the one player reads the table after each song's header) and calls
      // back into the first copy. A far call counts from its own song's data
      // (the one player's Start sets the far base to each song's data), so
      // no run whose replay reads one of the first copy's far calls is
      // called from the second: it calls around each such item, at most
      // two calls of 3 bytes for each, and one more for each sub-stream.
      const second = g.songs[1].bytes.length;
      const w = g.songs[0].packed.written;
      const held = w.ch.concat(w.sh).filter((x) => x.far).length;
      expect(g.songs[1].packed.songCalls).toBeGreaterThan(0);
      expect(second).toBeLessThan(alone / 2);
      expect(second).toBeLessThanOrEqual(5 + g.songs[1].packed.head + g.songs[1].packed.tableBytes + 3 * (2 * held + 4));
      expect(g.set.length).toBeLessThan(alone + alone / 2);
      console.log('NOTE: moonlight twice in a set on ' + machine + ': ' + g.set.length + ' bytes (' + alone + ' alone, the second copy ' + second + ', ' + held + ' items of the first reading a far call)');
    });

    it(`on the ${model === '128k' ? '128K' : 'Pentagon'}: two songs sharing runs store them once, every song playing every frame as the app; never larger than without calls across songs`, () => {
      // Two subsongs that share material: the song, and the same song with
      // its order played again from the start (its blocks repeated).
      const a = pt3('under_the_sun.pt3');
      const b = JSON.parse(JSON.stringify(a));
      b.positions = b.positions.slice(0, Math.max(1, b.positions.length >> 1)).concat(b.positions);
      b.loopPosition = 0;
      for (const songs of [[a, b], [pt3('moonlight.pt3'), pt3('under_the_sun.pt3'), a]]) {
        const g = F.buildGameSet(songs, { target: machine, address: 30000 });
        const apart = F.buildGameSet(songs, { target: machine, address: 30000, acrossSongs: false });
        expect(g.ok, g.error).toBe(true);
        expect(apart.ok, apart.error).toBe(true);
        plays(g, songs, machine, model, 'calls across songs');
        expect(g.songs.slice(1).reduce((n, x) => n + x.packed.songCalls, 0)).toBeGreaterThan(0);
        expect(apart.songs.reduce((n, x) => n + x.packed.songCalls, 0)).toBe(0);
        expect(g.set.length).toBeLessThan(apart.set.length);
        // EXP-008's order, memory first: each song's data and working memory
        // never more than without, and the set's (its data and the largest
        // song's working memory) smaller.
        g.songs.forEach((x, k) => expect(x.bytes.length + x.workSize).toBeLessThanOrEqual(apart.songs[k].bytes.length + apart.songs[k].workSize));
        expect(g.set.length + g.workSize).toBeLessThan(apart.set.length + apart.workSize);
        console.log('NOTE: ' + songs.length + ' songs sharing runs on ' + machine + ': ' + g.set.length + ' bytes, ' + apart.set.length + ' without calls across songs');
      }
    });
  }

  it('a set with every effect and calls across songs: each song plays as the app, the effect bank stored once', () => {
    const songs = [fixture('effects'), fixture('effects'), fixture('tones')];
    const g = F.buildGameSet(songs, { target: 'ZX128', address: 30000 });
    expect(g.ok, g.error).toBe(true);
    plays(g, songs, 'ZX128', '128k', 'effects with calls across songs');
    expect(g.songs[1].bytes.length).toBeLessThan(g.songs[0].bytes.length);
  });
});

describe('scratch bytes lent to the game (mixed-player-spec 6.3)', () => {
  for (const name of PT3.slice(0, 3).concat(['effects'])) {
    it(`${name}: random bytes written over the scratch range between every Play call change no frame`, () => {
      const song = name.endsWith('.pt3') ? pt3(name) : fixture(name);
      // A build holding its state in its own working memory (romSafe): one
      // holding it in its code has no scratch bytes, its working memory
      // being smaller by them instead (globals-layout test).
      const g = F.exportGame(song, { target: 'ZX128', address: 32768, romSafe: true, t: (id) => id });
      expect(g.ok).toBe(true);
      const sc = g.game.scratch;
      // mixed-player-spec.md 6.3: 5 bytes (CUR 2, CHAN 1, CTL 1, CNT 1), one
      // range, named in the .asm; the item address and the period stay in
      // registers and take no working memory.
      expect(sc.size).toBe(5);
      expect(sc.from).toBeGreaterThan(g.game.work - 1);
      expect(sc.to).toBeLessThan(g.game.workEnd);
      expect(g.notes.find((n) => n.id === 'scratch').values).toEqual({ from: sc.from, to: sc.to, play: 'music_play' });
      expect(new TextDecoder().decode(g.asm)).toMatch(/^music_scratch EQU music_work\+\d+$/m);
      const want = appFrames(song);
      const next = rng(3);
      const m = z80.createMachine({ model: '128k' });
      m.load(32768, g.bin);
      const out = [];
      m.call(32768);
      for (let i = 0; i < want.length; i++) {
        for (let a = sc.from; a <= sc.to; a++) m.poke(a, Math.floor(next() * 256));
        const c = m.call(32771);
        out.push(z80.snapshot(m.ay.regs, c.writes));
      }
      same(out, want, name);
    });
  }
});
