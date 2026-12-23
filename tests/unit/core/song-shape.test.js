// SPDX-License-Identifier: GPL-3.0-or-later
// The song's shape (src/core/song-shape.js; EXP-015, board desktop-216c with
// desktop-216d way 3): each frame's loudness, the 174 slices, each slice
// against its neighbours, and the scaling to heights 1 to 8, each worked by
// hand here on frames made for the test; a silent song and a very short one.
// REQ: EXP-015.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');

const App = load('src/core/song-shape.js');
const core = App.core;
const S = core.SONG_SHAPE;

// A frame: R7 the mixer (tone off bits 0 to 2, noise off bits 3 to 5), then R8 to R10.
const frame = (mixer, a, b, c) => { const f = new Uint8Array(14); f[7] = mixer; f[8] = a; f[9] = b; f[10] = c; return f; };
const TONE_A = 0b111110;           // tone on A only
const close = (a, b) => Math.abs(a - b) < 1e-12;

describe('the rule\'s numbers', () => {
  it('are the approved ones (way 3 of board desktop-216d)', () => {
    expect([S.COLUMNS, S.BUZZ, S.NEIGHBOURS, S.LOW_PERCENTILE, S.HIGH_PERCENTILE, S.POWER, S.LOWEST, S.HIGHEST])
      .toEqual([174, 0.4, 8, 3, 97, 1.2, 1, 8]);
  });
});

describe('one frame\'s loudness', () => {
  it('2^((v - 15) / 2) for a level, 0 for 0, 0.4 for the buzz, summed over the channels that sound', () => {
    expect(core.frameLoudness(frame(TONE_A, 15, 0, 0))).toBe(1);
    expect(core.frameLoudness(frame(TONE_A, 13, 0, 0))).toBe(0.5);
    expect(core.frameLoudness(frame(TONE_A, 1, 0, 0))).toBe(Math.pow(2, -7));
    expect(core.frameLoudness(frame(TONE_A, 0, 0, 0))).toBe(0);
    expect(core.frameLoudness(frame(TONE_A, 0x10, 0, 0))).toBe(0.4);
    expect(core.frameLoudness(frame(TONE_A, 0x1f, 0, 0))).toBe(0.4);
    // all three tones on: 1 + 0.5 + 0.25
    expect(core.frameLoudness(frame(0b111000, 15, 13, 11))).toBe(1.75);
  });

  it('a channel counts only while its tone or its noise is on', () => {
    expect(core.frameLoudness(frame(0b111111, 15, 15, 15))).toBe(0);
    // B's noise only (bit 4 clear), its tone off
    expect(core.frameLoudness(frame(0b101111, 15, 13, 15))).toBe(0.5);
    // C's tone only
    expect(core.frameLoudness(frame(0b111011, 15, 15, 9))).toBe(0.125);
  });
});

describe('the slices', () => {
  it('174 equal slices, each its frames\' root mean square', () => {
    // 348 frames: two a slice; slice 10 has one frame at 1 and one at 0.5
    const frames = [];
    for (let i = 0; i < 348; i++) frames.push(frame(TONE_A, 7, 0, 0));
    frames[20] = frame(TONE_A, 15, 0, 0);
    frames[21] = frame(TONE_A, 13, 0, 0);
    const r = core.shapeSlices(frames);
    expect(r.length).toBe(174);
    expect(close(r[10], Math.sqrt((1 + 0.25) / 2))).toBe(true);
    expect(close(r[9], 1 / 16)).toBe(true);
    expect(close(r[11], 1 / 16)).toBe(true);
  });

  it('an uneven split: slice i from frame floor(i x n / 174)', () => {
    // 175 frames: the last slice takes frames 173 and 174 (floor(173 x 175 / 174) = 173), every other slice one frame
    const frames = [];
    for (let i = 0; i < 175; i++) frames.push(frame(TONE_A, i === 174 ? 15 : 0, 0, 0));
    const r = core.shapeSlices(frames);
    expect(close(r[173], Math.sqrt(0.5))).toBe(true);
    expect(r[172]).toBe(0);
  });
});

