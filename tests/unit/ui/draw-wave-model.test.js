// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-025, SND-032, SND-033. Draw a wave, the model: every way the
// board offers and every strip compile to an ordinary song sound that the
// planner plays as drawn (what the chip can play from each drawing), on the
// 128K and the Pentagon; blocks are settled to values the chip has; the
// whole drawn wave copies whole.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/allocator/planner.js');
load('src/ui/strings.js');
load('src/ui/draw-wave-model.js');
const core = App.core;
const M = App.ui.drawWaveModel;
const { plan } = App.allocator;

const MACHINES = ['ZX128', 'PENTAGON'];
const C4 = 60;
const envPeriod = (r) => r[11] | (r[12] << 8);
const toneOn = (r) => (r[7] & 1) === 0;
const noiseOn = (r) => (r[7] & 8) === 0;
const frames = (sound, note, held, machine) => plan({ machine: machine || 'ZX128', length: held + 4,
  parts: { tune: { sound, loudness: 15, notes: [{ note: note || C4, on: 0, off: held }] } } }).frames;
const made = (id, fn) => { const d = M.blank(); M.setWay(d, id); if (fn) fn(d); return d; };

describe('the ways: every one the boards offer is a sound the planner accepts', () => {
  it('lists the steady page and the more page, 21 cards in all', () => {
    expect(M.WAYS.length).toBe(21);
    expect(M.WAYS.filter((w) => w.page === 'steady').length).toBe(14);
    expect(M.WAYS.filter((w) => w.page === 'more').length).toBe(7);
    const heads = [].concat(M.GROUPS.steady, M.GROUPS.more);
    M.WAYS.forEach((w) => expect(heads.indexOf(w.group) >= 0, w.id).toBe(true));
  });
  M.WAYS.forEach((w) => {
    it(w.id + ' compiles to a sound that passes soundErrors and plays on both machines', () => {
      const d = made(w.id);
      expect(M.errorsOf(d)).toEqual([]);
      MACHINES.forEach((m) => { expect(frames(M.compile(d), C4, d.frames, m).length > 0).toBe(true); });
    });
  });
  it('the drawn wave has no freehand: no way, mode or strip is called Freehand', () => {
    expect(JSON.stringify(M).toLowerCase().indexOf('freehand')).toBe(-1);
    expect(M.blank().mode).toBe('pick');
  });
});

describe('what the chip plays from the tone', () => {
  it('Square: the tone on, the level the strip says, frame by frame', () => {
    const d = made('square', (x) => { x.loud = x.loud.map((v, i) => Math.max(0, 15 - i)); });
    const f = frames(M.compile(d), C4, 40);
    expect(toneOn(f[0])).toBe(true);
    [0, 1, 5, 10, 15].forEach((i) => expect(f[i][8] & 15).toBe(15 - i));
  });
  it('the buzz ways: the buzz level bit, the shape in R13 once, on both machines', () => {
    [['saw-down', 8], ['saw-up', 12], ['triangle', 10]].forEach(([id, shape]) => MACHINES.forEach((m) => {
      const f = frames(M.compile(made(id)), 36, 12, m);
      expect(f[0][13]).toBe(shape);
      expect(f[3][8] & 0x10).toBe(0x10);
    }));
  });
  it('buzz and square together: the tone is on under the buzz', () => {
    const f = frames(M.compile(made('saw-down+tone')), 48, 12);
    expect(toneOn(f[2])).toBe(true);
    expect(f[2][8] & 0x10).toBe(0x10);
  });
  it('an octave or a fifth below: the buzz period is that much longer than the note\'s', () => {
    const plain = envPeriod(frames(M.compile(made('saw-down+tone')), 48, 6)[2]);
    const oct = envPeriod(frames(M.compile(made('octave')), 48, 6)[2]);
    const fifth = envPeriod(frames(M.compile(made('fifth')), 48, 6)[2]);
    expect(Math.abs(oct / plain - 2) < 0.05).toBe(true);
    expect(Math.abs(fifth / plain - 1.5) < 0.05).toBe(true);
  });
  it('hiss ways: the hiss is on every frame the strip says; hiss only has no tone', () => {
    const f = frames(M.compile(made('tone+hiss')), C4, 8);
    expect(noiseOn(f[3])).toBe(true);
    expect(toneOn(f[3])).toBe(true);
    const g = frames(M.compile(made('hiss')), C4, 8);
    expect(noiseOn(g[3])).toBe(true);
    expect(toneOn(g[3])).toBe(false);
  });
  it('a hiss strip with blocks only on the first two frames: the hiss is on frames 0 and 1 and no others', () => {
    const d = made('square', (x) => { M.preset(x, 'pluck'); });
    const f = frames(M.compile(d), C4, 20);
    expect([0, 1, 2, 3].map((i) => noiseOn(f[i]))).toEqual([true, true, false, false]);
  });
  it('the Pitch strip: +12 on the first two frames is an octave up, then the note', () => {
    const d = made('square', (x) => { M.preset(x, 'pluck'); });
    const f = frames(M.compile(d), 48, 8);
    const period = (r) => r[0] | (r[1] << 8);
    expect(Math.abs(period(f[3]) / period(f[0]) - 2) < 0.05).toBe(true);
    expect(period(f[0])).toBe(period(f[1]));
  });
  it('the Hiss strip\'s heights set the hiss pitch a frame, within what the chip can step', () => {
    const d = made('square', (x) => { x.hiss = x.hiss.map((v, i) => (i < 4 ? 4 + i * 2 : 0)); });
    const s = M.compile(d);
    expect(core.soundErrors(s)).toEqual([]);
    const f = frames(s, C4, 8);
    const periods = [0, 1, 2, 3].map((i) => f[i][6] & 31);
    expect(new Set(periods).size > 1).toBe(true);
  });
});

