// SPDX-License-Identifier: GPL-3.0-or-later
// The mixed player's game effects, part 1 (EXP-017, SND-006; docs/specs/
// mixed-player-spec.md 6.2, 6.5, 12, 14 point 3 and section 15): the effect
// bank in this form (effects of fixed pitch, with and without hiss), the
// Effect entry at start + 18, the song's channel list stepped every frame,
// the one write routine that keeps the music's copies and holds back a held
// register, the hand-back, Stop and a song's end with R7 last, the effect
// bound and the depth the bank is packed to, run in the test-only Z80 core
// on the 128K and the Pentagon. Test 11 (its fixed-pitch rows), test 2
// (nothing of a held channel written by the music), test 6 (the model exact
// on every frame with an effect, and the bound above every measured frame),
// test 15 (after Effect), and the zero-cost rule for builds without effects.
// The mixed form stays test-only: no export picks it unasked.
// REQ: EXP-017, SND-006, EXP-008, EXP-011, NFR-005.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const z80 = require('../helpers/z80-harness.js');
const G = require('../helpers/foundation-guard.js');
const { fixture } = require('../helpers/golden-songs.js');

const SHIPPED = G.shippedSongs();
const App = global.App;
load('src/formats/mixed.js');
load('src/players/index.js');
load('src/core/effect-design.js');
load('src/allocator/effect-room.js');
load('src/formats/effect-bank.js');
const F = App.formats;
const core = App.core;

// The test bank (as the compact form's effect tests): designed effects,
// effects of frames only (tone alone, hiss alone, both with the tone
// dropped for a frame, one silent frame), one the same as another, so a
// call inside the bank replays it.
const slide = { id: 'slide', name: 'slide', frames: [0, 1, 2, 3, 4, 5].map((k) => ({ volume: 15 - k, tone: 200 + 10 * k })) };
const EFFECTS = [
  { id: 'r1', name: 'r1', frames: core.effects.randomise(1).frames },
  slide,
  { id: 'hiss', name: 'hiss', frames: [3, 4, 5, 6, 8].map((n, k) => ({ volume: 12 - k, noise: n })) },
  { id: 'both', name: 'both', frames: [{ volume: 15, tone: 3000, noise: 1 }, { volume: 13, noise: 1 }, { volume: 11, tone: 2900, noise: 9 }, { volume: 9, tone: 2900 }] },
  { id: 'one', name: 'one', frames: [{ volume: 0, tone: 100 }] },
  Object.assign({}, slide, { id: 'again', name: 'again' }),
  { id: 'r7', name: 'r7', frames: core.effects.randomise(7).frames }
];
const QUIET = EFFECTS.filter((e) => e.frames.every((f) => f.noise === undefined));

const FX = require('../helpers/mixed-effects-run.js');
const { MACHINES, ORIGIN, runCore, sameFrames, schedule, check } = FX;
const build = (song, machine, o) => FX.build(song, machine, Object.assign({ effects: EFFECTS }, o));

describe('mixed effects: test 11, fixed pitch, every effect on each channel and by the list, both machines', () => {
  const cases = [['fixture tones', fixture('tones')], ['fixture noise-drums', fixture('noise-drums')], ['fixture effects', fixture('effects')],
    ['shipped ' + SHIPPED[0][0], SHIPPED[0][1]], ['shipped ' + SHIPPED[5][0], SHIPPED[5][1]]];
  for (const machine of Object.keys(MACHINES)) {
    for (const [id, song] of cases) {
      for (const channel of [0, 1, 2, undefined]) {
        it(`${id}, ${machine}, ${channel === undefined ? 'the list' : 'channel ' + channel}: started on frame 0 and every 7 frames, the Z80 frames equal the song with the effect, the T exact`, () => {
          const b = build(song, machine, { channel, notes: channel !== 1 });
          const count = Math.min(260, b.played.frames.length + 40);
          check(b, count, schedule(b, 0, 7, count), `${id} ${machine} ${channel}`);
        });
      }
    }
  }
});

