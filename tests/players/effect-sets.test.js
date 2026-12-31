// SPDX-License-Identifier: GPL-3.0-or-later
// Sound effects carried by song sets and by the bank build
// (docs/specs/compact-player-spec.md 15.9.3, 15.6 and 16; EXP-006: several
// songs and an effect bank with one player). A set stores the effect bank
// once, every song pointing at it, and each song keeps its own channel
// lists; the bank build's stub has the Effect entry and the two bytes the
// game reads, at the same places as the player called directly. Every case
// is run in the test-only Z80 core against the app's frames with the effect
// put over them by the rules of 16.5. REQ: SND-006, VCH-011, EXP-006,
// EDT-013, EXP-008.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readFileSync } = require('node:fs');
const z80 = require('../helpers/z80-harness.js');

const App = load('src/formats/game.js');
load('src/core/effect-design.js');
load('src/allocator/effect-room.js');
load('src/formats/effect-bank.js');
const F = App.formats;
const core = App.core;

const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };
const fixture = (name) => require('../helpers/song-held.js').held(global.App.core, JSON.parse(readFileSync(`tests/golden/fixtures/${name}.song.json`, 'utf8')));
const pt3 = (file) => F.importPT3(readFileSync('tests/golden/pt3/' + file)).song;

const EFFECTS = [
  { id: 'r1', name: 'r1', frames: core.effects.randomise(1).frames },
  { id: 'slide', name: 'slide', frames: [0, 1, 2, 3, 4, 5].map((k) => ({ volume: 15 - k, tone: 200 + 10 * k })) },
  { id: 'hiss', name: 'hiss', frames: [3, 4, 5, 6, 8].map((n, k) => ({ volume: 12 - k, noise: n })) },
  { id: 'both', name: 'both', frames: [{ volume: 15, tone: 3000, noise: 1 }, { volume: 13, noise: 1 }, { volume: 11, tone: 2900, noise: 9 }] },
  { id: 'r7', name: 'r7', frames: core.effects.randomise(7).frames }
];
const BANK = F.effectBank(EFFECTS).bytes;

const withEffects = (song, machine, effects) => {
  const s = JSON.parse(JSON.stringify(song));
  s.target.machine = machine;
  s.target.clock = core.CLOCKS[machine];
  s.effects = JSON.parse(JSON.stringify(effects || EFFECTS));
  return s;
};

// The app's frames: the song once and its loop again, with the frame the
// player plays at each Play call and the first frame of each row.
function appPlay(song) {
  const p = core.sequenceSong(song);
  const again = p.frames.slice(p.loopFrame);
  const frames = p.loop.settles ? p.frames.concat(again) : p.frames.slice();
  const index = frames.map((f, i) => (i < p.frames.length ? i : p.loopFrame + i - p.frames.length));
  const rows = [];
  p.rows.forEach((r) => { if (!rows.includes(r.frame)) rows.push(r.frame); });
  return { frames, index, rows: rows.filter((f) => f < frames.length) };
}
const listsOf = (song, form) => {
  const both = F.effectLists(App.allocator.effectRoom(song).songs[0]);
  return form === 'bits' ? both.bits : form === 'runs' ? both.runs : both.chosen;
};