describe('the ways that need the song sound to hold more (the one-shot buzz spec)', () => {
  it('each buzz that plays once: its card\'s code written once, its length in seconds as the period, on both machines', () => {
    [['once-fall', 9], ['once-rise-silent', 4], ['once-rise-hold', 13], ['once-fall-loud', 11]].forEach(([id, code]) => MACHINES.forEach((m) => {
      const d = made(id, (x) => { x.seconds = 0.3; });
      expect(M.errorsOf(d)).toEqual([]);
      const f = frames(M.compile(d), C4, 40, m);
      expect(f[0][13]).toBe(code);
      expect(envPeriod(f[1])).toBe(Math.round(core.machines.chipClock(m) * 0.3 / 256));
      expect(f.slice(1, 40).every((r) => r[13] === 0xff)).toBe(true);
    }));
  });
  it('the struck-again switch is written only on a one-shot', () => {
    expect(M.compile(made('once-fall', (x) => { x.strikeAgain = true; })).buzz.strikeAgain).toBe(true);
    expect(M.compile(made('once-fall')).buzz.strikeAgain).toBe(undefined);
    expect(M.compile(made('saw-down', (x) => { x.strikeAgain = true; })).buzz.strikeAgain).toBe(undefined);
  });
  it('level only: both mixer bits off and the level the strip draws is the sound', () => {
    const d = made('level', (x) => { x.loud = x.loud.map((v, i) => (i < 2 ? 15 : 0)); });
    expect(M.loudKind(d)).toBe('level');
    const f = frames(M.compile(d), C4, 8);
    expect(toneOn(f[0])).toBe(false);
    expect(noiseOn(f[0])).toBe(false);
    expect([f[0][8] & 15, f[1][8] & 15, f[2][8] & 15]).toEqual([15, 15, 0]);
  });
  it('restarts: the shape is written again on the frames the markers sit on, with their own shape where set', () => {
    const d = made('once-fall');
    expect(M.addRestart(d)).toBe(14);
    expect(M.addRestart(d)).toBe(26);
    d.restarts[1].shape = 13;
    expect(M.errorsOf(d)).toEqual([]);
    const f = frames(M.compile(d), C4, 40);
    expect(f.map((r, i) => (r[13] === 0xff ? -1 : i)).filter((i) => i >= 0)).toEqual([0, 14, 26]);
    expect([f[14][13], f[26][13]]).toEqual([9, 13]);
  });
  it('markers move between their neighbours and go when removed', () => {
    const d = made('once-fall');
    M.addRestart(d); M.addRestart(d);
    M.moveRestart(d, 0, 40);
    expect(d.restarts[0].at).toBe(25);
    M.moveRestart(d, 0, -5);
    expect(d.restarts[0].at).toBe(1);
    expect(M.removeRestart(d, 0)).toBe(true);
    expect(d.restarts.length).toBe(1);
  });
  it('a free ratio (Bell, Metal, a dragged line) plays its buzz on every note C2 to C6; a named one keeps the limit', () => {
    const d = made('saw-down+tone', (x) => { M.setSits(x, 'bell'); });
    const s = M.compile(d);
    expect(s.buzz.free).toBe(true);
    expect(s.buzz.ratio).toBe(2.2);
    for (let n = 36; n <= 84; n++) expect(frames(s, n, 4)[2][8] & 0x10, 'note ' + n).toBe(0x10);
    expect(M.compile(made('saw-down', (x) => { M.setSits(x, 'octave'); })).buzz.free).toBe(undefined);
    const e = made('saw-down+tone');
    M.setStrip(e, 'buzz', 0, 13.6);
    expect(M.sitsOf(e)).toBe('free');
    expect(M.compile(e).buzz.free).toBe(true);
    expect(M.semitonesBelow(e)).toBe(13.6);
  });
  it('the square switched off step by step under the buzz and without it: the drum hit', () => {
    const d = made('square', (x) => { M.preset(x, 'drum'); });
    expect(M.squareShown(d)).toBe(true);
    const f = frames(M.compile(d), C4, 20);
    expect([0, 1, 2].map((i) => [toneOn(f[i]), noiseOn(f[i])])).toEqual([[false, true], [false, true], [true, false]]);
    const b = made('saw-down+tone', (x) => { x.square = x.square.map((v, i) => (i < 2 ? 0 : 1)); });
    const g = frames(M.compile(b), 48, 8);
    expect([toneOn(g[0]), toneOn(g[1]), toneOn(g[2])]).toEqual([false, false, true]);
    expect(g[0][8] & 0x10).toBe(0x10);
  });
  it('slow buzz: the tone under a slow envelope set in seconds, not following the note', () => {
    const d = made('slow-triangle', (x) => { x.slow = 1; });
    const s = M.compile(d);
    expect(s.buzz.seconds).toBe(1);
    expect(M.errorsOf(d)).toEqual([]);
    const f = frames(s, C4, 10);
    expect(envPeriod(f[3])).toBe(Math.round(core.machines.chipClock('ZX128') * 1 / 256));
  });
  it('beat: a slow or fast beat detunes the buzz and lets it play on every note', () => {
    const s = M.compile(made('saw-down+tone', (x) => { M.setBeat(x, 'slow'); }));
    expect(s.buzz.detune).toBe(1);
    expect(s.buzz.free).toBe(true);
    expect(M.compile(made('saw-down+tone')).buzz.detune).toBe(undefined);
  });
});

