// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-004. Mute and solo change only what is heard while working,
// never the song or an export (help text C.8). They are a listening mask
// the frame mixer puts over each register frame as it begins; the frames
// themselves, the offline renderer and every export never see it.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const engine = load('src/engine/player.js').engine;

const CLOCK = 1773400;
const RATE = 50.0212;

// A frame: A tone at volume 12, B tone and noise at 10, C on the hardware
// envelope with tone; noise period 5; envelope shape 14.
function frame() {
  const r = [0x10, 0, 0x20, 0, 0x30, 0, 5, 0, 12, 10, 0x10, 0x40, 0, 14];
  // Mixer: bit set means off. Tone on for A, B, C (bits 0-2 clear); noise on
  // for B only (bit 4 clear; bits 3 and 5 set).
  r[7] = 0b101000;
  return r;
}
const none = { mute: [false, false, false], solo: [false, false, false], muteNoise: false, soloNoise: false, muteEnvelope: false, soloEnvelope: false };
const mask = (patch) => ({ ...none, ...patch });
const listen = (m, r) => engine.listenFrame(r || frame(), m, 0, new Array(14));
const vols = (r) => [r[8], r[9], r[10]];
const toneOn = (r, i) => ((r[7] >> i) & 1) === 0;
const noiseOn = (r, i) => ((r[7] >> (i + 3)) & 1) === 0;

describe('the listening mask (mute and solo)', () => {
  it('with nothing muted or on solo the frame is heard as it is', () => {
    expect(listen(none)).toEqual(frame());
  });

  it('the frame given is never changed: the mask writes into its own list', () => {
    const r = frame();
    const out = new Array(14);
    const got = engine.listenFrame(r, mask({ mute: [true, true, true] }), 0, out);
    expect(got).toBe(out);
    expect(r).toEqual(frame());
  });

  it('mute silences a channel; the others are untouched', () => {
    const r = listen(mask({ mute: [false, true, false] }));
    expect(vols(r)).toEqual([12, 0, 0x10]);
    expect(r[7]).toBe(frame()[7]);
    expect(r.slice(0, 7)).toEqual(frame().slice(0, 7));
    expect(r.slice(11)).toEqual(frame().slice(11));
  });

  it('solo plays only the channels on solo', () => {
    expect(vols(listen(mask({ solo: [true, false, false] })))).toEqual([12, 0, 0]);
    expect(vols(listen(mask({ solo: [true, false, true] })))).toEqual([12, 0, 0x10]);
  });

  it('a channel both muted and on solo is silent: mute wins', () => {
    expect(vols(listen(mask({ solo: [true, false, false], mute: [true, false, false] })))).toEqual([0, 0, 0]);
  });

  it('Mute Noise takes the noise off every channel; a channel left with neither tone nor noise is silenced', () => {
    const r = listen(mask({ muteNoise: true }));
    for (const i of [0, 1, 2]) expect(noiseOn(r, i), 'noise ' + i).toBe(false);
    expect(toneOn(r, 1)).toBe(true);
    expect(vols(r)).toEqual([12, 10, 0x10]);
    // A noise-only channel (a drum): with the noise muted it has nothing left to play.
    const drum = frame();
    drum[7] |= 0b000010;                                   // B's tone off: noise only
    expect(vols(listen(mask({ muteNoise: true }), drum))).toEqual([12, 0, 0x10]);
  });

  it('Solo Noise plays only the noise maker: the noise of channels that use it, without their tone', () => {
    const r = listen(mask({ soloNoise: true }));
    expect(vols(r)).toEqual([0, 10, 0]);
    expect(toneOn(r, 1)).toBe(false);
    expect(noiseOn(r, 1)).toBe(true);
  });

  it('Mute Envelope silences every channel on the hardware envelope; Solo Envelope plays only those', () => {
    expect(vols(listen(mask({ muteEnvelope: true })))).toEqual([12, 10, 0]);
    const solo = listen(mask({ soloEnvelope: true }));
    expect(vols(solo)).toEqual([0, 0, 0x10]);
    expect(toneOn(solo, 2)).toBe(true);                    // the whole sound of an envelope channel
  });

  it('several solos together: anything on solo is heard', () => {
    // Solo A and Solo Noise: A whole, and B's noise without its tone.
    const r = listen(mask({ solo: [true, false, false], soloNoise: true }));
    expect(vols(r)).toEqual([12, 10, 0]);
    expect(toneOn(r, 0)).toBe(true);
    expect(toneOn(r, 1)).toBe(false);
    // Solo B and Solo Noise: B whole, tone and noise.
    const s = listen(mask({ solo: [false, true, false], soloNoise: true }));
    expect(toneOn(s, 1)).toBe(true);
    expect(noiseOn(s, 1)).toBe(true);
  });

  it('a second chip reads its own channels from the mask (3 to 5)', () => {
    const m = mask({ mute: [false, false, false, true, false, false], solo: [false, false, false, false, false, false] });
    expect(vols(engine.listenFrame(frame(), m, 0, new Array(14)))).toEqual([12, 10, 0x10]);
    expect(vols(engine.listenFrame(frame(), m, 1, new Array(14)))).toEqual([0, 10, 0x10]);
  });

  it('the envelope shape register is passed through as it is, so the envelope is not restarted', () => {
    const r = frame();
    r[13] = 0xff;
    expect(listen(mask({ mute: [true, true, true] }), r)[13]).toBe(0xff);
  });
});

