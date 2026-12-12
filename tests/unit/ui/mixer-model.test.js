// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-004, UIX-015. The mixer dock's workings without a page: mute and
// solo as a setting of the screen (never of the song), what each strip
// reads from the frame being heard, and the scope's trace (help text C.8).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/frame.js');
const mixer = App.ui.mixerModel;
const t = App.ui.t;

const CLOCK = 1773400;

// A tone at period 252 on A, volume 12; B tone and noise, volume 10; C on
// the hardware envelope (shape 14, period 0x40); noise period 5.
function frame() {
  return [252, 0, 0x20, 0, 0x30, 0, 5, 0b101000, 12, 10, 0x10, 0x40, 0, 14];
}

describe('mute and solo (a setting of the screen, never of the song)', () => {
  it('starts with nothing muted or on solo, room for three chips', () => {
    const l = mixer.NO_LISTENING;
    expect(l.mute.length).toBe(9);
    expect(l.solo.length).toBe(9);
    expect(l.mute.concat(l.solo).every((x) => x === false)).toBe(true);
    expect([l.muteNoise, l.soloNoise, l.muteEnvelope, l.soloEnvelope]).toEqual([false, false, false, false]);
    expect(mixer.anyListening(l)).toBe(false);
    expect(Object.isFrozen(l)).toBe(true);
  });

  it('a button turns its own setting on and off, and gives a new setting each time', () => {
    const a = mixer.toggleListening(mixer.NO_LISTENING, 'mute', 1);
    expect(a.mute.slice(0, 3)).toEqual([false, true, false]);
    expect(a).not.toBe(mixer.NO_LISTENING);
    expect(mixer.NO_LISTENING.mute[1]).toBe(false);
    expect(mixer.anyListening(a)).toBe(true);
    const b = mixer.toggleListening(a, 'mute', 1);
    expect(mixer.anyListening(b)).toBe(false);
    expect(mixer.toggleListening(b, 'solo', 'noise').soloNoise).toBe(true);
    expect(mixer.toggleListening(b, 'mute', 'envelope').muteEnvelope).toBe(true);
    expect(mixer.toggleListening(b, 'solo', 2).solo[2]).toBe(true);
  });

  it('the setting is the mask the engine hears through, or null when nothing is set', () => {
    expect(mixer.maskFor(mixer.NO_LISTENING)).toBe(null);
    const m = mixer.maskFor(mixer.toggleListening(mixer.NO_LISTENING, 'solo', 0));
    expect(m.solo[0]).toBe(true);
    // The engine accepts it.
    const out = App.engine.listenFrame(frame(), m, 0, new Array(14));
    expect([out[8], out[9], out[10]]).toEqual([12, 0, 0]);
  });
});

describe('what a strip reads from the frame being heard', () => {
  it('each channel: its volume, its level, and the T, N and E lights', () => {
    const r = mixer.readings(frame());
    expect(r.channels).toEqual([
      { volume: 12, level: 12 / 15, tone: true, noise: false, envelope: false },
      { volume: 10, level: 10 / 15, tone: true, noise: true, envelope: false },
      { volume: 0, level: 1, tone: true, noise: false, envelope: true }
    ]);
  });

  it('a channel at volume 0 plays nothing, so no light is lit', () => {
    const f = frame();
    f[8] = 0;
    expect(mixer.readings(f).channels[0]).toEqual({ volume: 0, level: 0, tone: false, noise: false, envelope: false });
  });

  it('the noise strip: the period, and the loudest channel using noise; the envelope strip: shape, period, and whether a channel uses it', () => {
    const r = mixer.readings(frame());
    expect(r.noise).toEqual({ period: 5, level: 10 / 15 });
    expect(r.envelope).toEqual({ shape: 14, period: 0x40, level: 1 });
    // 0xFF in the shape register means "not written this frame": no shape to show.
    const f = frame();
    f[13] = 0xff;
    expect(mixer.readings(f).envelope.shape).toBe(null);
    // Nothing on noise or the envelope.
    const quiet = [0, 0, 0, 0, 0, 0, 0, 0x3f, 0, 0, 0, 0, 0, 0xff];
    const q = mixer.readings(quiet);
    expect(q.noise.level).toBe(0);
    expect(q.envelope.level).toBe(0);
  });

  it('what is muted reads as silent: the readings are of the frame as heard', () => {
    const heard = App.engine.listenFrame(frame(), mixer.maskFor(mixer.toggleListening(mixer.NO_LISTENING, 'mute', 0)), 0, new Array(14));
    expect(mixer.readings(heard).channels[0]).toEqual({ volume: 0, level: 0, tone: false, noise: false, envelope: false });
  });

  it('the wording of the strips comes from help text C.8', () => {
    expect(t('mixer.level', { n: 13 })).toBe('vol 13');
    expect(t('mixer.tne')).toBe('T · N · E');
    expect(t('mixer.noise.period', { n: '06' })).toBe('period 06');
    expect(t('mixer.envelope.shape', { n: 'A' })).toBe('shape A');
    expect(t('mixer.shared')).toBe('Shared by all channels');
    expect(t('mixer.mute-noise')).toBe('Mute Noise');
    expect(t('mixer.solo-noise')).toBe('Solo Noise');
    expect(t('mixer.mute-envelope')).toBe('Mute Envelope');
    expect(t('mixer.solo-envelope')).toBe('Solo Envelope');
    expect(t('mixer.strip', { ch: 'A', name: 'Lead' })).toBe('A · Lead');
  });

  it('the whole bottom area has the name help text C.8 gives it (dock.label), for screen readers', () => {
    expect(t('dock.label')).toBe('Bottom panel');
    // The stand-in name it had while being built is gone.
    expect(App.ui.hasString('mixer.dock')).toBe(false);
  });
});

