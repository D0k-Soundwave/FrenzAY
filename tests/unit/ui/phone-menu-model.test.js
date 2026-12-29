// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-021, UIX-034. The phone's Menu pages and Settings pages (boards phone-215 to phone-224 and phone-280 to
// phone-301): the hub, the seven menus as big buttons (the app's own menu items, nothing invented), where each item
// goes, what Simple keeps behind Show more, and the Settings pages.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/strings-menus-en.js');
load('src/ui/menu-model.js');
load('src/ui/phone-menu-model.js');
const m = App.ui.phoneMenuModel;
const menus = App.ui.menuModel.MENUS;

describe('the Menu hub (board phone-215)', () => {
  it('lists the nine places of the board, in order', () => {
    expect(m.HUB).toEqual(['file', 'edit', 'view', 'song', 'tools', 'help', 'pattern', 'find', 'settings']);
  });
  it('has a menu page for each menu the app has that the boards show', () => {
    ['file', 'edit', 'view', 'song', 'tools', 'help', 'pattern'].forEach((id) => {
      expect(menus.some((x) => x.id === id)).toBe(true);
      expect(m.menuItems(id, 'pro', true).items.length > 0).toBe(true);
    });
  });
});

describe('a menu page', () => {
  it('holds only items the app already has', () => {
    const ids = new Set();
    menus.forEach((menu) => App.ui.menuModel.flat(menu).forEach((it) => ids.add(it.id)));
    m.HUB.forEach((id) => {
      if (id === 'find' || id === 'settings') return;
      m.menuItems(id, 'pro', true).items.forEach((it) => expect(ids.has(it.id)).toBe(true));
    });
  });
  it('leaves out what is for tablets and computers (layout, order, project panel, mixer)', () => {
    const all = [];
    m.HUB.forEach((id) => { if (id !== 'find' && id !== 'settings') m.menuItems(id, 'pro', true).items.forEach((it) => all.push(it.id)); });
    ['view.layout', 'view.order', 'view.project', 'view.mixer'].forEach((id) => expect(all.indexOf(id)).toBe(-1));
  });
  it('keeps the Pro-only items behind Show more in Simple, and shows them in Pro', () => {
    const simple = m.menuItems('pattern', 'simple', false);
    const more = m.menuItems('pattern', 'simple', true);
    const pro = m.menuItems('pattern', 'pro', false);
    expect(simple.hasMore).toBe(true);
    expect(simple.items.some((i) => i.id === 'pattern.length')).toBe(false);
    expect(more.items.some((i) => i.id === 'pattern.length')).toBe(true);
    expect(pro.items.some((i) => i.id === 'pattern.length')).toBe(true);
    expect(pro.hasMore).toBe(false);
  });
  it('sends each item to a page of its own where the boards draw one', () => {
    const to = (id) => m.targetOf(id);
    expect(to('edit.history')).toEqual({ page: 'undo-history' });
    expect(to('song.key')).toEqual({ page: 'key-time' });
    expect(to('song.machine')).toEqual({ page: 'made-for' });
    expect(to('song.tempo')).toEqual({ page: 'tempo' });
    expect(to('tempo.tap')).toEqual({ page: 'tempo' });
    expect(to('play.loop')).toEqual({ page: 'loop-block' });
    expect(to('file.print')).toEqual({ page: 'print-score' });
    expect(to('file.new')).toEqual({ page: 'file-open' });
    expect(to('file.open')).toEqual({ page: 'file-open' });
    expect(to('file.recent')).toEqual({ page: 'file-open' });
    expect(to('file.backup')).toEqual({ page: 'file-backup' });
    expect(to('help.lessons')).toEqual({ page: 'help-lessons' });
    expect(to('help.glossary')).toEqual({ page: 'help-glossary' });
    expect(to('help.keys')).toEqual({ page: 'help-keys' });
    expect(to('view.note-names')).toEqual({ page: 'note-names' });
    expect(to('view.radix')).toEqual({ page: 'note-names' });
    expect(to('pattern.rename')).toEqual({ page: 'pattern-rename' });
    expect(to('pattern.length')).toEqual({ page: 'pattern-length' });
    expect(to('edit.undo')).toBe(null);
  });
  it('names a page for every target, and an icon for every item', () => {
    m.HUB.forEach((id) => {
      if (id === 'find' || id === 'settings') return;
      m.menuItems(id, 'pro', true).items.forEach((it) => {
        expect(typeof it.icon).toBe('string');
        if (it.page) expect(m.PAGES.indexOf(it.page) !== -1).toBe(true);
      });
    });
  });
  it('marks the items that stay on the page (undo, the checks, next and previous)', () => {
    const find = (id) => { let out = null; m.HUB.forEach((h) => { if (h !== 'find' && h !== 'settings') m.menuItems(h, 'pro', true).items.forEach((i) => { if (i.id === id) out = i; }); }); return out; };
    expect(find('edit.undo').stay).toBe(true);
    expect(find('view.pro').stay).toBe(true);
    expect(find('simple.metronome').stay).toBe(true);
    expect(find('pattern.next').stay).toBe(true);
    expect(find('edit.copy').stay).toBe(false);
  });
});

