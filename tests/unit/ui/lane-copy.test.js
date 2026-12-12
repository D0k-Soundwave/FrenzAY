// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-026, SND-027. Copy lane and Paste lane (interaction.md section 2, the sound editors' step menu; words
// help text lane.copy, lane.paste): a whole lane copied from one sound puts itself in place of the same lane of
// another, in the Lanes view (its steps, loop and hold) and in the Draw view (its value on every frame). Between the
// two views only the loudness lane goes across: both count it 0 to 15 on every frame; their pitch and hiss lanes
// count differently (the Draw view's pitch -16 to 16 a frame, the Lanes view's a period change that can keep adding).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/formats/compact.js');
load('src/ui/sound-lanes-model.js');
const App = load('src/ui/instrument-model.js');
const ui = App.ui;

const frames = (vols, pitch) => vols.map((v, i) => ({ volume: v, pitch: pitch ? pitch[i] : 0, noiseOffset: 0, tone: true, noise: false, env: false }));

describe('Copy lane and Paste lane in the Lanes view', () => {
  const m = () => ui.soundLanesModel;
  it('the copy holds the whole lane; it pastes in place of the same lane, loop and hold kept', () => {
    const lane = { steps: [{ volume: 15 }, { volume: 12 }, { volume: 9 }], loop: 1 };
    const c = m().laneClip('volume', lane);
    expect(c.lane).toBe('volume');
    expect(c.from).toBe('lanes');
    expect(c.values).toEqual([15, 12, 9]);
    const other = { steps: [{ volume: 3 }], loop: 0 };
    expect(m().pastedLane('volume', other, c)).toEqual({ steps: [{ volume: 15 }, { volume: 12 }, { volume: 9 }], loop: 1 });
    const held = m().laneClip('pitch', { steps: [0, 4, 7], loop: 0, hold: true });
    expect(m().pastedLane('pitch', { steps: [0], loop: 0 }, held)).toEqual({ steps: [0, 4, 7], loop: 0, hold: true });
  });
  it('a lane of another kind does not paste; the copy is not changed by the paste', () => {
    const c = m().laneClip('pitch', { steps: [0, 4, 7], loop: 0 });
    expect(m().pastedLane('noise', { steps: [0], loop: 0 }, c)).toBe(null);
    const got = m().pastedLane('pitch', { steps: [0], loop: 0 }, c);
    got.steps[0] = 99;
    expect(c.steps[0]).toBe(0);
  });
  it('the Draw view\'s loudness lane pastes into the Lanes view\'s, a step a frame; its other lanes do not', () => {
    expect(m().pastedLane('volume', { steps: [{ volume: 1 }], loop: 0 }, { lane: 'volume', from: 'draw', values: [15, 20, 3], loop: 2 }))
      .toEqual({ steps: [{ volume: 15 }, { volume: 15 }, { volume: 3 }], loop: 2 });
    expect(m().pastedLane('pitch', { steps: [0], loop: 0 }, { lane: 'pitch', from: 'draw', values: [1, 2], loop: 0 })).toBe(null);
  });
});

describe('Copy lane and Paste lane in the Draw view', () => {
  const m = () => ui.instrumentModel;
  it('the copy holds the lane\'s value on every frame and the loop', () => {
    const s = { frames: frames([15, 12, 9, 6], [0, 1, 2, 3]), loop: 2 };
    expect(m().laneClip(s, 'volume')).toEqual({ lane: 'volume', from: 'draw', values: [15, 12, 9, 6], loop: 2 });
    expect(m().laneClip(s, 'pitch').values).toEqual([0, 1, 2, 3]);
    expect(m().laneClip(s, 'mix').values[0]).toEqual({ tone: true, noise: false, env: false });
  });
  it('pastes in place of the same lane frame by frame: a shorter sound keeps what fits, a longer one keeps the rest', () => {
    const from = m().laneClip({ frames: frames([15, 12, 9, 6]), loop: 0 }, 'volume');
    const short = { frames: frames([1, 1]), loop: 0 };
    expect(m().pasteLane(short, 'volume', from)).toBe(true);
    expect(short.frames.map((f) => f.volume)).toEqual([15, 12]);
    const long = { frames: frames([1, 1, 1, 1, 1, 1]), loop: 0 };
    expect(m().pasteLane(long, 'volume', from)).toBe(true);
    expect(long.frames.map((f) => f.volume)).toEqual([15, 12, 9, 6, 1, 1]);
    expect(m().pasteLane(long, 'volume', from)).toBe(false);
  });
  it('only into the same lane; the Lanes view\'s loudness comes across, a frame a step', () => {
    const s = { frames: frames([1, 1, 1]), loop: 0 };
    expect(m().pasteLane(s, 'pitch', m().laneClip({ frames: frames([5]), loop: 0 }, 'volume'))).toBe(false);
    expect(m().pasteLane(s, 'volume', ui.soundLanesModel.laneClip('volume', { steps: [{ volume: 15 }, { volume: 7 }], loop: 0 }))).toBe(true);
    expect(s.frames.map((f) => f.volume)).toEqual([15, 7, 1]);
    expect(m().pasteLane(s, 'pitch', ui.soundLanesModel.laneClip('pitch', { steps: [3, 4], loop: 0 }))).toBe(false);
  });
  it('the menu words are the help text\'s', () => {
    expect(ui.t('lane.copy')).toBe('Copy lane');
    expect(ui.t('lane.paste')).toBe('Paste lane');
  });
});

// A run (not a whole lane) between the two views: only the loudness means the same in both, so a Draw view run
// pastes into the Lanes view's loudness lane, and a run of that lane pastes into the Draw view as new frames.
describe('a run pasted between the Draw view and the Lanes view', () => {
  it('a Draw view run becomes loudness steps, a frame a step; slides and the other lanes stay behind', () => {
    const got = ui.soundLanesModel.stepsOfFrames(frames([15, 9, 3], [2, -4, 7]));
    expect(got).toEqual([{ volume: 15 }, { volume: 9 }, { volume: 3 }]);
    expect(ui.soundLanesModel.stepsOfFrames([{ volume: 22 }, { volume: -1 }, {}])).toEqual([{ volume: 15 }, { volume: 0 }, { volume: 0 }]);
  });
  it('the Lanes view\'s loudness run becomes frames like the frame before the place they go, each with its loudness', () => {
    const s = { frames: frames([15, 14, 13], [0, 5, 9]), loop: 0 };
    s.frames[1].noise = true;
    const made = ui.instrumentModel.framesOfLoudness(s, 2, [{ volume: 8 }, { volume: 6, slide: 1 }]);
    expect(made.map((f) => f.volume)).toEqual([8, 6]);
    // Like frame 1, the one before frame 2: its pitch and its switches.
    expect(made.map((f) => f.pitch)).toEqual([5, 5]);
    expect(made.every((f) => f.noise === true && f.tone === true)).toBe(true);
    // Not the same objects as the frame copied.
    made[0].pitch = 1;
    expect(s.frames[1].pitch).toBe(5);
  });
  it('at the start of a sound the new frames are like its first frame; with no frames, a plain tone frame', () => {
    const s = { frames: frames([15, 14], [3, 0]), loop: 0 };
    expect(ui.instrumentModel.framesOfLoudness(s, 0, [{ volume: 4 }]).map((f) => [f.volume, f.pitch])).toEqual([[4, 3]]);
    const none = ui.instrumentModel.framesOfLoudness({ frames: [], loop: 0 }, 0, [{ volume: 9 }]);
    expect(none.length).toBe(1);
    expect(none[0].volume).toBe(9);
    expect(none[0].tone).toBe(true);
  });
});
