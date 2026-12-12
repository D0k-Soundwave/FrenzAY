// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: ENG-001, ENG-007, ENG-010, ENG-011. The machine's output stage: what
// the sound passes through between the chip and the listener. The chip's
// one-sided output is AC-coupled (the steady offset removed, as before) and
// its top end is rounded by a low-pass, one setting per machine in the
// machine table. Live playback, the offline render and the WAV export all
// take it from there; the register frames, and so every export of them,
// are not touched.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/core/machines.js');
load('src/engine/render.js');
load('src/formats/wav.js');
const core = App.core;
const engine = App.engine;
const { renderOffline, mixerOptions, FrameMixer } = engine;

const base = { clock: 1773400, sampleRate: 44100, rate: 50.0212, chipType: 'AY', stereo: 'MONO' };
// One tone on channel A at full volume; period 0 = silent channel A.
const tone = (period, vol) => Uint8Array.from([period & 255, period >> 8, 0, 0, 0, 0, 0, 0x3e, vol === undefined ? 15 : vol, 0, 0, 0, 0, 0xff]);
const quiet = () => Uint8Array.from([0, 0, 0, 0, 0, 0, 0, 0x3f, 0, 0, 0, 0, 0, 0xff]);
const rms = (a, from, to) => { let s = 0; for (let i = from; i < to; i++) s += a[i] * a[i]; return Math.sqrt(s / (to - from)); };
const largestStep = (a, from, to) => { let m = 0; for (let i = Math.max(1, from); i < to; i++) m = Math.max(m, Math.abs(a[i] - a[i - 1])); return m; };
const peak = (a) => { let m = 0; for (const v of a) m = Math.max(m, Math.abs(v)); return m; };

describe('the output stage is one setting per machine, in the machine table', () => {
  it('every live machine has a low-pass above 0 and under half the sample rate', () => {
    const live = core.machines.all().filter((m) => m.live);
    expect(live.length).toBeGreaterThan(0);
    for (const m of live) {
      expect(typeof m.output, m.id).toBe('object');
      expect(m.output.lowPassHz > 0, m.id).toBe(true);
      expect(m.output.lowPassHz < 22050, m.id).toBe(true);
    }
  });
  it('the renderer takes it from the machine it is given, and from the reference machine when none is', () => {
    expect(mixerOptions({ ...base, machine: 'PENTAGON' }, 1).lowPassHz).toBe(core.machines.machine('PENTAGON').output.lowPassHz);
    expect(mixerOptions({ ...base }, 1).lowPassHz).toBe(core.machines.machine('ZX128').output.lowPassHz);
  });
  it('a machine that plays as another has its output stage', () => {
    expect(mixerOptions({ ...base, machine: 'ZX2A' }, 1).lowPassHz).toBe(core.machines.machine('ZX128').output.lowPassHz);
  });
  it('an output stage given outright wins, and 0 turns the low-pass off', () => {
    expect(mixerOptions({ ...base, output: { lowPassHz: 5000 } }, 1).lowPassHz).toBe(5000);
    expect(mixerOptions({ ...base, output: { lowPassHz: 0 } }, 1).lowPassHz).toBe(0);
  });
  it('refuses a low-pass that is not a number of hertz from 0 up', () => {
    expect(() => mixerOptions({ ...base, output: { lowPassHz: -1 } }, 1)).toThrow();
    expect(() => mixerOptions({ ...base, output: { lowPassHz: 'x' } }, 1)).toThrow();
  });
  it("the song's sound settings name its machine, so playback and export use its output stage", () => {
    load('src/core/song.js');
    for (const machine of ['ZX128', 'PENTAGON']) {
      const song = core.createSong({ target: { machine: machine } });
      expect(core.soundOf(song).machine).toBe(machine);
    }
  });
});