describe('the Display choices of the View page (boards phone-218, phone-294, phone-295)', () => {
  it('are the roll, notation and tab, and the tracker in Pro only', () => {
    expect(m.displayChoices('simple')).toEqual(['roll', 'notation', 'tab']);
    expect(m.displayChoices('pro')).toEqual(['roll', 'notation', 'tab', 'tracker']);
  });
});

describe('the Settings pages (boards phone-280 to phone-285)', () => {
  it('send the nine rows to five pages', () => {
    const pages = {};
    m.SETTINGS.forEach((s) => { pages[s.id] = s.page; });
    expect(pages.look).toBe('set-look');
    expect(pages.time).toBe('set-look');
    expect(pages.background).toBe('set-background');
    expect(pages.game).toBe('set-background');
    expect(pages.files).toBe('set-files');
    expect(pages.sound).toBe('set-sound');
    expect(pages.keys).toBe('set-sound');
    expect(pages.saving).toBe('set-sound');
    expect(pages.about).toBe('set-about');
    expect(new Set(m.SETTINGS.map((s) => s.page)).size).toBe(5);
  });
  it('say which parts of the Settings dialog each page shows', () => {
    expect(m.settingsParts('set-look')).toEqual([['look', ['way', 'hear', 'theme', 'names', 'radix', 'text', 'buzz']], ['look', ['time']]]);
    expect(m.settingsParts('set-background')).toEqual([['look', ['background']], ['files', ['game']]]);
    expect(m.settingsParts('set-files')).toEqual([['files', ['form', 'files', 'made', 'ask']]]);
    expect(m.settingsParts('set-sound')).toEqual([['sound', []], ['keys', []], ['saving', []]]);
  });
});

describe('the small steps of the extra pages', () => {
  it('step a number within its bounds', () => {
    expect(m.step(4, 1, 1, 16)).toBe(5);
    expect(m.step(16, 1, 1, 16)).toBe(16);
    expect(m.step(1, -1, 1, 16)).toBe(1);
  });
  it('turns a loop in bars into rows and back', () => {
    expect(m.barRows(3, 16)).toBe(32);
    expect(m.barOf(32, 16)).toBe(3);
    expect(m.barOf(0, 16)).toBe(1);
  });
});

describe('the icons', () => {
  it('are all icons the app has', () => {
    load('src/ui/icons.js');
    const have = App.ui.ICON_NAMES;
    const used = new Set(Object.keys(m.HUB_ICON).map((k) => m.HUB_ICON[k]));
    m.SETTINGS.forEach((s) => used.add(s.icon));
    m.HUB.forEach((id) => { if (id !== 'find' && id !== 'settings') m.menuItems(id, 'pro', true).items.forEach((i) => used.add(i.icon)); });
    used.forEach((name) => expect(have.indexOf(name) !== -1).toBe(true));
  });
});
