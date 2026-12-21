// SPDX-License-Identifier: GPL-3.0-or-later
// Sound effects in game builds (docs/specs/compact-player-spec.md section
// 16, version 1.6): the bytes at start + 17 to + 22, the effect bank, the
// channel lists in both forms and a channel asked for, and what the player
// writes while an effect plays, run in the test-only Z80 core against the
// app's frames with the effect put over them by the rules of 16.5. The
// tests of 16.7, each named by its point:
//   1. every effect of a test bank started on every row of each test song:
//      the frames written equal the app's, on both machines;
//   2. the channel chosen is the lists' entry for the frame, in both forms
//      and across the loop;
//   3. an effect started while another plays follows it with no frame of
//      music between;
//   4. Stop and Start mid-effect: after Start no effect values; after Stop
//      the music ends and the effect plays on over silence (D0k, 20 December 2026), as
//      after a song with no loop has ended;
//   5. the music's own frames, the effect's channel taken out, are the same
//      with and without effects;
//   6. the data of a 1.5 song plays the same in a 1.6 effect build.
// REQ: SND-006, VCH-011, EXP-006, EXP-008, FMT-006, ENG-010, ENG-011.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readdirSync } = require('node:fs');
const z80 = require('../helpers/z80-harness.js');
const { fixture, pt3 } = require('../helpers/golden-songs.js');

const App = load('src/formats/game.js');
load('src/core/effect-design.js');
load('src/allocator/effect-room.js');
load('src/formats/effect-bank.js');
const F = App.formats;
const core = App.core;
const { buildGame, effectBank, readEffectBank, effectLists, effectListChannel, mixEffectFrame } = F;

const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };
const MACHINES = ['ZX128', 'PENTAGON'];
const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];
const PT3 = readdirSync('tests/golden/pt3').filter((f) => f.endsWith('.pt3')).sort();

// The test bank: designed effects, effects of frames only (tone alone, hiss
// alone, both with tone dropped for a frame, one silent frame) and one the
// same as another, which the bank stores once.
function testEffects() {
  const slide = { id: 'slide', name: 'slide', frames: [0, 1, 2, 3, 4, 5].map((k) => ({ volume: 15 - k, tone: 200 + 10 * k })) };
  return [
    { id: 'r1', name: 'r1', frames: core.effects.randomise(1).frames },
    slide,
    { id: 'hiss', name: 'hiss', frames: [3, 4, 5, 6, 8].map((n, k) => ({ volume: 12 - k, noise: n })) },
    { id: 'both', name: 'both', frames: [{ volume: 15, tone: 3000, noise: 1 }, { volume: 13, noise: 1 }, { volume: 11, tone: 2900, noise: 9 }, { volume: 9, tone: 2900 }] },
    { id: 'one', name: 'one', frames: [{ volume: 0, tone: 100 }] },
    Object.assign({}, slide, { id: 'again', name: 'again' }),
    { id: 'r7', name: 'r7', frames: core.effects.randomise(7).frames }
  ];
}
const EFFECTS = testEffects();

const withEffects = (song, machine, effects) => {
  const s = JSON.parse(JSON.stringify(song));
  s.target.machine = machine;
  s.target.clock = core.CLOCKS[machine];
  s.effects = JSON.parse(JSON.stringify(effects || EFFECTS));
  return s;
};

// The app's frames: the song once and its loop again (the frame the player
// plays at each Play call, its count going back to the loop frame).
function appPlay(song) {
  const p = core.sequenceSong(song);
  const again = p.frames.slice(p.loopFrame);
  const frames = p.loop.settles ? p.frames.concat(again) : p.frames.slice();
  const index = frames.map((f, i) => (i < p.frames.length ? i : p.loopFrame + i - p.frames.length));
  const rows = [];
  p.rows.forEach((r) => { if (!rows.includes(r.frame)) rows.push(r.frame); });
  if (p.loop.settles) p.rows.forEach((r) => { if (r.frame >= p.loopFrame) rows.push(r.frame + p.frames.length - p.loopFrame); });
  return { frames, index, rows: rows.filter((f) => f < frames.length), loopFrame: p.loopFrame, length: p.frames.length };
}