// Effects called on the frames given (before that frame's Play) through the
// entries given; the frames written against the app's with the effect over
// them. -> { got, want, channels (the player's), chose (the lists') }.
function run(m, entries, song, calls, lists, check) {
  const app = appPlay(song);
  const bank = F.readEffectBank(BANK);
  const got = [];
  const want = [];
  const channels = [];
  const chose = [];
  let now = 0;
  let item = 0;
  let ch = 0;
  m.call(entries.start, { stack: 0xbff0 });
  if (check) check('Start');
  for (let f = 0; f < app.frames.length; f++) {
    for (const c of calls[f] || []) {
      m.call(entries.effect, { registers: { a: c }, stack: 0xbff0 });
      if (check) check('Effect at ' + f);
      now = c;
      item = 0;
      ch = F.effectListChannel(lists, app.index[f]);
      channels.push(m.peek(entries.effectChannel));
      chose.push(ch);
      expect(m.peek(entries.effectNow), 'Effect now after the call at frame ' + f).toBe(now);
    }
    m.call(entries.play, { stack: 0xbff0 });
    if (check) check('Play ' + f);
    got.push(Uint8Array.from(m.ay.regs.subarray(0, 13)));
    let w = Uint8Array.from(app.frames[f]);
    if (now) {
      w = F.mixEffectFrame(w, bank[now - 1][item], ch);
      item += 1;
      if (item === bank[now - 1].length) now = 0;
    }
    want.push(w.subarray(0, 13));
  }
  return { got, want, channels, chose };
}
function sameFrames(res, what) {
  expect(res.got.length, what).toBe(res.want.length);
  for (let f = 0; f < res.want.length; f++) {
    for (let k = 0; k < 13; k++) {
      if (res.got[f][k] !== res.want[f][k]) throw new Error(`${what}: frame ${f} R${k} is ${res.got[f][k]}, the app's ${res.want[f][k]}`);
    }
  }
}
// An effect on every row, (row + pass) mod the count + 1.
function rowCalls(song, pass) {
  const calls = {};
  appPlay(song).rows.forEach((f, k) => { calls[f] = [((k + pass) % EFFECTS.length) + 1]; });
  return calls;
}
const word = (b, at) => b[at] | (b[at + 1] << 8);
// Each song's effect bank offset in a set: the header is marked (the note
// count's high bit), the layout byte after it, the bank offset after the
// 15-byte header and the layout byte (16.3; offsets from the set's start).
function bankOffsets(set) {
  const out = [];
  for (let n = 0; n < set[0]; n++) {
    const at = word(set, 1 + 2 * n);
    expect(set[at + 4] & 0x80, 'song ' + n + ' marked').toBe(0x80);
    expect(set[at + 5] & 0x08, 'song ' + n + ' has a bank').toBe(0x08);
    out.push(word(set, at + 16));
  }
  return out;
}
const timesIn = (hay, needle) => {
  let n = 0;
  outer: for (let i = 0; i + needle.length <= hay.length; i++) {
    for (let k = 0; k < needle.length; k++) if (hay[i + k] !== needle[k]) continue outer;
    n++;
  }
  return n;
};

// Every export plays the one complete player (EXP-044), whose effects are
// tested in mixed-effects, mixed-sets and mixed-bank-build. This file tests
// the compact player's own effect part (compact spec 16), which stays as a
// test-only reference player, so each build here names the compact form.