describe('each slice against its neighbours', () => {
  it('less the mean of up to 8 slices either side, the slice itself not counted, fewer at the ends', () => {
    const r = new Array(174).fill(1);
    r[87] = 3;
    const d = core.shapeDifferences(r);
    expect(d[87]).toBe(2);
    // a neighbour: its 16 neighbours hold the loud one once: 1 - (15 + 3) / 16
    expect(d[86]).toBe(1 - 18 / 16);
    expect(d[95]).toBe(1 - 18 / 16);
    expect(d[96]).toBe(0);
    // the first slice: 8 neighbours, all 1
    expect(d[0]).toBe(0);
    const end = new Array(174).fill(0);
    end[0] = 9;
    const e = core.shapeDifferences(end);
    expect(e[0]).toBe(9);
    // slice 1: neighbours 0 and 2 to 9, nine of them
    expect(e[1]).toBe(-1);
    // slice 8: neighbours 0 to 7 and 9 to 16, sixteen
    expect(e[8]).toBe(-9 / 16);
    expect(e[9]).toBe(0);
  });
});

describe('the heights', () => {
  it('scaled from the 3rd to the 97th percentile, clipped, to the power 1.2, to 1 to 8', () => {
    // differences 0 to 173: the 3rd percentile is 5.19 (0.03 x 173), the 97th 167.81
    const d = Array.from({ length: 174 }, (_, i) => i);
    const h = core.shapeHeights(d);
    expect(h[0]).toBe(1);
    expect(h[5]).toBe(1);
    expect(h[173]).toBe(8);
    expect(h[168]).toBe(8);
    // 86.5 is half way: 0.5^1.2 = 0.4353, x 7 = 3.05, so 1 + 3
    expect(core.shapeHeights(d.concat([]).map((x, i) => (i === 50 ? 86.5 : x)))[50]).toBe(4);
    // 40: (40 - 5.19) / 162.62 = 0.2141, ^1.2 = 0.1574, x 7 = 1.10, so 2
    expect(h[40]).toBe(2);
    // 130: 0.7675, ^1.2 = 0.7280, x 7 = 5.10, so 6
    expect(h[130]).toBe(6);
    for (const x of h) expect(x >= 1 && x <= 8 && Number.isInteger(x)).toBe(true);
  });

  it('one loud slice in a steady song: the slice and the steady ones at the top, its neighbours at the bottom', () => {
    // differences: one of 2, sixteen of -1/8, the rest 0; the 3rd
    // percentile is -1/8 and the 97th 0, so 0 and above are 8
    const frames = [];
    for (let i = 0; i < 174 * 4; i++) frames.push(frame(TONE_A, i >= 87 * 4 && i < 88 * 4 ? 15 : 13, 0, 0));
    const h = core.songShape(frames);
    expect(h.length).toBe(174);
    for (let i = 0; i < 174; i++) expect(h[i], 'column ' + i).toBe(i !== 87 && Math.abs(i - 87) <= 8 ? 1 : 8);
  });
});

describe('a silent song, a steady one and a very short one', () => {
  it('silent: every height 1', () => {
    const frames = Array.from({ length: 1000 }, () => frame(0b111111, 0, 0, 0));
    expect(core.songShape(frames)).toEqual(new Array(174).fill(1));
    expect(core.songShape([])).toEqual(new Array(174).fill(1));
  });

  it('a steady tone: every height 1', () => {
    const frames = Array.from({ length: 5000 }, () => frame(TONE_A, 12, 0, 0));
    expect(core.songShape(frames)).toEqual(new Array(174).fill(1));
  });

  it('shorter than 174 frames: every slice still has a frame, the same frame for neighbouring slices', () => {
    // 3 frames: slices 0 to 57 frame 0, 58 to 115 frame 1, 116 to 173 frame 2
    const frames = [frame(TONE_A, 9, 0, 0), frame(TONE_A, 15, 0, 0), frame(TONE_A, 9, 0, 0)];
    const r = core.shapeSlices(frames);
    expect(r[0]).toBe(0.125);
    expect(r[57]).toBe(0.125);
    expect(r[58]).toBe(1);
    expect(r[115]).toBe(1);
    expect(r[116]).toBe(0.125);
    const h = core.songShape(frames);
    expect(h.length).toBe(174);
    // against its neighbours: the step up is highest, the slice just before it lowest,
    // the middle of each plateau (no change around it) between them
    expect(h[58]).toBe(8);
    expect(h[57]).toBe(1);
    expect(h[87]).toBe(h[0]);
    expect(h[87] > 1 && h[87] < 8).toBe(true);
    const one = core.songShape([frame(TONE_A, 15, 0, 0)]);
    expect(one).toEqual(new Array(174).fill(1));
  });
});
