// SPDX-License-Identifier: GPL-3.0-or-later
// The phone's Menu pages and Settings pages (UIX-021; boards phone-215 to phone-224, phone-280 to phone-301): the
// hub, the seven menus as big buttons, where each item goes, what Simple keeps behind Show more, and the
// Settings pages. The items are the app's own menu items (menu-model.js); nothing is invented here.
//
// Pure: no page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // The hub's nine places (board phone-215). The seven menus are the app's own menus; Find and Settings are pages.
  var HUB = Object.freeze(['file', 'edit', 'view', 'song', 'tools', 'help', 'pattern', 'find', 'settings']);
  var HUB_ICON = { file: 'folder', edit: 'copy', view: 'eye', song: 'write', tools: 'sliders', help: 'help', pattern: 'grid', find: 'search', settings: 'sliders' };

  // What the boards leave out of the phone: the Pro layout and order, the project panel and the mixer are for
  // tablets and computers (board phone-218), and the Instrument menu's rows live under the Sounds button.
  var EXCLUDED = Object.freeze(['view.layout', 'view.order', 'view.project', 'view.mixer', 'pattern.swap-left', 'pattern.swap-right',
    'pattern.fade-in', 'pattern.fade-out', 'instrument.choose', 'sounds.make', 'instrument.studio', 'instrument.ornaments', 'octave.up', 'octave.down']);

  // The pages of their own (boards phone-223 and phone-287 to phone-301).
  var PAGES = Object.freeze(['tempo', 'find', 'loop-block', 'key-time', 'made-for', 'print-score', 'file-open', 'file-backup', 'undo-history',
    'help-lessons', 'help-glossary', 'help-keys', 'note-names', 'pattern-rename', 'pattern-length', 'set-look', 'set-background', 'set-files',
    'set-sound', 'set-about', 'share-save', 'share-earlier', 'song-songs', 'song-check']);

  // Items that open a page of their own, by the menu item's id.
  var TARGETS = Object.freeze({
    'file.new': 'file-open', 'file.open': 'file-open', 'file.recent': 'file-open', 'file.backup': 'file-backup', 'file.print': 'print-score',
    'file.save-as': 'share-save', 'file.earlier': 'share-earlier',
    'edit.history': 'undo-history', 'find.open': 'find',
    'view.note-names': 'note-names', 'view.radix': 'note-names', 'view.theme': 'set-look',
    'play.loop': 'loop-block', 'song.tempo': 'tempo', 'tempo.tap': 'tempo', 'song.key': 'key-time', 'song.machine': 'made-for',
    'song.list': 'song-songs', 'check.run': 'song-check',
    'help.lessons': 'help-lessons', 'help.glossary': 'help-glossary', 'help.keys': 'help-keys',
    'pattern.rename': 'pattern-rename', 'pattern.length': 'pattern-length'
  });
  // Items that do their work and leave the page as it is (a state shows, or a step is taken).
  var STAY = Object.freeze(['edit.undo', 'edit.redo', 'view.simple', 'view.pro', 'simple.metronome', 'pattern.next', 'pattern.prev', 'view.display']);

  var ICON = { 'file.start': 'star', 'file.new': 'plus', 'file.open': 'folder', 'file.recent': 'clock', 'file.save': 'download', 'file.save-as': 'download',
    'file.earlier': 'copy', 'file.backup': 'file', 'file.print': 'file', 'file.settings': 'sliders',
    'edit.undo': 'undo', 'edit.redo': 'redo', 'edit.history': 'clock', 'edit.cut': 'copy', 'edit.copy': 'copy', 'edit.paste': 'paste', 'edit.paste-merge': 'paste',
    'edit.duplicate': 'copy', 'edit.octave.up': 'up', 'edit.octave.down': 'down', 'edit.interpolate': 'line', 'help.examples': 'star', 'edit.select-all': 'grid', 'edit.clear': 'trash', 'edit.transpose.up': 'up', 'edit.transpose.down': 'down', 'edit.tidy': 'grid', 'find.open': 'search',
    'view.simple': 'eye', 'view.pro': 'eye', 'view.display': 'grid', 'view.fit': 'grid', 'view.zoom-choice': 'grid', 'view.note-names': 'sliders', 'view.radix': 'sliders', 'view.theme': 'eye',
    'play.play': 'play', 'play.from-here': 'play', 'play.loop': 'swap', 'play.stop': 'stop', 'song.tempo': 'clock', 'song.key': 'sliders', 'song.machine': 'chip', 'song.list': 'write', 'check.run': 'tick',
    'tools.room-map': 'grid', 'tempo.tap': 'clock', 'simple.metronome': 'clock', 'simple.record': 'record', 'tools.sfx': 'sound',
    'help.lesson': 'star', 'help.lessons': 'star', 'help.tips': 'help', 'help.keys': 'keyboard', 'help.glossary': 'help', 'help.about': 'help',
    'pattern.new': 'plus', 'pattern.copy': 'copy', 'pattern.rename': 'file', 'pattern.insert-row': 'plus', 'pattern.delete-row': 'minus', 'pattern.length': 'line',
    'pattern.double': 'plus', 'pattern.halve': 'minus', 'pattern.next': 'right', 'pattern.prev': 'left' };

  function displayChoices(view) { return view === 'pro' ? ['roll', 'notation', 'tab', 'tracker'] : ['roll', 'notation', 'tab']; }

  function menuById(id) {
    var list = ui.menuModel.MENUS;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function targetOf(id) { return TARGETS[id] ? { page: TARGETS[id] } : null; }

  function shaped(it) {
    var page = TARGETS[it.id] || null;
    return { id: it.id, label: it.label || null, kind: it.kind, icon: ICON[it.id] || 'more', page: page, stay: STAY.indexOf(it.id) !== -1,
      check: it.kind === 'check', pro: ui.menuModel.proOnly(it) };
  }

  // The items of a menu page: { items, hasMore }. Simple shows the main items and keeps the Pro-only ones behind Show more
  // (more: true shows them); Pro shows every item. The Display choices stand as rows of their own (board phone-218).
  function menuItems(id, view, more) {
    var menu = menuById(id);
    if (!menu) return { items: [], hasMore: false };
    var pro = view === 'pro';
    var main, rest = [];
    // A sub-list of commands ("On the chosen notes") stands as its rows on a page: the phone has no second level.
    function opened(list) {
      var out = [];
      list.forEach(function (x) { if (x === 'sep') return; if (x.items) x.items.forEach(function (y) { out.push(y); }); else out.push(x); });
      return out;
    }
    if (pro) main = opened(menu.items);
    else {
      var split = ui.menuModel.simpleSplit(menu);
      var chosen = split.main.filter(function (x) { return x !== 'sep' && x.items; })[0];
      main = opened(split.main);
      rest = opened(split.more);
      if (chosen) { var sub = ui.menuModel.subSplit(chosen); main = main.filter(function (x) { return !sub.more.includes(x); }); rest = sub.more.concat(rest); }
    }
    var list = main.concat(!pro && more ? rest : []).filter(function (x) { return EXCLUDED.indexOf(x.id) === -1; });
    var out = [];
    list.forEach(function (it) {
      if (it.id === 'view.display') {
        displayChoices(view).forEach(function (v) {
          var s = shaped(it); s.value = v; s.check = true; s.icon = v === 'roll' ? 'grid' : 'write'; out.push(s);
        });
        return;
      }
      out.push(shaped(it));
    });
    return { items: out, hasMore: !pro && rest.filter(function (x) { return EXCLUDED.indexOf(x.id) === -1; }).length > 0 };
  }

  // Settings (board phone-280): nine rows on five pages, and which parts of the Settings dialog each page shows.
  var SETTINGS = Object.freeze([
    { id: 'look', icon: 'eye', page: 'set-look' }, { id: 'time', icon: 'clock', page: 'set-look' },
    { id: 'background', icon: 'eye', page: 'set-background' }, { id: 'game', icon: 'chip', page: 'set-background' },
    { id: 'files', icon: 'file', page: 'set-files' }, { id: 'sound', icon: 'mixer', page: 'set-sound' },
    { id: 'keys', icon: 'keyboard', page: 'set-sound' }, { id: 'saving', icon: 'download', page: 'set-sound' },
    { id: 'about', icon: 'help', page: 'set-about' }
  ]);
  var PARTS = {
    'set-look': [['look', ['way', 'hear', 'theme', 'names', 'radix', 'text', 'buzz']], ['look', ['time']]],
    'set-background': [['look', ['background']], ['files', ['game']]],
    'set-files': [['files', ['form', 'files', 'made', 'ask']]],
    'set-sound': [['sound', []], ['keys', []], ['saving', []]]
  };
  function settingsParts(page) { return PARTS[page] ? PARTS[page].map(function (p) { return [p[0], p[1].slice()]; }) : []; }

  // A number moved by a step inside its bounds (the steppers of the extra pages).
  function step(n, by, lo, hi) { return Math.max(lo, Math.min(hi, n + by)); }
  // A bar number (from 1) and the first row of it, for a bar of `per` rows.
  function barRows(bar, per) { return (bar - 1) * per; }
  function barOf(row, per) { return Math.floor(row / per) + 1; }

  ui.phoneMenuModel = {
    HUB: HUB, HUB_ICON: HUB_ICON, EXCLUDED: EXCLUDED, PAGES: PAGES, TARGETS: TARGETS, SETTINGS: SETTINGS,
    menuItems: menuItems, targetOf: targetOf, displayChoices: displayChoices, settingsParts: settingsParts,
    step: step, barRows: barRows, barOf: barOf
  };
})();