describe('a song set carrying sound effects (15.9.3, 16, EXP-006)', () => {
  const sets = [['three small songs', ['tones', 'noise-drums', 'envelope-bass'].map(fixture)],
    ['the same PT3 song twice (shared tracks)', [pt3('moonlight.pt3'), pt3('moonlight.pt3')]]];
  for (const [name, songs0] of sets) {
    for (const form of ['runs', 'bits']) {
      it(`${name}, lists as ${form}: each song, chosen by its number, plays every effect on its rows on the lists' channel`, () => {
        const songs = songs0.map((s) => withEffects(s, 'ZX128'));
        const g = F.buildGameSet(songs, { form: 'compact', target: 'ZX128', address: 30000, effectForm: form });
        expect(g.ok, g.error || g.id).toBe(true);
        expect(g.player.parts.includes('EFFECTS')).toBe(true);
        expect([g.entries.songNumber, g.entries.effect, g.entries.effectNow, g.entries.effectChannel]).toEqual([30017, 30018, 30021, 30022]);
        expect(g.bin[18]).toBe(0xc3);
        songs.forEach((song, n) => {
          for (let pass = 0; pass < 2; pass++) {
            const m = z80.createMachine({ model: '128k' });
            m.load(30000, g.bin);
            m.poke(g.entries.songNumber, n);
            const res = run(m, g.entries, song, rowCalls(song, pass), listsOf(song, form));
            sameFrames(res, `${name} song ${n} pass ${pass}`);
            expect(res.channels, `song ${n}: the channel each call chose`).toEqual(res.chose);
          }
        });
      });
    }
  }

  it('the effect bank is stored once in the set, every song pointing at it, whether the songs share their tracks or not', () => {
    for (const share of [false, true]) {
      const songs = [pt3('moonlight.pt3'), pt3('moonlight.pt3'), fixture('tones')].map((s) => withEffects(s, 'ZX128'));
      const g = F.buildGameSet(songs, { form: 'compact', target: 'ZX128', share });
      expect(g.ok, g.error || g.id).toBe(true);
      const offs = bankOffsets(g.set);
      expect(new Set(offs).size, 'one bank (share ' + share + ')').toBe(1);
      expect(Array.from(g.set.subarray(offs[0], offs[0] + BANK.length))).toEqual(Array.from(BANK));
      expect(timesIn(g.set, BANK), 'the bank\'s bytes once').toBe(1);
      expect(g.effects.count).toBe(EFFECTS.length);
      expect(g.effects.bankBytes).toBe(BANK.length);
      expect(g.effects.listBytes.length).toBe(3);
      // Against each song carrying its own bank: smaller by the banks left out.
      const without = F.buildGameSet(songs, { form: 'compact', target: 'ZX128', share, effects: false });
      expect(without.ok).toBe(true);
      expect(without.player.parts.includes('EFFECTS')).toBe(false);
      const listTotal = g.effects.listBytes.reduce((a, b) => a + b, 0);
      // The set with effects holds the set without, one bank, the lists and
      // eight header bytes and a layout byte a song; never a bank a song.
      expect(g.set.length).toBeLessThanOrEqual(without.set.length + BANK.length + listTotal + 9 * songs.length);
    }
  });

  it('a project\'s songs (EDT-013) carry the project\'s effects as one set with one player', () => {
    const song = withEffects(fixture('tones'), 'ZX128');
    core.addSubsong(song, { title: 'level 2' });
    const g = F.buildProjectSet(song, { form: 'compact', target: 'ZX128', address: 30000 });
    expect(g.ok, g.error || g.id).toBe(true);
    expect(g.player.parts.includes('EFFECTS')).toBe(true);
    const offs = bankOffsets(g.set);
    expect(offs.length).toBe(2);
    expect(offs[0]).toBe(offs[1]);
    const s1 = core.subsongOf(song, 1);
    const m = z80.createMachine({ model: '128k' });
    m.load(30000, g.bin);
    m.poke(g.entries.songNumber, 1);
    const res = run(m, g.entries, s1, rowCalls(s1, 0), listsOf(s1));
    sameFrames(res, 'the second song');
  });

  it('a set without effects, or with effects left out, is the set it was: no Effect entry, no marked header', () => {
    const plain = ['tones', 'noise-drums'].map(fixture);
    const g = F.buildGameSet(plain, { form: 'compact', target: 'ZX128' });
    expect(g.ok).toBe(true);
    expect(g.player.parts.includes('EFFECTS')).toBe(false);
    expect(g.effects).toBe(null);
    expect(g.entries.effect).toBe(undefined);
    const off = F.buildGameSet(plain.map((s) => withEffects(s, 'ZX128')), { form: 'compact', target: 'ZX128', effects: false });
    expect(Array.from(off.bin)).toEqual(Array.from(g.bin));
  });

  it('songs with different effects are refused: a set has one bank', () => {
    const a = withEffects(fixture('tones'), 'ZX128');
    const b = withEffects(fixture('noise-drums'), 'ZX128', EFFECTS.slice(0, 2));
    const g = F.buildGameSet([a, b], { form: 'compact', target: 'ZX128' });
    expect(g.ok).toBe(false);
    expect(g.id).toBe('export.effects.set-differ');
    // A song with none takes the set's bank.
    const c = withEffects(fixture('noise-drums'), 'ZX128', []);
    const h = F.buildGameSet([a, c], { form: 'compact', target: 'ZX128' });
    expect(h.ok, h.error || h.id).toBe(true);
    expect(bankOffsets(h.set).length).toBe(2);
  });

  it('a channel asked for: no lists in any song, every effect on that channel', () => {
    const songs = ['tones', 'envelope-bass'].map((n) => withEffects(fixture(n), 'ZX128'));
    const g = F.buildGameSet(songs, { form: 'compact', target: 'ZX128', address: 30000, effectChannel: 1 });
    expect(g.ok).toBe(true);
    expect(g.effects.listBytes).toEqual([0, 0]);
    const fixed = { bits: false, bytes: Uint8Array.from([0x7f, 0xff, 0xff, 0xff]), frames: 1, loop: 0 };
    songs.forEach((song, n) => {
      const m = z80.createMachine({ model: '128k' });
      m.load(30000, g.bin);
      m.poke(g.entries.songNumber, n);
      const res = run(m, g.entries, song, rowCalls(song, 1), fixed);
      sameFrames(res, 'song ' + n);
      expect(res.channels.every((c) => c === 1)).toBe(true);
    });
  });
});

