// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: ENG-001, ENG-007, NFR-008. The offline renderer in steps: the same
// samples as the one-call render, handed back every RENDER_BLOCK samples,
// so a page working through a long analysis can answer a click between them;
// each block starts a step of its own, whatever ran before the render.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/engine/render.js');
const E = App.engine;
const { toneFrame, randomFrames } = require('../../helpers/frames.js');

const opts = { clock: 1773400, sampleRate: 44100, rate: 50, chipType: 'AY', stereo: 'MONO' };
// Drives the steps to the end: -> { value, yields }
function drive(steps) {
  let yields = 0;
  let r = steps.next();
  while (!r.done) { yields++; r = steps.next(); }
  return { value: r.value, yields };
}

describe('render in steps', () => {
  it('gives the same samples as the one-call render, sample for sample', () => {
    const frames = randomFrames(120, 7);
    const one = E.renderOffline(frames, opts);
    const got = drive(E.renderOfflineSteps(frames, opts)).value;
    expect(got.left.length).toBe(one.left.length);
    expect(Array.from(got.left)).toEqual(Array.from(one.left));
    expect(Array.from(got.right)).toEqual(Array.from(one.right));
    expect(got.sampleRate).toBe(44100);
  });
  it('hands back before each block of RENDER_BLOCK samples, and not more often', () => {
    const frames = Array.from({ length: 100 }, () => toneFrame(252));
    const total = Math.round(100 * 44100 / 50);
    const { yields } = drive(E.renderOfflineSteps(frames, opts));
    expect(E.RENDER_BLOCK > 0).toBe(true);
    expect(yields).toBe(Math.ceil(total / E.RENDER_BLOCK));
  });
  it('a render shorter than a block is one block, handed back before it', () => {
    const frames = [toneFrame(252)];
    // One frame at 50 a second is 882 samples.
    expect(drive(E.renderOfflineSteps(frames, opts)).yields).toBe(1);
  });
  it('checks its input as the one-call render does', () => {
    expect(() => E.renderOfflineSteps([[1, 2]], opts).next()).toThrow(/14 register values/);
  });
});
