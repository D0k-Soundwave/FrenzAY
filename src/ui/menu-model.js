// SPDX-License-Identifier: GPL-3.0-or-later
// The Pro menu bar's contents (docs/design/menus.md): the eight menus, their
// items in order, and which items are built. An item for a feature that is
// not built yet is left out of this list until it is, never greyed. Without
// the page, so it can be tested.
//
// An item is { id, kind, needs?, help? }:
//   kind 'item' runs a command; 'check' is on or off; 'sub' opens a short
//   list of choices under it (the recent songs, the display, the theme).
//   needs 'grid' means it acts on the pattern grid, so it is switched off
//   while the grid is not on screen; needs 'edit' means it acts on the view
//   in use (the shared choose-and-copy layer), so it is switched off while
//   that view cannot do it.
//   label, keyId: string ids for the item's words and its key, where they are
//   not menu.item.<id> and menu.key.<id> (stand-ins until the design words them).
//   help: the id of the item's own help row, where the help text has one;
//   the others show their menu's help.
// The string 'sep' is a separator.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var MAX_ITEMS = 14;

  function item(id, extra) {
    var o = { id: id, kind: 'item' };
    if (extra) Object.keys(extra).forEach(function (k) { o[k] = extra[k]; });
    return o;
  }

  // The items whose hover help is another item's row: the words are the
  // same, so the Pro menu shows what the Simple control shows.
  var LIKE = { 'song.tempo': 'simple.tempo', 'song.key': 'simple.key', 'song.machine': 'top.chip', 'check.run': 'simple.check', 'sounds.make': 'sounds.make.new' };
  // The items that have a help row under their own id.
  var OWN = ['file.settings', 'edit.undo', 'edit.redo', 'edit.cut', 'edit.copy', 'edit.paste', 'edit.paste-merge', 'edit.select-all', 'edit.clear',
    'edit.tidy', 'view.simple', 'view.pro', 'view.display', 'view.project', 'view.mixer', 'view.note-names', 'view.radix', 'view.theme', 'play.play', 'play.stop',
    'pattern.new', 'pattern.copy', 'pattern.rename', 'pattern.insert-row', 'pattern.delete-row', 'pattern.length', 'pattern.double', 'pattern.halve', 'pattern.next', 'pattern.prev',
    'octave.up', 'octave.down', 'tools.room-map', 'tempo.tap', 'simple.record', 'help.lesson', 'help.tips', 'help.keys', 'help.glossary'];
  function helped(id, extra) {
    var o = extra || {};
    if (o.help === undefined) { if (OWN.indexOf(id) !== -1) o.help = id; else if (LIKE[id]) o.help = LIKE[id]; }
    return item(id, o);
  }

  // The order is board desktop-211's (most likely first; groups split by a line; familiar sets keep
  // their own order). Note names, Numbers in and Theme are Settings, Look (board desktop-208).
  var MENUS = [
    { id: 'file', letter: 'F', items: [
      item('file.save', { help: 'file.save' }), item('file.save-as', { help: 'file.save-as' }), 'sep',
      item('file.new', { help: 'file.new' }), item('file.open', { help: 'file.open' }), item('file.recent', { kind: 'sub', help: 'file.recent' }), 'sep',
      helped('file.settings'), 'sep',
      item('file.earlier', { help: 'file.earlier' }), item('file.backup', { help: 'file.backup' }), 'sep',
      // One Open, one Save (import-export.md 12): Import, Import sounds and
      // Export are gone; Open takes every file, Save as writes every file.
      item('file.print', { help: 'file.print' }), 'sep',
      // The first page and the lessons list, in Simple and Pro (menus.md, the first page from the menu).
      item('file.start')
    ] },
    { id: 'edit', letter: 'E', items: [
      helped('edit.undo'), helped('edit.redo'), item('edit.history'), 'sep',
      helped('edit.cut', { needs: 'edit' }), helped('edit.copy', { needs: 'edit' }), helped('edit.paste', { needs: 'edit' }),
      // Duplicate acts on the view in use, like the rows above (menus.md, Edit).
      item('edit.duplicate', { needs: 'edit', label: 'edit.duplicate', help: 'edit.duplicate' }), helped('edit.clear', { needs: 'edit' }), 'sep',
      // "On the chosen notes" (board desktop-208): one row that opens the ten changes to the chosen notes
      // (never a third level). Its first three rows show in Simple; the last seven sit under Show more there.
      item('edit.chosen', { kind: 'sub', label: 'menu.item.edit.chosen', items: [
        item('edit.transpose.up', { needs: 'pitch', help: 'edit.transpose.up' }), item('edit.transpose.down', { needs: 'pitch', help: 'edit.transpose.down' }),
        item('edit.octave.up', { needs: 'pitch', label: 'menu.item.edit.octave.up' }), item('edit.octave.down', { needs: 'pitch', label: 'menu.item.edit.octave.down' }),
        helped('edit.tidy'), item('edit.interpolate', { needs: 'grid', label: 'edit.interpolate', keyId: 'menu.key.edit.interpolate' }),
        item('pattern.fade-in', { needs: 'grid', label: 'menu.pattern.fade-in' }), item('pattern.fade-out', { needs: 'grid', label: 'menu.pattern.fade-out' }),
        item('pattern.swap-left', { needs: 'grid', label: 'menu.pattern.swap-left', keyId: 'menu.key.pattern.swap-left' }),
        item('pattern.swap-right', { needs: 'grid', label: 'menu.pattern.swap-right', keyId: 'menu.key.pattern.swap-right' })
      ] }), 'sep',
      helped('edit.select-all', { needs: 'edit' }), helped('edit.paste-merge', { needs: 'edit' }), 'sep',
      item('find.open')
    ] },
    { id: 'view', letter: 'V', items: [
      helped('view.display', { kind: 'sub' }), 'sep',
      // Fit and Zoom to the choice act on the view in use (menus.md, View): the words and the key
      // are the zoom buttons' own.
      item('view.fit', { label: 'view.fit', help: 'view.fit' }), item('view.zoom-choice', { label: 'view.zoom-choice', help: 'view.zoom-choice' }), 'sep',
      helped('view.project', { kind: 'check' }), helped('view.mixer', { kind: 'check' }), 'sep',
      helped('view.simple', { kind: 'check' }), helped('view.pro', { kind: 'check' }), 'sep',
      // The Pro layout and the grid's order (UIX-025, UIX-026). Note names, Numbers in and Theme are in
      // Settings, Look (board desktop-208).
      item('view.layout', { kind: 'sub', label: 'menu.layout' }), item('view.order', { kind: 'sub', label: 'menu.order' })
    ] },
    { id: 'song', letter: 'S', items: [
      helped('play.play'), helped('play.stop'), item('play.from-here', { label: 'play.from-here', help: 'play.from-here' }), item('play.loop', { kind: 'check', help: 'play.loop' }), 'sep',
      helped('song.tempo'), helped('song.key'), helped('tempo.tap'), helped('song.machine'), 'sep',
      helped('check.run'),
      // Songs in this project (EDT-013, M4.25; boards desktop-69 and 70).
      item('song.list')
    ] },
    { id: 'pattern', letter: 'P', items: [
      helped('pattern.new'), helped('pattern.copy'), helped('pattern.rename'), 'sep',
      helped('pattern.next'), helped('pattern.prev'), 'sep',
      helped('pattern.insert-row', { needs: 'grid' }), helped('pattern.delete-row', { needs: 'grid' }), 'sep',
      helped('pattern.length'), helped('pattern.double'), helped('pattern.halve')
    ] },
    { id: 'instrument', letter: 'I', items: [
      helped('instrument.choose'), 'sep',
      helped('octave.up'), helped('octave.down'), 'sep',
      helped('sounds.make'), item('instrument.studio', { help: 'stage.sound' }), item('instrument.ornaments', { help: 'stage.chords' })
    ] },
    { id: 'tools', letter: 'T', items: [
      helped('simple.record'), item('simple.metronome', { kind: 'check', help: 'simple.metronome' }), 'sep',
      helped('tools.room-map'), 'sep',
      // Sound effects (SND-006, M4.25; boards desktop-71/72).
      item('tools.sfx')
    ] },
    { id: 'help', letter: 'H', items: [
      helped('help.lesson'), item('help.lessons'), item('help.guide'), item('help.examples'), 'sep',
      helped('help.keys'), helped('help.glossary'), helped('help.tips'), 'sep',
      item('help.about')
    ] }
  ];

  // The choices under an item of kind 'sub' that is not the recent songs:
  // [value, string id].
  var CHOICES = {
    'view.display': [['tracker', 'write.mode.tracker'], ['roll', 'write.mode.roll'], ['notation', 'write.mode.notation'], ['split', 'write.mode.split'], ['tab', 'write.mode.tab']],
    'view.layout': [['timeline', 'layout.timeline'], ['classic', 'layout.classic'], ['standard', 'layout.standard']],
    'view.order': [['chip', 'order.chip'], ['heard', 'order.heard']]
  };
  // The three that live in Settings, Look (board desktop-208); the choices are the one list the start-up code holds.
  Object.keys(ui.LOOK_CHOICES).forEach(function (id) { CHOICES[id] = ui.LOOK_CHOICES[id]; });
  var LOOK = ['view.note-names', 'view.radix', 'view.theme'];

  // Every item of a menu in order, the rows of a sub-list (an item with items) after their row.
  function flat(menu) {
    var out = [];
    menu.items.forEach(function (it) {
      if (it === 'sep') return;
      out.push(it);
      if (it.items) it.items.forEach(function (x) { out.push(x); });
    });
    return out;
  }

  // The choices a sub list shows for the state ({ view, layoutClass }): Simple on a PC or tablet
  // does not show the notes as Notation or Tab yet, so those two are left out there until they are
  // built (menus.md: not shown until built; UIX-037). Every other list is whole.
  var NOT_IN_SIMPLE_WIDE = { 'view.display': ['notation', 'tab'] };
  function choicesFor(id, s) {
    var all = CHOICES[id] || [];
    var out = NOT_IN_SIMPLE_WIDE[id];
    if (!out || !s || s.view !== 'simple' || s.layoutClass === 'phone') return all;
    return all.filter(function (c) { return out.indexOf(c[0]) === -1; });
  }
  // The command table (board desktop-211, one name per command): one row per command, as string ids,
  // { id, word, key, help, where }: word the label's id (its Simple and Pro words are the string
  // table's two forms), key the key text's id or null, help the item's own help row or null, where
  // the menus it lives in ('item' for the right-click menus), keyIn the one view the key acts in where it acts in one only (null: both).
  // Taken from the menus once the strings have loaded, so a key is the same wherever the command is
  // shown. The right-click menus' shared rows are Edit menu commands whose words and keys the shared
  // menu part holds (menu-part.js ITEM_ROWS, open before this group loads), and What is this?.
  // The display keys (Alt+1 to 5) act only in Pro's Write (display-modes.js), so Simple shows no key
  // text on that row, through the same filter as its label.
  var KEY_IN = { 'view.display': 'pro' };
  var table = null, byId = null;
  function keyIdOf(it) {
    var id = it.keyId || 'menu.key.' + it.id;
    return ui.hasString && ui.hasString(id) ? id : null;
  }
  function commands() {
    if (table) return table;
    var list = [], seen = {};
    MENUS.forEach(function (menu) {
      flat(menu).forEach(function (it) {
        var row = seen[it.id];
        if (!row) {
          var shared = itemRow(it.id);
          row = seen[it.id] = {
            id: it.id, word: shared ? shared.word : it.label || 'menu.item.' + it.id, key: shared ? shared.key : keyIdOf(it),
            keyIn: KEY_IN[it.id] || null, help: it.help || null, where: []
          };
          list.push(row);
        }
        if (row.where.indexOf(menu.id) === -1) row.where.push(menu.id);
      });
    });
    LOOK.forEach(function (id) {
      seen[id] = { id: id, word: 'menu.item.' + id, key: null, keyIn: null, help: OWN.indexOf(id) !== -1 ? id : null, where: ['settings'] };
      list.push(seen[id]);
    });
    ui.menuPart.ITEM_ROWS.forEach(function (r) { seen[r.cmd].where.push('item'); });
    var what = ui.menuPart.WHAT;
    seen[what.cmd] = { id: what.cmd, word: what.word, key: null, keyIn: null, help: null, where: ['item'] };
    list.push(seen[what.cmd]);
    byId = seen;
    // Kept once the menus' strings are in; before that each call reads them again.
    if (ui.hasString && ui.hasString('menu.item.file.new')) table = list;
    return list;
  }
  function command(id) { commands(); return byId[id] || null; }
  // A right-click menu's shared row for a command (the shared menu part's ITEM_ROWS), or null.
  function itemRow(id) {
    var rows = ui.menuPart.ITEM_ROWS;
    for (var i = 0; i < rows.length; i++) if (rows[i].cmd === id) return rows[i];
    return null;
  }
  // The key text's string id for a menu item in the state ({ view }): the command's own, or null for
  // none, and null in a view its key does not act in. With no state, the command's key.
  function keyFor(it, s) {
    var c = command(it.id);
    if (!c) return keyIdOf(it);
    return c.keyIn && s && s.view && s.view !== c.keyIn ? null : c.key;
  }

  // The string id of an item's label for the state: the same filter as choicesFor, so a list
  // that leaves choices out does not name them either (menus.md wording AP).
  function labelFor(it, s) {
    if (it.id === 'view.display' && choicesFor(it.id, s) !== CHOICES[it.id]) return 'menu.item.view.display.some';
    var c = command(it.id);
    return c ? c.word : it.label || 'menu.item.' + it.id;
  }

  // The shortcut as the aria-keyshortcuts attribute says it: the shared menu part's one rule.
  function ariaKeys(text) { return ui.menuPart.ariaKeys(text); }

  // The items Simple view keeps behind Show more (board desktop-211, menu-table.md; simple-mode.md 3): the
  // Pro panels and grid items, which Simple reaches all the same (UIX-036), nothing removed. Rows in a
  // sub-list too: the last seven of "On the chosen notes".
  var SIMPLE_MORE = ['edit.history', 'edit.paste-merge', 'edit.octave.down', 'edit.tidy', 'edit.interpolate', 'pattern.fade-in', 'pattern.fade-out', 'pattern.swap-left', 'pattern.swap-right',
    'view.project', 'view.mixer', 'view.layout', 'view.order', 'pattern.insert-row', 'pattern.delete-row', 'pattern.length', 'pattern.double', 'pattern.halve', 'instrument.studio', 'instrument.ornaments'];
  function proOnly(it) { return it !== 'sep' && SIMPLE_MORE.indexOf(it.id) !== -1; }

  // A list of items with no separator at either end or two in a row.
  function tidied(list) {
    var out = [];
    list.forEach(function (x) { if (x === 'sep' && (!out.length || out[out.length - 1] === 'sep')) return; out.push(x); });
    while (out.length && out[out.length - 1] === 'sep') out.pop();
    return out;
  }
  // A menu as Simple view shows it: { main, more }, the items in view and the Pro-only ones kept
  // behind Show more. Pro view shows the whole menu.
  // The items Simple view never shows (simple-mode.md 3: the roll and the keyboard show the octave).
  var SIMPLE_HIDDEN = ['octave.up', 'octave.down'];
  function shownInSimple(x) { return x === 'sep' || SIMPLE_HIDDEN.indexOf(x.id) === -1; }
  function simpleSplit(menu) {
    var items = menu.items.filter(shownInSimple);
    return {
      main: tidied(items.filter(function (x) { return !proOnly(x); })),
      more: tidied(items.filter(proOnly))
    };
  }

  // The rows of a sub-list as Simple view shows them: { main, more } (the first rows, and the ones behind its Show more).
  function subSplit(it) {
    return { main: it.items.filter(function (x) { return !proOnly(x); }), more: it.items.filter(proOnly) };
  }

  function count(menu) { return menu.items.filter(function (x) { return x !== 'sep'; }).length; }
  function byLetter(letter) {
    for (var i = 0; i < MENUS.length; i++) if (MENUS[i].letter === String(letter).toUpperCase()) return i;
    return -1;
  }

  ui.menuModel = { MENUS: MENUS, LOOK: LOOK, flat: flat, SIMPLE_MORE: SIMPLE_MORE, SIMPLE_HIDDEN: SIMPLE_HIDDEN, CHOICES: CHOICES, choicesFor: choicesFor, labelFor: labelFor, command: command, keyFor: keyFor, MAX_ITEMS: MAX_ITEMS, ariaKeys: ariaKeys, proOnly: proOnly, simpleSplit: simpleSplit, subSplit: subSplit, count: count, byLetter: byLetter };
  Object.defineProperty(ui.menuModel, 'COMMANDS', { enumerable: true, get: commands });
})();
