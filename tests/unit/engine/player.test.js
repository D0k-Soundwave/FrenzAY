// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: ENG-001, ENG-004, PLT-015, ADR-0013. Live playback, without a browser:
// the audio-thread program and the fallback route are each run here with
// stand-ins for the browser's audio objects, and each must give exactly the
// samples that offline rendering gives. (The real browsers are covered by
// tests/e2e/engine-proof.spec.js.)
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const engine = load('src/engine/player.js').engine;
const { randomFrames, toneFrame } = require('../../helpers/frames.js');

const CLOCK = 1773400;
const RATE = 50.0212;

// Runs the audio-thread program text the way a browser's audio thread does:
// with only the audio thread's own globals, in blocks of 128 samples.
function runOnFakeAudioThread(sampleRate, processorOptions, blocks, onBlock) {
  let Registered = null;
  const messages = [];
  class AudioWorkletProcessor {
    constructor() { this.port = { onmessage: null, postMessage: (m) => messages.push(m) }; }
  }
  const scope = {
    AudioWorkletProcessor,
    registerProcessor: (name, cls) => { Registered = { name, cls }; },
    sampleRate,
    currentTime: 0,
  };
  const names = Object.keys(scope);
  new Function(...names, engine.playerWorkletText)(...names.map((n) => scope[n]));
  const processor = new Registered.cls({ processorOptions });
  const left = new Float32Array(blocks * 128);
  const right = new Float32Array(blocks * 128);
  for (let b = 0; b < blocks; b++) {
    if (onBlock) onBlock(b, processor);
    const out = [new Float32Array(128), new Float32Array(128)];
    const keep = processor.process([], [out]);
    if (keep !== true) throw new Error('the processor must ask to be kept alive');
    left.set(out[0], b * 128);
    right.set(out[1], b * 128);
  }
  return { name: Registered.name, left, right, messages, processor };
}

// A stand-in audio context for the fallback route: it records every buffer
// queued and when, and time only moves when the test says so.
function fakeBrowser(sampleRate) {
  const timers = [];
  const queued = [];
  const ctx = {
    sampleRate, currentTime: 0, state: 'running', destination: {},
    resume: async () => {},
    close: async () => { ctx.state = 'closed'; },
    createGain: () => ({ connect() {}, gain: { value: 1 } }),
    createBuffer: (channels, length) => {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { length, getChannelData: (c) => data[c] };
    },
    createBufferSource: () => {
      const src = { buffer: null, onended: null, stopped: false, connect() {}, start(at) { src.at = at; queued.push(src); }, stop() { src.stopped = true; } };
      return src;
    },
  };
  const window = {
    AudioContext: function () { return ctx; },
    document: { visibilityState: 'visible' },
    setTimeout: (fn) => { timers.push(fn); return timers.length; },
    clearTimeout: (id) => { timers[id - 1] = null; },
  };
  // Runs the newest pending timer after moving the clock on.
  const tick = (seconds) => {
    ctx.currentTime += seconds;
    const fn = timers.filter(Boolean).pop();
    for (let i = 0; i < timers.length; i++) timers[i] = null;
    if (fn) fn();
  };
  // The sound as it would be heard: every buffer that was not cancelled, in order.
  const heard = () => {
    const live = queued.filter((s) => !s.stopped).sort((a, b) => a.at - b.at);
    const length = live.reduce((n, s) => n + s.buffer.length, 0);
    const left = new Float32Array(length);
    const right = new Float32Array(length);
    let at = 0;
    for (const s of live) { left.set(s.buffer.getChannelData(0), at); right.set(s.buffer.getChannelData(1), at); at += s.buffer.length; }
    return { left, right, starts: live.map((s) => s.at) };
  };
  return { window, ctx, queued, tick, heard };
}

const sameSamples = (a, b, count) => {
  for (let i = 0; i < count; i++) if (a[i] !== b[i]) return i;
  return -1;
};