function machineFor(r) {
  const m = z80.createMachine({ model: MODEL[r.target] });
  m.load(r.address, r.bin);
  return m;
}

// The player and the app side by side: before Play f, the calls at f are
// made (Effect with the number given). want: the app's frames with the
// effects put over them by 16.5. -> { got, want, channels: the channel the
// player gave at each call, chose: the channel the app's lists give }.
function run(r, song, calls, opts) {
  const o = opts || {};
  const app = appPlay(song);
  const bank = readEffectBank(r.data.subarray(r.data.length - o.bankLength));
  const lists = o.lists;
  const m = machineFor(r);
  m.call(r.entries.start);
  let now = 0;
  let item = 0;
  let ch = 0;
  const got = [];
  const want = [];
  const channels = [];
  const chose = [];
  const count = o.frames || app.frames.length;
  for (let f = 0; f < count; f++) {
    for (const c of calls[f] || []) {
      if (c === 'stop') { m.call(r.entries.stop); now = 0; continue; }
      m.call(r.entries.effect, { registers: { a: c } });
      now = 0;
      if (c > 0 && c <= bank.length) {
        now = c;
        item = 0;
        ch = lists ? effectListChannel(lists, app.index[f]) : o.channel;
        channels.push(m.peek(r.entries.effectChannel));
        chose.push(ch);
      }
      expect(m.peek(r.entries.effectNow), 'Effect now after the call at frame ' + f).toBe(now);
    }
    m.call(r.entries.play);
    got.push(Uint8Array.from(m.ay.regs.subarray(0, 13)));
    let w = Uint8Array.from(app.frames[f]);
    if (now) {
      w = mixEffectFrame(w, bank[now - 1][item], ch);
      item += 1;
      if (item === bank[now - 1].length) now = 0;
    }
    want.push(w.subarray(0, 13));
    if (o.afterPlay) o.afterPlay(m, f);
  }
  return { got, want, channels, chose, m };
}
function sameFrames(res, what) {
  for (let f = 0; f < res.want.length; f++) {
    for (let k = 0; k < 13; k++) {
      if (res.got[f][k] !== res.want[f][k]) throw new Error(`${what}: frame ${f} R${k} is ${res.got[f][k]}, the app's ${res.want[f][k]}`);
    }
  }
}
function built(song, machine, extra) {
  const r = buildGame(withEffects(song, machine, extra && extra.effects), Object.assign({ target: machine, address: 32768 }, extra || {}));
  if (!r.ok) throw new Error('not built: ' + JSON.stringify(r));
  return r;
}
const bankLength = (effects) => effectBank(effects || EFFECTS).bytes.length;
const listsOf = (r, song, form) => {
  const room = App.allocator.effectRoom(withEffects(song, r.target)).songs[0];
  const both = effectLists(room);
  return form === 'bits' ? both.bits : form === 'runs' ? both.runs : both.chosen;
};

const SONGS = FIXTURES.map((n) => [n, fixture(n)]).concat([[PT3[0], pt3(PT3[0])]]);

