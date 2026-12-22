// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-002, EDT-008. The rules behind the Pro grid's keys
// (docs/design/pro-grid.md, section 3), apart from the page: the thirteen
// note keys of each row, Shift for an octave higher, the octave's range,
// taking a row out and putting one in, paste and merge, and playing a
// pattern from a row.
'use strict';
const { describe, it, expect, load, gridOf } = require('../../helpers/harness.js');
const App = load('src/ui/frame.js');
load('src/ui/tracker.js');
const { tracker, transportModel, createStore, copyChosen, pasteAtCursor } = App.ui;
const { createSong, sequenceSong, validateSong } = App.core;

// One pattern of 6 rows with a note on each row of channel A and two on B.
function song(speed) {
  const s = createSong({ rows: 6, speed: speed || 6 });
  const ch = App.core.positionCells(s.patterns[0]);
  for (let r = 0; r < 6; r++) ch[0][r] = { note: 60 + r, sample: 0 };
  ch[1][1] = { note: 48, sample: 0 };
  ch[1][5] = { note: 50, sample: 0 };
  expect(validateSong(s).errors).toEqual([]);
  return s;
}
const notes = (s, channel) => App.core.positionCells(s.patterns[0])[channel].map((c) => (c ? c.note : null));

describe('the note keys', () => {
  it('each row has thirteen keys: the comma and I are the C above', () => {
    expect(tracker.keyToNote(',', 4)).toBe(72);
    expect(tracker.keyToNote('i', 4)).toBe(84);
    expect(tracker.keyToNote(',', 4)).toBe(tracker.keyToNote('q', 4));
  });

  it('Shift makes a note key an octave higher', () => {
    expect(tracker.keyToNote('z', 4, true)).toBe(72);
    expect(tracker.keyToNote('q', 4, true)).toBe(84);
    expect(tracker.keyToNote('u', 7, true)).toBe(null);      // above B8
    expect(tracker.keyToPatch('note', 'z', { octave: 4, cell: null, samples: 1, higher: true })).toEqual({ note: 72 });
  });

  it('with Shift held a key is read by its place where Shift changes its character', () => {
    expect(tracker.plainKey('Z', 'KeyZ')).toBe('z');
    expect(tracker.plainKey('@', 'Digit2')).toBe('2');
    expect(tracker.plainKey('"', 'Digit2')).toBe('2');
    expect(tracker.plainKey('<', 'Comma')).toBe(',');
    expect(tracker.plainKey('2', 'Digit2')).toBe('2');
    expect(tracker.plainKey('Delete', 'Delete')).toBe('Delete');
    // A letter is taken as typed, so a keyboard with its letters elsewhere keeps them.
    expect(tracker.plainKey('a', 'KeyQ')).toBe('a');
  });

  it('K takes the note away and leaves the rest of the cell', () => {
    const s = song();
    s.patterns[0].channels['1A'][0] = { note: 60, sample: 0, volume: 12 };
    const patch = tracker.keyToPatch('note', 'k', { octave: 4, cell: s.patterns[0].channels['1A'][0], samples: 1 });
    tracker.editCell(gridOf(s.patterns[0]), 0, 0, patch);
    expect(s.patterns[0].channels['1A'][0]).toEqual({ sample: 0, volume: 12 });
  });
});

describe('the octave', () => {
  it('goes from 1 to 8 and stops at each end', () => {
    expect(tracker.octaveAfter(4, 1)).toBe(5);
    expect(tracker.octaveAfter(8, 1)).toBe(8);
    expect(tracker.octaveAfter(1, -1)).toBe(1);
    expect([tracker.OCTAVE_MIN, tracker.OCTAVE_MAX]).toEqual([1, 8]);
  });
});