describe('starting sound', () => {
  it('a start that fails can be tried again, and then works', async () => {
    const b = fakeBrowser(48000);
    let allowed = false;
    let made = 0;
    let closed = 0;
    const Ctx = b.window.AudioContext;
    b.window.AudioContext = function () { made += 1; return Ctx(); };
    b.ctx.resume = async () => { if (!allowed) throw new Error('not allowed yet'); };
    b.ctx.close = async () => { closed += 1; };
    const player = engine.createPlayer({ clock: CLOCK, window: b.window, forceFallback: true });
    let failure = null;
    await player.start().catch((e) => { failure = e; });
    expect(failure && failure.message).toBe('not allowed yet');
    expect(player.info().started).toBe(false);
    expect(closed).toBe(1);                       // the sound output that never started is let go
    // The browser allows it now (a click or a key press): the same player starts.
    allowed = true;
    const info = await player.start();
    expect(info.started).toBe(true);
    expect(made).toBe(2);
    expect(player.info().method).toBe('queued buffers');
  });

  it('a start that worked is not made again', async () => {
    const b = fakeBrowser(48000);
    let made = 0;
    const Ctx = b.window.AudioContext;
    b.window.AudioContext = function () { made += 1; return Ctx(); };
    const player = engine.createPlayer({ clock: CLOCK, window: b.window, forceFallback: true });
    await player.start();
    await player.start();
    expect(made).toBe(1);
  });
});

describe('the audio-thread program', () => {
  it('registers one processor under the expected name', () => {
    const mixer = engine.mixerOptions({ clock: CLOCK, sampleRate: 44100, stereo: 'ABC' }, 1);
    const r = runOnFakeAudioThread(44100, { mixer }, 1);
    expect(r.name).toBe(engine.PLAYER_PROCESSOR_NAME);
  });

  it.each([[44100, 'AY', 'ABC'], [48000, 'YM', 'MONO'], [96000, 'AY', 'ACB']])(
    'gives exactly the offline render at %i samples a second (%s, %s)', (sampleRate, chipType, stereo) => {
      const frames = randomFrames(60, 11);
      const options = { clock: CLOCK, sampleRate, rate: RATE, chipType, stereo };
      const offline = engine.renderOffline(frames, options);
      const blocks = Math.floor(offline.left.length / 128);
      const live = runOnFakeAudioThread(sampleRate,
        { mixer: engine.mixerOptions(options, 1), initial: { type: 'play', chipFrames: [frames], rate: RATE, loopFrom: -1 } }, blocks);
      expect(sameSamples(live.left, offline.left, blocks * 128)).toBe(-1);
      expect(sameSamples(live.right, offline.right, blocks * 128)).toBe(-1);
    });

  it('takes its sample rate from the audio thread, not from the page', () => {
    const frames = randomFrames(20, 3);
    const options = { clock: CLOCK, sampleRate: 48000, rate: RATE, stereo: 'ABC' };
    const offline = engine.renderOffline(frames, options);
    // The page wrongly says 44100; the thread runs at 48000.
    const wrong = { ...engine.mixerOptions(options, 1), sampleRate: 44100 };
    const live = runOnFakeAudioThread(48000, { mixer: wrong, initial: { type: 'play', chipFrames: [frames], rate: RATE, loopFrom: -1 } }, 100);
    expect(sameSamples(live.left, offline.left, 100 * 128)).toBe(-1);
  });

  it('reports each frame as it begins, then the end, and goes silent', () => {
    const frames = Array.from({ length: 5 }, () => toneFrame(252));
    const mixer = engine.mixerOptions({ clock: CLOCK, sampleRate: 44100, stereo: 'MONO' }, 1);
    const r = runOnFakeAudioThread(44100, { mixer, initial: { type: 'play', chipFrames: [frames], rate: 50, loopFrom: -1, gen: 7 } }, 80);
    const positions = r.messages.filter((m) => m.type === 'position').map((m) => m.frame);
    expect(positions).toEqual([0, 1, 2, 3, 4]);
    // The end says which list ended, as each position does.
    expect(r.messages.filter((m) => m.type === 'ended').map((m) => m.gen)).toEqual([7]);
    // 5 frames are 4410 samples; well after that (and after the offset
    // filter has settled) there is silence.
    let peak = 0;
    for (let i = 8000; i < r.left.length; i++) peak = Math.max(peak, Math.abs(r.left[i]));
    expect(peak).toBeLessThan(1e-3);
  });

  it('loops back to the frame asked for', () => {
    const frames = Array.from({ length: 4 }, (_, i) => toneFrame(100 + i));
    const mixer = engine.mixerOptions({ clock: CLOCK, sampleRate: 44100, stereo: 'MONO' }, 1);
    const r = runOnFakeAudioThread(44100, { mixer, initial: { type: 'play', chipFrames: [frames], rate: 50, loopFrom: 2 } }, 70);
    const positions = r.messages.filter((m) => m.type === 'position').map((m) => m.frame);
    expect(positions.slice(0, 9)).toEqual([0, 1, 2, 3, 2, 3, 2, 3, 2]);
    expect(r.messages.some((m) => m.type === 'ended')).toBe(false);
  });

  it('obeys play, stop and a direct register write sent as messages', () => {
    const mixer = engine.mixerOptions({ clock: CLOCK, sampleRate: 44100, stereo: 'MONO' }, 1);
    const level = (a, from, to) => { let p = 0; for (let i = from; i < to; i++) p = Math.max(p, Math.abs(a[i])); return p; };
    const frames = Array.from({ length: 200 }, () => toneFrame(252));
    const r = runOnFakeAudioThread(44100, { mixer }, 300, (block, processor) => {
      if (block === 50) processor.port.onmessage({ data: { type: 'play', chipFrames: [frames], rate: 50, loopFrom: -1 } });
      if (block === 120) processor.port.onmessage({ data: { type: 'stop' } });
      if (block === 220) processor.port.onmessage({ data: { type: 'registers', chip: 0, registers: toneFrame(100) } });
    });
    expect(level(r.left, 0, 50 * 128)).toBe(0);                      // nothing yet
    expect(level(r.left, 60 * 128, 119 * 128)).toBeGreaterThan(0.05); // playing
    expect(level(r.left, 135 * 128, 219 * 128)).toBeLessThan(1e-3);   // stopped (after the offset filter settles)
    expect(level(r.left, 225 * 128, 299 * 128)).toBeGreaterThan(0.05); // a note auditioned
  });
});