describe('the bytes at start + 17 to + 22 (16.2)', () => {
  it('a build with an effect bank has the Effect jump at + 18, Effect now at + 21 and Effect channel at + 22, and + 17 spare', () => {
    for (const [name, song] of SONGS) {
      const r = built(song, 'ZX128');
      const p = r.playerBuild;
      expect(p.parts.includes('EFFECTS'), name).toBe(true);
      expect([p.labels.songAddress, p.labels.effect, p.labels.effectNow, p.labels.effectChannel], name).toEqual([15, 18, 21, 22]);
      expect(r.bin[17], name + ': the spare byte').toBe(0);
      expect(r.bin[18], name + ': a jump').toBe(0xc3);
      expect(r.bin[21], name).toBe(0);
      expect(r.entries.effect, name).toBe(r.address + 18);
    }
  });

  it('a build without effects has none of these bytes, and its bytes are those of the build before effects', () => {
    const r = buildGame(withEffects(fixture('tones'), 'ZX128', []), { target: 'ZX128', address: 32768 });
    expect(r.ok).toBe(true);
    expect(r.playerBuild.parts.includes('EFFECTS')).toBe(false);
    expect(r.playerBuild.labels.effect).toBe(undefined);
    expect(r.effects).toBe(null);
    const off = buildGame(withEffects(fixture('tones'), 'ZX128'), { target: 'ZX128', address: 32768, effects: false });
    expect(Array.from(off.bin)).toEqual(Array.from(r.bin));
  });

  it('Effect keeps IX, IY and the alternate registers, and turns interrupts back on only if they were on (as Start)', () => {
    const r = built(fixture('tones'), 'ZX128');
    const m = machineFor(r);
    m.call(r.entries.start);
    for (const on of [1, 0]) {
      const regs = { a: 2, ix: 0x1234, iy: 0x5678, a_prime: 0x11, b_prime: 0x22, c_prime: 0x33, d_prime: 0x44, e_prime: 0x55, h_prime: 0x66, l_prime: 0x77, iff1: on, iff2: on };
      m.call(r.entries.effect, { registers: regs });
      const s = m.state();
      expect([s.ix, s.iy, s.a_prime, s.b_prime, s.c_prime, s.d_prime, s.e_prime, s.h_prime, s.l_prime]).toEqual([0x1234, 0x5678, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77]);
      expect(s.iff1, 'interrupts ' + (on ? 'on' : 'off')).toBe(on);
    }
  });
});

describe('the effect bank (16.3)', () => {
  it('reads back as the effects\' frames: volume, tone and hiss on, and each period kept until a new one is given', () => {
    const bank = effectBank(EFFECTS);
    expect(bank.ok).toBe(true);
    expect(bank.bytes[0]).toBe(EFFECTS.length);
    const back = readEffectBank(bank.bytes);
    EFFECTS.forEach((e, n) => {
      expect(back[n].length).toBe(e.frames.length);
      let tone = 0;
      let hiss = 0;
      e.frames.forEach((f, k) => {
        if (f.tone !== undefined) tone = f.tone;
        if (f.noise !== undefined) hiss = f.noise;
        expect(back[n][k], e.id + ' frame ' + k).toEqual({ volume: f.volume, tone: f.tone !== undefined, hiss: f.noise !== undefined, tonePeriod: tone, hissPeriod: hiss });
      });
    });
  });

  it('an effect whose bytes are already in the bank is stored once (16.3 point 5)', () => {
    const bank = effectBank(EFFECTS);
    expect(bank.offsets[5]).toBe(bank.offsets[1]);
    const alone = effectBank(EFFECTS.slice(0, 5).concat([EFFECTS[6]]));
    expect(bank.bytes.length).toBe(alone.bytes.length + 2);
  });

  it('refuses more than 255 effects and an effect longer than 255 frames', () => {
    const many = [];
    for (let i = 0; i < 256; i++) many.push({ id: 'e' + i, name: '', frames: [{ volume: 1 }] });
    expect(effectBank(many).id).toBe('export.effects.too-many');
    const long = [{ id: 'l', name: '', frames: new Array(256).fill(0).map(() => ({ volume: 3 })) }];
    expect(effectBank(long).id).toBe('export.effects.too-long');
    expect(effectBank(long.map((e) => ({ id: 'l', name: '', frames: e.frames.slice(0, 255) }))).ok).toBe(true);
  });
});

