// SPDX-License-Identifier: GPL-3.0-or-later
// The songs of the scene instruments listening page
// (scripts/listen-songs.js), shared by the tool that writes the page and
// by the page itself, which plays them live through the app's engine: a
// measuring tool only, nothing of it is shipped. Proves the file runs as
// a classic script in a page as well as in Node, giving the same frames;
// that a change of song asked for in the middle of a bar is heard from the
// start of the next bar, with nothing dropped or repeated; and that the
// live loop gives the very samples the engine renders offline.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { describe, it, expect, load } = require('../../helpers/harness.js');

const App = load('src/engine/render.js');
load('src/presets/part-sounds.js');
load('src/allocator/planner.js');
const S = require('../../../scripts/listen-songs.js');

const line = (volume, extra) => Object.assign({ tone: true, noise: false, env: false, volume: volume, pitch: 0, noiseOffset: 0, volumeSlide: 0 }, extra || {});
const sample = (top) => ({ name: '', loop: 3, frames: [top, top - 1, top - 2, top - 3].map((v) => line(v)) });
const sound = (top, noteMost) => ({ sample: sample(top), ornament: null, envelope: null, buzzRatio: null, noteMost: noteMost || 48 });
const BAR = S.SPEED * 16;

describe('scene instruments listening page: shared songs', () => {
  it('runs as a classic script in a page, giving the same frames as in Node', () => {
    const page = { App: App };
    const text = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'scripts', 'listen-songs.js'), 'utf8');
    new Function('window', 'globalThis', 'module', text)(page, page, undefined);
    expect(typeof page.ListenSongs.songFrames).toBe('function');
    const s = sound(15);
    for (const type of S.TYPES) expect(page.ListenSongs.songFrames(App, s, type)).toEqual(S.songFrames(App, s, type));
  });

  it('gives the same song whether the fixed parts are kept from an earlier song or planned afresh', () => {
    const cache = {};
    const a = sound(15);
    const b = sound(12, 55);
    for (const type of S.TYPES) {
      S.songFrames(App, a, type, cache);
      expect(S.songFrames(App, b, type, cache)).toEqual(S.songFrames(App, b, type));
    }
  });

  it('has 4 bars to a loop, each bar 16 rows at speed 6', () => {
    expect(BAR).toBe(96);
    expect(S.ROWS * S.SPEED).toBe(4 * BAR);
  });
});

describe('scene instruments listening page: changing song while it plays', () => {
  const marked = (mark) => {
    const frames = [];
    for (let i = 0; i < 4 * BAR; i++) frames.push([mark, i & 0xff, 0, 0, 0, 0, 0, 0x3e, 15, 0, 0, 0, 0, 0xff]);
    return frames;
  };

  it('keeps the bar that is playing and switches at the start of the next bar', () => {
    const loop = S.createLoop(BAR);
    loop.start(marked(1));
    const heard = [];
    let switched = null;
    for (let i = 0; i < 4 * BAR + 10; i++) {
      const index = i % (4 * BAR);
      if (i === 130) loop.set(marked(2), (at) => { switched = at; });
      loop.beforeFrame(index);
      heard.push(loop.frames[index]);
    }
    expect(switched).toBe(192);
    heard.forEach((f, i) => {
      expect(f[0]).toBe(i < 192 ? 1 : 2);
      expect(f[1]).toBe(i % (4 * BAR) & 0xff);
    });
  });

  it('takes only the last of several changes asked for in one bar', () => {
    const loop = S.createLoop(BAR);
    loop.start(marked(1));
    for (let i = 0; i <= BAR; i++) {
      if (i === 10) loop.set(marked(2));
      if (i === 20) loop.set(marked(3));
      loop.beforeFrame(i);
    }
    expect(loop.frames[BAR][0]).toBe(3);
    expect(loop.pending).toBe(null);
  });

  it('plays through the engine the very samples it renders offline, the change on the bar line', () => {
    const rate = App.core.frameRate('ZX128');
    const opts = { clock: App.core.CLOCKS.ZX128, sampleRate: 44100, chipType: 'AY', stereo: 'ACB' };
    const a = S.songFrames(App, sound(15), 'bass');
    const b = S.songFrames(App, sound(13, 52), 'lead');
    const loop = S.createLoop(BAR);
    loop.start(a);
    const mixer = new App.engine.FrameMixer(App.engine.mixerOptions(opts, 1));
    mixer.play([loop.frames], rate, 0);
    const twoBars = Math.round(2 * BAR * 44100 / rate);
    const left = new Float32Array(twoBars);
    const right = new Float32Array(twoBars);
    // Filled in buffers of 1,000 samples, as the page queues them; the
    // change is asked for part way through the first bar.
    for (let at = 0; at < twoBars; at += 1000) {
      if (at === 30000) loop.set(b);
      S.fill(mixer, left, right, Math.min(1000, twoBars - at), loop.beforeFrame, at);
    }
    const joined = a.slice(0, BAR).concat(b.slice(BAR, 2 * BAR));
    const offline = App.engine.renderOffline(joined, Object.assign({ rate: rate }, opts));
    expect(Array.from(left)).toEqual(Array.from(offline.left));
    expect(Array.from(right)).toEqual(Array.from(offline.right));
  });
});
