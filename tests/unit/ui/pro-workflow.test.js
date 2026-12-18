// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-023. Pro workflow, apart from the page: Fade in and Fade out on
// a selection (volumes stepped over the rows, one undo step), swap with the
// channel on the left or right, and magic paste (an empty copied cell never
// overwrites).
'use strict';
const { describe, it, expect, load, gridOf } = require('../../helpers/harness.js');
const App = load('src/ui/frame.js');
load('src/ui/tracker.js');
const { tracker } = App.ui;
const { createSong, validateSong } = App.core;

function song() {
  const s = createSong({ rows: 8, speed: 6 });
  const ch = App.core.positionCells(s.patterns[0]);
  for (let r = 0; r < 8; r++) ch[0][r] = { note: 60 + r, sample: 0 };
  ch[1][2] = { note: 48, sample: 0, volume: 9 };
  ch[2][3] = { note: 50, sample: 0 };
  expect(validateSong(s).errors).toEqual([]);
  return s;
}
const vols = (p, c) => App.core.positionCells(p)[c].map((x) => (x && x.volume !== undefined ? x.volume : null));

describe('Fade in and Fade out', () => {
  it('Fade in steps the volume up over the chosen rows, from the quietest to the loudest', () => {
    const s = song();
    const p = s.patterns[0];
    expect(tracker.fadeBlock(gridOf(p), { row: 0, channel: 0 }, { row: 7, channel: 0 }, 'in')).toBeGreaterThan(0);
    const v = vols(p, 0);
    expect(v[0]).toBe(1);
    expect(v[7]).toBe(15);
    // Each written volume is above the one before: a ramp in steps.
    const written = v.filter((x) => x !== null);
    expect(written).toEqual(written.slice().sort((a, b) => a - b));
    expect(new Set(written).size).toBe(written.length);
    expect(validateSong(s).errors).toEqual([]);
  });

  it('Fade out steps the volume down, from the loudest to the quietest', () => {
    const s = song();
    const p = s.patterns[0];
    tracker.fadeBlock(gridOf(p), { row: 0, channel: 0 }, { row: 7, channel: 0 }, 'out');
    const v = vols(p, 0);
    expect(v[0]).toBe(15);
    expect(v[7]).toBe(1);
    const written = v.filter((x) => x !== null);
    expect(written).toEqual(written.slice().sort((a, b) => b - a));
  });

  it('only the chosen rows and channels change, and the notes stay', () => {
    const s = song();
    const p = s.patterns[0];
    const before = JSON.stringify(p.channels['1B']);
    tracker.fadeBlock(gridOf(p), { row: 2, channel: 0 }, { row: 5, channel: 0 }, 'out');
    expect(vols(p, 0).slice(0, 2)).toEqual([null, null]);
    expect(vols(p, 0).slice(6)).toEqual([null, null]);
    expect(p.channels['1A'].map((x) => x.note)).toEqual([60, 61, 62, 63, 64, 65, 66, 67]);
    expect(JSON.stringify(p.channels['1B'])).toBe(before);
  });

  it('a block over several channels fades each one', () => {
    const s = song();
    const p = s.patterns[0];
    tracker.fadeBlock(gridOf(p), { row: 0, channel: 0 }, { row: 7, channel: 2 }, 'in');
    for (const c of [0, 1, 2]) {
      expect(vols(p, c)[0]).toBe(1);
      expect(vols(p, c)[7]).toBe(15);
    }
  });

  it('one row is the loudest for Fade in and the quietest for Fade out; empty cells hold the volume alone', () => {
    const s = song();
    const p = s.patterns[0];
    tracker.fadeBlock(gridOf(p), { row: 1, channel: 2 }, { row: 1, channel: 2 }, 'in');
    expect(p.channels['1C'][1]).toEqual({ volume: 15 });
    tracker.fadeBlock(gridOf(p), { row: 1, channel: 2 }, { row: 1, channel: 2 }, 'out');
    expect(p.channels['1C'][1]).toEqual({ volume: 1 });
  });

  it('a fade over rows that already hold another ramp replaces it', () => {
    const s = song();
    const p = s.patterns[0];
    tracker.fadeBlock(gridOf(p), { row: 0, channel: 0 }, { row: 7, channel: 0 }, 'in');
    tracker.fadeBlock(gridOf(p), { row: 0, channel: 0 }, { row: 7, channel: 0 }, 'out');
    const written = vols(p, 0).filter((x) => x !== null);
    expect(written[0]).toBe(15);
    expect(written[written.length - 1]).toBe(1);
  });

  it('a fade changes nothing when there is nothing to change, and says so', () => {
    const s = song();
    const p = s.patterns[0];
    expect(tracker.fadeBlock(gridOf(p), { row: 0, channel: 0 }, { row: 7, channel: 0 }, 'sideways')).toBe(0);
  });
});

describe('Swap channels', () => {
  it('swaps a channel with its neighbour, the whole pattern', () => {
    const s = song();
    const p = s.patterns[0];
    const a = JSON.stringify(p.channels['1A']), b = JSON.stringify(p.channels['1B']);
    expect(tracker.swapChannels(gridOf(p), 0, 1)).toBe(true);
    expect(JSON.stringify(p.channels['1A'])).toBe(b);
    expect(JSON.stringify(p.channels['1B'])).toBe(a);
  });

  it('is its own undo, and refuses a channel that is not there', () => {
    const s = song();
    const p = s.patterns[0];
    const before = JSON.stringify(App.core.positionCells(p));
    tracker.swapChannels(gridOf(p), 1, 2);
    tracker.swapChannels(gridOf(p), 1, 2);
    expect(JSON.stringify(App.core.positionCells(p))).toBe(before);
    expect(tracker.swapChannels(gridOf(p), 2, 3)).toBe(false);
    expect(tracker.swapChannels(gridOf(p), -1, 0)).toBe(false);
    expect(tracker.swapChannels(gridOf(p), 1, 1)).toBe(false);
  });

  it('two empty channels are not a change', () => {
    const s = createSong({ rows: 4, speed: 6 });
    expect(tracker.swapChannels(gridOf(s.patterns[0]), 0, 1)).toBe(false);
  });
});

describe('Magic paste: an empty copied cell leaves the cell it lands on alone', () => {
  it('merge keeps what is there under an empty cell, and a full cell goes over it', () => {
    const s = song();
    const p = s.patterns[0];
    const block = { rows: 3, channels: [[{ note: 70, sample: 0 }, null, { note: 72, sample: 0 }]] };
    const r = tracker.pasteBlock(gridOf(p), block, { row: 0, channel: 0 }, { samples: 1, ornaments: 1 }, true);
    expect(r.changed).toBe(true);
    expect(p.channels['1A'].slice(0, 3).map((x) => x.note)).toEqual([70, 61, 72]);
    const plain = song().patterns[0];
    tracker.pasteBlock(gridOf(plain), block, { row: 0, channel: 0 }, { samples: 1, ornaments: 1 }, false);
    expect(plain.channels['1A'][1]).toBe(null);
  });
});