describe('the channel lists (16.4)', () => {
  for (const [name, song] of SONGS) {
    it(`${name}: both forms give the planner's channel on every frame, a frame past the end the loop frame's, and the loop frame starts a run`, () => {
      const room = App.allocator.effectRoom(withEffects(song, 'ZX128')).songs[0];
      const both = effectLists(room);
      for (const form of [both.runs, both.bits]) {
        for (let f = 0; f < room.frames; f++) if (effectListChannel(form, f) !== room.channels[f]) throw new Error(`frame ${f}`);
        expect(effectListChannel(form, room.frames + 3)).toBe(room.channels[room.loopFrame]);
      }
      let at = 0;
      const starts = [];
      for (let i = 0; both.runs.bytes[i] !== 0xff; i += 2) { starts.push(at); at += ((both.runs.bytes[i] & 0x3f) << 8 | both.runs.bytes[i + 1]) + 1; }
      expect(starts.includes(room.loopFrame)).toBe(true);
      expect(both.chosen.bytes.length).toBe(Math.min(both.runs.bytes.length, both.bits.bytes.length));
    });
  }
});

describe('16.7 points 1 and 2: every effect started on every row, the channel from the lists', () => {
  for (const machine of MACHINES) {
    for (const [name, song] of SONGS) {
      for (const form of ['runs', 'bits']) {
        if (machine === 'PENTAGON' && form === 'bits' && name !== 'tones') continue;
        it(`${name}, ${machine}, lists as ${form}`, () => {
          const r = built(song, machine, { effectForm: form });
          expect(r.effects.lists).toBe(form);
          const s = withEffects(song, machine);
          const app = appPlay(s);
          const lists = listsOf(r, song, form);
          // Pass e starts effect (row + e) mod count + 1 on each row, so
          // every effect starts on every row over the passes.
          for (let e = 0; e < EFFECTS.length; e++) {
            const calls = {};
            app.rows.forEach((f, k) => { calls[f] = [((k + e) % EFFECTS.length) + 1]; });
            const res = run(r, s, calls, { bankLength: bankLength(), lists });
            sameFrames(res, `pass ${e}`);
            expect(res.channels, `pass ${e}: the channel each call chose`).toEqual(res.chose);
          }
        });
      }
    }
  }

  it('a channel asked for: no lists, every effect on that channel', () => {
    for (const channel of [0, 1, 2]) {
      const r = built(fixture('tones'), 'ZX128', { effectChannel: channel });
      expect(r.effects.lists).toBe(null);
      expect(r.effects.listBytes).toBe(0);
      const s = withEffects(fixture('tones'), 'ZX128');
      const calls = {};
      appPlay(s).rows.forEach((f, k) => { calls[f] = [(k % EFFECTS.length) + 1]; });
      const res = run(r, s, calls, { bankLength: bankLength(), channel });
      sameFrames(res, 'channel ' + channel);
      expect(res.channels.every((c) => c === channel)).toBe(true);
    }
  });

  it('across the loop: calls on every frame of the second time through give the lists\' entry for the frame', () => {
    const song = fixture('tones');
    const r = built(song, 'ZX128', { effectForm: 'runs' });
    const s = withEffects(song, 'ZX128');
    const app = appPlay(s);
    const calls = {};
    for (let f = app.length - 5; f < app.frames.length; f++) calls[f] = [5];
    const res = run(r, s, calls, { bankLength: bankLength(), lists: listsOf(r, song, 'runs') });
    sameFrames(res, 'every frame');
    expect(res.channels).toEqual(res.chose);
  });
});

