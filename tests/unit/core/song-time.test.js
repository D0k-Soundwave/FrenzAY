// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-030, ENG-011. The song's time: the second each row plays at, from
// the song's real tempo and its machine's real frame rate, for every machine
// that plays today, plain speeds, true tempos (two speeds in a repeating
// order), a speed or tempo change on a step, a tempo carried across blocks,
// and the loop's own start and end.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/core/song-time.js');
const core = App.core;

function song(opts, blocks) {
  const s = core.createSong(opts);
  const n = blocks || 1;
  s.patterns = [];
  s.positions = [];
  for (let b = 0; b < n; b++) {
    s.patterns.push({ rows: s.patterns.length === 0 ? (opts.rows || 16) : (opts.rows || 16), channels: App.core.songChips.cellsFrom([0, 1, 2].map(() => new Array(opts.rows || 16).fill(null))) });
    s.positions.push(b);
  }
  return s;
}
const near = (a, b, e) => Math.abs(a - b) <= (e === undefined ? 1e-9 : e);

describe('song time: plain speeds on every machine', () => {
  const machines = core.machines.listed().filter((m) => m.live);
  it('has machines to test', () => { expect(machines.length > 0).toBe(true); });
  machines.forEach((m) => {
    it(m.id + ': 16 rows at speed 6 take 96 frames of the machine frame rate', () => {
      const s = song({ rows: 16, speed: 6, target: { machine: m.id } }, 2);
      const t = core.songTimes(s);
      const rate = core.rateOf(s);
      expect(t.rate).toBe(rate);
      expect(t.frames).toBe(192);
      expect(near(t.seconds, 192 / rate)).toBe(true);
      expect(near(t.blocks[1].start, 96 / rate)).toBe(true);
      expect(near(t.blocks[0].length, 96 / rate)).toBe(true);
    });
  });
  it('a 50.02 Hz machine and a 48.83 Hz machine give different times for the same speeds', () => {
    const a = core.songTimes(song({ rows: 16, speed: 6, target: { machine: 'ZX128' } }));
    const b = core.songTimes(song({ rows: 16, speed: 6, target: { machine: 'PENTAGON' } }));
    expect(a.seconds === b.seconds).toBe(false);
  });
});

describe('song time: tempo', () => {
  it('a true tempo plays at the tempo the song says, to within the tempo error', () => {
    const s = song({ rows: 16, speed: 6, target: { machine: 'ZX128' } }, 2);
    s.bpm = 125;
    const t = core.songTimes(s);
    // 125 beats a minute at 4 rows a beat: 8.333 rows a second; 32 rows
    const want = 32 / (125 * 4 / 60);
    expect(Math.abs(t.seconds - want) / want < 0.01).toBe(true);
  });
  it('a speed change on a step changes the rows after it and carries into the next block', () => {
    const s = song({ rows: 8, speed: 4, target: { machine: 'ZX128' } }, 2);
    s.patterns[0].channels['1A'][4] = { effects: [{ type: 'speed', frames: 8 }] };
    const t = core.songTimes(s);
    expect(t.blocks[0].rowFrames.slice(0, 6)).toEqual([0, 4, 8, 12, 16, 24]);
    expect(t.blocks[0].endFrame).toBe(16 + 4 * 8);
    // the second block plays at the speed the first ended on
    expect(t.blocks[1].endFrame - t.blocks[1].startFrame).toBe(8 * 8);
  });
  it('rows are in order and every row has at least one frame', () => {
    const s = song({ rows: 32, speed: 6 }, 3);
    s.bpm = 133;
    const t = core.songTimes(s);
    t.blocks.forEach((b) => {
      expect(b.rowFrames.length).toBe(b.rows + 1);
      for (let i = 1; i < b.rowFrames.length; i++) expect(b.rowFrames[i] > b.rowFrames[i - 1]).toBe(true);
    });
    expect(t.blocks[1].startFrame).toBe(t.blocks[0].endFrame);
  });
});

describe('song time: places and times', () => {
  const s = song({ rows: 16, speed: 6, target: { machine: 'ZX128' } }, 3);
  const t = core.songTimes(s);
  const rate = core.rateOf(s);
  it('timeOfRow counts from the song start, timeInBlock from the block', () => {
    expect(near(core.timeOfRow(t, 1, 4), (96 + 24) / rate)).toBe(true);
    expect(near(core.timeInBlock(t, 1, 4), 24 / rate)).toBe(true);
    expect(near(core.timeOfRow(t, 0, 0.5), 3 / rate)).toBe(true);
  });
  it('timeOfRow clamps to the block and a place past the song is its end', () => {
    expect(near(core.timeOfRow(t, 0, 99), 96 / rate)).toBe(true);
    expect(near(core.timeOfRow(t, 3, 0), t.seconds)).toBe(true);
  });
  it('rowOfTime is the inverse of timeOfRow', () => {
    [[0, 0], [0, 7], [1, 3.5], [2, 15]].forEach((p) => {
      const back = core.rowOfTime(t, core.timeOfRow(t, p[0], p[1]));
      expect(back.position).toBe(p[0]);
      expect(near(back.row, p[1], 1e-6)).toBe(true);
    });
    const end = core.rowOfTime(t, 9999);
    expect(end.position).toBe(2);
    expect(end.row).toBe(16);
    expect(core.rowOfTime(t, -3).row).toBe(0);
  });
  it('secondsOfRows is the time between two rows', () => {
    expect(near(core.secondsOfRows(t, 0, 2, 5), 18 / rate)).toBe(true);
  });
});

describe('song time: loops', () => {
  it('the loop start and end are times in the song', () => {
    const s = song({ rows: 16, speed: 6, target: { machine: 'ZX128' } }, 3);
    s.loopPosition = 1;
    s.loopEnd = { position: 2, row: 8 };
    const t = core.songTimes(s);
    const rate = core.rateOf(s);
    expect(near(t.loop.start, 96 / rate)).toBe(true);
    expect(near(t.loop.end, (192 + 48) / rate)).toBe(true);
  });
  it('a song with no loop set loops the whole song', () => {
    const s = song({ rows: 16, speed: 6 }, 2);
    const t = core.songTimes(s);
    expect(t.loop.start).toBe(0);
    expect(near(t.loop.end, t.seconds)).toBe(true);
  });
});

describe('song time: words', () => {
  it('formatTime floors, never reading later than the time is', () => {
    expect(core.formatTime(12.85, 1)).toBe('0:12.8');
    expect(core.formatTime(12.949, 2)).toBe('0:12.94');
    expect(core.formatTime(0, 1)).toBe('0:00.0');
    expect(core.formatTime(161.3, 0)).toBe('2:41');
    expect(core.formatTime(3.8, 1)).toBe('0:03.8');
    expect(core.formatTime(0.3, 1)).toBe('0:00.3');
  });
  it('formatLength reads a short length in seconds and a long one as a time', () => {
    expect(core.formatLength(0.4)).toBe('0.4 s');
    expect(core.formatLength(12.84)).toBe('12.8 s');
    expect(core.formatLength(65.3)).toBe('1:05.3');
  });
  it('barsOf counts rows in bars of the song\'s own length', () => {
    const s = song({ rows: 16, speed: 6 });
    expect(core.barsOf(s, 32)).toBe(2);
    expect(core.barsOf(s, 40)).toBe(2.5);
  });
});