describe('the fallback route (sound made in the page, queued in short buffers)', () => {
  const start = async (sampleRate, extra) => {
    const b = fakeBrowser(sampleRate);
    const player = engine.createPlayer({ clock: CLOCK, stereo: 'ABC', forceFallback: true, window: b.window, ...(extra || {}) });
    const info = await player.start();
    return { b, player, info };
  };

  it('says which route it is using and what delay that costs', async () => {
    const { info, player } = await start(44100);
    expect(info).toMatchObject({ started: true, method: 'queued buffers', sampleRate: 44100, chips: 1, underruns: 0, refused: 'forced' });
    expect(info.fallbackDelay).toBeCloseTo(0.13, 9);
    expect(player.info().fallbackDelay).toBeCloseTo(engine.PLAYER_TIMING.lookaheadVisible, 12);
  });

  it.each([[44100], [96000]])('gives exactly the offline render at %i samples a second', async (sampleRate) => {
    const { b, player } = await start(sampleRate);
    const frames = randomFrames(40, 5);
    player.play(frames, { rate: RATE });
    for (let i = 0; i < 120; i++) b.tick(0.01);
    const offline = engine.renderOffline(frames, { clock: CLOCK, sampleRate, rate: RATE, stereo: 'ABC' });
    const heard = b.heard();
    expect(heard.left.length).toBeGreaterThan(offline.left.length);
    expect(sameSamples(heard.left, offline.left, offline.left.length)).toBe(-1);
    expect(sameSamples(heard.right, offline.right, offline.right.length)).toBe(-1);
    expect(player.info().underruns).toBe(0);
  });

  it('queues buffers end to end with no gap or overlap', async () => {
    const { b, player } = await start(44100);
    player.play(Array.from({ length: 50 }, () => toneFrame(252)), { rate: 50 });
    for (let i = 0; i < 50; i++) b.tick(0.01);
    const { starts } = b.heard();
    const chunk = Math.round(44100 * engine.PLAYER_TIMING.chunkSeconds) / 44100;
    for (let i = 1; i < starts.length; i++) expect(starts[i] - starts[i - 1]).toBeCloseTo(chunk, 9);
  });

  it('keeps the queue the stated distance ahead of the clock', async () => {
    const { b, player } = await start(44100);
    player.play(Array.from({ length: 500 }, () => toneFrame(252)), { rate: 50 });
    for (let i = 0; i < 30; i++) b.tick(0.01);
    const { starts } = b.heard();
    const ahead = starts[starts.length - 1] + engine.PLAYER_TIMING.chunkSeconds - b.ctx.currentTime;
    expect(ahead).toBeGreaterThanOrEqual(engine.PLAYER_TIMING.lookaheadVisible);
    expect(ahead).toBeLessThan(engine.PLAYER_TIMING.lookaheadVisible + 2 * engine.PLAYER_TIMING.chunkSeconds);
  });

  it('queues further ahead while the page is hidden', async () => {
    const { b, player } = await start(44100);
    b.window.document.visibilityState = 'hidden';
    player.play(Array.from({ length: 500 }, () => toneFrame(252)), { rate: 50 });
    b.tick(0.01);
    const { starts } = b.heard();
    expect(starts[starts.length - 1] - b.ctx.currentTime).toBeGreaterThan(2);
    expect(player.info().fallbackDelay).toBeCloseTo(engine.PLAYER_TIMING.lookaheadHidden, 12);
  });

  it('survives the page being held up for 100 ms, and counts it when held for longer', async () => {
    const { b, player } = await start(44100);
    player.play(Array.from({ length: 500 }, () => toneFrame(252)), { rate: 50 });
    for (let i = 0; i < 10; i++) b.tick(0.01);
    b.tick(0.1);                       // a 100 ms hold-up: within the lookahead
    expect(player.info().underruns).toBe(0);
    b.tick(0.4);                       // a 400 ms hold-up: the queue runs dry
    expect(player.info().underruns).toBe(1);
    b.tick(0.01);
    expect(player.info().underruns).toBe(1);
  });

  it('stop takes effect at once: what was queued is cancelled', async () => {
    const { b, player } = await start(44100);
    player.play(Array.from({ length: 500 }, () => toneFrame(252)), { rate: 50 });
    b.tick(0.01);
    const before = b.queued.length;
    player.stop();
    expect(b.queued.slice(0, before).every((s) => s.stopped)).toBe(true);
  });

  // EDT-004: mute and solo change what is heard, never the song.
  it('a change of mute and solo keeps what is queued: no part of the song is skipped', async () => {
    const { b, player } = await start(44100);
    player.play(Array.from({ length: 500 }, () => toneFrame(252)), { rate: 50 });
    for (let i = 0; i < 5; i++) b.tick(0.01);
    const stoppedBefore = b.queued.filter((s) => s.stopped).length;
    player.listen({ mute: [true, true, true], solo: [false, false, false], muteNoise: false, soloNoise: false, muteEnvelope: false, soloEnvelope: false });
    expect(b.queued.filter((s) => s.stopped).length).toBe(stoppedBefore);
    // Once what was queued has played, the channels are silent.
    for (let i = 0; i < 30; i++) b.tick(0.01);
    const last = b.queued[b.queued.length - 1].buffer.getChannelData(0);
    expect(last.every((x) => Math.abs(x) < 1e-3)).toBe(true);
  });

  it('a mask set before the player starts is used once it has started', async () => {
    const b = fakeBrowser(44100);
    const player = engine.createPlayer({ clock: CLOCK, stereo: 'ABC', forceFallback: true, window: b.window });
    player.listen({ mute: [true, true, true], solo: [false, false, false], muteNoise: false, soloNoise: false, muteEnvelope: false, soloEnvelope: false });
    await player.start();
    player.play(Array.from({ length: 50 }, () => toneFrame(252)), { rate: 50 });
    for (let i = 0; i < 30; i++) b.tick(0.01);
    const heard = b.heard().left;
    expect(heard.length).toBeGreaterThan(0);
    // Silence after the filter settles: the first buffer may still carry the start.
    expect(heard.subarray(4410).every((x) => Math.abs(x) < 1e-3)).toBe(true);
  });

  it('reports positions and the end', async () => {
    const { b, player } = await start(44100);
    const seen = [];
    let ended = 0;
    const off = player.on('position', (p) => seen.push(p.frame));
    const endedGens = [];
    player.on('ended', (e) => { ended += 1; endedGens.push(e.gen); });
    const first = player.play(Array.from({ length: 4 }, () => toneFrame(252)), { rate: 50 });
    for (let i = 0; i < 30; i++) b.tick(0.01);
    expect(seen).toEqual([0, 1, 2, 3]);
    expect(ended).toBe(1);
    off();
    const second = player.play(Array.from({ length: 4 }, () => toneFrame(252)), { rate: 50 });
    for (let i = 0; i < 30; i++) b.tick(0.01);
    expect(seen.length).toBe(4);
    expect(ended).toBe(2);
    // Each end says which list ended.
    expect(endedGens).toEqual([first, second]);
  });

  it('plays more than one chip when asked', async () => {
    const { b, player, info } = await start(44100, { chips: 2, chipType: ['AY', 'YM'] });
    expect(info.chips).toBe(2);
    const f1 = randomFrames(10, 1), f2 = randomFrames(10, 2);
    player.play([f1, f2], { rate: RATE });
    for (let i = 0; i < 40; i++) b.tick(0.01);
    const offline = engine.renderOfflineChips([f1, f2], { clock: CLOCK, sampleRate: 44100, rate: RATE, stereo: 'ABC', chipType: ['AY', 'YM'] });
    expect(sameSamples(b.heard().left, offline.left, offline.left.length)).toBe(-1);
  });
});

