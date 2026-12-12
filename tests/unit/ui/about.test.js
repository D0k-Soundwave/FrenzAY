// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: LIC-004, NFR-007, NFR-009. The About screen (docs/design/about.md,
// help text AQ): its words, what it lists, where it opens from. The name,
// version and source link come from the identity file; the list is built
// from the notices data; the licence text is a JS string, never fetched.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { readFileSync } = require('node:fs');
const App = load('src/ui/about-model.js');
load('src/ui/strings-about-en.js');
load('src/ui/notices-data.js');
load('src/ui/gpl-data.js');
const about = App.ui.aboutModel;
const t = App.ui.t;
const app = App.identity.name;

describe('the words (help text AQ)', () => {
  it('are as the help text has them', () => {
    expect(t('about.title')).toBe('About ' + app);
    expect(t('about.version', { version: '1.2.3', date: '30 November 2026' })).toBe('Version 1.2.3 · 30 November 2026');
    expect(t('about.tagline')).toBe('Music for the ZX Spectrum\'s sound chip, free and open for everyone.');
    expect(t('about.made-by', { name: 'N' })).toBe('Made by N (Raww Arse)');
    expect(t('about.yours')).toBe('Your music is yours. Files you export hold only your music and ' + app + '\'s own player, which you may use for anything, with no credit needed.');
    expect(t('about.licence')).toBe(app + ' is free software under the GNU General Public License, version 3 or later. You may use it, change it and share it.');
    expect(t('about.read-licence')).toBe('Read the licence');
    expect(t('about.source')).toBe('Source code');
    expect(t('about.built-with')).toBe('Built with');
    expect(t('about.licence-text')).toBe('Licence text');
    expect(t('about.thanks')).toBe('Thanks');
    expect(t('about.thanks-to')).toBe('With thanks, respect and love to Agent-X, LaesQ, oRs, Yerzmyey and Gasman – you guys are the greatest!');
  });
  it('the made-by name is the link text', () => {
    expect(t('about.made-by.name')).toBe('D0k');
  });
  it('the menu word is one line, with the name from the identity file', () => {
    expect(t('about.menu')).toBe('About ' + app);
  });
});

describe('what the screen shows', () => {
  it('the version is the app\'s and the name the identity file\'s', () => {
    const f = about.facts();
    expect(f.name).toBe(App.identity.name);
    expect(f.version).toBe(App.version);
    expect(f.webAddress).toBe(App.identity.webAddress);
    expect(f.sourceAddress).toBe(App.identity.sourceAddress);
    expect(/^https:\/\//.test(f.sourceAddress)).toBe(true);
  });
  it('the version line has the date only when the release has one', () => {
    expect(about.versionLine({ version: '1.0.0', date: '' })).toBe('Version 1.0.0');
    expect(about.versionLine({ version: '1.0.0', date: '5 December 2026' })).toBe('Version 1.0.0 · 5 December 2026');
  });
  it('lists every "In use" component of the notices, in order, with its licence texts', () => {
    const rows = about.components();
    expect(rows.map((r) => r.name)).toEqual(App.ui.notices.components.map((c) => c.name));
    expect(rows.length >= 6).toBe(true);
    rows.forEach((r) => {
      expect(r.licence.length > 0, r.name).toBe(true);
      expect(r.texts.length > 0, r.name).toBe(true);
      expect(r.texts[0].text.length > 200, r.name).toBe(true);
    });
  });
  it('the thanks are the courtesy credits, the Sound Tracker one among them', () => {
    const lines = about.thanks();
    expect(lines).toEqual(App.ui.notices.thanks);
    expect(lines.indexOf('Sound Tracker (STC) format knowledge from avray.ru and RAMSOFT.')).toBeGreaterThan(-1);
  });
  it('the notices file carries the credit line', () => {
    expect(readFileSync('THIRD_PARTY_NOTICES.md', 'utf8')).toContain('- Sound Tracker (STC) format knowledge from avray.ru and RAMSOFT.');
  });
  it('the licence text is the GNU GPL, version 3, as a string in a JS file, equal to the licence file', () => {
    const text = about.licenceText();
    expect(text.indexOf('GNU GENERAL PUBLIC LICENSE')).toBeGreaterThan(-1);
    expect(text).toContain('Version 3, 29 June 2007');
    expect(text.length > 30000).toBe(true);
    expect(text).toBe(readFileSync('LICENSES/GPL-3.0-or-later.txt', 'utf8').replace(/\r\n/g, '\n'));
  });
});

describe('where it opens from', () => {
  it('the Pro Help menu ends with About, after a rule', () => {
    load('src/ui/strings-menus-en.js');
    load('src/ui/strings-keys-en.js');
    load('src/ui/menu-model.js');
    const help = App.ui.menuModel.MENUS.find((m) => m.id === 'help').items;
    expect(help.slice(-2).map((x) => (x === 'sep' ? 'sep' : x.id))).toEqual(['sep', 'help.about']);
    expect(t('menu.item.help.about')).toBe('About ' + app);
  });
  it('is in command search as About, found by the word "licence" too', () => {
    load('src/ui/strings-palette-en.js');
    load('src/ui/palette-model.js');
    load('src/ui/palette.js');
    let ran = 0;
    const store = { state: { view: 'simple', panels: {} }, undo() {}, redo() {}, set() {} };
    const list = App.ui.paletteEntries(store, { about: () => { ran++; } }, {});
    const e = list.find((x) => x.id === 'help-about');
    expect(e.label).toBe('About ' + app);
    expect(/licen[cs]e/.test(e.words)).toBe(true);
    e.run();
    expect(ran).toBe(1);
    expect(App.ui.paletteEntries(store, {}, {}).some((x) => x.id === 'help-about')).toBe(false);
  });
});

describe('the data files', () => {
  it('the licence data is what the licence file makes now', () => {
    const make = require('../../../scripts/make-gpl-data.js');
    expect(readFileSync(make.OUT, 'utf8')).toBe(make.build(readFileSync(make.SOURCE, 'utf8')));
  });
});

describe('the built-with list', () => {
  it('writes VexFlow with its own capitals', () => {
    const names = about.components().map((r) => r.name);
    expect(names.some((n) => /vexflow/i.test(n) && n.indexOf('VexFlow') === -1)).toBe(false);
    expect(names.indexOf('VexFlow') !== -1).toBe(true);
  });
});

describe('what the screen says', () => {
  it('the load-failed line is as the help text has it', () => {
    expect(App.ui.t('about.failed', { reason: 'x' })).toBe('The About screen couldn\'t open: x');
  });
});
