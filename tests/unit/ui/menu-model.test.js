// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-001, UIX-017, NFR-007, NFR-008. The Pro menu bar's contents
// (docs/design/menus.md): eight menus in order, none over 14 items, every
// label and key worded in the string table, the items for unbuilt features
// left out, and the code loaded on first use, not at start-up.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { readFileSync } = require('node:fs');
const App = load('src/ui/frame.js');
load('src/ui/strings-menus-en.js');
load('src/ui/strings-keys-en.js');
load('src/ui/menu-model.js');
load('src/ui/help/registry-data.js');
load('src/ui/help/help-model.js');
const { menuModel: m, t } = App.ui;

const ids = (menu) => menu.items.filter((x) => x !== 'sep').map((x) => x.id);

describe('the menus', () => {
  it('are the eight of the design, in order, each with its own first letter', () => {
    expect(m.MENUS.map((x) => x.id)).toEqual(['file', 'edit', 'view', 'song', 'pattern', 'instrument', 'tools', 'help']);
    expect(m.MENUS.map((x) => x.letter)).toEqual(['F', 'E', 'V', 'S', 'P', 'I', 'T', 'H']);
    expect(m.byLetter('e')).toBe(1);
    expect(m.byLetter('x')).toBe(-1);
  });
  it('hold at most 14 items each, with no separator at an end or two in a row', () => {
    m.MENUS.forEach((menu) => {
      expect(m.count(menu) <= m.MAX_ITEMS, menu.id).toBe(true);
      expect(menu.items[0]).not.toBe('sep');
      expect(menu.items[menu.items.length - 1]).not.toBe('sep');
      menu.items.forEach((x, i) => { if (x === 'sep') expect(menu.items[i - 1]).not.toBe('sep'); });
    });
  });
  it('use each item id once, and keep the ids the design gives', () => {
    const all = [].concat(...m.MENUS.map(ids));
    expect(new Set(all).size).toBe(all.length);
    // One Open, one Save (import-export.md 12, board FileMenu): no Import, Import sounds or Export.
    // Board desktop-211's order, most likely first (the chosen-notes rows still flat in Edit).
    expect(ids(m.MENUS[0])).toEqual(['file.save', 'file.save-as', 'file.new', 'file.open', 'file.recent', 'file.settings', 'file.earlier', 'file.backup', 'file.print', 'file.start']);
    expect(ids(m.MENUS[1])).toEqual(['edit.undo', 'edit.redo', 'edit.history', 'edit.cut', 'edit.copy', 'edit.paste', 'edit.duplicate', 'edit.clear', 'edit.transpose.up', 'edit.transpose.down', 'edit.tidy', 'edit.select-all', 'edit.paste-merge', 'find.open']);
  });
  it('leave out the items of features not built yet: no Lab, Help for this (Songs in this project and Sound effects are built, M4.25)', () => {
    const all = [].concat(...m.MENUS.map(ids));
    ['tools.lab', 'help.this'].forEach((id) => expect(all.includes(id), id).toBe(false));
  });
  it('show the items built from the Simple tools and the new settings, in the order of the design (board desktop-211)', () => {
    const by = (id) => ids(m.MENUS.find((x) => x.id === id));
    expect(by('song')).toEqual(['play.play', 'play.stop', 'play.from-here', 'play.loop', 'song.tempo', 'song.key', 'tempo.tap', 'song.machine', 'check.run', 'song.list']);
    // The swaps and fades stay at Pattern's foot until Edit's "On the chosen notes" list is built.
    expect(by('pattern')).toEqual(['pattern.new', 'pattern.copy', 'pattern.rename', 'pattern.next', 'pattern.prev', 'pattern.insert-row', 'pattern.delete-row', 'pattern.length', 'pattern.double', 'pattern.halve', 'pattern.swap-left', 'pattern.swap-right', 'pattern.fade-in', 'pattern.fade-out']);
    expect(by('instrument')).toEqual(['instrument.choose', 'octave.up', 'octave.down', 'sounds.make', 'instrument.studio', 'instrument.ornaments']);
    expect(by('tools')).toEqual(['simple.record', 'simple.metronome', 'tools.room-map', 'tools.sfx']);
    expect(by('help')).toEqual(['help.lesson', 'help.lessons', 'help.keys', 'help.glossary', 'help.tips', 'help.about']);
    // Note names, Numbers in and Theme stay at View's foot until Settings > Look holds them (board desktop-208).
    expect(by('view')).toEqual(['view.display', 'view.fit', 'view.zoom-choice', 'view.project', 'view.mixer', 'view.simple', 'view.pro', 'view.layout', 'view.order', 'view.note-names', 'view.radix', 'view.theme']);
    expect(by('edit').slice(-3)).toEqual(['edit.select-all', 'edit.paste-merge', 'find.open']);
  });
  it('word every item, and every key shown, in the string table', () => {
    const all = [].concat(...m.MENUS.map((x) => x.items)).filter((x) => x !== 'sep');
    all.forEach((x) => {
      expect(t(m.command(x.id).word), x.id).not.toMatch(/^\[/);
      if (x.kind !== 'sub') return;
    });
    ['file.open', 'file.save', 'file.save-as', 'file.print', 'file.settings', 'edit.undo', 'edit.redo', 'edit.history', 'edit.cut', 'edit.copy', 'edit.paste', 'edit.paste-merge', 'edit.duplicate', 'edit.select-all', 'edit.clear',
      'edit.transpose.up', 'edit.transpose.down', 'find.open', 'view.project', 'view.mixer', 'play.play', 'play.from-here', 'play.stop', 'pattern.insert-row', 'pattern.delete-row', 'octave.up', 'octave.down']
      .forEach((id) => expect(t('menu.key.' + id), id).not.toMatch(/^\[/));
  });
  it('use the labels of the design, and no key inside a label', () => {
    expect(t('menu.item.edit.history')).toBe('Undo history…');
    expect(t('menu.item.edit.paste-merge')).toBe('Paste and merge');
    expect(t('menu.item.edit.select-all')).toBe('Choose all');
    expect(t('menu.item.view.display')).toBe('Tracker, Piano roll, Notation, Split or Tab');
    expect(t('menu.item.song.key')).toBe('Key and time…');
    expect(t('menu.item.pattern.double')).toBe('Double the pattern');
    expect(t('menu.item.octave.up')).toBe('Octave up');
    expect(t('menu.item.help.lesson')).toBe('Your first tune');
    expect(t('menu.item.help.lessons')).toBe('Lessons');
    expect(t('menu.item.file.start')).toBe('Start page');
    expect(t('menu.key.file.save-as')).toBe('Ctrl+Shift+S');
    expect(m.ariaKeys('Ctrl+Shift+S')).toBe('Control+Shift+S');
    expect(m.ariaKeys('Shift+Page Up')).toBe('Shift+PageUp');
    expect(t('menu.key.view.display')).toBe('Alt+1 to 5');
    expect(m.ariaKeys('Alt+1 to 5')).toBe('Alt+1 Alt+2 Alt+3 Alt+4 Alt+5');
  });
  it('the choices under View are the five displays and the four themes', () => {
    expect(m.CHOICES['view.display'].map((c) => c[0])).toEqual(['tracker', 'roll', 'notation', 'split', 'tab']);
    expect(m.CHOICES['view.theme'].map((c) => c[0])).toEqual(['dark', 'light', 'contrast', 'retro']);
    expect(m.CHOICES['view.note-names'].map((c) => c[0])).toEqual(['tracker', 'music']);
    expect(m.CHOICES['view.radix'].map((c) => c[0])).toEqual(['hex', 'dec']);
    m.CHOICES['view.theme'].concat(m.CHOICES['view.display'], m.CHOICES['view.note-names'], m.CHOICES['view.radix']).forEach((c) => expect(t(c[1]), c[1]).not.toMatch(/^\[/));
  });
  it('word Room map, the Made for title and what an off length item says', () => {
    expect(t('menu.item.tools.room-map')).toBe('Room map');
    expect(t('song.machine')).toBe('Made for');
    expect(t('menu.not-for-parts-help')).toBe('Not for a pattern written in parts');
    expect(App.ui.help.entry('menu.not-for-parts').what).toBe('Not for a pattern written in parts');
  });
  it('the Room map item has its own hover row', () => {
    const all = [].concat(...m.MENUS.map((x) => x.items)).filter((x) => x !== 'sep');
    expect(all.find((x) => x.id === 'tools.room-map').help).toBe('tools.room-map');
  });
  it('an item names its own help row only where the help text has one', () => {
    const all = [].concat(...m.MENUS.map((x) => x.items)).filter((x) => x !== 'sep');
    all.forEach((x) => { if (x.help) expect(!!App.ui.help.ENTRIES[x.help], x.help).toBe(true); });
  });
});

describe('the menus in Simple view', () => {
  const by = (id) => m.MENUS.find((x) => x.id === id);
  const names = (list) => list.filter((x) => x !== 'sep').map((x) => x.id);
  it('keep the Pro-only items behind Show more: nothing is removed but what simple-mode.md 3 hides (Octave), nothing twice', () => {
    m.MENUS.forEach((menu) => {
      const s = m.simpleSplit(menu);
      expect(names(s.main).concat(names(s.more)).sort(), menu.id).toEqual(ids(menu).filter((id) => !m.SIMPLE_HIDDEN.includes(id)).sort());
      [s.main, s.more].forEach((list) => {
        if (list[0] === 'sep' || list[list.length - 1] === 'sep') throw new Error(menu.id + ' has a separator at an end');
        list.forEach((x, i) => { if (x === 'sep' && list[i - 1] === 'sep') throw new Error(menu.id + ' has two separators in a row'); });
      });
    });
  });
  it('treat the grid items, the tracker words and the numbers as Pro-only, and the everyday items as not', () => {
    const pro = (id) => m.proOnly([].concat(...m.MENUS.map((x) => x.items)).find((x) => x !== 'sep' && x.id === id));
    ['edit.paste-merge', 'edit.clear', 'pattern.length', 'pattern.double', 'pattern.halve', 'pattern.insert-row', 'view.radix', 'view.note-names', 'instrument.studio'].forEach((id) => expect(pro(id), id).toBe(true));
    ['file.new', 'file.open', 'file.save', 'edit.undo', 'edit.redo', 'find.open', 'play.play', 'song.tempo', 'pattern.new', 'sounds.make', 'help.lesson', 'help.about'].forEach((id) => expect(pro(id), id).toBe(false));
    expect(m.proOnly('sep')).toBe(false);
  });
  it('hide Octave up and Octave down in Simple view, as simple-mode.md 3 says: not in the menu, not under Show more', () => {
    expect(m.SIMPLE_HIDDEN).toEqual(['octave.up', 'octave.down']);
    const s = m.simpleSplit(by('instrument'));
    expect(names(s.main).concat(names(s.more)).filter((id) => id.startsWith('octave.'))).toEqual([]);
    expect(names(s.main)).toEqual(['instrument.choose', 'sounds.make']);
  });
  // Simple on a PC or tablet does not show the notes as Notation or Tab yet: those two choices are left out
  // until they are built there (menus.md; UIX-037). Pro, and Simple on a phone, keep all five.
  it('leave Notation and Tab out of the display choices in Simple on a PC or tablet', () => {
    const ids = (s) => m.choicesFor('view.display', s).map((c) => c[0]);
    expect(ids({ view: 'simple', layoutClass: 'desktop' })).toEqual(['tracker', 'roll', 'split']);
    expect(ids({ view: 'simple', layoutClass: 'tablet' })).toEqual(['tracker', 'roll', 'split']);
    expect(ids({ view: 'simple', layoutClass: 'phone' })).toEqual(['tracker', 'roll', 'notation', 'split', 'tab']);
    for (const layoutClass of ['desktop', 'tablet', 'phone']) expect(ids({ view: 'pro', layoutClass })).toEqual(['tracker', 'roll', 'notation', 'split', 'tab']);
    expect(m.choicesFor('view.theme', { view: 'simple', layoutClass: 'desktop' })).toEqual(m.CHOICES['view.theme']);
  });
  it('name in the display label only the choices the list shows (one filter for both)', () => {
    const label = (s) => App.ui.t(m.labelFor({ id: 'view.display' }, s));
    expect(label({ view: 'simple', layoutClass: 'desktop' })).toBe('Tracker, Piano roll or Split');
    expect(label({ view: 'simple', layoutClass: 'tablet' })).toBe('Tracker, Piano roll or Split');
    expect(label({ view: 'simple', layoutClass: 'phone' })).toBe('Tracker, Piano roll, Notation, Split or Tab');
    expect(label({ view: 'pro', layoutClass: 'desktop' })).toBe('Tracker, Piano roll, Notation, Split or Tab');
    expect(m.labelFor({ id: 'view.theme' }, { view: 'simple' })).toBe('menu.item.view.theme');
  });
  it('leave the File, Song, Tools and Help menus whole', () => {
    ['file', 'song', 'tools', 'help'].forEach((id) => expect(m.simpleSplit(by(id)).more.length, id).toBe(0));
    expect(names(m.simpleSplit(by('pattern')).more)).toEqual(['pattern.insert-row', 'pattern.delete-row', 'pattern.length', 'pattern.double', 'pattern.halve', 'pattern.swap-left', 'pattern.swap-right', 'pattern.fade-in', 'pattern.fade-out']);
  });
  it('word Pattern and Instrument their Simple way, and the four new boxes', () => {
    expect(t('menu.pattern', null, 'pro')).toBe('Pattern');
    expect(t('menu.pattern', null, 'simple')).toBe('Blocks');
    expect(t('menu.instrument', null, 'pro')).toBe('Instrument');
    expect(t('menu.instrument', null, 'simple')).toBe('Sounds');
    expect(t('menu.button')).toBe('Menu');
    expect(t('menu.show-more')).toBe('Show more');
    expect(t('menu.pro-only')).toBe('This is in Pro view.');
    expect(t('menu.switch-pro')).toBe('Switch to Pro');
  });
  it('word the pattern items in blocks for Simple view and keep their Pro words', () => {
    ['pattern.new', 'pattern.copy', 'pattern.next', 'pattern.prev'].forEach((id) => {
      expect(t('menu.item.' + id, null, 'simple'), id).not.toMatch(/^\[/);
      expect(t('menu.item.' + id, null, 'simple'), id).toMatch(/block/i);
      expect(t('menu.item.' + id, null, 'pro'), id).toMatch(/pattern/i);
    });
  });
});

describe('the menus load on first use', () => {
  it('a group holds the wording, the contents and the menu code, and the start-up list holds none', () => {
    const files = ['src/ui/strings-menus-en.js', 'src/ui/strings-keys-en.js', 'src/ui/keys-sheet.js', 'src/ui/menu-model.js', 'src/ui/print-model.js', 'src/ui/pattern-ops.js', 'src/ui/menu-dialogs.js', 'src/ui/menu-bar.js'];
    // The shared dialogs (loaded on first use too) come first: the menus open them.
    expect(Array.from(App.files.onDemand.menus)).toEqual(['src/ui/dialogs.js'].concat(files));
    const html = readFileSync('index.html', 'utf8');
    for (const f of files) {
      expect(App.files.start.includes(f), f).toBe(false);
      expect(html.includes(f), f).toBe(false);
    }
  });
});

describe('Tidy timing says the notes it left', () => {
  it('the skipped line is worded for many and for one', () => {
    load('src/ui/strings-write-en.js');
    expect(t('tidy.skipped', { n: 3 })).toBe('3 notes stayed where they were: the half-beat they would move to already has a note.');
    expect(App.ui.hasString('tidy.skipped.one')).toBe(true);
  });
});
