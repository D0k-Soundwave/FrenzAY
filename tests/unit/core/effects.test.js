// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-006, VCH-011, EDT-013, EXP-006; roadmap M4.25. Sound effects,
// the engine side: an effect is a short sound of its own on one channel,
// a list of chip frames (volume, tone period, hiss period), kept in the
// project and shared by every song in it, saved in the project file. The
// designer's Randomise makes a new effect from a seed and Mutate changes
// one a little; the same seed gives the same effect. No screens and no
// player code here.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { fixture } = require('../../helpers/golden-songs.js');
load('src/core/effects.js');
const App = load('src/core/effect-design.js');
load('src/core/effect-kinds.js');
const core = App.core;
const E = App.core.effects;

const jump = () => ({
  id: 'jump', name: 'Jump',
  frames: [{ volume: 15, tone: 400 }, { volume: 14, tone: 360 }, { volume: 12, tone: 320, noise: 4 }, { volume: 8, noise: 6 }, { volume: 0 }]
});

describe('an effect in the song model (SND-006)', () => {
  it('a project with effects is a valid song; the effects are the project\'s, shared by every song in it', () => {
    const song = fixture('tones');
    song.effects = [jump(), { id: 'coin', name: 'Coin', frames: [{ volume: 13, tone: 120 }, { volume: 13, tone: 90 }] }];
    expect(core.validateSong(song).errors).toEqual([]);
    core.addSubsong(song, { title: 'Level 1' });
    expect(core.subsongOf(song, 1).effects).toEqual(song.effects);
    const level = core.subsongOf(song, 1);
    level.effects = [jump()];
    core.setSubsong(song, 1, level);
    expect(song.effects).toEqual([jump()]);
    expect(song.subsongs[0].effects).toBe(undefined);
    expect(core.validateSong(song).errors).toEqual([]);
  });

  it('saved in the project file and read back the same', () => {
    const song = fixture('tones');
    song.effects = [jump()];
    const back = core.readProject(core.writeProject(song).text);
    expect(back.ok).toBe(true);
    expect(back.song.effects).toEqual([jump()]);
  });

  it('an effect that is not well formed is refused, with where and why', () => {
    const errs = (effects) => { const song = fixture('tones'); song.effects = effects; return core.validateSong(song).errors; };
    expect(errs('x')).toEqual(['effects: must be a list']);
    expect(errs([jump(), jump()]).some((e) => /effects\[1\]\.id.*used twice/.test(e))).toBe(true);
    expect(errs([{ id: 'a', name: 'A', frames: [] }])[0]).toMatch(/effects\[0\]\.frames/);
    expect(errs([{ id: 'a', name: 'A', frames: [{ volume: 16 }] }])[0]).toMatch(/effects\[0\]\.frames\[0\]\.volume/);
    expect(errs([{ id: 'a', name: 'A', frames: [{ volume: 3, tone: 4096 }] }])[0]).toMatch(/frames\[0\]\.tone/);
    expect(errs([{ id: 'a', name: 'A', frames: [{ volume: 3, noise: 32 }] }])[0]).toMatch(/frames\[0\]\.noise/);
    expect(errs([{ id: '', name: 'A', frames: [{ volume: 3 }] }])[0]).toMatch(/effects\[0\]\.id/);
    expect(errs([{ id: 'a', name: 5, frames: [{ volume: 3 }] }])[0]).toMatch(/effects\[0\]\.name/);
    // At most 256: the game picks an effect by one byte, as it picks a song.
    expect(E.LIMITS.effects).toBe(256);
    const many = [];
    for (let i = 0; i < 257; i++) many.push({ id: 'e' + i, name: 'E', frames: [{ volume: 1 }] });
    expect(errs(many)[0]).toMatch(/at most 256/);
  });

  it('an effect plays as chip frames on the channel given: its tone, hiss and volume, the other channels untouched', () => {
    const regs = E.registers(jump(), 1);
    expect(regs.length).toBe(5);
    // Channel B: tone period in registers 2 and 3, volume in 9; the mixer
    // (register 7) lets tone and hiss through for B only as asked.
    expect(regs[0][2] | (regs[0][3] << 8)).toBe(400);
    expect(regs[0][9]).toBe(15);
    expect(regs[0][7] & 0x02).toBe(0);
    expect(regs[0][7] & 0x10).toBe(0x10);
    expect(regs[2][6]).toBe(4);
    expect(regs[2][7] & 0x10).toBe(0);
    expect(regs[3][7] & 0x02).toBe(0x02);
    expect(regs[4][9]).toBe(0);
    expect(regs[0][8]).toBe(0);
    expect(regs[0][10]).toBe(0);
  });
});

