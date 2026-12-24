// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-001, UIX-021, EDT-002. The touch keyboard on Pro Write on a tablet
// (board tablet-02): its keys are the computer's own note keys, so a tap and
// a key press enter the same note.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { readFileSync } = require('node:fs');
const App = load('src/ui/frame.js');
load('src/ui/tracker-model.js');
const { tracker } = App.ui;

describe('the touch keyboard keys (the one keyboard, keyboard.js)', () => {
  const shape = App.ui.keyboard.layout(24);
  const whites = shape.filter((k) => !k.black), blacks = shape.filter((k) => k.black);
  it('two octaves: fourteen white keys and ten black keys, in tune with the computer keys', () => {
    expect(whites.length).toBe(14);
    expect(blacks.length).toBe(10);
    const notes = whites.map((k) => tracker.keyToNote(tracker.keyLetter(k.k), 4, false));
    expect(whites.map((k) => tracker.keyLetter(k.k)).join('')).toBe('zxcvbnmqwertyu');
    expect(notes[0]).toBe(60);
    expect(notes[13]).toBe(83);
    const white = new Set([0, 2, 4, 5, 7, 9, 11]);
    notes.forEach((n) => expect(white.has(n % 12)).toBe(true));
  });
  it('each black key sits between the two white keys it is a half step from', () => {
    for (const b of blacks) {
      const note = tracker.keyToNote(tracker.keyLetter(b.k), 4, false);
      const left = tracker.keyToNote(tracker.keyLetter(whites[b.at].k), 4, false);
      const right = tracker.keyToNote(tracker.keyLetter(whites[b.at + 1].k), 4, false);
      expect(note).toBe(left + 1);
      expect(right).toBe(note + 1);
    }
  });
});

describe('the Pro touch pieces are wired in', () => {
  it('the file loads with the Pro grid, after the grid, never at start-up', () => {
    const group = App.files.onDemand.pro;
    expect(group.indexOf('src/ui/pro-touch.js')).toBeGreaterThan(group.indexOf('src/ui/tracker.js'));
    expect(readFileSync('index.html', 'utf8')).not.toContain('src/ui/pro-touch.js');
  });
  it('the real help ids have titles', () => {
    for (const id of ['touch.octave-down', 'touch.octave-up', 'touch.rest', 'touch.delete', 'touch.hide', 'touch.inspector']) {
      expect(App.ui.hasString(id), id).toBe(true);
    }
  });
});

// Hold for length: press a key, hold, drag down; each row dragged is one more
// row the note lasts, ended by a note-off.
describe('hold for length', () => {
  const pat = (rows, cells) => {
    const p = { rows, channels: [new Array(rows).fill(null)] };
    for (const [r, c] of Object.entries(cells)) p.channels[0][r] = c;
    return p;
  };
  it('the drag distance counts whole rows and never goes below none', () => {
    expect(tracker.holdLength(0, 28)).toBe(0);
    expect(tracker.holdLength(27, 28)).toBe(0);
    expect(tracker.holdLength(28, 28)).toBe(1);
    expect(tracker.holdLength(85, 28)).toBe(3);
    expect(tracker.holdLength(-90, 28)).toBe(0);
    expect(tracker.holdLength(50, 0)).toBe(0);
  });
  it('the note can last up to the next note, or the end of the pattern', () => {
    expect(tracker.holdLimit(pat(16, { 2: { note: 60 } }), 0, 2)).toBe(14);
    expect(tracker.holdLimit(pat(16, { 2: { note: 60 }, 6: { note: 62 } }), 0, 2)).toBe(4);
    expect(tracker.holdLimit(pat(16, { 2: { note: 60 }, 6: { sample: 3 } }), 0, 2)).toBe(14);
  });
  it('a length puts a note-off that many rows below the note', () => {
    const p = pat(16, { 2: { note: 60 } });
    expect(tracker.holdApply(p, 0, 2, 4)).toBe(true);
    expect(p.channels[0][6]).toEqual({ note: 'off' });
    expect(p.channels[0][2]).toEqual({ note: 60 });
  });
  it('a note-off already there is taken away when the length changes', () => {
    const p = pat(16, { 2: { note: 60 }, 6: { note: 'off' } });
    expect(tracker.holdApply(p, 0, 2, 2)).toBe(true);
    expect(p.channels[0][6]).toBe(null);
    expect(p.channels[0][4]).toEqual({ note: 'off' });
  });
  it('a note on the way stops the length; no note-off is written over it', () => {
    const p = pat(16, { 2: { note: 60 }, 5: { note: 64 } });
    tracker.holdApply(p, 0, 2, 9);
    expect(p.channels[0][5]).toEqual({ note: 64 });
    expect(p.channels[0].filter((c) => c && c.note === 'off').length).toBe(0);
  });
  it('the length is held inside the pattern, and none changes nothing', () => {
    const p = pat(8, { 6: { note: 60 } });
    expect(tracker.holdApply(p, 0, 6, 5)).toBe(false);
    expect(p.channels[0].every((c, i) => i === 6 || c === null)).toBe(true);
    expect(tracker.holdApply(pat(8, { 1: { note: 60 } }), 0, 1, 0)).toBe(false);
  });
  it('a cell that has an instrument keeps it beside the note-off', () => {
    const p = pat(16, { 2: { note: 60 }, 6: { sample: 3 } });
    tracker.holdApply(p, 0, 2, 4);
    expect(p.channels[0][6]).toEqual({ sample: 3, note: 'off' });
  });
});