describe('the scope: a picture of the channel\'s sound, from its registers', () => {
  const read = (f) => mixer.readings(f);

  it('a tone is a square wave between 0 and its level, about four cycles across', () => {
    const f = frame();
    const trace = mixer.scopeTrace(f, 0, { clock: CLOCK, points: 200 });
    expect(trace.length).toBe(200);
    const levels = new Set(trace.map((v) => Math.round(v * 1000) / 1000));
    expect([...levels].sort()).toEqual([0, Math.round(12 / 15 * 1000) / 1000]);
    let edges = 0;
    for (let i = 1; i < trace.length; i++) if (trace[i] !== trace[i - 1]) edges += 1;
    expect(edges).toBeGreaterThanOrEqual(7);                // four cycles: two edges each, less one
    expect(edges).toBeLessThanOrEqual(9);
    expect(read(f).channels[0].tone).toBe(true);
  });

  it('a silent channel is a flat line at 0', () => {
    const f = frame();
    f[8] = 0;
    expect(mixer.scopeTrace(f, 0, { clock: CLOCK, points: 50 }).every((v) => v === 0)).toBe(true);
  });

  it('noise is uneven and stays within the level; the same seed draws the same picture (for reduced motion)', () => {
    const f = frame();
    f[7] = 0b101010;                                        // B: noise only
    const a = mixer.scopeTrace(f, 1, { clock: CLOCK, points: 200, seed: 1 });
    expect(a.every((v) => v >= 0 && v <= 10 / 15 + 1e-9)).toBe(true);
    expect(new Set(a).size).toBe(2);
    expect(mixer.scopeTrace(f, 1, { clock: CLOCK, points: 200, seed: 1 })).toEqual(a);
  });

  it('on the hardware envelope the height follows the shape: shape 14 rises and falls', () => {
    const f = frame();
    // C with tone on: the square wave's height follows the envelope.
    const withTone = mixer.scopeTrace(f, 2, { clock: CLOCK, points: 400, envelopeTime: 0 });
    expect(Math.max(...withTone)).toBeGreaterThan(0);
    expect(withTone.every((v) => v >= 0 && v <= 1)).toBe(true);
    // C with tone and noise both off: a steady level, which the chip's output does not carry.
    f[7] |= 0b100100;
    expect(mixer.scopeTrace(f, 2, { clock: CLOCK, points: 64 }).every((v) => v === 0)).toBe(true);
    // The envelope strip shows the shape itself.
    const env = mixer.envelopeTrace(14, { points: 64 });
    const peak = env.indexOf(Math.max(...env));
    expect(env[0]).toBe(0);
    expect(Math.max(...env)).toBe(1);
    expect(peak).toBeGreaterThan(0);
    expect(peak).toBeLessThan(63);
  });

  it('the envelope shapes, as the chip runs them: one step at a time from 0 to 15', () => {
    const lv = (shape, step) => mixer.envelopeLevel(shape, step);
    // \___ (0 to 3, 9): falls, then stays at 0.
    expect([0, 15, 16, 40].map((s) => lv(0, s))).toEqual([15, 0, 0, 0]);
    expect(lv(9, 20)).toBe(0);
    // /___ (4 to 7, 15): rises, then 0.
    expect([0, 15, 16, 40].map((s) => lv(4, s))).toEqual([0, 15, 0, 0]);
    // \\\\ (8), //// (12): saw teeth.
    expect([0, 15, 16, 31].map((s) => lv(8, s))).toEqual([15, 0, 15, 0]);
    expect([0, 15, 16, 31].map((s) => lv(12, s))).toEqual([0, 15, 0, 15]);
    // \/\/ (10), /\/\ (14): triangles.
    expect([0, 15, 16, 31, 32].map((s) => lv(10, s))).toEqual([15, 0, 0, 15, 15]);
    expect([0, 15, 16, 31, 32].map((s) => lv(14, s))).toEqual([0, 15, 15, 0, 0]);
    // \¯¯¯ (11), /¯¯¯ (13): then held at 15.
    expect([15, 16, 40].map((s) => lv(11, s))).toEqual([0, 15, 15]);
    expect([15, 16, 40].map((s) => lv(13, s))).toEqual([15, 15, 15]);
  });
});