describe('16.7 points 3 and 4: one effect after another, Stop and Start', () => {
  it('an effect started while another plays: its first frame follows the old one\'s last written frame, no music between', () => {
    const song = fixture('envelope-bass');
    const r = built(song, 'ZX128');
    const s = withEffects(song, 'ZX128');
    const calls = { 10: [1], 12: [3], 13: [4], 20: [2], 21: [2] };
    const res = run(r, s, calls, { bankLength: bankLength(), lists: listsOf(r, song) });
    sameFrames(res, 'one after another');
  });

  it('A = 0 stops the effect at once, and a number past the bank\'s count plays nothing', () => {
    const song = fixture('tones');
    const r = built(song, 'ZX128');
    const s = withEffects(song, 'ZX128');
    const res = run(r, s, { 5: [1], 8: [0], 30: [EFFECTS.length + 1], 40: [255] }, { bankLength: bankLength(), lists: listsOf(r, song) });
    sameFrames(res, 'stopped');
  });

  // After the song has ended or Stop (D0k, 20 December 2026): the music silent, an effect
  // still plays over the silence until its end or Effect 0, the frame after
  // it writes the silence back, and nothing is written after that.
  // base: the music's own values last worked out (the chip where no effect
  // played); -> the frames the player must write.
  function overSilence(base, items, ch) {
    const silent = Uint8Array.from(base.subarray(0, 13));
    silent[7] = 0x3f;
    silent[8] = silent[9] = silent[10] = 0;
    return { frames: items.map((it) => mixEffectFrame(silent, it, ch).subarray(0, 13)), silent };
  }
  function playsOverSilence(m, r, number, length, what, music) {
    const bank = readEffectBank(r.data.subarray(r.data.length - bankLength()));
    const base = Uint8Array.from(music || m.ay.regs);
    if (number) {
      m.call(r.entries.effect, { registers: { a: number } });
      expect(m.peek(r.entries.effectNow), what + ': Effect now').toBe(number);
    }
    const ch = m.peek(r.entries.effectChannel);
    expect(ch, what + ': the channel').toBeLessThanOrEqual(2);
    const items = bank[(number || m.peek(r.entries.effectNow)) - 1];
    const want = overSilence(base, items.slice(items.length - length), ch);
    for (let k = 0; k < length; k++) {
      m.call(r.entries.play);
      for (let g = 0; g < 13; g++) if (m.ay.regs[g] !== want.frames[k][g]) throw new Error(`${what}: effect frame ${k} R${g} is ${m.ay.regs[g]}, want ${want.frames[k][g]}`);
    }
    expect(m.peek(r.entries.effectNow), what + ': Effect now after the last frame').toBe(0);
    const back = m.call(r.entries.play);
    expect(back.writes.some((w) => w.reg === 13), what + ': no shape written').toBe(false);
    // Written back, or already silent where the effect's last frame was.
    const regs = back.writes.length ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] : [7, 8, 9, 10];
    for (const g of regs) if (m.ay.regs[g] !== want.silent[g]) throw new Error(`${what}: the frame after, R${g} is ${m.ay.regs[g]}, want ${want.silent[g]}`);
    for (let f = 0; f < 20; f++) expect(m.call(r.entries.play).writes.length, what + ': silent frame ' + f).toBe(0);
  }

  it('Stop mid-effect: the chip silent and the music ended, the effect plays on to its end over silence, then nothing (D0k, 20 December 2026); Start: from the beginning, music only', () => {
    const song = fixture('noise-drums');
    const r = built(song, 'ZX128');
    const s = withEffects(song, 'ZX128');
    const app = appPlay(s);
    const bank = readEffectBank(r.data.subarray(r.data.length - bankLength()));
    const m = machineFor(r);
    m.call(r.entries.start);
    for (let f = 0; f < 20; f++) {
      if (f === 18) m.call(r.entries.effect, { registers: { a: 2 } });
      m.call(r.entries.play);
    }
    const stop = m.call(r.entries.stop);
    expect(stop.writes.some((w) => w.reg >= 8 && w.reg <= 10 && w.value !== 0)).toBe(false);
    expect(m.peek(r.entries.effectNow)).toBe(2);
    expect(m.peek(r.entries.finished)).not.toBe(0);
    playsOverSilence(m, r, 0, bank[1].length - 2, 'after Stop', app.frames[19]);
    // Effect 0 stops one at once; the next frame is silence.
    m.call(r.entries.effect, { registers: { a: 3 } });
    m.call(r.entries.play);
    m.call(r.entries.effect, { registers: { a: 0 } });
    expect(m.peek(r.entries.effectNow)).toBe(0);
    m.call(r.entries.play);
    for (const g of [8, 9, 10]) expect(m.ay.regs[g]).toBe(0);
    expect(m.ay.regs[7]).toBe(0x3f);
    expect(m.call(r.entries.play).writes.length).toBe(0);
    // Start: from the beginning, music only.
    m.call(r.entries.effect, { registers: { a: 2 } });
    m.call(r.entries.start);
    expect(m.peek(r.entries.effectNow)).toBe(0);
    expect(m.peek(r.entries.finished)).toBe(0);
    for (let f = 0; f < 40; f++) {
      m.call(r.entries.play);
      for (let k = 0; k < 13; k++) if (m.ay.regs[k] !== app.frames[f][k]) throw new Error(`after Start: frame ${f} R${k}`);
    }
  });

  it('a song that has ended still plays every effect, over silence, until its end (D0k, 20 December 2026)', () => {
    for (const machine of MACHINES) {
      const s = withEffects(fixture('effects'), machine);
      core.setPlaysOnce(s, true);
      expect(core.validateSong(s).ok).toBe(true);
      const r = buildGame(s, { target: machine, address: 32768 });
      expect(r.ok).toBe(true);
      const bank = readEffectBank(r.data.subarray(r.data.length - bankLength()));
      const m = machineFor(r);
      m.call(r.entries.start);
      for (let f = 0; f < 4000 && !m.peek(r.entries.finished); f++) m.call(r.entries.play);
      expect(m.peek(r.entries.finished)).not.toBe(0);
      expect(m.call(r.entries.play).writes.length).toBe(0);
      for (let n = 1; n <= bank.length; n++) playsOverSilence(m, r, n, bank[n - 1].length, `${machine} effect ${n}`);
    }
  });
});