describe('blocks: every value is one the chip has', () => {
  it('a strip takes whole values inside its range and settles anything else', () => {
    const d = M.blank();
    M.setStrip(d, 'loud', 3, 7.4);
    M.setStrip(d, 'loud', 4, 99);
    M.setStrip(d, 'loud', 5, -3);
    M.setStrip(d, 'pitch', 0, 40);
    M.setStrip(d, 'hiss', 0, 12.6);
    expect([d.loud[3], d.loud[4], d.loud[5], d.pitch[0], d.hiss[0]]).toEqual([7, 15, 0, 12, 13]);
  });
  it('the straight-line helper fills the blocks between two points, either way round', () => {
    const d = M.blank();
    M.line(d, 'loud', 0, 15, 10, 5);
    expect(d.loud.slice(0, 11)).toEqual([15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5]);
    M.line(d, 'loud', 20, 0, 10, 10);
    expect(d.loud[15]).toBe(5);
  });
  it('each ready-made shape fills the strips and compiles', () => {
    M.SHAPES.forEach((id) => {
      const d = M.preset(M.blank(), id);
      expect(d.loud.length).toBe(40);
      expect(d.loud.every((v) => Number.isInteger(v) && v >= 0 && v <= 15), id).toBe(true);
      expect(M.errorsOf(d), id).toEqual([]);
    });
    expect(M.preset(M.blank(), 'fade').loud[39]).toBe(0);
    expect(M.preset(M.blank(), 'swell').loud[0]).toBe(2);
  });
  it('Hold the end holds the last level; Repeat the end loops from its mark', () => {
    const d = M.preset(M.blank(), 'fade');
    expect(M.volumeOf(d).split('|')[1]).toBe('0');
    d.hold = false; d.loopFrom = 30;
    expect(M.volumeOf(d).split('|')[1].length).toBe(10);
  });
  it('the length changes every strip together; a longer sound repeats its last block, a shorter cuts', () => {
    const d = M.preset(M.blank(), 'pluck');
    M.addRestart(M.setWay(d, 'once-fall'));
    M.setFrames(d, 60);
    expect([d.loud.length, d.pitch.length, d.hiss.length, d.square.length]).toEqual([60, 60, 60, 60]);
    expect(d.loud[59]).toBe(d.loud[39]);
    M.setFrames(d, 10);
    expect(d.loud.length).toBe(10);
    expect(d.restarts.length).toBe(0);
    expect(M.setFrames(d, 9999).frames).toBe(M.MOST_FRAMES);
    expect(M.setFrames(d, 0).frames).toBe(M.LEAST_FRAMES);
  });
  it('the buzz that plays once is drawn as its own ramp, 16 steps on an AY and 32 on a YM', () => {
    const d = made('once-fall', (x) => { x.seconds = 0.4; });
    const a = M.rampOf(d, 50, M.stepsOf('AY'));
    const y = M.rampOf(d, 50, M.stepsOf('YM'));
    expect(a[0] > 0.9).toBe(true);
    expect(a[19] < 0.1).toBe(true);
    expect(a[30]).toBe(0);
    expect(new Set(a).size).toBeLessThan(new Set(y).size);
    expect(M.stepsOf('ym')).toBe(32);
    expect(M.stepsOf('AY')).toBe(16);
  });
});

