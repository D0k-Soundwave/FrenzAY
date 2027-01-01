// SPDX-License-Identifier: GPL-3.0-or-later
// The mixed form's Player only, Song data only, game effects with the music,
// song sets and effect sets, all on the one complete player (EXP-044,
// EXP-006; docs/specs/mixed-player-spec.md 6.1, 11 and 12). Every case runs
// in the test-only Z80 core: the chip after every Play call equals the
// app's frames (the song, with the effect put over its channel where one
// plays), each call's T-states equal the path-time model, and the player's
// bytes are the one player's at that place in every build. REQ: EXP-044,
// EXP-006, EXP-017, SND-006, EDT-013, EXP-008.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const crypto = require('node:crypto');
const z80 = require('../helpers/z80-harness.js');
const G = require('../helpers/foundation-guard.js');
const MS = require('../helpers/mixed-songs.js');

const SHIPPED = G.shippedSongs();
const App = global.App;
load('src/formats/mixed.js');
load('src/players/index.js');
load('src/formats/game.js');
load('src/core/effect-design.js');
load('src/allocator/effect-room.js');
load('src/formats/effect-bank.js');
const F = App.formats;
const core = App.core;
const FX = require('../helpers/mixed-effects-run.js');
const { MACHINES, sameFrames, schedule, reference } = FX;

const EFFECTS = [
  { id: 'r1', name: 'r1', frames: core.effects.randomise(1).frames },
  { id: 'slide', name: 'slide', frames: [0, 1, 2, 3, 4, 5].map((k) => ({ volume: 15 - k, tone: 200 + 10 * k })) },
  { id: 'hiss', name: 'hiss', frames: [3, 4, 5, 6, 8].map((n, k) => ({ volume: 12 - k, noise: n })) },
  { id: 'both', name: 'both', frames: [{ volume: 15, tone: 3000, noise: 1 }, { volume: 13, noise: 1 }, { volume: 11, tone: 2900, noise: 9 }] },
  { id: 'r7', name: 'r7', frames: core.effects.randomise(7).frames }
];
const song = (id) => SHIPPED.find(([x]) => x === id)[1];
const SET = ['starter blues', 'demo', 'tones'].filter((id) => SHIPPED.some(([x]) => x === id)).map(song);
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex').slice(0, 16);
const withFx = (s0, machine) => {
  const s = F.songOnMachine(JSON.parse(JSON.stringify(s0)), machine);
  s.effects = JSON.parse(JSON.stringify(EFFECTS));
  return s;
};

// The song's frames as the engine gives them, played three times round its loop.
function want(s) {
  const p = core.sequenceSong(s);
  return { p, frames: p.playsOnce ? p.frames : MS.threePasses(p.frames, p.loopFrame) };
}
// Start, then Play `count` times; the chip after each call and each call's T.
function play(m, pl, count, calls) {
  m.call(pl.start);
  const frames = [];
  const times = [];
  for (let k = 0; k < count; k++) {
    for (const c of (calls && calls[k]) || []) m.call(pl.effect, { registers: { a: c, b: 0 } });
    const x = m.call(pl.play);
    frames.push(z80.snapshot(m.ay.regs, x.writes));
    times.push(x.tstates);
  }
  return { frames, times };
}