describe('16.7 point 5 and 16.5: the music around the effect', () => {
  it('the music\'s own frames, the effect\'s channel taken out, are the same with and without effects', () => {
    for (const [name, song] of SONGS) {
      const r = built(song, 'ZX128');
      const s = withEffects(song, 'ZX128');
      const app = appPlay(s);
      const calls = {};
      app.rows.forEach((f, k) => { if (k % 3 === 0) calls[f] = [(k % EFFECTS.length) + 1]; });
      const res = run(r, s, calls, { bankLength: bankLength(), lists: listsOf(r, song) });
      // The registers the effect does not own: the other channels' tone
      // and volume, their mixer bits, and the envelope.
      const bank = readEffectBank(effectBank(EFFECTS).bytes);
      let now = 0;
      let item = 0;
      let ch = 0;
      let k0 = 0;
      for (let f = 0; f < res.got.length; f++) {
        if (calls[f]) { now = calls[f][0]; item = 0; ch = res.chose[k0++]; }
        const mine = now ? [2 * ch, 2 * ch + 1, 8 + ch] : [];
        const hiss = now && bank[now - 1][item].hiss;
        for (let k = 0; k < 13; k++) {
          if (mine.includes(k) || (k === 6 && hiss)) continue;
          const g = k === 7 && now ? res.got[f][7] & ~(9 << ch) & 0xff : res.got[f][k];
          const a = k === 7 && now ? app.frames[f][7] & ~(9 << ch) & 0xff : app.frames[f][k];
          if (g !== a) throw new Error(`${name}: frame ${f} R${k}`);
        }
        if (now) { item += 1; if (item === bank[now - 1].length) now = 0; }
      }
    }
  });

  it('the music volume and fade do not lower the effect (16.5 point 5)', () => {
    const song = fixture('tones');
    const r = built(song, 'ZX128', { fade: true });
    expect(r.fade).toBe(true);
    const s = withEffects(song, 'ZX128');
    const calls = {};
    appPlay(s).rows.forEach((f, k) => { calls[f] = [(k % EFFECTS.length) + 1]; });
    // Volume now taken to 4 at once before the first Play, kept there.
    const lowerTo = 4;
    const lower = (w) => {
      for (let c = 0; c < 3; c++) w[8 + c] = (w[8 + c] & 0x10) ? w[8 + c] : Math.max(0, w[8 + c] - (15 - lowerTo));
      return w;
    };
    const m = machineFor(r);
    m.call(r.entries.start);
    m.poke(r.entries.volumeTarget, lowerTo);
    m.poke(r.entries.fadeSpeed, 0);
    const app = appPlay(s);
    const bank = readEffectBank(effectBank(EFFECTS).bytes);
    const lists = listsOf(r, song);
    let now = 0;
    let item = 0;
    let ch = 0;
    for (let f = 0; f < app.frames.length; f++) {
      if (calls[f]) { m.call(r.entries.effect, { registers: { a: calls[f][0] } }); now = calls[f][0]; item = 0; ch = effectListChannel(lists, app.index[f]); }
      m.call(r.entries.play);
      let w = lower(Uint8Array.from(app.frames[f]));
      if (now) { w = mixEffectFrame(w, bank[now - 1][item], ch); item++; if (item === bank[now - 1].length) now = 0; }
      for (let k = 0; k < 13; k++) if (m.ay.regs[k] !== w[k]) throw new Error(`frame ${f} R${k}: ${m.ay.regs[k]} against ${w[k]}`);
    }
  });
});

