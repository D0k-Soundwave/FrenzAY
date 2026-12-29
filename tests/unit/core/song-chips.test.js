// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: ENG-016. The song accessors (the foundation's song model): one place
// answers "which chips and channels does this song have, and where is
// channel n" for every caller.
//   A song's channels are numbered from 0, three to a chip, in chip order:
//     channel n is channel n mod 3 of chip n div 3 (the position rule).
//     That rule lives in core.songChips alone; every other file asks it.
//   A one-chip song has chip 0 and channels 0, 1 and 2, as today.
//   A two-chip song's channels 3, 4 and 5 are chip 1's.
//   A channel the song does not have is refused, never guessed.
//   The project file names each channel by its address (FMT-030): a saved
//     two-chip song reads back with the same chips and channels.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/core/project.js');
load('src/core/sequencer.js');
const core = App.core;
const S = core.songChips;

const songOf = (chips) => core.createSong({ target: { machine: 'ZX128', chips } });

describe('the song accessors: a one-chip song, as today', () => {
  const song = songOf(1);
  it('has one chip, its kind, clock and stereo layout from the song target', () => {
    expect(S.chipCount(song)).toBe(1);
    expect(S.chips(song)).toEqual([{ index: 0, kind: song.target.chipType[0], clock: song.target.clock, stereo: song.target.stereo }]);
  });
  it('has three channels, all on chip 0, in order', () => {
    expect(S.CHANNELS).toBe(3);
    expect(S.channelCount(song)).toBe(3);
    expect(S.channels(song)).toEqual([
      { index: 0, chip: 0, channel: 0, kind: 'tone' },
      { index: 1, chip: 0, channel: 1, kind: 'tone' },
      { index: 2, chip: 0, channel: 2, kind: 'tone' }
    ]);
    expect(S.channels(song).length).toBe(App.core.positionCells(song.patterns[0]).length);
  });
  it('finds channel n on its chip', () => {
    expect(S.channel(song, 2)).toEqual({ index: 2, chip: 0, channel: 2, kind: 'tone' });
    expect(S.has(song, 0)).toBe(true);
  });
});

describe('the song accessors: a two-chip song', () => {
  const song = songOf(2);
  it('has two chips and six channels; channels 3 to 5 are chip 1', () => {
    expect(S.chipCount(song)).toBe(2);
    expect(S.chips(song).map((c) => c.index)).toEqual([0, 1]);
    expect(S.channelCount(song)).toBe(6);
    expect(S.channels(song).map((c) => [c.chip, c.channel])).toEqual([[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]]);
    expect(S.channel(song, 4)).toEqual({ index: 4, chip: 1, channel: 1, kind: 'tone' });
    expect(App.core.positionCells(song.patterns[0]).length).toBe(S.channelCount(song));
  });
  it('the position rule, both ways', () => {
    for (let n = 0; n < 6; n++) {
      expect(S.indexOf(S.chipOf(n), S.placeOf(n))).toBe(n);
    }
    expect(S.chipOf(5)).toBe(1);
    expect(S.placeOf(5)).toBe(2);
    expect(S.indexOf(1, 0)).toBe(3);
    expect(S.channelsFor(2)).toBe(6);
  });
  it('a note on channel 3 plays on chip 1, channel A', () => {
    const s = songOf(2);
    App.core.positionCells(s.patterns[0])[S.indexOf(1, 0)][0] = { note: 60, sample: 0 };
    const heard = core.sequenceSong(s);
    expect(S.framesOf(heard, 1)).toBe(heard.chips[1]);
    expect(S.frameCount(heard)).toBe(heard.chips[0].length);
    expect(S.frameCount(heard.chips)).toBe(heard.chips[0].length);
    expect(S.framesOf(heard.chips, 1)).toBe(heard.chips[1]);
    expect(S.framesOf(heard, 1)[0][8]).toBeGreaterThan(0);
    expect(S.framesOf(heard, 0)[0][8]).toBe(0);
  });
  it('saves and reads back with the same chips and channels (the file layout is unchanged)', () => {
    const w = core.writeProject(song);
    expect(w.ok).toBe(true);
    const r = core.readProject(w.text);
    expect(r.ok).toBe(true);
    expect(S.channels(r.song)).toEqual(S.channels(song));
    expect(S.chips(r.song)).toEqual(S.chips(song));
  });
});

describe('the song accessors: an unknown channel or chip is refused', () => {
  const one = songOf(1);
  const two = songOf(2);
  it('a channel past the last, below 0 or not a whole number', () => {
    for (const n of [3, -1, 1.5, '0', null, undefined, NaN]) {
      expect(S.has(one, n)).toBe(false);
      expect(() => S.channel(one, n)).toThrow(RangeError);
    }
    expect(() => S.channel(two, 6)).toThrow(RangeError);
    expect(S.has(two, 5)).toBe(true);
  });
  it('a chip the frames do not hold', () => {
    const heard = core.sequenceSong(one);
    expect(() => S.framesOf(heard, 1)).toThrow(RangeError);
    expect(() => S.framesOf(heard, -1)).toThrow(RangeError);
    expect(() => S.framesOf(heard.chips, 1)).toThrow(RangeError);
  });
  it('a channel or chip number in the position rule itself', () => {
    expect(() => S.chipOf(-1)).toThrow(RangeError);
    expect(() => S.placeOf(0.5)).toThrow(RangeError);
    expect(() => S.indexOf(0, 3)).toThrow(RangeError);
    expect(() => S.indexOf(-1, 0)).toThrow(RangeError);
  });
});

describe('the song accessors: frames as the player takes them', () => {
  it('one chip as its own list of frames, more than one as the list of chips', () => {
    const a = [[0]], b = [[1]];
    expect(S.playable([a])).toBe(a);
    const both = [a, b];
    expect(S.playable(both)).toBe(both);
  });
  it('the chip the planner\'s parts play on is chip 0', () => {
    expect(S.PARTS_CHIP).toBe(0);
  });
});

describe('the position rule lives in the song accessors alone', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const ROOT = path.resolve(__dirname, '..', '..', '..');
  // A channel's chip or place worked out by the number 3, or a channel
  // count as chips times 3 (the foundation study's 129 lines in 40 files).
  const RULE = /\b3\s*\*\s*[\w.()]*chips\b|\bchips(\(song\))?\s*\*\s*3\b|\b(chips|chipCount|chipIndex|ci|i)\s*\*\s*3\s*\+|Math\.floor\(\s*(c|channel|m\.which)\s*\/\s*3\s*\)|\b(c|channel|m\.which|ci)\s*%\s*3\b/;
  const SKIP = [/players[\\/]sources\.js$/, /players[\\/].*-bin\.js$/, /players[\\/]game-asm\.js$/, /ui[\\/]strings.*\.js$/, /ui[\\/]help[\\/]/,
    /ui[\\/]notices-data\.js$/, /ui[\\/]gpl-data\.js$/, /core[\\/]song-chips\.js$/];
  const walk = (dir, out) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p, out);
      else if (/\.js$/.test(e.name) && !SKIP.some((re) => re.test(p))) out.push(p);
    }
    return out;
  };
  it('no other source file works out where a channel is by the number 3', () => {
    const found = [];
    for (const f of walk(path.join(ROOT, 'src'), [])) {
      fs.readFileSync(f, 'utf8').split(/\r?\n/).forEach((line, i) => { if (RULE.test(line)) found.push(path.relative(ROOT, f) + ':' + (i + 1)); });
    }
    expect(found).toEqual([]);
  });
});