describe('mixed effects: test 11, the loop frame, the last frame of a song that ends, after Stop, and the hand-back', () => {
  for (const machine of Object.keys(MACHINES)) {
    it(`${machine}: started on the loop frame and on the frames around it, by the list (runs and two bits a frame)`, () => {
      for (const form of ['runs', 'bits']) {
        const b = build(fixture('tones'), machine, { form, notes: true });
        const n = b.played.frames.length;
        const lf = b.played.loopFrame;
        const count = n + 60;
        const calls = { [lf]: [2], [n - 1]: [4], [n]: [7], [n + 30]: [3] };
        check(b, count, calls, `loop ${form} ${machine}`);
      }
    });
    it(`${machine}: a song that ends: an effect started on its last frame, and one after its end, plays on over silence; the hand-back writes silence and nothing more`, () => {
      const b = build(fixture('tones'), machine, { notes: true, ends: true });
      expect(b.loops).toBe(false);
      const n = b.played.frames.length;
      const r = check(b, n + 40, { [n - 1]: [1], [n + 5]: [4], [n + 20]: [3] }, `end ${machine}`);
      expect(r.r.m.peek(b.pl.labels.finished), 'Finished after the end').not.toBe(0);
    });
    it(`${machine}: Stop while an effect plays: the effect carries on over silence and its hand-back is silence; Stop writes all 14 pairs, R8 and R10 at 0, R9 the effect's, R7 last`, () => {
      const b = build(fixture('noise-drums'), machine, { channel: 1 });
      const calls = { 10: [4], 12: ['stop'], 30: [3], 33: ['stop'], 50: [1] };
      check(b, 90, calls, `stop ${machine}`);
      // Stop's own writes: all 14 pairs (the one player, EXP-044), the volumes
      // not held at 0, the held one the effect's, R7 last
      const m = z80.createMachine({ model: b.model });
      m.load(ORIGIN, b.bin);
      m.call(b.pl.start);
      for (let k = 0; k < 10; k++) m.call(b.pl.play);
      m.call(b.pl.effect, { registers: { a: 4 } });
      m.call(b.pl.play);
      const r9 = m.ay.regs[9];
      const x = m.call(b.pl.stop);
      expect(x.writes.map((w) => w.reg), 'Stop with an effect on B').toEqual([0, 1, 8, 2, 3, 9, 4, 5, 10, 6, 11, 12, 12, 7]);
      expect([x.writes[2].value, x.writes[5].value, x.writes[8].value]).toEqual([0, r9, 0]);
    });
    it(`${machine}: Effect with A = 0 hands back on the next Play; a number past the count stops any effect; a new effect replaces one playing, on the same channel and on another`, () => {
      const b = build(fixture('tones'), machine, { notes: true });
      const calls = { 5: [2], 7: [0], 20: [1], 22: [99], 40: [2], 42: [6], 60: [3], 61: [4], 62: [0, 5], 80: [1, 2] };
      check(b, 120, calls, `replace ${machine}`);
      const c = build(fixture('tones'), machine, { notes: true });
      const ch = { 5: [2], 8: [1, 3, 7] };
      check(c, 40, ch, `replace twice ${machine}`);
    });
    it(`${machine}: an effect started on a channel whose music has not changed for many frames: the copies are current`, () => {
      const s = JSON.parse(JSON.stringify(fixture('tones')));
      const b = build(s, machine, { channel: 2 });
      const n = b.played.frames.length;
      const still = [];
      for (let k = 1; k < n; k++) {
        const a = b.played.frames[k - 1];
        const f = b.played.frames[k];
        if (a[4] === f[4] && a[5] === f[5] && a[10] === f[10]) still.push(k); else still.length = 0;
        if (still.length >= 6) break;
      }
      const at = still.length ? still[still.length - 1] : 20;
      check(b, Math.min(n, at + 30), { [at]: [2] }, `copies ${machine}`);
    });
  }
});