describe('16.7 point 6 and 16.6: nesting, the Any song build, sizes', () => {
  it('the data of a 1.5 song plays the same in the Any song effect build, where Effect does nothing', () => {
    for (const [name, song] of SONGS) {
      for (const machine of MACHINES) {
        const plain = buildGame(withEffects(song, machine, []), { target: machine, address: 32768, what: 'data', form: 'compact' });
        expect(plain.form, name).toBe('compact');
        const any = buildGame(withEffects(song, machine), { target: machine, address: 32768, what: 'player', playerFor: 'any' });
        expect(any.ok && plain.ok, name).toBe(true);
        expect(any.playerBuild.parts.includes('EFFECTS'), name).toBe(true);
        const m = z80.createMachine({ model: MODEL[machine] });
        m.load(any.address, any.bin);
        // The song after the player's working memory.
        const at = any.workEnd;
        m.load(at, plain.data);
        m.poke(any.address + 15, at & 0xff);
        m.poke(any.address + 16, at >> 8);
        m.call(any.address);
        const want = appPlay(withEffects(song, machine, [])).frames;
        for (let f = 0; f < want.length; f++) {
          if (f === 3) { m.call(any.address + 18, { registers: { a: 1 } }); expect(m.peek(any.address + 21), name).toBe(0); }
          m.call(any.address + 3);
          for (let k = 0; k < 13; k++) if (m.ay.regs[k] !== want[f][k]) throw new Error(`${name} ${machine}: frame ${f} R${k}`);
        }
      }
    }
  });

  it('the Any song effect build plays a song\'s effect data, both forms of the lists', () => {
    const song = fixture('ornaments');
    for (const form of ['runs', 'bits']) {
      const data = built(song, 'ZX128', { effectForm: form, what: 'data' });
      const any = buildGame(withEffects(song, 'ZX128'), { target: 'ZX128', address: 32768, what: 'player', playerFor: 'any' });
      // The song after the player's working memory: one block from the
      // player's address, the gap left empty.
      const songAt = any.workEnd;
      const b = new Uint8Array(songAt - any.address + data.data.length);
      b.set(any.bin);
      b.set(data.data, songAt - any.address);
      b[15] = songAt & 0xff;
      b[16] = songAt >> 8;
      const r = Object.assign({}, any, { bin: b, data: data.data });
      r.entries = Object.assign({}, any.entries);
      const s = withEffects(song, 'ZX128');
      const calls = {};
      appPlay(s).rows.forEach((f, k) => { calls[f] = [(k % EFFECTS.length) + 1]; });
      const res = run(r, s, calls, { bankLength: bankLength(), lists: listsOf(r, song, form) });
      sameFrames(res, form);
    }
  });

  it('the ready check gives the bank\'s, the lists\' and the code\'s sizes apart', () => {
    const r = built(fixture('tones'), 'ZX128');
    const out = F.exportGame(withEffects(fixture('tones'), 'ZX128'), { target: 'ZX128', address: 32768, t: (id, v) => id + JSON.stringify(v || {}) });
    const note = out.notes.find((n) => n.id === 'effects-in');
    expect(note.values.bank).toBe(bankLength());
    expect(note.values.lists).toBe(r.effects.listBytes);
    expect(note.values.code).toBe(r.effects.codeBytes);
    expect(r.effects.codeBytes > 0).toBe(true);
    const text = new TextDecoder().decode(out.asm);
    expect(text.includes('music_effect')).toBe(true);
    expect(text.includes('effects.asm-effect{')).toBe(true);
  });

  it('a song kept in a memory bank with effects is built with them, never without (the stub: tests/players/effect-sets.test.js)', () => {
    const r = buildGame(withEffects(fixture('tones'), 'ZX128'), { target: 'ZX128', bank: 4 });
    expect(r.ok).toBe(true);
    expect(r.playerBuild.parts.includes('EFFECTS')).toBe(true);
    expect(r.effects.count).toBe(EFFECTS.length);
    expect(r.entries.effect).toBe(r.stub.address + 18);
  });
});

