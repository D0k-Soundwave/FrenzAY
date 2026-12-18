// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-027, EDT-021. Drawing on the Switches and Buzz shape strips, the straight-line tool, loop numbers
// that count from 1 as the boards print them, and deleting and duplicating a move.
//
// Figures: a move is numbered 01 to FF, so at most 255 [P: docs/design/pro-grid.md 6]; the shape strip's
// "none" band is the lowest 15% of its height [A: a reading of the board, the strip has no written rule].
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/formats/compact.js');
const App = load('src/ui/sound-lanes-model.js');
const M = App.ui.soundLanesModel;

const sw = (...k) => { const o = {}; k.forEach((x) => { o[x] = true; }); return o; };

describe('loop numbers count from 1', () => {
  it('shows the step the lane loops back to, the first step being 1; a held lane has none', () => {
    expect(M.loopNumber({ steps: [1, 2, 3], loop: 2 })).toBe(3);
    expect(M.loopNumber({ steps: [1, 2, 3], loop: 0 })).toBe(1);
    expect(M.loopNumber({ steps: [1, 2, 3], hold: true })).toBe(null);
    expect(M.fromLoopNumber({ steps: [1, 2, 3], loop: 0 }, 3)).toEqual({ steps: [1, 2, 3], loop: 2 });
    expect(M.fromLoopNumber({ steps: [1, 2, 3], loop: 0 }, 9)).toEqual({ steps: [1, 2, 3], loop: 2 });
    expect(M.fromLoopNumber({ steps: [1, 2, 3], loop: 1 }, 0)).toEqual({ steps: [1, 2, 3], loop: 0 });
  });
});

describe('drawing on the Switches strip', () => {
  it('finds the switch row from the height: tone on top, then noise, then buzz', () => {
    expect(M.switchAt(0.05)).toBe('tone');
    expect(M.switchAt(0.5)).toBe('noise');
    expect(M.switchAt(0.95)).toBe('buzz');
  });
  it('sets one switch of one step on or off and leaves the others alone', () => {
    const lane = { steps: [sw('tone'), sw('tone', 'buzz')], hold: true };
    const a = M.setSwitch(lane, 0, 'noise', true);
    expect(a.steps[0]).toEqual(sw('tone', 'noise'));
    expect(a.steps[1]).toEqual(sw('tone', 'buzz'));
    expect(lane.steps[0]).toEqual(sw('tone'));
    const b = M.setSwitch(a, 1, 'buzz', false);
    expect(b.steps[1]).toEqual(sw('tone'));
    expect(M.setSwitch(b, 1, 'buzz', false)).toBe(null);
  });
});

describe('drawing on the Buzz shape strip', () => {
  it('maps the height to a shape 0 to 15, the lowest band to none', () => {
    expect(M.shapeAt(0)).toBe(15);
    expect(M.shapeAt(0.5)).toBe(8);
    expect(M.shapeAt(0.84)).toBe(2);
    expect(M.shapeAt(0.9)).toBe(null);
    expect(M.shapeAt(1)).toBe(null);
  });
});

describe('the straight-line tool', () => {
  it('gives the height at each step between two pressed points, either way round', () => {
    expect(M.lineAt({ f: 2, y: 0 }, { f: 6, y: 1 }, 2)).toBe(0);
    expect(M.lineAt({ f: 2, y: 0 }, { f: 6, y: 1 }, 4)).toBe(0.5);
    expect(M.lineAt({ f: 2, y: 0 }, { f: 6, y: 1 }, 6)).toBe(1);
    expect(M.lineAt({ f: 6, y: 1 }, { f: 2, y: 0 }, 4)).toBe(0.5);
    expect(M.lineAt({ f: 3, y: 0.2 }, { f: 3, y: 0.8 }, 3)).toBe(0.8);
  });
});

describe('deleting and duplicating a move', () => {
  const song = () => ({
    moves: [{ name: 'A', steps: [0, 1], loop: 0 }, { name: 'B', steps: [0, 2], loop: 0 }, { name: 'C', steps: [0, 3], hold: true }],
    patterns: [{ channels: App.core.songChips.cellsFrom([[{ note: 60, effects: [{ type: 'move', frames: 2, move: 1 }] }, { effects: [{ type: 'buzzMove', frames: 3, move: 2 }] }, { effects: [{ type: 'move', frames: 1, move: 3 }, { type: 'vibrato', frames: 2, depth: 4 }] }]]) }]
  });
  it('duplicates at the end under a new number and leaves the others as they are', () => {
    const s = song();
    const n = M.duplicateMove(s, 1, 'B copy');
    expect(n).toBe(3);
    expect(s.moves.length).toBe(4);
    expect(s.moves[3]).toEqual({ name: 'B copy', steps: [0, 2], loop: 0 });
    expect(s.moves[3].steps).not.toBe(s.moves[1].steps);
    expect(s.patterns[0].channels['1A'][1].effects[0].move).toBe(2);
  });
  it('refuses a 256th move', () => {
    const s = { moves: [], patterns: [] };
    for (let i = 0; i < 255; i++) s.moves.push({ name: '', steps: [0], hold: true });
    expect(M.duplicateMove(s, 0, '')).toBe(-1);
    expect(s.moves.length).toBe(255);
  });
  it('deletes one, shifts the later numbers down and makes the cells that used it stop (00)', () => {
    const s = song();
    const out = M.deleteMove(s, 1);
    expect(s.moves.map((m) => m.name)).toEqual(['A', 'C']);
    expect(out.stopped).toBe(1);
    const ch = s.patterns[0].channels['1A'];
    expect(ch[0].effects[0].move).toBe(1);
    expect(ch[1].effects[0]).toEqual({ type: 'buzzMove', frames: 3, move: 0 });
    expect(ch[2].effects[0].move).toBe(2);
    expect(ch[2].effects[1]).toEqual({ type: 'vibrato', frames: 2, depth: 4 });
  });
});