describe('Player only and Song data only (game-export.md 2, mixed-player-spec.md 11 point 8)', () => {
  for (const machine of Object.keys(MACHINES)) {
    it(`${machine}: the player alone is the one player's bytes with the song address given; the song alone, put there, plays every frame as the engine, the T exact`, () => {
      const s = song('starter blues');
      const at = 50000;
      const po = F.buildGame(s, { target: machine, form: 'mixed', what: 'player', songAddress: at, effects: false });
      const dd = F.buildGame(s, { target: machine, form: 'mixed', what: 'data', songAddress: at, effects: false });
      expect(po.ok).toBe(true);
      expect(dd.ok).toBe(true);
      expect(po.bin.length).toBe(po.playerBuild.size);
      const apart = F.buildGame(s, { target: machine, form: 'mixed', songAddress: at, effects: false, work: po.work });
      expect(sha(po.bin)).toBe(sha(apart.playerBuild.bytes));
      expect(Array.from(dd.bin)).toEqual(Array.from(apart.songBin));
      const m = z80.createMachine({ model: MACHINES[machine] });
      m.load(po.address, po.bin);
      m.load(at, dd.bin);
      const w = want(F.songOnMachine(JSON.parse(JSON.stringify(s)), machine));
      const r = play(m, { start: po.entries.start, play: po.entries.play }, w.frames.length);
      sameFrames(r.frames, w.frames, 'player only ' + machine);
      const model = F.playMixed(dd.mixed.packed, w.frames.length, { songAt: at });
      expect(r.times).toEqual(model.times);
    });
  }
  it('Any song: the working memory the deepest song takes, the same player bytes; no part list in the .asm header (every part is in)', () => {
    const s = song('demo');
    const one = F.buildGame(s, { form: 'mixed', what: 'player', effects: false });
    const any = F.buildGame(s, { form: 'mixed', what: 'player', playerFor: 'any', effects: false });
    expect(any.workSize).toBe(F.mixedWorkMost());
    expect(any.workSize).toBeGreaterThan(one.workSize);
    expect(sha(any.bin)).toBe(sha(one.bin));
    const t = (id) => id;
    const out = F.exportGame(s, { form: 'mixed', what: 'player', playerFor: 'any', effects: false, t });
    expect(out.ok).toBe(true);
    expect(new TextDecoder().decode(out.asm).includes('export.player-parts')).toBe(false);
  });
});

describe('game effects with the music through the game build (12)', () => {
  for (const machine of Object.keys(MACHINES)) {
    for (const id of ['starter blues', 'demo']) {
      it(`${id}, ${machine}: the song's effects in the block, started every 7 frames: every frame the song with the effect over it, the T exact`, () => {
        const s = withFx(song(id), machine);
        const r = F.buildGame(s, { target: machine, form: 'mixed' });
        expect(r.ok).toBe(true);
        expect(r.effects.count).toBe(EFFECTS.length);
        expect(r.entries.effect).toBe(r.address + 18);
        expect(r.entries.effectNow).toBe(r.address + 21);
        expect(r.entries.effectChannel).toBe(r.address + 22);
        // The song: its description, the list, the data, then the bank.
        const bank = r.mixed.effects.bank.bytes;
        expect(Array.from(r.bin.subarray(r.bin.length - bank.length))).toEqual(Array.from(bank));
        const p = core.sequenceSong(s);
        const b = { played: p, loops: !p.playsOnce, effects: s.effects, ranges: s.effects.map(() => null), fx: r.mixed.effects, where: F.effectListsFor(s, p, {}), table: F.fullNoteTable(s) };
        const count = Math.min(300, p.frames.length + 40);
        const calls = schedule(b, 0, 7, count);
        const ref = reference(b, count, calls);
        const m = z80.createMachine({ model: MACHINES[machine] });
        m.load(r.address, r.bin);
        const got = play(m, r.entries, count, calls);
        sameFrames(got.frames, ref.frames, id + ' ' + machine);
        const model = F.playMixed(r.mixed.packed, count, { songAt: r.address + r.playerBuild.size, effects: Object.assign({ calls: (k) => calls[k] }, r.mixed.effects) });
        expect(got.times).toEqual(model.times);
        expect(r.slowestT).toBeGreaterThanOrEqual(Math.max.apply(null, got.times));
      });
    }
  }
});

describe('song sets: one complete player, the song number chooses (6.1, 11)', () => {
  for (const machine of Object.keys(MACHINES)) {
    it(`${machine}: each song of the set by its number plays every frame as the engine, the T exact; one player, its bytes the one player's with the song address at song 0`, () => {
      const r = F.buildGameSet(SET, { target: machine, form: 'mixed' });
      expect(r.ok).toBe(true);
      expect(r.songs.length).toBe(SET.length);
      expect(r.entries.songAddress).toBe(r.address + 15);
      expect(r.entries.songNumber).toBe(r.address + 17);
      const plain = F.mixedPlayer(r.songs[0].packed, { origin: r.address, work: r.work, songAt: r.songs[0].at });
      expect(sha(r.player.bytes)).toBe(sha(plain.bytes));
      expect(r.bin[r.player.size]).toBe(SET.length);
      for (let k = 0; k < SET.length; k++) {
        const m = z80.createMachine({ model: MACHINES[machine] });
        m.load(r.address, r.bin);
        m.poke(r.entries.songNumber, k);
        const w = want(F.songOnMachine(JSON.parse(JSON.stringify(SET[k])), machine));
        const got = play(m, r.entries, w.frames.length);
        sameFrames(got.frames, w.frames, `set song ${k} ${machine}`);
        const model = F.playMixed(r.songs[k].packed, w.frames.length, { songAt: r.songs[k].at });
        expect(got.times).toEqual(model.times);
      }
      // Smaller than each song with its own player.
      expect(r.sizes.together).toBeLessThan(r.sizes.separate);
    });
  }
  it('a set refuses effects of changeable pitch (each song reads its own note table)', () => {
    const r = F.buildGameSet(SET.map((s) => withFx(s, 'ZX128')), { target: 'ZX128', form: 'mixed', pitch: { slide: { low: -2, high: 2 } } });
    expect(r.ok).toBe(false);
    expect(r.values.reason).toBe('set-pitch');
  });
});