describe('16.6: time', () => {
  it('Play with an effect playing stays within the time model\'s slowest frame', () => {
    for (const [name, song] of SONGS) {
      const r = built(song, 'ZX128');
      const s = withEffects(song, 'ZX128');
      const app = appPlay(s);
      const m = machineFor(r);
      m.call(r.entries.start);
      let longest = 0;
      for (let f = 0; f < app.frames.length; f++) {
        if (f % 3 === 0) m.call(r.entries.effect, { registers: { a: 4 } });
        longest = Math.max(longest, m.call(r.entries.play).tstates);
      }
      expect(longest <= r.slowestT, `${name}: ${longest} T against the model's ${r.slowestT}`).toBe(true);
    }
  });
});

describe('broken on purpose, each caught', () => {
  it('a wrong channel in the lists and a changed effect byte each change the frames', () => {
    const song = fixture('tones');
    const r = built(song, 'ZX128', { effectForm: 'runs' });
    const s = withEffects(song, 'ZX128');
    const app = appPlay(s);
    const calls = {};
    app.rows.forEach((f, k) => { calls[f] = [(k % EFFECTS.length) + 1]; });
    const fails = (mutate) => {
      const bad = Object.assign({}, r, { bin: Uint8Array.from(r.bin), data: Uint8Array.from(r.data) });
      mutate(bad.bin, r.playerBuild.size);
      try { sameFrames(run(bad, s, calls, { bankLength: bankLength(), lists: listsOf(r, song, 'runs') }), 'broken'); } catch (err) { return !!err; }
      return false;
    };
    // The bank's first effect's first frame item: its volume changed.
    expect(fails((b, at) => { const bank = at + r.data.length - bankLength(); const e = bank + (b[bank + 1] | (b[bank + 2] << 8)); b[e + 1] ^= 0x01; })).toBe(true);
    // The lists' first run: its channel moved on by one.
    expect(fails((b, at) => { const lists = at + r.data.length - bankLength() - r.effects.listBytes; b[lists] = (b[lists] + 0x40) % 0xc0; })).toBe(true);
  });
});