describe('the frame mixer hears through the mask; offline rendering never does', () => {
  const frames = Array.from({ length: 10 }, () => Uint8Array.from(frame()));
  const options = engine.mixerOptions({ clock: CLOCK, sampleRate: 44100 }, 1);
  const run = (commands) => {
    const mixer = new engine.FrameMixer(options);
    commands.forEach((c) => mixer.command(c));
    mixer.command({ type: 'play', chipFrames: [frames], rate: RATE, loopFrom: -1 });
    const left = new Float32Array(4000);
    mixer.render(left, null, left.length, 0);
    return left;
  };
  const energy = (a) => a.reduce((s, x) => s + x * x, 0);

  it('everything muted is silence; nothing muted is the offline render, sample for sample', () => {
    const all = mask({ mute: [true, true, true] });
    expect(energy(run([{ type: 'listen', mask: all }]))).toBe(0);
    const plain = run([]);
    const offline = engine.renderOffline(frames, { clock: CLOCK, sampleRate: 44100, rate: RATE }).left.subarray(0, 4000);
    expect(Array.from(plain)).toEqual(Array.from(offline));
    // A mask with nothing set, and a mask taken away again, change nothing.
    expect(Array.from(run([{ type: 'listen', mask: none }]))).toEqual(Array.from(plain));
    expect(Array.from(run([{ type: 'listen', mask: all }, { type: 'listen', mask: null }]))).toEqual(Array.from(plain));
  });

  it('the frames played are not changed by the mask', () => {
    const before = frames.map((f) => Array.from(f));
    run([{ type: 'listen', mask: mask({ mute: [true, false, true], muteNoise: true }) }]);
    expect(frames.map((f) => Array.from(f))).toEqual(before);
  });

  it('the mask stays for the next song played, and takes effect at the next frame when changed while playing', () => {
    const mixer = new engine.FrameMixer(options);
    mixer.command({ type: 'listen', mask: mask({ mute: [true, true, true] }) });
    mixer.command({ type: 'play', chipFrames: [frames], rate: RATE, loopFrom: -1 });
    const a = new Float32Array(2000);
    mixer.render(a, null, a.length, 0);
    expect(energy(a)).toBe(0);
    mixer.command({ type: 'listen', mask: null });
    const b = new Float32Array(2000);
    mixer.render(b, null, b.length, 0);
    expect(energy(b)).toBeGreaterThan(0);
  });

  it('the player sends the mask to whichever route plays', () => {
    expect(typeof engine.createPlayer({ window: {} }).listen).toBe('function');
    expect(engine.playerWorkletText).toContain('this.mixer.command(e.data)');
  });
});
