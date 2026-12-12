// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: OPT-004. The Polish stage's workings (Pro Polish stage, board desktop-08): the score put on the
// check's counts, and where a finding is (the help text's "pattern, row, channel").
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/core/small.js');
load('src/core/song.js');
const App = load('src/ui/polish-stage.js');
const core = App.core;
const m = App.ui.polishModel;

describe('the score', () => {
  it('is 100 for a song with nothing found, falls with each finding by its weight, and never goes under 0', () => {
    expect(m.score({ fix: 0, better: 0, idea: 0 })).toBe(100);
    expect(m.score({ fix: 1, better: 0, idea: 0 })).toBe(88);
    expect(m.score({ fix: 0, better: 2, idea: 1 })).toBe(88);
    expect(m.score({ fix: 20, better: 0, idea: 0 })).toBe(0);
  });
  it('is lower for a Fix than a Better than an Idea', () => {
    const one = (k) => m.score(Object.assign({ fix: 0, better: 0, idea: 0 }, { [k]: 1 }));
    expect(one('fix')).toBeLessThan(one('better'));
    expect(one('better')).toBeLessThan(one('idea'));
  });
});

describe('where a finding is', () => {
  const song = core.createSong({ rows: 16 });
  it('names a channel of cells by its position in the song', () => {
    expect(m.channelOf(song, 'a')).toBe(0);
    expect(m.channelOf(song, 'c')).toBe(2);
    expect(m.channelOf(song, 'tune')).toBe(-1);
    expect(m.channelOf(song, '')).toBe(-1);
    expect(m.channelOf(song, 'chip2-a')).toBe(-1);
  });
  it('gives the pattern and the row in hex and the bar the row is in', () => {
    const l = m.location(song, { pattern: 7, row: 12, part: 'b' });
    expect(l.pattern).toBe('07');
    expect(l.row).toBe('0C');
    expect(m.barOf(song, { row: 0 })).toBe(1);
    expect(m.barOf(song, { row: 16 })).toBe(2);
  });
});