describe('using the player wrongly', () => {
  it('is refused with a clear error', async () => {
    const b = fakeBrowser(44100);
    const player = engine.createPlayer({ clock: CLOCK, forceFallback: true, window: b.window });
    expect(() => player.play([toneFrame(252)], { rate: 50 })).toThrow('start()');
    expect(() => player.audition(toneFrame(252))).toThrow('start()');
    expect(player.info()).toMatchObject({ started: false, state: 'not started' });
    player.stop(); // harmless before start
    await player.start();
    expect(() => player.play([toneFrame(252)], {})).toThrow(RangeError);
    expect(() => player.play([toneFrame(252)], { rate: 50, loopFrom: 3 })).toThrow(RangeError);
    expect(() => player.play('song', { rate: 50 })).toThrow(TypeError);
    expect(() => player.play([[1, 2, 3]], { rate: 50 })).toThrow(RangeError);
    expect(() => player.play([[toneFrame(1)], [toneFrame(2)]], { rate: 50 })).toThrow(RangeError);
    expect(() => player.audition([1, 2, 3])).toThrow(RangeError);
    expect(() => player.audition(toneFrame(252), 1)).toThrow(RangeError);
    expect(() => player.on('explode', () => {})).toThrow(RangeError);
    expect(() => engine.createPlayer({ clock: CLOCK, chips: 0 })).toThrow(RangeError);
  });

  it('start fails clearly when the browser has no sound, or the rate cannot carry the chip', async () => {
    const none = engine.createPlayer({ clock: CLOCK, window: { document: {} } });
    let message = '';
    await none.start().catch((e) => { message = e.message; });
    expect(message).toContain('no sound');
    const slow = engine.createPlayer({ clock: CLOCK, forceFallback: true, window: fakeBrowser(22050).window });
    let error = null;
    await slow.start().catch((e) => { error = e; });
    expect(error instanceof RangeError).toBe(true);
  });

  it('start can be called twice and gives the same running player', async () => {
    const b = fakeBrowser(44100);
    const player = engine.createPlayer({ clock: CLOCK, forceFallback: true, window: b.window });
    const [a, c] = await Promise.all([player.start(), player.start()]);
    expect(a.method).toBe(c.method);
    await player.close();
    let refused = false;
    await player.start().catch(() => { refused = true; });
    expect(refused).toBe(true);
  });
});

