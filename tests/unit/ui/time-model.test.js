// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-030, NFR-007. Seconds and bars both shown with one leading (the
// View menu's choice, else the user's default for the view: seconds first in
// Simple, bars first in Pro), the time bar's lanes (a lane a part in Simple,
// a lane a channel with noise and buzz in Pro), the whole seconds the strip
// marks, the tracker's time column with a line at each whole second, and the
// background level.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/time-model.js');
const ui = App.ui;
const core = App.core;
const m = ui.timeModel;
const near = (a, b, e) => Math.abs(a - b) <= (e === undefined ? 1e-9 : e);

function partSong(blocks, rows, bpm) {
  const s = core.createSong({ rows, speed: 6, target: { machine: 'ZX128' } });
  s.bpm = bpm;
  s.patterns = [];
  s.positions = [];
  for (let b = 0; b < blocks; b++) {
    s.patterns.push({
      name: 'B' + b, rows, channels: App.core.songChips.cellsFrom([0, 1, 2].map(() => new Array(rows).fill(null))),
      parts: {
        tune: [{ row: 0, length: 4, note: 60 }, { row: 8, length: 2, note: 62 }],
        chords: [{ row: 0, length: rows, note: 57 }],
        bass: [{ row: 4, length: 4, note: 45 }],
        drums: [{ row: 0, drum: 'kick' }, { row: 2, drum: 'hat' }]
      }
    });
    s.positions.push(b);
  }
  return s;
}

describe('time model: which time leads', () => {
  it('seconds first in Simple and bars first in Pro until the user chooses', () => {
    expect(m.leads({ view: 'simple', timeFirst: null, timeDefault: m.DEFAULTS })).toBe('seconds');
    expect(m.leads({ view: 'pro', timeFirst: null, timeDefault: m.DEFAULTS })).toBe('bars');
  });
  it('the View menu\'s choice holds for every screen, in both views', () => {
    expect(m.leads({ view: 'simple', timeFirst: 'bars', timeDefault: m.DEFAULTS })).toBe('bars');
    expect(m.leads({ view: 'pro', timeFirst: 'seconds', timeDefault: m.DEFAULTS })).toBe('seconds');
  });
  it('Settings\' own default for each view is what the menu starts from', () => {
    const d = { simple: 'bars', pro: 'seconds' };
    expect(m.leads({ view: 'simple', timeFirst: null, timeDefault: d })).toBe('bars');
    expect(m.leads({ view: 'pro', timeFirst: null, timeDefault: d })).toBe('seconds');
  });
  it('a kept value that is not one of the two is ignored', () => {
    expect(m.cleanFirst('minutes')).toBe(null);
    expect(m.cleanDefaults({ simple: 'x' })).toEqual({ simple: 'seconds', pro: 'bars' });
    expect(m.cleanDefaults(null)).toEqual({ simple: 'seconds', pro: 'bars' });
  });
});

describe('time model: both shown', () => {
  const s = partSong(1, 32, 125);
  it('a block\'s length reads seconds then bars, or bars then seconds', () => {
    const t = core.songTimes(s).blocks[0].length;
    const a = m.lengthWords(s, t, 32, 'seconds');
    expect(a.first).toBe(core.formatTime(t, 1));
    expect(a.second).toBe('2 bars');
    const b = m.lengthWords(s, t, 32, 'bars');
    expect(b.first).toBe('2 bars');
    expect(b.second).toBe(core.formatTime(t, 1));
  });
  it('one bar is "1 bar"', () => { expect(m.barsWord(s, 16)).toBe('1 bar'); });
  it('the block at 125 bpm in 4/4 with 4 rows a beat is about 3.8 s for 2 bars', () => {
    const t = core.songTimes(s).blocks[0].length;
    expect(near(t, 3.84, 0.12)).toBe(true);
  });
});

describe('time model: ticks', () => {
  it('whole seconds that fall in a stretch', () => {
    const k = m.ticks(0.5, 4.2, 1);
    expect(k.map((x) => x.second)).toEqual([1, 2, 3, 4]);
    expect(near(k[0].at, 0.5 / 3.7, 1e-9)).toBe(true);
  });
  it('a stretch with nothing in it has no marks, and a start on a whole second has one', () => {
    expect(m.ticks(1.1, 1.9, 1)).toEqual([]);
    expect(m.ticks(2, 3.5, 1).map((x) => x.second)).toEqual([2, 3]);
  });
  it('the gap widens so marks keep their room', () => {
    expect(m.tickGap(4, 800, 46)).toBe(1);
    expect(m.tickGap(160, 900, 46)).toBe(10);
    expect(m.tickGap(160, 300, 46)).toBe(30);
    expect(m.tickGap(0, 300, 46)).toBe(1);
  });
  it('touching boxes join into one run', () => {
    expect(m.runs([{ a: 4, b: 6 }, { a: 0, b: 2 }, { a: 2, b: 3 }], 0)).toEqual([{ a: 0, b: 3 }, { a: 4, b: 6 }]);
  });
});