// The game's side of the bank build: its own paging, a marker in its bank
// at 49,152 the stub must not disturb, the stub in main memory.
function bankMachine(r, machine) {
  const m = z80.createMachine({ model: MODEL[machine] });
  const back = r.bankBack;
  m.setPaging(back);
  m.poke(23388, back);
  m.loadBank(r.bank, r.address - 49152, r.bin);
  m.load(r.stub.address, r.stub.bytes);
  const marker = [0x5a, 0xa5, 0x3c, 0xc3];
  m.loadBank(back & 7, 0x3ff0, marker);
  const check = (what) => {
    if (m.port7ffd !== back) throw new Error(what + ': the paging was not put back: ' + m.port7ffd);
    for (let i = 0; i < 4; i++) if (m.bank(back & 7)[0x3ff0 + i] !== marker[i]) throw new Error(what + ': the game\'s bank was written');
  };
  return { m, check };
}

describe('the bank build carrying sound effects (15.6, 16)', () => {
  const songs = [['tones', fixture('tones')], ['noise-drums', fixture('noise-drums')], ['moonlight.pt3', pt3('moonlight.pt3')]];
  for (const machine of ['ZX128', 'PENTAGON']) {
    for (const [name, song0] of songs) {
      it(`${name}, ${machine}, bank 4 and 6: every effect on its rows through the stub, the lists' channel, the paging put back`, () => {
        const song = withEffects(song0, machine);
        for (const bank of [4, 6]) {
          const r = F.buildGame(song, { form: 'compact', target: machine, bank, stubAddress: 32768 });
          expect(r.ok, JSON.stringify(r.id)).toBe(true);
          expect(r.playerBuild.parts.includes('EFFECTS')).toBe(true);
          expect([r.entries.effect, r.entries.effectNow, r.entries.effectChannel]).toEqual([32768 + 18, 32768 + 21, 32768 + 22]);
          expect(r.stub.bytes[18]).toBe(0xc3);
          const lists = listsOf(song, r.effects.lists);
          for (let pass = 0; pass < 2; pass++) {
            const { m, check } = bankMachine(r, machine);
            const res = run(m, r.entries, song, rowCalls(song, pass), lists, check);
            sameFrames(res, `${name} bank ${bank} pass ${pass}`);
            expect(res.channels).toEqual(res.chose);
          }
        }
      });
    }
  }

  it('Effect through the stub keeps IX, IY and the alternate registers and the interrupt state; Effect now goes back to 0 when the effect ends', () => {
    const song = withEffects(fixture('tones'), 'ZX128');
    const r = F.buildGame(song, { form: 'compact', target: 'ZX128', bank: 4, stubAddress: 32768 });
    expect(r.ok).toBe(true);
    const { m, check } = bankMachine(r, 'ZX128');
    m.call(r.entries.start, { stack: 0xbff0 });
    for (const on of [1, 0]) {
      const regs = { a: 3, ix: 0x1234, iy: 0x5678, a_prime: 0x11, b_prime: 0x22, c_prime: 0x33, d_prime: 0x44, e_prime: 0x55, h_prime: 0x66, l_prime: 0x77, iff1: on, iff2: on };
      m.call(r.entries.effect, { registers: regs, stack: 0xbff0 });
      check('Effect');
      const s = m.state();
      expect([s.ix, s.iy, s.a_prime, s.b_prime, s.c_prime, s.d_prime, s.e_prime, s.h_prime, s.l_prime]).toEqual([0x1234, 0x5678, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77]);
      expect(s.iff1, 'interrupts ' + (on ? 'on' : 'off')).toBe(on);
      expect(m.peek(r.entries.effectNow)).toBe(3);
    }
    for (let f = 0; f < EFFECTS[2].frames.length; f++) m.call(r.entries.play, { stack: 0xbff0 });
    expect(m.peek(r.entries.effectNow)).toBe(0);
    m.call(r.entries.effect, { registers: { a: 1 }, stack: 0xbff0 });
    m.call(r.entries.stop, { stack: 0xbff0 });
    // Stop ends the music and leaves the effect playing (D0k, 20 December 2026); Effect 0
    // stops it.
    expect(m.peek(r.entries.effectNow), 'Stop leaves it playing').toBe(1);
    expect(m.peek(r.entries.finished), 'Stop ends the music').not.toBe(0);
    m.call(r.entries.effect, { registers: { a: 0 }, stack: 0xbff0 });
    expect(m.peek(r.entries.effectNow), 'Effect 0 stops it').toBe(0);
  });

  it('the stub costs the T-states the time model counts on every Play call, and the slowest frame counts it', () => {
    const song = withEffects(pt3('moonlight.pt3'), 'ZX128');
    for (const fade of [false, true]) {
      const r = F.buildGame(song, { form: 'compact', target: 'ZX128', bank: 4, stubAddress: 32768, fade });
      expect(r.ok).toBe(true);
      const plain = F.buildGame(song, { form: 'compact', target: 'ZX128', address: r.address, work: r.work, fade });
      expect(Array.from(plain.bin)).toEqual(Array.from(r.bin));
      const m = z80.createMachine({ model: '128k' });
      m.setPaging(4);
      m.load(plain.address, plain.bin);
      m.call(plain.address, { stack: 0xbff0 });
      const direct = [];
      for (let i = 0; i < 40; i++) {
        if (i === 5) m.call(plain.entries.effect, { registers: { a: 1 }, stack: 0xbff0 });
        direct.push(m.call(plain.address + 3, { stack: 0xbff0 }).tstates);
      }
      const { m: b } = bankMachine(r, 'ZX128');
      b.call(r.entries.start, { stack: 0xbff0 });
      for (let i = 0; i < 40; i++) {
        if (i === 5) b.call(r.entries.effect, { registers: { a: 1 }, stack: 0xbff0 });
        expect(b.call(r.entries.play, { stack: 0xbff0 }).tstates - direct[i], 'frame ' + i).toBe(r.stub.t);
      }
      expect(r.slowestT).toBe(plain.slowestT + r.stub.t);
      console.log('NOTE: bank stub with effects' + (fade ? ' and the music volume' : '') + ': ' + r.stub.size + ' bytes, ' + r.stub.t + ' T a call');
    }
  });

  it('the bank build\'s .asm names the Effect entry and its two bytes', () => {
    const r = F.exportGame(withEffects(fixture('tones'), 'ZX128'), { form: 'compact', target: 'ZX128', bank: 4, stubAddress: 32768, prefix: 'music_', t: (id) => id });
    expect(r.ok, JSON.stringify(r.id)).toBe(true);
    const text = new TextDecoder().decode(r.asm);
    for (const name of ['music_effect:', 'music_effect_now:', 'music_effect_channel:', 'effects.asm-effect']) {
      expect(text.includes(name), name).toBe(true);
    }
  });

  it('a stub broken on purpose is caught: Effect sent to Play', () => {
    const song = withEffects(fixture('tones'), 'ZX128');
    const r = F.buildGame(song, { form: 'compact', target: 'ZX128', bank: 4, stubAddress: 32768 });
    const lists = listsOf(song, r.effects.lists);
    const broken = (patch) => {
      const b = Object.assign({}, r, { stub: Object.assign({}, r.stub, { bytes: Uint8Array.from(r.stub.bytes) }) });
      patch(b.stub.bytes);
      const { m } = bankMachine(b, 'ZX128');
      return () => sameFrames(run(m, r.entries, song, rowCalls(song, 0), lists), 'broken');
    };
    // The jump at + 18 sent to Play: no effect plays.
    expect(broken((s) => { s[19] = (r.stub.address + 3) & 0xff; s[20] = (r.stub.address + 3) >> 8; })).toThrow();
    // The same machine with the stub as built passes.
    expect(broken(() => {})).not.toThrow();
  });
});