describe('effect sets: the songs of a set share one effect bank, each keeps its own channel list (11, 12.2)', () => {
  for (const machine of Object.keys(MACHINES)) {
    it(`${machine}: the bank stored once; each song by its number, effects started every 7 frames: every frame the song with the effect over it, the T exact`, () => {
      const songs = SET.map((s) => withFx(s, machine));
      const r = F.buildGameSet(songs, { target: machine, form: 'mixed' });
      expect(r.ok).toBe(true);
      expect(r.effects.count).toBe(EFFECTS.length);
      expect(r.entries.effect).toBe(r.address + 18);
      const bank = r.songs[0].effects.bank.bytes;
      const at = r.effects.bankAt - r.address;
      expect(Array.from(r.bin.subarray(at, at + bank.length))).toEqual(Array.from(bank));
      expect(r.bin.length).toBe(at + bank.length);
      for (let k = 0; k < songs.length; k++) {
        const s = songs[k];
        const p = core.sequenceSong(s);
        const b = { played: p, loops: !p.playsOnce, effects: s.effects, ranges: s.effects.map(() => null), fx: r.songs[k].effects, where: F.effectListsFor(s, p, {}), table: F.fullNoteTable(s) };
        const count = Math.min(300, p.frames.length + 40);
        const calls = schedule(b, k, 7, count);
        const ref = reference(b, count, calls);
        const m = z80.createMachine({ model: MACHINES[machine] });
        m.load(r.address, r.bin);
        m.poke(r.entries.songNumber, k);
        const got = play(m, r.entries, count, calls);
        sameFrames(got.frames, ref.frames, `effect set song ${k} ${machine}`);
        const model = F.playMixed(r.songs[k].packed, count, { songAt: r.songs[k].at, effects: Object.assign({ calls: (j) => calls[j] }, r.songs[k].effects) });
        expect(got.times).toEqual(model.times);
      }
      // Each song with its own player and its own copy of the bank is larger.
      expect(r.sizes.together).toBeLessThan(r.sizes.separate);
    });
  }
});

// The set rules of the earlier players' effect-set tests, on the one player
// (EXP-044): one bank a set, and a set without effects carries none.
describe('effect sets: what a set refuses or leaves out (11, 12.2)', () => {
  it('songs with different effects are refused with the song that differs: a set has one bank', () => {
    const a = withFx(SET[0], 'ZX128');
    const b = withFx(SET[1], 'ZX128');
    b.effects = b.effects.slice(0, 2);
    const r = F.buildGameSet([a, b], { target: 'ZX128' });
    expect(r.ok).toBe(false);
    expect(r.id).toBe('export.effects.set-differ');
    expect(r.values).toEqual({ song: 2 });
  });
  it('a set with its effects left out is the set of the same songs without effects, byte for byte, with no Effect bank', () => {
    const plain = F.buildGameSet(SET.map((s) => F.songOnMachine(JSON.parse(JSON.stringify(s)), 'ZX128')), { target: 'ZX128' });
    const left = F.buildGameSet(SET.map((s) => withFx(s, 'ZX128')), { target: 'ZX128', effects: false });
    expect([plain.ok, left.ok]).toEqual([true, true]);
    expect(Array.from(left.bin)).toEqual(Array.from(plain.bin));
    expect(!!left.effects).toBe(false);
  });
});
