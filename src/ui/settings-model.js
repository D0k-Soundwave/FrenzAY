// SPDX-License-Identifier: GPL-3.0-or-later
// Settings' workings (board desktop-32-settings-files.png, help text AG,
// docs/design/import-export.md 3.1, docs/design/machines.md): the six
// sections, and what the Files section holds: the Spectrum song form, the
// files ticked for each machine, the machine new songs are made for, and
// whether to ask for a folder once per export or for every file. Kept on
// this device under the setting 'filesSetting' (the export reads the same
// value). Seven sections since Help (hover help, board desktop-204). Every machine comes from the table (core.machines).
//
// Pure: no page. Loaded on first use with Settings.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // Help (board desktop-204) holds the hover help choices; it sits before About [draft place: board desktop-195's list
  // has no Help, and no board draws where it goes].
  var SECTIONS = ['look', 'sound', 'keys', 'files', 'saving', 'help', 'about'];
  var FORMS = ['smallest', 'compact', 'stream'];
  var ASK = ['once', 'each'];
  // PC: the files that play away from the Spectrum (import-export.md 3).
  var PC_FILES = ['pt3', 'psg', 'ym', 'vgm', 'wav'];
  var LABELS = { wav: 'WAV' };
  // The Project file is first in every row (import-export.md 12.2 point 5),
  // named by its tile's words.
  function label(id) { return id === 'project' ? ui.t('save.tile.project') : LABELS[id] || '.' + id; }

  // The themes, in the order the status bar steps through them (the store's list).
  var THEMES = ['dark', 'light', 'contrast', 'retro'];
  function themeChoices() { return THEMES.map(function (id) { return { id: id, name: ui.t('theme.' + id) }; }); }
  function cleanTheme(x) { return THEMES.indexOf(x) !== -1 ? x : 'dark'; }

  function machines() { return App.core.machines.listed(); }

  // A choice's names, from a "Label · First / Second" line.
  function names(id) { return (ui.t(id).split(' · ')[1] || '').split(' / '); }

  // Made for: the machines of this release, named as the setting's line
  // names them (a machine past the line's names takes its table name).
  function madeForChoices() {
    var n = names('settings.made-for');
    return machines().map(function (m, i) { return { id: m.id, name: n[i] || m.name }; });
  }

  // Files to save: a row for each machine, then PC; the Project file first in each.
  function fileRows() {
    return madeForChoices().map(function (c) {
      return { id: c.id, name: c.name, files: ['project'].concat(App.core.machines.machine(c.id).files) };
    }).concat([{ id: 'PC', name: ui.t('settings.pc'), files: ['project'].concat(PC_FILES) }]);
  }
  function fileLabel(id) { return label(id); }

  // On first use only the Project file (D0k, 5 December 2026).
  function builtIn() { return ['project']; }

  function clean(x) {
    var a = x && typeof x === 'object' ? x : {};
    var given = a.files && typeof a.files === 'object' ? a.files : {};
    var files = {};
    fileRows().forEach(function (row) {
      var list = Array.isArray(given[row.id]) ? given[row.id] : builtIn(row.id);
      // In the export's order of files: as ticked, those the machine offers.
      var order = ['project', 'tap', 'tzx', 'asm', 'pt3', 'xay', 'psg', 'ym', 'vgm', 'wav'];
      files[row.id] = order.filter(function (id) { return list.indexOf(id) !== -1 && row.files.indexOf(id) !== -1; });
    });
    var made = madeForChoices().map(function (c) { return c.id; });
    return {
      songForm: FORMS.indexOf(a.songForm) !== -1 ? a.songForm : 'smallest',
      files: files,
      madeFor: made.indexOf(a.madeFor) !== -1 ? a.madeFor : made[0],
      askWhere: ASK.indexOf(a.askWhere) !== -1 ? a.askWhere : 'once'
    };
  }

  function toggle(s, target, file, on) {
    var c = clean(s);
    var list = (c.files[target] || []).filter(function (x) { return x !== file; });
    if (on) list.push(file);
    var files = {};
    Object.keys(c.files).forEach(function (k) { files[k] = k === target ? list : c.files[k]; });
    return clean({ songForm: c.songForm, files: files, madeFor: c.madeFor, askWhere: c.askWhere });
  }

  function set(s, changes) {
    var c = clean(s);
    Object.keys(changes || {}).forEach(function (k) { c[k] = changes[k]; });
    return clean(c);
  }

  ui.settingsModel = {
    SECTIONS: SECTIONS, FORMS: FORMS, ASK: ASK, SETTING: 'filesSetting', THEME_SETTING: 'theme', themeChoices: themeChoices, cleanTheme: cleanTheme,
    names: names, madeForChoices: madeForChoices, fileRows: fileRows, fileLabel: fileLabel,
    clean: clean, toggle: toggle, set: set
  };
})();
