// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-001, PRO-001. The two View settings of the Pro menu bar (docs/design/
// menus.md): "Show note names as" (C-4 or C4) and "Numbers in" (hex or
// decimal). They change how the grid and inspector write notes and numbers,
// never the song; a column keeps its width in either base; both are kept
// on this device.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/tracker-model.js');
const tk = App.ui.tracker;
const m = App.ui.trackerModel || tk;

describe('how numbers are shown', () => {
  it('hex is the first choice: two digits, upper case', () => {
    tk.setDisplay({ radix: 'hex', noteNames: 'tracker' });
    expect(tk.hex(255, 2)).toBe('FF');
    expect(tk.hex(10, 2)).toBe('0A');
    expect(tk.width(4)).toBe(4);
  });
  it('decimal pads to the width of the largest value of that many hex digits', () => {
    tk.setDisplay({ radix: 'dec' });
    expect(tk.hex(255, 2)).toBe('255');
    expect(tk.hex(10, 2)).toBe('010');
    expect(tk.hex(15, 1)).toBe('15');
    expect(tk.hex(9, 1)).toBe('09');
    expect(tk.hex(65535, 4)).toBe('65535');
    expect(tk.width(1)).toBe(2);
    expect(tk.width(2)).toBe(3);
    expect(tk.width(4)).toBe(5);
    tk.setDisplay({ radix: 'hex' });
  });
  it('a typed number is read in the base shown, and refused if too long or not a number', () => {
    tk.setDisplay({ radix: 'hex' });
    expect(tk.parseNumber('ff', 2)).toBe(255);
    expect(tk.parseNumber('fff', 2)).toBe(NaN);
    tk.setDisplay({ radix: 'dec' });
    expect(tk.parseNumber('255', 2)).toBe(255);
    expect(tk.parseNumber('ff', 2)).toBe(NaN);
    expect(tk.parseNumber('', 2)).toBe(NaN);
    tk.setDisplay({ radix: 'hex' });
  });
  it('an unknown base or name changes nothing', () => {
    tk.setDisplay({ radix: 'octal', noteNames: 'solfege' });
    expect(tk.display.radix).toBe('hex');
    expect(tk.display.noteNames).toBe('tracker');
  });
});

describe('how notes are shown', () => {
  it('the tracker way is C-4 and the music way C4; sharps and note-off do not change', () => {
    tk.setDisplay({ noteNames: 'tracker' });
    expect(m.noteName(60)).toBe('C-4');
    expect(m.noteName(61)).toBe('C#4');
    tk.setDisplay({ noteNames: 'music' });
    expect(m.noteName(60)).toBe('C4');
    expect(m.noteName(69)).toBe('A4');
    expect(m.noteName(61)).toBe('C#4');
    expect(m.noteName('off')).toBe('R--');
    tk.setDisplay({ noteNames: 'tracker' });
  });
  it('a cell reads in the base and names chosen, and a value too large still shows the mark', () => {
    const cell = { note: 60, sample: 9, volume: 12 };
    tk.setDisplay({ radix: 'dec', noteNames: 'music' });
    const t = m.cellText(cell);
    expect(t.note).toBe('C4');
    expect(t.instrument).toBe('010');
    expect(t.volume).toBe('12');
    tk.setDisplay({ radix: 'hex', noteNames: 'tracker' });
    expect(m.cellText(cell).volume).toBe('C');
  });
});

describe('the store and the screen', () => {
  it('the store holds both choices, hex and the tracker way to begin with', () => {
    const A = load('src/ui/store.js');
    const s = A.ui.createStore({ song: A.core.createSong({ rows: 8 }) });
    expect(s.state.radix).toBe('hex');
    expect(s.state.noteNames).toBe('tracker');
    expect(s.set({ radix: 'dec' })).toEqual(['radix']);
  });
  it('bindDisplay applies the store to the display and keeps the choice', () => {
    const A = load('src/ui/store.js');
    const s = A.ui.createStore({ song: A.core.createSong({ rows: 8 }) });
    const kept = {};
    tk.bindDisplay(s, { set: (k, v) => { kept[k] = v; return Promise.resolve(); } }, { get: () => null, set: (k, v) => { kept['q' + k] = v; } });
    s.set({ radix: 'dec', noteNames: 'music' });
    expect(tk.display.radix).toBe('dec');
    expect(tk.display.noteNames).toBe('music');
    expect(kept).toEqual({ radix: 'dec', qradix: 'dec', noteNames: 'music', qnoteNames: 'music' });
    tk.setDisplay({ radix: 'hex', noteNames: 'tracker' });
  });
});
