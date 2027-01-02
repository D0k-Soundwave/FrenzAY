// SPDX-License-Identifier: GPL-3.0-or-later
// Command search (UIX-006, board desktop-10-command-search-history.png) and
// the History panel (UIX-007). Command search opens on Ctrl+K: a box, and
// under it the commands that match, each with the stage it is in and its
// shortcut; the best match first, then commands, then help. Enter runs the
// chosen one, the arrows choose, Esc closes; what was run last comes first
// when nothing is typed. The History panel lists every change with its
// time; a click returns the song to that step.
//
// Loaded on first use (NFR-008). Words are from the string table.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var RECENT = 'recentCommands';

  // ---- the commands

  // Every command the app has, as { id, label, words, stage, keys, group,
  // run }, taken from the menus' own table (ui.menuModel.MENUS), in the view's own words, with
  // its key and the menu it is in; then every stage with its key. menus: what the frame's menu bar
  // gives (state(id), run(id), choose(id, value)); without it only the stages and the views are
  // listed. An item that cannot be used just now is still listed: choosing it says why not.
  var WORDS = {
    'file.new': 'start fresh', 'file.open': 'load import bring in mod midi ym pt3 stc sounds', 'file.save': 'keep again', 'file.save-as': 'copy keep export share wav tap pt3 sheet music', 'file.earlier': 'restore backup versions',
    'file.print': 'sheet music score pdf paper notation',
    'file.settings': 'options preferences', 'edit.history': 'undo steps changes snapshot', 'view.simple': 'beginner easy', 'view.pro': 'tracker expert',
    'view.project': 'sidebar left', 'view.mixer': 'channels bottom', 'view.theme': 'colours colors dark light contrast retro', 'song.tempo': 'speed bpm', 'song.key': 'scale time signature beat',
    'view.layout': 'layout timeline classic standard tracker daw grid', 'view.order': 'order chip as heard left right spread stereo channels',
    'tempo.tap': 'speed bpm', 'sounds.make': 'new instrument instr', 'help.about': 'licence license version credits thanks source code', 'edit.tidy': 'quantise quantize timing beat', 'pattern.length': 'rows', 'simple.metronome': 'click beat'
  };
  // One thing, three names (UIX-026): the block commands are found as
  // block, pattern or clip, the channel commands as part, channel or track.
  var BLOCK_WORDS = 'block pattern clip', PART_WORDS = 'part channel track';
  var PART_IDS = ['pattern.swap-left', 'pattern.swap-right', 'view.mixer', 'view.order'];
  function wordsOf(id) {
    var own = WORDS[id] || '';
    if (PART_IDS.indexOf(id) !== -1) return (own + ' ' + PART_WORDS).trim();
    if (id.indexOf('pattern.') === 0 || id === 'view.layout') return (own + ' ' + BLOCK_WORDS + (id === 'view.layout' ? ' ' + PART_WORDS : '')).trim();
    return own;
  }
  function entries(store, commands, root, menus) {
    var t = ui.t, view = store.state.view;
    var list = [];
    function add(id, label, stage, run, extra) {
      var e = { id: id, label: label, stage: stage, run: run, group: 'commands', words: '' };
      if (extra) Object.keys(extra).forEach(function (k) { e[k] = extra[k]; });
      list.push(e);
    }
    function off(label, why) { store.set({ notice: t('palette.off', { name: label }) + (why ? ' ' + t(why) : '') }); }
    var model = ui.menuModel;
    // The icon of the menu a command is in, and of a stage (board desktop-10).
    var MENU_ICON = { file: 'folder', edit: 'pencil', view: 'follow', song: 'arrange', pattern: 'write', instrument: 'sound', tools: 'chords', help: 'info' };
    // A key as a cap reads "Ctrl Shift S" (board desktop-10).
    function cap(text) { return String(text).replace(/\+/g, ' '); }
    if (menus && model) {
      model.MENUS.forEach(function (menu) {
        var where = t('menu.' + menu.id, null, view);
        model.flat(menu).forEach(function (it) {
          if (it.id === 'file.recent') {
            // Open recent: the Open command, which lists the songs kept.
            if (commands && typeof commands.open === 'function') add(it.id, t(it.label || 'menu.item.' + it.id, null, view), where, function () { commands.open(); }, { words: 'songs last used', icon: MENU_ICON.file });
            return;
          }
          var label = t(model.labelFor(it, store.state), null, view);
          var keyId = model.keyFor(it, store.state);
          var keys = keyId ? cap(t(keyId)) : '';
          var icon = MENU_ICON[menu.id];
          // "On the chosen notes" is not a command: its ten rows are, each by its own id.
          if (it.items) return;
          if (it.kind === 'sub') {
            model.choicesFor(it.id, store.state).forEach(function (c) {
              add(it.id + ':' + c[0], label + ': ' + t(c[1], null, view), where, function () { menus.choose(it.id, c[0]); }, { keys: it.id === 'view.display' && keyId ? 'Alt ' + (['tracker', 'roll', 'notation', 'split', 'tab'].indexOf(c[0]) + 1) : '', words: wordsOf(it.id), icon: icon });
            });
            return;
          }
          add(it.id, label, where, function () {
            // History is a panel in Pro and a dialog in Simple: the command itself knows.
            if (it.id === 'edit.history' && commands && commands.history) { commands.history(); return; }
            var s = menus.state(it.id);
            if (!s.usable) { off(label, s.why); return; }
            menus.run(it.id);
          }, { keys: keys, words: wordsOf(it.id), icon: icon, group: it.id === 'help.about' ? 'help' : 'commands' });
        });
      });
      // Note names, Numbers in and Theme: Settings, Look (board desktop-208); the search sets them as the menu did.
      model.LOOK.forEach(function (id) {
        var name = t(model.command(id).word, null, view);
        model.choicesFor(id, store.state).forEach(function (c) {
          add(id + ':' + c[0], name + ': ' + t(c[1], null, view), t('menu.item.file.settings', null, view), function () { menus.choose(id, c[0]); }, { words: wordsOf(id), icon: MENU_ICON.file });
        });
      });
    } else if (typeof commands === 'object' && commands) {
      if (typeof commands.about === 'function') add('help-about', t('about.menu'), t('menu.help'), function () { commands.about(); }, { words: 'licence license version credits thanks source code', group: 'help' });
      add('undo', t('palette.undo'), t('menu.edit'), function () { store.undo(); }, { keys: 'Ctrl Z', words: 'take back' });
      add('redo', t('palette.redo'), t('menu.edit'), function () { store.redo(); }, { keys: 'Ctrl Y', words: 'put back' });
      ui.THEMES.forEach(function (id) {
        add('theme-' + id, t('palette.theme', { name: t('theme.' + id) }), t('menu.view'), function () { store.set({ theme: id }); }, { words: 'colours colors dark light contrast retro' });
      });
    }
    // The "How songs work" guide's pages (BGN-021): found by title and by a word from the page; each opens on its page.
    if (ui.guideModel && commands && typeof commands.guide === 'function') {
      ui.guideModel.pages().forEach(function (p) {
        add('guide-' + p.topic, ui.guideModel.titleOf(p.topic), t('guide.name'), function () { commands.guide(p.topic); },
          { words: ui.guideModel.searchText(p.topic), group: 'help', icon: 'info' });
      });
    }
    var stages = t('palette.stages');
    if (view === 'simple' && ui.simpleModel) {
      ui.simpleModel.STAGES.forEach(function (name) {
        add('stage-' + name, t('palette.go-to', { name: t('simple.stage.' + name, null, 'simple') }), stages, function () { store.set({ stage: name, start: false }); }, { words: 'stage go open', icon: { sounds: 'sound', song: 'arrange', share: 'export' }[name] || name });
      });
    } else {
      ['write', 'sound', 'chords', 'arrange', 'convert', 'polish', 'export'].forEach(function (name, i) {
        add('stage-' + name, t('palette.go-to', { name: t('stage.' + name) }), stages, function () { store.set({ stage: name, start: false }); }, { keys: i ? 'F' + (i + 1) : undefined, words: 'stage go open', icon: name });
      });
    }
    return list;
  }

  // ---- the box

  // root: the app's element. options: { entries, recent: [ids], remember(id) }
  function showPalette(root, options) {
    var doc = root.ownerDocument;
    var h = ui.h, t = ui.t;
    var model = ui.paletteModel;
    var before = doc.activeElement;
    var all = options.entries;
    var recent = options.recent || [];
    var shown = [];          // the rows on screen, in order
    var active = 0;
    var backdrop, field, list;

    function close() {
      if (!backdrop) return;
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
      backdrop = null;
      if (before && before.focus && doc.contains(before)) before.focus();
    }
    function run(row) {
      if (!row) return;
      close();
      if (options.remember) options.remember(row.entry.id);
      row.entry.run();
    }
    function label(row) {
      var text = row.entry.label, out = h(doc, 'span', { class: 'palette-label' });
      var at = 0;
      row.marks.forEach(function (m) {
        if (m[0] > at) out.appendChild(doc.createTextNode(text.slice(at, m[0])));
        out.appendChild(h(doc, 'strong', { text: text.slice(m[0], m[1]) }));
        at = m[1];
      });
      if (at < text.length) out.appendChild(doc.createTextNode(text.slice(at)));
      return out;
    }
    // A shortcut is one key cap: "Ctrl Shift N".
    function keys(text) { return [h(doc, 'kbd', { text: text })]; }
    function rowIcon(entry) { return ui.icon(doc, entry.icon || (entry.group === 'help' ? 'info' : 'chords'), 16); }
    function setActive(n) {
      active = Math.max(0, Math.min(shown.length - 1, n));
      var rows = list.querySelectorAll('.palette-row');
      Array.prototype.forEach.call(rows, function (r, i) {
        r.setAttribute('aria-selected', String(i === active));
        if (i === active) { field.setAttribute('aria-activedescendant', r.id); if (r.scrollIntoView) r.scrollIntoView({ block: 'nearest' }); }
      });
    }
    function draw() {
      ui.clear(list);
      var query = field.value;
      var rows = model.search(all, query, recent);
      shown = [];
      if (!rows.length) {
        list.appendChild(h(doc, 'p', { class: 'palette-none', text: t('palette.none') }));
        return;
      }
      var groups = query.trim() ? model.sections(rows) : [{ id: 'recent', rows: rows.filter(function (r) { return r.recent; }) }, { id: 'commands', rows: rows.filter(function (r) { return !r.recent; }) }];
      groups.forEach(function (g) {
        if (!g.rows.length) return;
        list.appendChild(h(doc, 'div', { class: 'palette-heading', role: 'presentation', text: t('palette.' + g.id) }));
        g.rows.forEach(function (row) {
          var n = shown.length;
          shown.push(row);
          var line = h(doc, 'div', { class: 'palette-row', role: 'option', id: 'palette-row-' + n, 'aria-selected': 'false',
            on: { click: function () { run(row); }, mousemove: function () { if (active !== n) setActive(n); } } },
            [h(doc, 'span', { class: 'palette-icon' }, [rowIcon(row.entry)]), label(row), h(doc, 'span', { class: 'palette-stage', text: row.entry.stage || '' })].concat(row.entry.keys ? [h(doc, 'span', { class: 'palette-keys' }, keys(row.entry.keys))] : []));
          list.appendChild(line);
        });
      });
      setActive(0);
    }

    field = h(doc, 'input', { class: 'palette-field', type: 'text', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'palette-list', 'aria-autocomplete': 'list',
      'aria-label': t('palette.box'), 'data-help': 'palette.box', autocomplete: 'off', spellcheck: 'false', on: { input: draw } });
    list = h(doc, 'div', { class: 'palette-list', id: 'palette-list', role: 'listbox', 'aria-label': t('palette.box') });
    var box = h(doc, 'div', { class: 'palette', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('palette.box') }, [
      h(doc, 'div', { class: 'palette-head' }, [ui.icon(doc, 'search', 16), field, h(doc, 'kbd', { text: 'Esc' })]),
      list,
      h(doc, 'div', { class: 'palette-foot' }, [
        h(doc, 'span', {}, [h(doc, 'kbd', { text: '↑↓' }), doc.createTextNode(' ' + t('palette.hint-move'))]),
        h(doc, 'span', {}, [h(doc, 'kbd', { text: 'Enter' }), doc.createTextNode(' ' + t('palette.hint-run'))]),
        h(doc, 'span', {}, [h(doc, 'kbd', { text: 'Esc' }), doc.createTextNode(' ' + t('palette.hint-close'))])
      ])
    ]);
    backdrop = h(doc, 'div', { class: 'dialog-backdrop palette-backdrop', on: { mousedown: function (e) { if (e.target === backdrop) close(); } } }, [box]);
    // Keys pressed here stay here: the frame's own keys do not act behind it.
    backdrop.addEventListener('keydown', function (event) {
      event.stopPropagation();
      if (event.key === 'Escape') { event.preventDefault(); close(); }
      else if (event.key === 'ArrowDown') { event.preventDefault(); setActive(active + 1); }
      else if (event.key === 'ArrowUp') { event.preventDefault(); setActive(active - 1); }
      else if (event.key === 'Enter') { event.preventDefault(); run(shown[active]); }
      else if (event.key === 'Tab') { event.preventDefault(); }
    });
    root.appendChild(backdrop);
    draw();
    field.focus();
    return { close: close, field: field };
  }

  // ---- the History panel

  // Draws the History panel into `host` and keeps it up to date with the
  // store. Returns { stop }.
  function mountHistory(host, store, options) {
    var doc = host.ownerDocument;
    var h = ui.h, t = ui.t, model = ui.paletteModel;
    var o = options || {};
    var body = h(doc, 'div', { class: 'history-body' });
    var snapCount = 0;

    function step(n, s, now) {
      var change = t(s.label, s.vars);
      var text = t('history.item', { change: change, time: model.clock(s.time) });
      return h(doc, 'li', { class: 'history-step' + (s.undone ? ' undone' : '') + (now ? ' current' : '') }, [
        h(doc, 'button', { type: 'button', class: 'history-button', 'aria-label': text, 'aria-current': now ? 'step' : undefined,
          on: { click: function () { store.goTo(n); } } }, [
          h(doc, 'span', { class: 'history-dot', 'aria-hidden': 'true' }),
          h(doc, 'span', { class: 'history-change', text: change }),
          h(doc, 'span', { class: 'history-time', text: model.clock(s.time) })
        ])
      ]);
    }
    function draw() {
      ui.clear(body);
      var steps = store.steps();
      var at = store.history().undo - 1;
      var items = [h(doc, 'li', { class: 'history-step' + (at === -1 ? ' current' : '') }, [
        h(doc, 'button', { type: 'button', class: 'history-button', 'aria-current': at === -1 ? 'step' : undefined, on: { click: function () { store.goTo(-1); } } }, [
          h(doc, 'span', { class: 'history-dot', 'aria-hidden': 'true' }),
          h(doc, 'span', { class: 'history-change', text: t('history.start') })
        ])
      ])];
      steps.forEach(function (s, n) { items.push(step(n, s, n === at)); });
      body.appendChild(h(doc, 'p', { class: 'history-intro', text: t('history.intro') }));
      if (!steps.length) body.appendChild(h(doc, 'p', { class: 'history-empty', text: t('history.empty') }));
      body.appendChild(h(doc, 'ol', { class: 'history-list', 'aria-label': t('history.panel') }, items));
      body.appendChild(h(doc, 'button', { type: 'button', class: 'button history-snapshot', 'data-help': 'history.snapshot',
        on: { click: function () { snapCount += 1; store.saveSnapshot(t('history.snapshot-name', { n: snapCount })); } } }, [ui.icon(doc, 'history', 14), doc.createTextNode(' ' + t('history.snapshot'))]));
      var snaps = store.snapshots();
      if (snaps.length) {
        body.appendChild(h(doc, 'div', { class: 'history-heading', text: t('history.snapshots') }));
        body.appendChild(h(doc, 'ul', { class: 'history-snaps' }, snaps.map(function (s, n) {
          return h(doc, 'li', {}, [h(doc, 'button', { type: 'button', class: 'history-button', on: { click: function () { store.restoreSnapshot(n); } } }, [
            h(doc, 'span', { class: 'history-change', text: s.name }), h(doc, 'span', { class: 'history-time', text: model.clock(s.time) })])]);
        })));
      }
    }
    var head = h(doc, 'div', { class: 'panel-head' }, [
      h(doc, 'span', { class: 'panel-title', 'data-help': 'history.panel', text: t('history.panel') }),
      h(doc, 'button', { type: 'button', class: 'icon-button', 'aria-label': t('history.options'), title: t('history.clear'), 'data-help': 'history.options',
        on: { click: function () { store.clearHistory(); } } }, [ui.icon(doc, 'close', 14)])
    ].concat(o.close ? [o.close] : []));
    host.appendChild(head);
    host.appendChild(h(doc, 'div', { class: 'panel-scroll padded' }, [body]));
    draw();
    var stop = store.subscribe(function (state, changed) {
      if (changed.indexOf('song') !== -1 || changed.indexOf('history') !== -1) draw();
    });
    return { stop: stop, draw: draw };
  }

  // The History in a dialog, for Simple view, which has no right panel.
  function showHistory(root, store) {
    var host = null, mounted = null;
    var handle = ui.openDialog(root, {
      name: ui.t('history.panel'), cls: 'history', icon: 'history', closeLabel: ui.t('common.close'), closeText: true,
      escape: function (close) { if (mounted) mounted.stop(); close(); },
      build: function () {
        host = ui.h(root.ownerDocument, 'div', { class: 'history-dialog' });
        mounted = mountHistory(host, store);
        return [host];
      }
    });
    return handle;
  }

  // Shows the History: docked in the right panel in Pro, in a dialog in Simple.
  function openHistory(root, store) {
    if (store.state.view === 'pro') store.set({ history: true, panels: { right: 'docked' } });
    else if (root) showHistory(root, store);
  }

  ui.paletteEntries = entries;
  ui.showPalette = showPalette;
  ui.mountHistory = mountHistory;
  ui.openHistory = openHistory;
  ui.PALETTE_RECENT = RECENT;
})();