describe('taking a row out and putting one in', () => {
  it('deleteRow in one channel pulls the rest of that channel up and leaves the others', () => {
    const s = song();
    expect(tracker.deleteRow(gridOf(s.patterns[0]), [0], 1)).toBe(true);
    expect(notes(s, 0)).toEqual([60, 62, 63, 64, 65, null]);
    expect(notes(s, 1)).toEqual([null, 48, null, null, null, 50]);
  });

  it('deleteRow in every channel pulls them all up', () => {
    const s = song();
    tracker.deleteRow(gridOf(s.patterns[0]), [0, 1, 2], 1);
    expect(notes(s, 0)).toEqual([60, 62, 63, 64, 65, null]);
    expect(notes(s, 1)).toEqual([null, null, null, null, 50, null]);
  });

  it('insertRow pushes the rest down; what was on the last row is lost', () => {
    const s = song();
    expect(tracker.insertRow(gridOf(s.patterns[0]), [0], 2)).toBe(true);
    expect(notes(s, 0)).toEqual([60, 61, null, 62, 63, 64]);
    expect(notes(s, 1)).toEqual([null, 48, null, null, null, 50]);
    tracker.insertRow(gridOf(s.patterns[0]), [0, 1, 2], 0);
    expect(notes(s, 1)).toEqual([null, null, 48, null, null, null]);
  });

  it('both say when nothing changed, and the pattern keeps its length and stays a good song', () => {
    const s = song();
    expect(tracker.deleteRow(gridOf(s.patterns[0]), [2], 0)).toBe(false);
    expect(tracker.insertRow(gridOf(s.patterns[0]), [2], 0)).toBe(false);
    tracker.deleteRow(gridOf(s.patterns[0]), [0, 1, 2], 5);
    tracker.insertRow(gridOf(s.patterns[0]), [0, 1, 2], 5);
    App.core.positionCells(s.patterns[0]).forEach((list) => expect(list.length).toBe(6));
    expect(validateSong(s).errors).toEqual([]);
  });
});

describe('paste and merge', () => {
  it('an empty copied cell leaves the cell it lands on alone; a full one goes over it', () => {
    const s = song();
    const block = { rows: 3, channels: [[{ note: 72, sample: 0 }, null, { note: 'off' }]] };
    const result = tracker.pasteBlock(gridOf(s.patterns[0]), block, { row: 1, channel: 0 }, { samples: 1, ornaments: 1 }, true);
    expect(result.changed).toBe(true);
    expect(notes(s, 0)).toEqual([60, 72, 62, 'off', 64, 65]);
  });

  it('a plain paste of the same block empties the middle cell', () => {
    const s = song();
    const block = { rows: 3, channels: [[{ note: 72, sample: 0 }, null, { note: 'off' }]] };
    tracker.pasteBlock(gridOf(s.patterns[0]), block, { row: 1, channel: 0 }, { samples: 1, ornaments: 1 });
    expect(notes(s, 0)).toEqual([60, 72, null, 'off', 64, 65]);
  });

  it('through the store it is one undo step', () => {
    const store = createStore({ song: song() });
    store.set({ keys: 'write' });                           // the keys write (UIX-042: each visit starts on Try out)
    store.set({ row: 1, channel: 1, anchor: { row: 2, channel: 1 } });
    const block = copyChosen(store);                      // B rows 1 and 2: a note, then nothing
    store.set({ anchor: null, row: 4, channel: 0 });
    pasteAtCursor(store, block, { merge: true });
    expect(notes(store.state.song, 0)).toEqual([60, 61, 62, 63, 48, 65]);
    store.undo();
    expect(notes(store.state.song, 0)).toEqual([60, 61, 62, 63, 64, 65]);
  });
});

describe('playing a pattern from a row', () => {
  // Two positions of 6 rows at speed 3: 18 frames each.
  // Channel B is emptied: a note left sounding there at the loop makes the
  // sequencer write the song out a second time, which is not the point here.
  const s = song(3);
  s.patterns[0].channels['1B'] = new Array(6).fill(null);
  s.patterns.push({ rows: 6, channels: App.core.songChips.cellsFrom([new Array(6).fill(null), new Array(6).fill(null), new Array(6).fill(null)]) });
  s.positions = [0, 1];
  const seq = sequenceSong(s);
  const same = (a, b) => expect(a.map((f) => Array.from(f))).toEqual(b.map((f) => Array.from(f)));

  it('plays from that row to the end of the pattern, then round the whole pattern', () => {
    expect(seq.frames.length).toBe(36);                   // [C: 2 positions x 6 rows x 3 frames]
    const p = transportModel.plan(seq, { what: 'pattern', position: 0, row: 4, lastRow: 5 });
    same(p.chips[0], seq.frames.slice(12, 18).concat(seq.frames.slice(0, 12)));
    expect(p.loopFrom).toBe(0);
    expect([0, 5, 6, 17].map(p.source)).toEqual([12, 17, 0, 11]);
  });

  it('it never leaves the pattern, and from the top it is the pattern round and round', () => {
    const p = transportModel.plan(seq, { what: 'pattern', position: 1, row: 0, lastRow: 5 });
    same(p.chips[0], seq.frames.slice(18, 36));
    expect(p.loopFrom).toBe(0);
    expect(transportModel.plan(seq, { what: 'pattern', position: 7, row: 0, lastRow: 5 })).toBe(null);
  });
});
