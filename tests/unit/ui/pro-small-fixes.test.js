// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-023, EDT-011, UIX-006. The parts of Pro's small fixes that need no page: why a number
// key changed nothing, Tidy timing part-way on grid rows, and that every refusal and every new word
// is in the string table.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/frame.js');
load('src/ui/tracker-model.js');
load('src/ui/pattern-ops.js');
load('src/ui/strings-write-en.js');
load('src/ui/strings-palette-en.js');
load('src/ui/strings-menus-en.js');
const { tracker, t, hasString, patternOps: ops } = App.ui;
const { createSong } = App.core;

describe('a number that names nothing says why', () => {
  const ctx = { samples: 1, ornaments: 1 };
  it('an instrument the song does not have, an ornament it does not have, volume 0, shape 0', () => {
    expect(tracker.refusal('instrument', '2', ctx).id).toBe('tracker.refuse.instrument');
    expect(tracker.refusal('ornament', '5', ctx).id).toBe('tracker.refuse.ornament');
    expect(tracker.refusal('volume', '0', ctx).id).toBe('tracker.refuse.volume');
    expect(tracker.refusal('envelope', '0', ctx).id).toBe('tracker.refuse.shape');
  });
  it('a 0 that can begin 01 to 0F is not refused; a letter in a number column is named', () => {
    expect(tracker.refusal('instrument', '0', ctx)).toBe(null);
    expect(tracker.refusal('volume', 'z', ctx).id).toBe('tracker.refuse.digit');
  });
  it('keys that are not typing, and columns that are not numbers, say nothing', () => {
    expect(tracker.refusal('instrument', 'Enter', ctx)).toBe(null);
    expect(tracker.refusal('note', 'q', ctx)).toBe(null);
  });
  it('every sentence is in the text table and fills its numbers', () => {
    ['digit', 'volume', 'shape', 'ornament', 'instrument'].forEach((k) => expect(hasString('tracker.refuse.' + k), k).toBe(true));
    const why = tracker.refusal('instrument', '2', { samples: 31, ornaments: 1 });
    expect(t(why.id, why.vars)).toContain('1F');
    ['notes', 'notes-other', 'digits'].forEach((k) => expect(hasString('tracker.period.' + k), k).toBe(true));
    expect(hasString('tracker.period.help')).toBe(true);
  });
});

describe('Tidy timing on rows, part-way', () => {
  function rowsSong() {
    const s = createSong({ rows: 16 });
    s.patterns[0].channels['1A'][1] = { note: 60, sample: 0 };
    s.patterns[0].channels['1A'][6] = { note: 62, sample: 0 };
    return s;
  }
  it('fully puts a note on the line; half-way goes half the distance', () => {
    const full = rowsSong();
    ops.tidyRows(full, 0, { row: 0, channel: 0 }, { row: 15, channel: 0 }, 4);
    expect(full.patterns[0].channels['1A'][0].note).toBe(60);
    expect(full.patterns[0].channels['1A'][8].note).toBe(62);
    const half = rowsSong();
    const r = ops.tidyRows(half, 0, { row: 0, channel: 0 }, { row: 15, channel: 0 }, 4, 'half');
    // Row 1 is a step from its line and half of that rounds back to row 1; row 6 is two steps from line 8 and goes to 7.
    expect(r.moved).toBe(1);
    expect(half.patterns[0].channels['1A'][1].note).toBe(60);
    expect(half.patterns[0].channels['1A'][6]).toBe(null);
    expect(half.patterns[0].channels['1A'][7].note).toBe(62);
  });
  it('a note already on its line, or half-way from it that rounds back, does not move', () => {
    const s = createSong({ rows: 16 });
    s.patterns[0].channels['1A'][4] = { note: 60, sample: 0 };
    expect(ops.tidyRows(s, 0, { row: 0, channel: 0 }, { row: 15, channel: 0 }, 4, 'half')).toEqual({ moved: 0, skipped: 0 });
  });
});

describe('the new words', () => {
  it('command search, the room map question, the figures, the Key and time box and the instrument limit are worded', () => {
    ['palette.off', 'palette.stages', 'menu.simple-only', 'menu.switch-simple',
      'status.player-time', 'status.song-size', 'project.instruments-full',
      'timebox.beats', 'timebox.unit', 'timebox.rows-per-beat', 'timebox.less', 'timebox.more'].forEach((id) => expect(hasString(id), id).toBe(true));
  });
});