describe('the browser stopping sound after start', () => {
  it('tells listeners when the sound output changes state, and resume() turns it back on', async () => {
    const b = fakeBrowser(48000);
    let resumed = 0;
    b.ctx.resume = async () => { resumed += 1; b.ctx.state = 'running'; if (b.ctx.onstatechange) b.ctx.onstatechange(); };
    const player = engine.createPlayer({ clock: CLOCK, forceFallback: true, window: b.window });
    const seen = [];
    player.on('state', (s) => seen.push(s));
    await player.start();
    const before = resumed;
    b.ctx.state = 'suspended';
    b.ctx.onstatechange();
    expect(seen[seen.length - 1]).toBe('suspended');
    await player.resume();
    expect(resumed).toBe(before + 1);
    expect(seen[seen.length - 1]).toBe('running');
  });
  it('resume() before start does nothing and does not fail', async () => {
    const b = fakeBrowser(48000);
    const player = engine.createPlayer({ clock: CLOCK, forceFallback: true, window: b.window });
    await player.resume();
  });
});

// UIX-024: a change made while the song plays is heard from the next frame,
// without stopping. The page hands the player the song's new frames with a
// map from each frame of the old list to the frame of the new list at the
// same place; the chips, the timing and the count of frames played carry on.
describe('new frames handed over while playing (UIX-024)', () => {
  const mixer = engine.mixerOptions({ clock: CLOCK, sampleRate: 44100, stereo: 'MONO' }, 1);
  const tones = (n, base) => Array.from({ length: n }, (_, i) => toneFrame(base + i));
  const positions = (r) => r.messages.filter((m) => m.type === 'position');

  it('the same frames handed over again change nothing: not one sample differs', () => {
    const frames = randomFrames(40, 5);
    const options = { clock: CLOCK, sampleRate: 44100, rate: RATE, stereo: 'ABC' };
    const offline = engine.renderOffline(frames, options);
    const blocks = Math.floor(offline.left.length / 128);
    const map = Int32Array.from({ length: 41 }, (_, i) => i);
    const live = runOnFakeAudioThread(44100,
      { mixer: engine.mixerOptions(options, 1), initial: { type: 'play', chipFrames: [frames], rate: RATE, loopFrom: -1 } }, blocks, (block, processor) => {
        if (block === 37) processor.port.onmessage({ data: { type: 'replace', chipFrames: [frames.slice()], loopFrom: -1, map } });
      });
    expect(sameSamples(live.left, offline.left, blocks * 128)).toBe(-1);
    expect(sameSamples(live.right, offline.right, blocks * 128)).toBe(-1);
  });

  it('goes on from the new list\'s frame at the same place; the count of frames played never goes back', () => {
    const old = tones(10, 100);
    const fresh = tones(20, 300);
    // Old frame i is new frame 2i (as a tempo twice as slow would give).
    const map = Int32Array.from({ length: 11 }, (_, i) => Math.min(2 * i, 20));
    let at = null;
    const r = runOnFakeAudioThread(44100, { mixer, initial: { type: 'play', chipFrames: [old], rate: 50, loopFrom: 0, gen: 1 } }, 160, (block, processor) => {
      if (at === null && processor.mixer.frameIndex === 4) {
        at = block;
        processor.port.onmessage({ data: { type: 'replace', chipFrames: [fresh], loopFrom: 0, map, gen: 2 } });
      }
    });
    const seen = positions(r);
    const frames = seen.map((m) => m.frame);
    expect(frames.slice(0, 4)).toEqual([0, 1, 2, 3]);
    // Old frame 4 was the next to sound: new frame 8 sounds instead, then on.
    expect(frames.slice(4, 8)).toEqual([8, 9, 10, 11]);
    expect(seen.slice(0, 4).every((m) => m.gen === 1)).toBe(true);
    expect(seen.slice(4).every((m) => m.gen === 2)).toBe(true);
    const counts = seen.map((m) => m.count);
    expect(counts.slice(0, 8)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    for (let i = 1; i < counts.length; i++) expect(counts[i]).toBe(counts[i - 1] + 1);
    // Round the new list's loop, not the old one's.
    expect(frames.indexOf(19)).toBeGreaterThan(-1);
    expect(frames[frames.indexOf(19) + 1]).toBe(0);
  });

  it('a new player starts at the frame it is given, at the same place', () => {
    const frames = tones(10, 100);
    const r = runOnFakeAudioThread(44100, { mixer, initial: { type: 'play', chipFrames: [frames], rate: 50, loopFrom: -1, startAt: 6 } }, 80);
    expect(positions(r).map((m) => m.frame)).toEqual([6, 7, 8, 9]);
    expect(positions(r).map((m) => m.count)).toEqual([1, 2, 3, 4]);
  });

  it('frames handed over after the song has ended do not start it again', () => {
    const frames = tones(3, 100);
    const r = runOnFakeAudioThread(44100, { mixer, initial: { type: 'play', chipFrames: [frames], rate: 50, loopFrom: -1 } }, 120, (block, processor) => {
      if (block === 100) processor.port.onmessage({ data: { type: 'replace', chipFrames: [tones(6, 200)], loopFrom: -1, map: Int32Array.from([0, 1, 2, 3]) } });
    });
    expect(positions(r).map((m) => m.frame)).toEqual([0, 1, 2]);
    expect(r.processor.mixer.playing).toBe(false);
  });

  it('the page\'s player checks what it is given and hands it over', async () => {
    const b = fakeBrowser(48000);
    const player = engine.createPlayer({ clock: CLOCK, forceFallback: true, window: b.window });
    await player.start();
    const frames = tones(10, 100);
    const g1 = player.play(frames, { rate: 50, loopFrom: 0, startAt: 2 });
    expect(() => player.play(frames, { rate: 50, startAt: 10 })).toThrow(/startAt/);
    const g2 = player.replace(tones(12, 200), { loopFrom: 0, map: Int32Array.from({ length: 11 }, (_, i) => i) });
    expect(g2).toBeGreaterThan(g1);
    expect(() => player.replace(tones(12, 200), { loopFrom: 0, map: new Int32Array(3) })).toThrow(/map/);
    expect(() => player.replace([tones(12, 200), tones(12, 200)], { map: new Int32Array(13) })).toThrow(/chip/);
  });

  it('on the fallback route, frames handed over keep what is already queued: no part of the song is skipped', async () => {
    const b = fakeBrowser(48000);
    const player = engine.createPlayer({ clock: CLOCK, forceFallback: true, window: b.window });
    await player.start();
    const frames = tones(400, 100);
    player.play(frames, { rate: 50, loopFrom: 0 });
    b.tick(0.05);
    const waiting = b.queued.filter((s) => !s.stopped);
    expect(waiting.length).toBeGreaterThan(0);
    player.replace(frames.slice(), { loopFrom: 0, map: Int32Array.from({ length: 401 }, (_, i) => i) });
    expect(waiting.every((s) => !s.stopped)).toBe(true);
  });
});
