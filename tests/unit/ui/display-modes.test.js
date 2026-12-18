// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NOT-001, NOT-002, NOT-003; roadmap M4.8. Spec:
// docs/15-notation-and-tab.md section 1. The display-mode switch apart from
// the page: the modes offered, a Split pane's choice (the same mode in both
// swaps them), the keys, and the Pro piano roll's notes.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/display-modes.js');
const ui = App.ui;

describe('the display-mode switch (NOT-001, NOT-003)', () => {
  it('offers Tracker, Piano roll, Notation, Tab and Split (board desktop-16); a pane shows Tracker, Piano roll, Notation or Tab', () => {
    expect(ui.DISPLAY_MODES).toEqual(['tracker', 'roll', 'notation', 'tab', 'split']);
    expect(ui.PANE_MODES).toEqual(['tracker', 'roll', 'notation', 'tab']);
  });

  it('choosing a pane\'s mode; choosing the mode the other pane shows swaps the two', () => {
    const s = { splitTop: 'notation', splitBottom: 'tracker' };
    expect(ui.paneChoice(s, 'top', 'roll')).toEqual({ splitTop: 'roll' });
    expect(ui.paneChoice(s, 'top', 'tracker')).toEqual({ splitTop: 'tracker', splitBottom: 'notation' });
    expect(ui.paneChoice(s, 'bottom', 'notation')).toEqual({ splitBottom: 'notation', splitTop: 'tracker' });
  });

  it('Alt+1 to 5 choose Tracker, Piano roll, Notation, Split and Tab (Chrome and Edge keep Ctrl and a digit for their tabs); Ctrl+\\ swaps the panes; other keys and other modifiers ask nothing', () => {
    const k = (key, code, more) => ui.modeForKey(Object.assign({ key, code, altKey: true }, more));
    expect(k('1', 'Digit1')).toEqual({ displayMode: 'tracker' });
    expect(k('2', 'Digit2')).toEqual({ displayMode: 'roll' });
    expect(k('3', 'Digit3')).toEqual({ displayMode: 'notation' });
    expect(k('4', 'Digit4')).toEqual({ displayMode: 'split' });
    expect(k('5', 'Digit5')).toEqual({ displayMode: 'tab' });
    expect(k('6', 'Digit6')).toBe(null);
    expect(k('3', 'Digit3', { ctrlKey: true })).toBe(null);
    expect(k('3', 'Digit3', { shiftKey: true })).toBe(null);
    expect(ui.modeForKey({ key: '3', code: 'Digit3', ctrlKey: true })).toBe(null);
    expect(ui.modeForKey({ key: '\\', code: 'Backslash', ctrlKey: true })).toBe('swap');
    expect(ui.modeForKey({ key: '\\', code: 'Backslash', ctrlKey: true, altKey: true })).toBe(null);
    expect(ui.modeForKey({ key: '3', code: 'Digit3' })).toBe(null);
  });

  it('the status line for each mode: the score\'s keys in Notation, the switching keys in Split, the grid\'s otherwise', () => {
    expect(ui.statusHintId('notation')).toBe('notation.status');
    expect(ui.statusHintId('split')).toBe('display.status');
    expect(ui.statusHintId('tab')).toBe('tab.status');
    expect(ui.statusHintId('tracker')).toBe('status.hint.write-tracker');
    expect(ui.statusHintId('roll')).toBe('status.hint.write-tracker');
  });
});

describe('the Pro piano roll\'s notes (NOT-001)', () => {
  it('each channel\'s notes held to its next note or note off, or to the pattern\'s end; only the channels asked for', () => {
    const col = () => new Array(16).fill(null);
    const p = { rows: 16, channels: App.core.songChips.cellsFrom([col(), col(), col(), col()]) };
    p.channels['1A'][0] = { note: 60, sample: 0 };
    p.channels['1A'][4] = { note: 62, sample: 0, volume: 8 };
    p.channels['1A'][6] = { note: 'off' };
    p.channels['1B'][2] = { volume: 5 };
    p.channels['1B'][8] = { note: 40, sample: 1 };
    p.channels['2A'][0] = { note: 70, sample: 0 };
    expect(ui.proRollNotes(p, 3)).toEqual([
      { channel: 0, row: 0, length: 4, note: 60 },
      { channel: 0, row: 4, length: 2, note: 62 },
      { channel: 1, row: 8, length: 8, note: 40 }
    ]);
    expect(ui.proRollNotes(p, 4).length).toBe(4);
  });
});