describe('mixed effects: the bank, the build, the pitch byte and the parts', () => {
  it('an effect of fixed pitch ignores B: every shift plays the same frames', () => {
    const b = build(fixture('tones'), 'ZX128', { notes: true });
    const calls = schedule(b, 3, 9, 120);
    const base = runCore(b, 120, calls).frames;
    for (const shift of [-12, 5, 127]) sameFrames(runCore(b, 120, calls, { shift }).frames, base, 'shift ' + shift);
  });
  it('the bank holds no note form, no call at a pitch and no form 6: a build with effects of fixed pitch adds no note part or table for them', () => {
    const bank = F.packEffects(EFFECTS);
    const b = build(fixture('noise-drums'), 'ZX128', {});
    expect(b.pl.defines.NOTES, 'a raw song with effects').toBe(undefined);
    // every item of every channel sub-stream: a frame item's tone form is 0 to 3
    const bytes = bank.bytes;
    for (let e = 0; e < bank.count; e++) {
      const h = bytes[1 + 2 * e] | (bytes[2 + 2 * e] << 8);
      let p = bytes[h + 1] | (bytes[h + 2] << 8);
      for (;;) {
        const c = bytes[p];
        if (c === 0x7f) break;
        if (c >= 0x80) { expect(c & 0x20, 'a call at a pitch').toBe(0); p += 1 + ((c & 31) ? 0 : 1) + (c & 0x40 ? 1 : 2); continue; }
        if (c >= 0x40) { expect(c & 0x20, 'a note form or form 6').toBe(0); p += 1 + [0, 1, 1, 2][(c >> 1) & 3] + (c & 0x10 ? 1 : 0); continue; }
        p++;
      }
    }
    expect(bank.depths[0] <= 2 && bank.depths[1] <= 2, 'depth 2 at most').toBe(true);
    expect(F.packEffects(EFFECTS, { depth: 0 }).calls, 'depth 0: no call').toBe(0);
    expect(bank.calls > 0, 'the same effect twice: a call replays it').toBe(true);
    expect(bytes.length < F.packEffects(EFFECTS, { depth: 0 }).bytes.length, 'calls make the bank smaller').toBe(true);
  });
  it('a bank without hiss has no hiss part; the block keeps start + 15 to + 22 (song address or 0, spare, the Effect jump, Effect now, Effect channel)', () => {
    const b = build(fixture('tones'), 'ZX128', { effects: QUIET, channel: 0 });
    expect(b.pl.defines.HISS, 'no hiss').toBe(undefined);
    expect(b.pl.effect - ORIGIN).toBe(18);
    expect(b.pl.effectNow - ORIGIN).toBe(21);
    expect(b.pl.effectChannel - ORIGIN).toBe(22);
    expect(b.bin[ORIGIN + 18 - ORIGIN], 'a jump').toBe(0xc3);
    const r = runCore(b, 60, schedule(b, 2, 9, 60));
    expect(r.effectNow.some((x) => x > 0)).toBe(true);
  });
  it('12.3 point 2: Effect sets Effect now and Effect channel at the call, before the next Play: the number (0 for 0 or a number past the count) and the channel that Play takes', () => {
    for (const machine of Object.keys(MACHINES)) {
      const b = build(fixture('tones'), machine, {});
      const calls = schedule(b, 2, 7, 90);
      calls[30] = [0];
      calls[44] = [EFFECTS.length + 1];
      calls[58] = [3, 1];
      const r = runCore(b, 90, calls);
      expect(r.atCall.length > 10, machine + ': calls made').toBe(true);
      for (const c of r.atCall) {
        const what = machine + ' frame ' + c.frame + ' Effect ' + c.n;
        const valid = c.n >= 1 && c.n <= EFFECTS.length;
        expect(c.now, what + ': Effect now after the call').toBe(valid ? c.n : 0);
        if (valid && c.played !== undefined) expect(c.channel, what + ': Effect channel after the call').toBe(c.played);
      }
    }
  });
  it('test 15: Effect keeps the alternate registers, IX, IY and interrupts; Play, Stop and Effect use at most the stated stack', () => {
    const b = build(fixture('noise-drums'), 'ZX128', { notes: true });
    expect(b.pl.stack).toBe(10);
    const calls = schedule(b, 2, 5, 80);
    calls[40] = ['stop'];
    runCore(b, 80, calls, {
      state: (before, after) => {
        for (const r of ['a_prime', 'b_prime', 'c_prime', 'd_prime', 'e_prime', 'h_prime', 'l_prime', 'ix', 'iy', 'iff1', 'iff2', 'imode']) {
          if (before[r] !== undefined) expect(after[r], 'Effect keeps ' + r).toBe(before[r]);
        }
      }
    });
    // the deepest stack in Play, Stop and Effect
    const m = z80.createMachine({ model: '128k' });
    m.load(ORIGIN, b.bin);
    const top = 0x5f00;
    for (let i = top - 64; i < top; i++) m.poke(i, 0xaa);
    m.call(b.pl.start);
    for (let k = 0; k < 80; k++) {
      for (const c of calls[k] || []) { if (c === 'stop') m.call(b.pl.stop); else m.call(b.pl.effect, { registers: { a: c } }); }
      m.call(b.pl.play);
    }
    let used = 0;
    for (let i = top - 64; i < top; i++) if (m.peek(i) !== 0xaa) { used = top - i; break; }
    expect(used <= 10, 'stack ' + used).toBe(true);
  });
});

describe('mixed effects: the exporter (14 point 3, design 3.2)', () => {
  for (const machine of Object.keys(MACHINES)) {
    it(`${machine}: buildMixed with effects keeps the smallest of the bank at depth 2, 1 and 0 within the guide; the bound is never below a measured frame with an effect playing`, () => {
      const s = JSON.parse(JSON.stringify(fixture('noise-drums')));
      s.effects = EFFECTS;
      const r = F.buildMixed(s, { target: machine, effects: true });
      expect(r.ok).toBe(true);
      expect([0, 1, 2]).toContain(r.effects.bank.depth);
      expect(r.slowest > r.musicSlowest, 'the bound adds the effect').toBe(true);
      const b = build(fixture('noise-drums'), machine, { depth: r.effects.bank.depth });
      for (const gap of [3, 5, 7]) {
        const count = 200;
        const calls = schedule(b, 0, gap, count);
        const run = runCore(b, count, calls);
        const bound = F.packMixed && F.mixedEffectBound(b.fx, {});
        const plain = F.playMixed(b.packed, count, { effects: Object.assign({ calls: () => null }, b.fx) }).times;
        const worst = Math.max(...plain);
        run.calls.forEach((x, k) => { if (x.tstates > worst + bound) throw new Error(`frame ${k}: ${x.tstates} T over the bound ${worst + bound}`); });
      }
    });
  }
  it('a song with no effects gives the build as before (the zero-cost rule): effects asked for a song without them is refused, and builds without effects carry no effect code', () => {
    const s = JSON.parse(JSON.stringify(fixture('tones')));
    s.effects = [];
    expect(F.buildMixed(s, { target: 'ZX128', effects: true }).ok).toBe(false);
    const plain = F.buildMixed(fixture('tones'), { target: 'ZX128' });
    expect(plain.player.labels.efx, 'no effect code').toBe(undefined);
    expect(plain.player.labels.put).toBe(undefined);
  });
});