describe('what the low-pass does to the sound', () => {
  const off = { ...base, output: { lowPassHz: 0 } };
  const on = { ...base, output: { lowPassHz: 10000 } };
  it('with the low-pass off the samples are exactly those of the chip alone', () => {
    const frames = [quiet(), tone(100), tone(100), tone(300, 9), quiet()];
    const a = renderOffline(frames, off).left;
    // The mixer made by hand, without an output stage at all.
    const m = new FrameMixer({ clock: base.clock, sampleRate: base.sampleRate, chipTypes: ['AY'], levels: engine.levelsFor('MONO'), gain: engine.headroomGain(engine.levelsFor('MONO')) });
    const b = new Float32Array(a.length);
    m.play([frames], base.rate, -1);
    m.render(b, null, b.length, 0);
    expect(Array.from(a)).toEqual(Array.from(b));
  });
  it('a low note passes almost unchanged; a high one is turned down', () => {
    const n = 25;
    const low = Array.from({ length: n }, () => tone(500));     // about 222 Hz
    const high = Array.from({ length: n }, () => tone(9));      // about 12.3 kHz
    const at = 4410;
    const end = Math.round((n * base.sampleRate) / base.rate) - 100;
    const lowRatio = rms(renderOffline(low, on).left, at, end) / rms(renderOffline(low, off).left, at, end);
    const highRatio = rms(renderOffline(high, on).left, at, end) / rms(renderOffline(high, off).left, at, end);
    expect(lowRatio > 0.97).toBe(true);
    expect(highRatio < 0.85).toBe(true);
  });
  it('a note that starts at full volume jumps less from one sample to the next', () => {
    const frames = [quiet(), quiet()].concat(Array.from({ length: 10 }, () => tone(60)));
    const start = Math.round((2 * base.sampleRate) / base.rate);
    const a = renderOffline(frames, off).left;
    const b = renderOffline(frames, on).left;
    expect(largestStep(b, start - 50, start + 400) < largestStep(a, start - 50, start + 400)).toBe(true);
  });
  it('never goes past what the chip alone reaches, so the headroom guarantee holds', () => {
    const frames = [];
    for (let i = 0; i < 60; i++) frames.push(i % 3 ? tone(1 + (i * 37) % 400) : quiet());
    expect(peak(renderOffline(frames, on).left) <= peak(renderOffline(frames, off).left) + 1e-12).toBe(true);
  });
  it('every play starts the stage afresh, so a song sounds the same however often it is started', () => {
    const frames = Array.from({ length: 6 }, (_, i) => tone(40 + i * 30));
    const o = mixerOptions(on, 1);
    const m = new FrameMixer(o);
    const first = new Float32Array(6000);
    const second = new Float32Array(6000);
    m.play([frames], base.rate, -1); m.render(first, null, 6000, 0);
    m.play([frames], base.rate, -1); m.render(second, null, 6000, 0);
    expect(Array.from(second)).toEqual(Array.from(first));
  });
  it('the WAV export goes through the same stage as the offline render', () => {
    const frames = Array.from({ length: 10 }, (_, i) => tone(20 + i * 7));
    const made = App.formats.exportWAV(frames, { clock: base.clock, rate: base.rate, sampleRate: 44100, stereo: 'MONO', machine: 'ZX128', bits: 'float' });
    expect(made.ok).toBe(true);
    const rendered = renderOffline(frames, { ...base, machine: 'ZX128' }).left;
    const unfiltered = renderOffline(frames, off).left;
    // Read back as 32-bit floats or 16-bit integers, whichever was made.
    const bytes = made.bytes;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let dataAt = 12;
    while (dataAt < bytes.length && String.fromCharCode(bytes[dataAt], bytes[dataAt + 1], bytes[dataAt + 2], bytes[dataAt + 3]) !== 'data') dataAt += 8 + view.getUint32(dataAt + 4, true);
    const fmt = view.getUint16(20, true);
    const bits = view.getUint16(34, true);
    const read = (i) => (fmt === 3 && bits === 32 ? view.getFloat32(dataAt + 8 + i * 4, true) : view.getInt16(dataAt + 8 + i * 2, true) / 32767);
    let near = 0;
    let nearOff = 0;
    for (let i = 1000; i < 3000; i++) { near = Math.max(near, Math.abs(read(i) - rendered[i])); nearOff = Math.max(nearOff, Math.abs(read(i) - unfiltered[i])); }
    expect(near < nearOff).toBe(true);
  });
});
