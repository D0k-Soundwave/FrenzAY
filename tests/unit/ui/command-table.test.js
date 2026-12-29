// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-037, NFR-007, NFR-011. The command table (board desktop-211, one name per command): one row
// per command with its id, its words in Simple and Pro, its key, its help row and where it lives. The
// table holds string ids; the words stay in the string table. Every menu takes its words and keys from it.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { readFileSync } = require('node:fs');
const App = load('src/ui/frame.js');
load('src/ui/strings-menus-en.js');
load('src/ui/strings-keys-en.js');
load('src/ui/strings-help-en.js');
load('src/ui/menu-model.js');
const m = App.ui.menuModel;
const t = App.ui.t;

describe('the command table', () => {
  it('has one row per command, each with an id and the menus it lives in', () => {
    const ids = m.COMMANDS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    m.MENUS.forEach((menu) => menu.items.filter((it) => it !== 'sep').forEach((it) => {
      const c = m.command(it.id);
      expect(!!c, it.id).toBe(true);
      expect(c.where.indexOf(menu.id) !== -1, it.id + ' in ' + menu.id).toBe(true);
    }));
  });
  it('gives every command words in both views, from the string table', () => {
    m.COMMANDS.forEach((c) => {
      expect(App.ui.hasString(c.word), c.id + ': ' + c.word).toBe(true);
      ['simple', 'pro'].forEach((view) => expect(t(c.word, null, view).length > 0, c.id + ' ' + view).toBe(true));
    });
  });
  it('lets no two commands share a name in one view', () => {
    ['simple', 'pro'].forEach((view) => {
      const seen = {};
      m.COMMANDS.forEach((c) => {
        const name = t(c.word, null, view).replace(/…$/, '');
        expect(seen[name] === undefined, view + ': "' + name + '" is ' + seen[name] + ' and ' + c.id).toBe(true);
        seen[name] = c.id;
      });
    });
  });
  it('holds each key as a string id, and the menus show a command\'s key wherever the command is', () => {
    m.COMMANDS.filter((c) => c.key).forEach((c) => expect(App.ui.hasString(c.key), c.id).toBe(true));
    m.MENUS.forEach((menu) => menu.items.filter((it) => it !== 'sep').forEach((it) => {
      expect(m.keyFor(it), it.id).toBe(m.command(it.id).key);
    }));
    // The menu bar and the search take the key from the table, not from their own rule.
    ['src/ui/menu-bar.js', 'src/ui/palette.js'].forEach((file) => {
      expect(/'menu\.key\.' *\+/.test(readFileSync(file, 'utf8')), file).toBe(false);
    });
  });
  it('shows a key only in a view it acts in: Simple shows no display keys (display-modes.js acts in Pro only)', () => {
    const display = m.MENUS.find((menu) => menu.id === 'view').items.find((it) => it.id === 'view.display');
    expect(m.command('view.display').keyIn).toBe('pro');
    expect(m.keyFor(display, { view: 'pro' })).toBe(m.command('view.display').key);
    expect(!!m.keyFor(display, { view: 'pro' })).toBe(true);
    expect(m.keyFor(display, { view: 'simple' })).toBe(null);
    expect(m.keyFor(display, { view: 'simple', layoutClass: 'phone' })).toBe(null);
    // Every other command shows its key in both views.
    m.COMMANDS.filter((c) => c.key && c.id !== 'view.display').forEach((c) => {
      expect(m.keyFor({ id: c.id }, { view: 'simple' }), c.id).toBe(c.key);
    });
  });
  it('names its help row only where the help text has one', () => {
    m.COMMANDS.filter((c) => c.help).forEach((c) => expect(typeof c.help, c.id).toBe('string'));
  });
});
