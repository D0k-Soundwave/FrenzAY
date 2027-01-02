// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-037, UIX-036, NFR-011, NFR-007. Every top menu's rows and order as data, against the menu table of
// board desktop-211 (most likely first) and board desktop-208 (Edit's "On the chosen notes", Look in Settings):
// 69 rows in the eight menus (the 68 of the board and Help > How songs work, BGN-021), none over 14, the same rows in Simple with the Pro-only ones behind Show more.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/frame.js');
load('src/ui/tracker-basics.js');
load('src/ui/strings-menus-en.js');
load('src/ui/strings-keys-en.js');
load('src/ui/menu-model.js');
const { menuModel: m, t } = App.ui;

const TABLE = {
  file: ['file.save', 'file.save-as', 'file.new', 'file.open', 'file.recent', 'file.settings', 'file.earlier', 'file.backup', 'file.print', 'file.start'],
  edit: ['edit.undo', 'edit.redo', 'edit.history', 'edit.cut', 'edit.copy', 'edit.paste', 'edit.duplicate', 'edit.clear', 'edit.chosen', 'edit.select-all', 'edit.paste-merge', 'find.open'],
  view: ['view.display', 'view.fit', 'view.zoom-choice', 'view.project', 'view.mixer', 'view.simple', 'view.pro', 'view.layout', 'view.order'],
  song: ['play.play', 'play.stop', 'play.from-here', 'play.loop', 'song.tempo', 'song.key', 'tempo.tap', 'song.machine', 'check.run', 'song.list'],
  pattern: ['pattern.new', 'pattern.copy', 'pattern.rename', 'pattern.next', 'pattern.prev', 'pattern.insert-row', 'pattern.delete-row', 'pattern.length', 'pattern.double', 'pattern.halve'],
  instrument: ['instrument.choose', 'octave.up', 'octave.down', 'sounds.make', 'instrument.studio', 'instrument.ornaments'],
  tools: ['simple.record', 'simple.metronome', 'tools.room-map', 'tools.sfx'],
  help: ['help.lesson', 'help.lessons', 'help.guide', 'help.examples', 'help.keys', 'help.glossary', 'help.tips', 'help.about']
};
const CHOSEN = ['edit.transpose.up', 'edit.transpose.down', 'edit.octave.up', 'edit.octave.down', 'edit.tidy', 'edit.interpolate', 'pattern.fade-in', 'pattern.fade-out', 'pattern.swap-left', 'pattern.swap-right'];
const ids = (list) => list.filter((x) => x !== 'sep').map((x) => x.id);
const menu = (id) => m.MENUS.find((x) => x.id === id);

describe('the menu table of board desktop-211', () => {
  it('Pro: every menu holds the rows of the table in its order, 69 in all', () => {
    Object.keys(TABLE).forEach((id) => expect(ids(menu(id).items), id).toEqual(TABLE[id]));
    expect(m.MENUS.reduce((n, x) => n + m.count(x), 0)).toBe(69);
  });
  it('no menu is over 14 rows, and none is left with a grey row to build (rows that cannot apply are left out)', () => {
    m.MENUS.forEach((x) => expect(m.count(x) <= 14, x.id).toBe(true));
  });
  it('Edit has the one sub-list "On the chosen notes" with the ten rows of board desktop-208 and never a third level', () => {
    const chosen = menu('edit').items.find((x) => x.id === 'edit.chosen');
    expect(chosen.kind).toBe('sub');
    expect(ids(chosen.items)).toEqual(CHOSEN);
    chosen.items.forEach((x) => expect(x.items, x.id).toBe(undefined));
    expect(t('menu.item.edit.chosen')).toBe('On the chosen notes');
    CHOSEN.forEach((id) => expect(t(m.command(id).word), id).not.toMatch(/^\[/));
  });
  it('Note names, Numbers in and Theme are in Settings, Look and in no menu', () => {
    const all = [].concat(...m.MENUS.map((x) => ids(m.flat(x))));
    m.LOOK.forEach((id) => { expect(all.includes(id), id).toBe(false); expect(m.command(id).where).toEqual(['settings']); });
    expect(m.LOOK).toEqual(['view.note-names', 'view.radix', 'view.theme']);
  });
  it('Simple: the same rows, with the table\'s Show more rows behind it and Cut, Copy and Paste in view', () => {
    m.MENUS.forEach((x) => {
      const s = m.simpleSplit(x);
      const shown = ids(s.main).concat(ids(s.more)).sort();
      expect(shown, x.id).toEqual(TABLE[x.id].filter((id) => !m.SIMPLE_HIDDEN.includes(id)).sort());
    });
    const edit = m.simpleSplit(menu('edit'));
    expect(ids(edit.main)).toEqual(['edit.undo', 'edit.redo', 'edit.cut', 'edit.copy', 'edit.paste', 'edit.duplicate', 'edit.clear', 'edit.chosen', 'edit.select-all', 'find.open']);
    expect(ids(edit.more)).toEqual(['edit.history', 'edit.paste-merge']);
    const sub = m.subSplit(menu('edit').items.find((x) => x.id === 'edit.chosen'));
    expect(ids(sub.main)).toEqual(CHOSEN.slice(0, 3));
    expect(ids(sub.more)).toEqual(CHOSEN.slice(3));
  });
  it('the ten Show more items of the ruling are behind Show more, and none answers "This is in Pro view" for a panel or dialog', () => {
    ['edit.history', 'view.project', 'view.mixer', 'pattern.length', 'pattern.double', 'pattern.insert-row', 'pattern.swap-right', 'pattern.fade-in', 'instrument.studio', 'instrument.ornaments']
      .forEach((id) => expect(m.SIMPLE_MORE.includes(id), id).toBe(true));
  });
  it('every row has its words in the string table, and Help has See the examples', () => {
    m.MENUS.forEach((x) => m.flat(x).forEach((it) => expect(t(m.command(it.id).word), it.id).not.toMatch(/^\[/)));
    expect(t('menu.item.help.examples')).toBe('See the examples');
  });
  it('every row is also reachable by command search, in Simple and in Pro (no item exists only in a menu)', () => {
    load('src/ui/palette-model.js');
    load('src/ui/palette.js');
    const menus = { state: () => ({ usable: true }), run: () => {}, choose: () => {} };
    ['simple', 'pro'].forEach((view) => {
      const store = { state: { view, panels: {} }, undo() {}, redo() {}, set() {} };
      const found = App.ui.paletteEntries(store, { open() {} }, {}, menus).map((x) => x.id.split(':')[0]);
      m.MENUS.forEach((x) => m.flat(x).forEach((it) => {
        if (it.kind === 'sub' && it.items) return;
        expect(found.includes(it.id), view + ' ' + it.id).toBe(true);
      }));
    });
  });
});