describe('a drawn cycle settles into a way', () => {
  it('analysis ids map onto the cards', () => {
    expect(M.wayFromAnalysis('tone')).toBe('square');
    expect(M.wayFromAnalysis('saw-up+tone')).toBe('saw-up+tone');
    expect(M.wayFromAnalysis('triangle-rising')).toBe('triangle');
    expect(M.wayFromAnalysis('no-such')).toBe(null);
  });
  it('the columns the chip cannot follow are the ones whose level it does not play', () => {
    expect(M.cannotFollow([15, 14, 3, 2], [15, 14, 14, 2])).toEqual([2]);
    expect(M.isFar(38)).toBe(true);
    expect(M.isFar(91)).toBe(false);
  });
});

describe('the strips the board shows', () => {
  it('Square and Buzz pitch come and go with the way', () => {
    expect(M.stripsOf(made('square'))).toEqual(['loud', 'pitch', 'hiss']);
    expect(M.stripsOf(made('saw-down'))).toEqual(['loud', 'pitch', 'hiss', 'buzz']);
    expect(M.stripsOf(made('saw-down+tone'))).toEqual(['loud', 'pitch', 'square', 'hiss', 'buzz']);
    expect(M.stripsOf(made('square', (x) => M.preset(x, 'drum')))).toEqual(['loud', 'pitch', 'square', 'hiss']);
    expect(M.stripsOf(made('once-fall'))).toEqual(['loud', 'pitch', 'hiss']);
  });
  it('the Loudness strip waits under a repeating buzz, shows the ramp under a one-shot, and is the sound at Level only', () => {
    expect(M.loudKind(made('square'))).toBe('volume');
    expect(M.loudKind(made('triangle'))).toBe('waits');
    expect(M.loudKind(made('once-fall-loud'))).toBe('ramp');
    expect(M.loudKind(made('level'))).toBe('level');
  });
});

describe('copy and paste of a whole drawn wave', () => {
  it('copies the cycle and every strip and pastes them whole, as a separate copy', () => {
    const d = made('once-fall', (x) => { M.preset(x, 'pluck'); x.seconds = 0.5; M.addRestart(x); x.restarts[0].shape = 13; x.cycle = [0, 0.5, 1]; });
    const clip = JSON.parse(JSON.stringify(M.exportDrawn(d, 'Soft swell')));
    expect(clip.name).toBe('Soft swell');
    const back = M.importDrawn(clip);
    expect(back).toEqual(d);
    back.loud[0] = 0;
    expect(d.loud[0]).toBe(15);
  });
  it('refuses what is not a drawn wave, a way it does not know and a sound the planner would refuse', () => {
    expect(M.importDrawn(null)).toBe(null);
    expect(M.importDrawn({ kind: 'cells', version: 1, draft: {} })).toBe(null);
    const d = M.blank();
    const clip = M.exportDrawn(d, 'x');
    clip.draft.way = 'nothing';
    expect(M.importDrawn(clip)).toBe(null);
    const bad = M.exportDrawn(M.blank(), 'x');
    bad.draft.loud = bad.draft.loud.map(() => 99);
    expect(M.importDrawn(bad).loud.every((v) => v === 15)).toBe(true);
  });
});