describe('time model: the lanes', () => {
  const s = partSong(2, 32, 125);
  const times = core.songTimes(s);
  it('Simple: one lane a part, in the song\'s order of parts', () => {
    const lanes = m.blockLanes(s, times, 0, 'parts');
    expect(lanes.map((l) => l.key)).toEqual(['tune', 'chords', 'bass', 'drums']);
    expect(lanes[0].boxes.length).toBe(2);
    expect(lanes[1].boxes.length).toBe(1);
    expect(lanes[3].boxes.length).toBe(2);
  });
  it('a box starts where its note does, in the song\'s real seconds', () => {
    const lanes = m.blockLanes(s, times, 1, 'parts');
    const tune = lanes[0].boxes[0];
    expect(near(tune.a, times.blocks[1].start)).toBe(true);
    expect(near(tune.b, times.blocks[1].start + core.secondsOfRows(times, 1, 0, 4))).toBe(true);
    expect(tune.row).toBe(0);
    expect(tune.length).toBe(4);
  });
  it('a drum hit is one step long', () => {
    const lanes = m.blockLanes(s, times, 0, 'parts');
    expect(lanes[3].boxes[0].length).toBe(1);
  });
  it('the whole song\'s lanes hold every block\'s boxes, each marked with its block', () => {
    const lanes = m.songLanes(s, times, 'parts');
    expect(lanes[0].boxes.length).toBe(4);
    expect(lanes[0].boxes.map((b) => b.block)).toEqual([0, 0, 1, 1]);
    for (let i = 1; i < lanes[0].boxes.length; i++) expect(lanes[0].boxes[i].a >= lanes[0].boxes[i - 1].a).toBe(true);
  });
  it('a block with no notes has empty lanes', () => {
    const e = core.createSong({ rows: 16 });
    const t = core.songTimes(e);
    m.blockLanes(e, t, 0, 'parts').forEach((l) => expect(l.boxes).toEqual([]));
  });
});

describe('time model: Pro lanes from cells', () => {
  function cellSong() {
    const s = core.createSong({ rows: 16, speed: 6, target: { machine: 'PENTAGON' } });
    s.samples = [{ name: 'a', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] },
      { name: 'n', loop: 0, frames: [{ tone: false, noise: true, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }];
    const ch = [0, 1, 2].map(() => new Array(16).fill(null));
    ch[0][0] = { note: 48, sample: 0 };
    ch[0][6] = { note: 'off' };
    ch[1][4] = { note: 50, sample: 1 };
    ch[2][2] = { note: 52, sample: 0, envelope: 9 };
    s.patterns = [{ rows: 16, channels: App.core.songChips.cellsFrom(ch) }];
    s.positions = [0];
    return s;
  }
  it('a note lasts to the next note, a note off or the block\'s end', () => {
    const s = cellSong();
    const lanes = m.blockLanes(s, core.songTimes(s), 0, 'channels');
    expect(lanes.map((l) => l.key)).toEqual(['channel-0', 'channel-1', 'channel-2', 'noise', 'buzz']);
    expect(lanes[0].boxes).toEqual([{ a: 0, b: core.songTimes(s).blocks[0].start + core.timeInBlock(core.songTimes(s), 0, 6), row: 0, length: 6 }]);
    expect(lanes[1].boxes[0].length).toBe(12);
    expect(lanes[2].boxes[0].row).toBe(2);
  });
  it('the noise lane is where a sound with noise plays and the buzz lane where the envelope is on', () => {
    const s = cellSong();
    const lanes = m.blockLanes(s, core.songTimes(s), 0, 'channels');
    const noise = lanes[3].boxes;
    expect(noise.length).toBe(1);
    expect(noise[0].row).toBe(4);
    expect(noise[0].length).toBe(12);
    const buzz = lanes[4].boxes;
    expect(buzz[0].row).toBe(2);
  });
});

describe('time model: the tracker\'s time column', () => {
  const s = partSong(1, 32, 125);
  const times = core.songTimes(s);
  const tt = m.trackerTimes(s, times, 0);
  it('every row has the second it plays at, rising', () => {
    expect(tt.rows.length).toBe(32);
    expect(tt.rows[0].time).toBe(0);
    for (let i = 1; i < tt.rows.length; i++) expect(tt.rows[i].time > tt.rows[i - 1].time).toBe(true);
    expect(near(tt.rows[5].time, core.timeInBlock(times, 0, 5))).toBe(true);
  });
  it('a line falls on the first row at or after each whole second, and on none other', () => {
    const lines = tt.rows.filter((r) => r.line);
    expect(lines.length > 0).toBe(true);
    lines.forEach((r, i) => {
      const second = Math.floor(r.time + 1e-9);
      expect(r.time >= second - 1e-9).toBe(true);
      if (r.row > 0) expect(tt.rows[r.row - 1].time < second - 1e-9).toBe(true);
      if (i) expect(r.second > lines[i - 1].second).toBe(true);
    });
    // 3.84 s in 32 rows: lines at 0, 1, 2 and 3
    expect(lines.map((r) => r.second)).toEqual([0, 1, 2, 3]);
  });
  it('the lines come from the song\'s real tempo: a slower tempo has fewer', () => {
    const slow = partSong(1, 32, 60);
    const t2 = m.trackerTimes(slow, core.songTimes(slow), 0);
    expect(t2.rows.filter((r) => r.line).length > lines(tt)).toBe(true);
    function lines(x) { return x.rows.filter((r) => r.line).length; }
  });
  it('a block that starts later in the song counts from the song\'s start', () => {
    const two = partSong(2, 32, 125);
    const t2 = core.songTimes(two);
    const x = m.trackerTimes(two, t2, 1);
    expect(near(x.rows[0].time, t2.blocks[1].start)).toBe(true);
  });
});

describe('time model: the background level', () => {
  it('stays between its least and 100', () => {
    expect(m.cleanLevel(5)).toBe(m.LEVEL_MIN);
    expect(m.cleanLevel(250)).toBe(100);
    expect(m.cleanLevel('x')).toBe(m.LEVEL_DEFAULT);
    expect(m.cleanLevel(55.4)).toBe(55);
  });
});