describe('the designer: Randomise and Mutate (SND-006)', () => {
  it('Randomise gives a well-formed effect from its settings; the same seed gives the same effect, another seed another', () => {
    const a = E.randomise(7);
    const b = E.randomise(7);
    const c = E.randomise(8);
    expect(a).toEqual(b);
    expect(JSON.stringify(a.frames) === JSON.stringify(c.frames)).toBe(false);
    expect(E.errors([Object.assign({ id: 'r', name: 'R' }, a)])).toEqual([]);
    expect(!!a.shape).toBe(true);
    expect(E.fromShape(a.shape)).toEqual(a.frames);
  });

  it('every Randomise of a hundred seeds is heard: it has a frame with a volume and tone or hiss', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const e = E.randomise(seed);
      expect(E.errors([Object.assign({ id: 'r', name: 'R' }, e)]), 'seed ' + seed).toEqual([]);
      expect(e.frames.some((f) => f.volume > 0 && (f.tone !== undefined || f.noise !== undefined)), 'seed ' + seed).toBe(true);
    }
  });

  it('Mutate changes an effect a little: same settings, nearby values, still well formed; amount 0 changes nothing', () => {
    const a = E.randomise(21);
    const m = E.mutate(a, 5, { amount: 0.1 });
    expect(E.errors([Object.assign({ id: 'm', name: 'M' }, m)])).toEqual([]);
    expect(JSON.stringify(m) === JSON.stringify(a)).toBe(false);
    expect(Object.keys(m.shape).sort()).toEqual(Object.keys(a.shape).sort());
    // Each setting moves by no more than the amount of its range; the
    // length by no more than twice the amount of itself.
    ['pitch', 'slide', 'wobble', 'volume', 'end'].forEach((k) => {
      const span = E.SHAPE[k][1] - E.SHAPE[k][0];
      expect(Math.abs(m.shape[k] - a.shape[k]) <= Math.ceil(0.1 * span), k).toBe(true);
    });
    expect(Math.abs(m.shape.frames - a.shape.frames) <= Math.ceil(0.2 * a.shape.frames)).toBe(true);
    expect(E.mutate(a, 5, { amount: 0 })).toEqual(a);
    expect(E.mutate(a, 5, { amount: 0.1 })).toEqual(m);
  });

  it('Mutate always changes the length or the loudness the lane shows, never only pitch or hiss (about 2 in 100 seeds did before)', () => {
    const loud = (e) => e.frames.map((f) => f.volume).join(',');
    const starts = [];
    for (let s = 1; s <= 40; s++) starts.push(E.randomise(s * 7919));
    if (E.fromKind) Object.keys(E.KINDS || {}).forEach((k) => { const e = E.fromKind(k); if (e && e.shape) starts.push(e); });
    let same = 0;
    starts.forEach((a) => {
      for (let seed = 1; seed <= 100; seed++) {
        const m = E.mutate(a, seed * 2654435761 >>> 0);
        if (loud(m) === loud(a)) same += 1;
        expect(E.errors([Object.assign({ id: 'm', name: 'M' }, m)]), 'seed ' + seed).toEqual([]);
      }
    });
    expect(same).toBe(0);
  });

  it('Mutate on an effect with frames only (no settings, as from a file) moves its frames a little', () => {
    const m = E.mutate(jump(), 3, { amount: 0.2 });
    expect(m.shape).toBe(undefined);
    expect(m.frames.length).toBe(jump().frames.length);
    expect(E.errors([Object.assign({ id: 'm', name: 'M' }, m)])).toEqual([]);
    m.frames.forEach((f, i) => {
      const was = jump().frames[i];
      expect(Math.abs(f.volume - was.volume) <= 1).toBe(true);
      expect(f.tone === undefined).toBe(was.tone === undefined);
      expect(f.noise === undefined).toBe(was.noise === undefined);
      if (f.tone !== undefined) expect(Math.abs(Math.log2(f.tone / was.tone)) <= 0.2 + 0.01).toBe(true);
    });
  });
});
