// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-016, NFR-007. The keys sheet (docs/design/interaction.md 1.13): every view of the
// standard has a name, a list of what it answers to and its rows, all worded in the string table;
// the tracker's sheet lists every key the grid binds that a user may change (key-bindings.js);
// a shared row a view's own rows already give is not listed twice.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/frame.js');
load('src/ui/strings-menus-en.js');
load('src/ui/strings-keys-en.js');
load('src/ui/strings-keys-settings-en.js');
load('src/ui/key-bindings.js');
load('src/ui/keys-sheet.js');
const ui = App.ui;
const sheet = ui.keysSheet;

describe('the keys sheet', () => {
  it('names every view and lists what it answers to', () => {
    for (const n of sheet.ORDER) {
      expect(ui.hasString(sheet.VIEWS[n].name), n).toBe(true);
      expect(Array.isArray(sheet.CAPS[n]), n).toBe(true);
    }
  });
  it('words every row in the string table', () => {
    const ids = [];
    for (const n of sheet.ORDER) {
      sheet.VIEWS[n].own.forEach((r) => ids.push(r.keys, r.does));
      sheet.sharedRows(sheet.CAPS[n], { axis: 'x' }).concat(sheet.sharedRows(sheet.CAPS[n], { axis: 'y', tracker: true })).forEach((r) => ids.push(r.keys, r.does));
    }
    sheet.EVERY.forEach((r) => ids.push(r.keys, r.does));
    for (const id of ids) expect(ui.hasString(id), id).toBe(true);
    expect(ui.t('help.keys.heading', { view: 'Tracker' })).toBe('Keys for Tracker');
  });
  it('the tracker\'s sheet holds every key of the grid a user may change', () => {
    const text = sheet.rowsFor('tracker', sheet.CAPS.tracker).map((r) => r.keys).join(', ');
    // The octave moves are row 25's "with Shift"; the fades have no key of their own.
    const skip = ['octave-transpose-up', 'octave-transpose-down'];
    for (const a of ui.keyBindings.ACTIONS) {
      if (!a.key || skip.includes(a.id)) continue;
      expect(text.includes(ui.keyBindings.format(a.key)), a.id + ' ' + ui.keyBindings.format(a.key)).toBe(true);
    }
    // And the standard's keys there: duplicate, the item menu, Fit and the wheel.
    for (const k of ['Ctrl+Shift+D', 'Shift+F10, Menu key', 'Ctrl+0', 'Ctrl+wheel', 'Shift+wheel', 'Ctrl+I']) expect(text.includes(k), k).toBe(true);
  });
  it('lists a key once: the view\'s own row wins over the shared one', () => {
    const rows = sheet.rowsFor('tracker', sheet.CAPS.tracker);
    expect(rows.filter((r) => r.keys === 'Space').length).toBe(1);
    expect(rows.filter((r) => r.keys === 'Ctrl+Z').length).toBe(0);
  });
});
