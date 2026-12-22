// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-008, EXP-011, UIX-009, ENG-012, NFR-007. Settings
// (board desktop-32-settings-files.png, help text AG,
// docs/design/import-export.md 3.1): six sections, Files open; the Spectrum
// song form, the files to export for each machine, Made for and Ask where
// to save, kept on this device; what is kept is put right when read.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/settings-model.js');
load('src/ui/strings-settings-en.js');
load('src/ui/strings-en.js');
const settings = App.ui.settingsModel;
const t = App.ui.t;
const app = App.identity.name;

describe('the words (help text AG)', () => {
  it('the title, the seven sections (Help from board desktop-204) and the Files lines, as the help text has them', () => {
    expect(t('settings.title')).toBe('Settings');
    expect(settings.SECTIONS.map((s) => t('settings.section.' + s))).toEqual(['Look', 'Sound', 'Keyboard and MIDI', 'Files', 'Saving', 'Help', 'About']);
    expect(t('settings.files')).toBe('Files');
    expect(t('settings.song-form')).toBe('Spectrum song form · Smallest / Compact (XAY) / Stream');
    expect(t('settings.song-form-help')).toBe('Used for every Spectrum file you save, until you change it. You can still change it for one save in Save as.');
    expect(t('settings.default-files')).toBe('Files to save');
    expect(t('settings.default-files-help')).toBe('The files ticked when you open Save as, for each machine.');
    expect(t('settings.made-for')).toBe('Made for · Spectrum 128K / Pentagon');
    expect(t('settings.made-for-help')).toBe('The machine new songs are made for. Each song keeps its own.');
    expect(t('settings.ask-where')).toBe('Ask where to save · Once per export / Every file');
    expect(t('settings.ask-where-help')).toBe('Ask for a folder once and save every file there, where the browser allows it.');
    expect(t('settings.kept')).toBe('Settings are kept on this device. They change nothing in your songs.');
    expect(t('settings.form-help')).toBe(`Smallest lets ${app} pick whichever form makes the file smallest. Choose a form to always use that one.`);
  });
});

describe('what Settings > Files holds', () => {
  it('as it starts: Smallest, the files each machine ticks now, the 128K, once per export', () => {
    expect(settings.clean(null)).toEqual({
      // Only the Project file on first use (import-export.md 12.2; D0k, 5 December 2026).
      songForm: 'smallest', files: { ZX128: ['project'], PENTAGON: ['project'], PC: ['project'] }, madeFor: 'ZX128', askWhere: 'once'
    });
  });

  it('anything unknown is put right: a form, a machine, a file or a way to ask that is not offered', () => {
    const c = settings.clean({ songForm: 'tiny', files: { ZX128: ['asm', 'nex', 'tap'], PC: ['tap', 'vgm'], MSX: ['tap'] }, madeFor: 'MSX', askWhere: 'never' });
    expect(c.songForm).toBe('smallest');
    expect(c.files).toEqual({ ZX128: ['tap', 'asm'], PENTAGON: ['project'], PC: ['vgm'] });
    expect(c.madeFor).toBe('ZX128');
    expect(c.askWhere).toBe('once');
    expect(settings.clean({ songForm: 'stream', madeFor: 'PENTAGON', askWhere: 'each' })).toEqual(Object.assign(settings.clean(null), { songForm: 'stream', madeFor: 'PENTAGON', askWhere: 'each' }));
  });

  it('the files offered for each machine, in the board\'s order: the Spectrum files, then PC\'s', () => {
    const rows = settings.fileRows();
    expect(rows.map((r) => r.id)).toEqual(['ZX128', 'PENTAGON', 'PC']);
    // Settings, Files gains the Project file, first (import-export.md 12.2 point 5).
    // The .tzx beside the .tap, like the others (FMT-028; D0k, 7 December 2026; the .csw dropped the same day).
    expect(rows[0].files).toEqual(['project', 'tap', 'tzx', 'pt3', 'asm', 'wav', 'xay']);
    expect(rows[1].files).toEqual(['project', 'tap', 'tzx', 'pt3', 'asm', 'wav', 'xay']);
    expect(rows[2].files).toEqual(['project', 'pt3', 'psg', 'ym', 'vgm', 'wav']);
    expect(settings.fileLabel('project')).toBe('Project file');
    expect(rows.map((r) => r.name)).toEqual(['Spectrum 128K', 'Pentagon', 'PC']);
    expect(settings.fileLabel('wav')).toBe('WAV');
    expect(settings.fileLabel('tap')).toBe('.tap');
  });

  it('the .tzx is ticked like the others, kept in the export\'s order, and not offered for PC; a .csw is never kept', () => {
    let c = settings.clean(null);
    c = settings.toggle(c, 'ZX128', 'tzx', true);
    c = settings.toggle(c, 'ZX128', 'tap', true);
    expect(c.files.ZX128).toEqual(['project', 'tap', 'tzx']);
    c = settings.toggle(c, 'PC', 'tzx', true);
    expect(c.files.PC).toEqual(['project']);
    expect(settings.fileLabel('tzx')).toBe('.tzx');
    // A setting saved while the .csw was offered.
    expect(settings.clean({ files: { ZX128: ['project', 'tap', 'tzx', 'csw'] } }).files.ZX128).toEqual(['project', 'tap', 'tzx']);
    expect(settings.toggle(c, 'ZX128', 'csw', true).files.ZX128).toEqual(['project', 'tap', 'tzx']);
  });

  it('ticking and unticking a file, choosing a form, a machine and a way to ask', () => {
    let c = settings.clean(null);
    c = settings.toggle(c, 'ZX128', 'asm', true);
    expect(c.files.ZX128).toEqual(['project', 'asm']);
    c = settings.toggle(c, 'ZX128', 'project', false);
    expect(c.files.ZX128).toEqual(['asm']);
    c = settings.set(c, { songForm: 'compact', madeFor: 'PENTAGON', askWhere: 'each' });
    expect([c.songForm, c.madeFor, c.askWhere]).toEqual(['compact', 'PENTAGON', 'each']);
  });

  it('Made for offers the machines of this release, named as the board names them', () => {
    expect(settings.madeForChoices().map((x) => [x.id, x.name])).toEqual([['ZX128', 'Spectrum 128K'], ['PENTAGON', 'Pentagon']]);
  });
});

describe('Settings > Look: the theme (UIX-009)', () => {
  it('offers the four themes in the order dark, light, high contrast, retro, named as the status bar names them', () => {
    expect(settings.themeChoices().map((c) => c.id)).toEqual(['dark', 'light', 'contrast', 'retro']);
    expect(settings.themeChoices().map((c) => c.name)).toEqual(['Dark', 'Light', 'High contrast', 'Retro']);
  });
  it('puts right a theme that was kept: anything unknown is dark', () => {
    expect(settings.cleanTheme('retro')).toBe('retro');
    expect(settings.cleanTheme('neon')).toBe('dark');
    expect(settings.cleanTheme(null)).toBe('dark');
  });
});
