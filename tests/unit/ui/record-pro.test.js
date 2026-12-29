// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-010, UIX-042. Record in Pro: what a recording played (write-tools-model.js fromPlayed: { row, length,
// note }) written into the channel at the cursor, one note at a time as a channel plays, with note ends where a
// note stops before the next; Replace takes the column's notes in the recorded span first, Add keeps them.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/frame.js');
load('src/ui/tracker-model.js');
const { tracker } = App.ui;

function pat(rows, cells) {
  const list = new Array(rows).fill(null);
  Object.keys(cells).forEach((r) => { list[r] = cells[r]; });
  return { rows, channels: [list, new Array(rows).fill(null)] };
}
const notes = (p, c) => p.channels[c].map((x, r) => (x ? r + ':' + x.note : null)).filter(Boolean);

describe('writing a recording into a channel', () => {
  it('each note at its row with the chosen instrument, a note end where it stops before the next', () => {
    const p = pat(16, {});
    const n = tracker.writeRecorded(p, 0, [{ row: 0, length: 2, note: 60 }, { row: 4, length: 4, note: 64 }, { row: 8, length: 8, note: 67 }], 'add', { from: 0, to: 15 }, { sample: 2 });
    expect(n).toBe(3);
    expect(notes(p, 0)).toEqual(['0:60', '2:off', '4:64', '8:67']);
    expect(p.channels[0][0]).toEqual({ note: 60, sample: 2 });
    // The other channel is untouched.
    expect(notes(p, 1)).toEqual([]);
  });
  it('one note at a time: a held note ends where the next starts; two on one row keep the later played', () => {
    const p = pat(16, {});
    tracker.writeRecorded(p, 0, [{ row: 0, length: 8, note: 60 }, { row: 2, length: 2, note: 62 }, { row: 2, length: 2, note: 65 }], 'add', { from: 0, to: 15 }, { sample: null });
    expect(notes(p, 0)).toEqual(['0:60', '2:65', '4:off']);
    expect(p.channels[0][0]).toEqual({ note: 60 });
  });
  it('Replace takes the notes and note ends inside the span first; Add keeps them', () => {
    const before = { 1: { note: 50, sample: 1 }, 3: { note: 'off' }, 10: { note: 52, sample: 1 }, 12: { note: 'off', volume: 9 } };
    const replaced = pat(16, JSON.parse(JSON.stringify(before)));
    tracker.writeRecorded(replaced, 0, [{ row: 4, length: 2, note: 60 }], 'replace', { from: 0, to: 7 }, { sample: 2 });
    expect(notes(replaced, 0)).toEqual(['4:60', '6:off', '10:52', '12:off']);
    const added = pat(16, JSON.parse(JSON.stringify(before)));
    tracker.writeRecorded(added, 0, [{ row: 4, length: 2, note: 60 }], 'add', { from: 0, to: 7 }, { sample: 2 });
    expect(notes(added, 0)).toEqual(['1:50', '3:off', '4:60', '6:off', '10:52', '12:off']);
  });
  it('nothing past the pattern, and nothing recorded writes nothing', () => {
    const p = pat(8, {});
    expect(tracker.writeRecorded(p, 0, [{ row: 6, length: 4, note: 60 }, { row: 9, length: 1, note: 62 }], 'add', { from: 0, to: 7 }, {})).toBe(1);
    expect(notes(p, 0)).toEqual(['6:60']);
    expect(tracker.writeRecorded(pat(8, {}), 0, [], 'replace', { from: 0, to: 7 }, {})).toBe(0);
  });
});

// Help text BY: a Pro recording that leaves some notes out for lack of room says both facts in one notice.
describe('the notice when some recorded notes had no room', () => {
  load('src/ui/strings-write-en.js');
  it('names the notes written, the channel, the notes left out and the room message\'s reason', () => {
    expect(App.ui.t('record.some-left-out', { n: 3, channel: 'Channel D', m: 2, why: 'No room on row 05: A, B, C all sound there.' }))
      .toBe('Recorded 3 notes into Channel D. 2 had no room and were left out: No room on row 05: A, B, C all sound there.');
  });
  it('one note written or left out takes its own words', () => {
    const why = 'No room.';
    expect(App.ui.t('record.some-left-out.one-in', { channel: 'Channel D', m: 2, why })).toBe('Recorded 1 note into Channel D. 2 had no room and were left out: No room.');
    expect(App.ui.t('record.some-left-out.one-out', { n: 3, channel: 'Channel D', why })).toBe('Recorded 3 notes into Channel D. 1 had no room and was left out: No room.');
    expect(App.ui.t('record.some-left-out.one-both', { channel: 'Channel D', why })).toBe('Recorded 1 note into Channel D. 1 had no room and was left out: No room.');
  });
});