describe('the Score card\'s settings (NOT-004; docs/15-notation-and-tab.md section 2)', () => {
  const song = () => ({ rowsPerBeat: 4, timeSignature: { beats: 4, unit: 4 }, key: { fifths: 0, mode: 'major' } });

  it('the time signature: 1 to 32 beats of a half, quarter or eighth; the same one or a wrong one changes nothing', () => {
    const s = song();
    expect(ui.scoreChange(s, 'timeSignature', { beats: 6, unit: 8 })).toBe(true);
    expect(s.timeSignature).toEqual({ beats: 6, unit: 8 });
    expect(ui.scoreChange(s, 'timeSignature', { beats: 6, unit: 8 })).toBe(false);
    expect(ui.scoreChange(s, 'timeSignature', { beats: 0, unit: 4 })).toBe(false);
    expect(ui.scoreChange(s, 'timeSignature', { beats: 33, unit: 4 })).toBe(false);
    expect(ui.scoreChange(s, 'timeSignature', { beats: 3, unit: 16 })).toBe(false);
    expect(s.timeSignature).toEqual({ beats: 6, unit: 8 });
  });

  it('rows per beat: 1 to 64', () => {
    const s = song();
    expect(ui.scoreChange(s, 'rowsPerBeat', 3)).toBe(true);
    expect(s.rowsPerBeat).toBe(3);
    expect(ui.scoreChange(s, 'rowsPerBeat', 3)).toBe(false);
    expect(ui.scoreChange(s, 'rowsPerBeat', 0)).toBe(false);
    expect(ui.scoreChange(s, 'rowsPerBeat', 65)).toBe(false);
    expect(ui.scoreChange(s, 'rowsPerBeat', 2.5)).toBe(false);
  });

  it('the key: -7 to 7 fifths, major or minor', () => {
    const s = song();
    expect(ui.scoreChange(s, 'key', { fifths: -3, mode: 'minor' })).toBe(true);
    expect(s.key).toEqual({ fifths: -3, mode: 'minor' });
    expect(ui.scoreChange(s, 'key', { fifths: 8, mode: 'major' })).toBe(false);
    expect(ui.scoreChange(s, 'key', { fifths: 0, mode: 'dorian' })).toBe(false);
    expect(ui.scoreChange(s, 'tempo', 5)).toBe(false);
  });

  it('the keys the card offers: every key signature, major then minor', () => {
    const keys = ui.SCORE_KEYS;
    expect(keys.length).toBe(30);
    expect(keys[0]).toEqual({ fifths: -7, mode: 'major' });
    expect(keys[14]).toEqual({ fifths: 7, mode: 'major' });
    expect(keys[15]).toEqual({ fifths: -7, mode: 'minor' });
  });
});

describe('the display mode is remembered per song and per layout class (NOT-001)', () => {
  const frame = load('src/ui/frame.js');
  const { createStore } = frame.ui;
  const { createSong } = frame.core;
  const make = () => createStore({ song: createSong({ rows: 8 }), view: 'pro' });

  it('a new song takes the view\'s default: Tracker in Pro, Piano roll in Simple', () => {
    expect(ui.displayModeFor(createSong({ rows: 8 }), 'desktop', 'pro')).toBe('tracker');
    expect(ui.displayModeFor(createSong({ rows: 8 }), 'desktop', 'simple')).toBe('roll');
  });

  it('remembering a mode keeps it for that layout class only, in the song', () => {
    const song = createSong({ rows: 8 });
    expect(ui.rememberDisplayMode(song, 'desktop', 'notation')).toBe(true);
    expect(ui.rememberDisplayMode(song, 'desktop', 'notation')).toBe(false);
    expect(ui.displayModeFor(song, 'desktop', 'pro')).toBe('notation');
    expect(ui.displayModeFor(song, 'tablet', 'pro')).toBe('tracker');
    expect(ui.rememberDisplayMode(song, 'bogus', 'roll')).toBe(false);
    expect(ui.rememberDisplayMode(song, 'phone', 'bogus')).toBe(false);
    expect(frame.core.validateSong(JSON.parse(JSON.stringify(song))).ok).toBe(true);
  });

  it('switch, save and reload: the mode comes back for that song and layout; another song takes the default', () => {
    const store = make();
    ui.keepDisplayMode(store);
    store.set({ displayMode: 'notation' });
    const saved = JSON.parse(JSON.stringify(store.state.song));

    const again = make();
    ui.keepDisplayMode(again);
    again.setSong(saved);
    expect(again.state.displayMode).toBe('notation');
    again.set({ layoutClass: 'tablet' });
    expect(again.state.displayMode).toBe('tracker');
    again.set({ displayMode: 'roll' });
    again.set({ layoutClass: 'desktop' });
    expect(again.state.displayMode).toBe('notation');

    again.setSong(createSong({ rows: 8 }));
    expect(again.state.displayMode).toBe('tracker');
  });
});
