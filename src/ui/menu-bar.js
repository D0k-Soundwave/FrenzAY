// SPDX-License-Identifier: GPL-3.0-or-later
// The Pro menu bar (docs/design/menus.md): the eight menus. A menu opens on a
// click and with Alt plus its first letter; the arrow keys move within it
// (Up, Down, Home, End) and between menus (Left, Right); Escape closes it.
// Each item runs the command of its button or key, a key being sent to the
// grid as the key itself, so the two cannot differ. A key is shown at the
// right of its row, never in the label. Loaded on first use (NFR-008).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // ctx: { root, store, commands, transport, grid() -> the pattern grid's
  // element or null, lesson(), lessons() (the list), startPage(), tips(), tempo(anchor, tap), key(anchor),
  // check(), record(), sounds(make), menuButton }: the five before the last are the Simple tools
  // the frame opens from Pro; menuButton is the one Menu button that holds these menus where the
  // bar does not fit and in Simple view ("Always reachable" in menus.md).
  function attachMenuBar(nav, ctx) {
    var doc = nav.ownerDocument;
    var h = ui.h, t = ui.t;
    var model = ui.menuModel;
    var store = ctx.store, commands = ctx.commands || {};
    var buttons = Array.prototype.slice.call(nav.querySelectorAll('button.menu'));
    var current = null;     // { index, popup }
    var panel = null;       // the Menu button's panel while it is open
    var lastIndex = 0;      // the menu last opened: where the boxes it opens hang from
    var ops = ui.patternOps;
    // What the boxes the menus open hang from: the Menu button while it is the one on screen.
    function anchor() {
      var mb = ctx.menuButton;
      if (mb && mb.offsetParent !== null) return mb;
      return buttons[lastIndex] || nav;
    }
    function say(id, vars) { store.set({ notice: t(id, vars) }); }
    function position() { return store.state.position; }
    function pattern() { return store.pattern(); }
    // One undoable edit of the pattern on screen.
    function editPattern(change) {
      var index = store.patternIndex();
      return store.edit(function (s) { return change(s, position()); }, { patterns: [index] });
    }
    // A change to the song order too: the whole song is kept for undo.
    function editOrder(change) {
      var made = -1;
      var did = store.edit(function (s) { made = change(s, position()); return made !== -1; });
      if (did) store.set({ position: made, row: 0 });
      else say('menu.full');
    }
    function chosenNotes() { var s = store.state; return (s.selection && s.selection.length) || s.note ? true : false; }
    // Rows of the grid chosen (a block from an anchor to the cursor), changeable only in edit mode.
    function chosenRows() { var s = store.state; return !!s.anchor && !!s.editMode; }
    // Tidy timing: the chosen notes of the parts model and the chosen rows of the grid move to the
    // nearest half beat, together, as one undo step.
    function tidy() {
      App.load('write').then(function () {
        var tools = ui.writeTools, picks = tools.chosen(store.state), rows = chosenRows();
        if (!picks.length && !rows) { say('menu.nothing-chosen'); return; }
        // The question first: whole, half or quarter beat, fully or part-way (EDT-011).
        ui.menuDialogs.tidy(ctx.root, function (how) { tidyWith(tools, picks, rows, how); });
      });
    }
    function tidyWith(tools, picks, rows, how) {
      {
        var index = store.patternIndex();
        var r = tools.tidy(store.state.song, index, picks, { grid: how.grid, amount: how.amount });
        var gridRows = 0, gridSkipped = 0;
        store.edit(function (s) {
          var p = s.patterns[index];
          // Nothing is written to the pattern when no note moves, so the song is left as it was.
          if (r.moved) {
            p.parts = p.parts || {};
            r.changes.forEach(function (c) { var n = p.parts[c.part][c.index]; n.row = c.row; n.length = c.length; delete n.fill; });
          }
          if (rows) {
            var cursor = { row: store.state.row, channel: store.state.channel };
            var tr = ui.patternOps.tidyRows(s, position(), store.state.anchor, cursor, tools.gridSteps(s, how.grid), how.amount);
            gridRows = tr.moved; gridSkipped = tr.skipped;
          }
          return r.moved + gridRows > 0;
        }, { patterns: [index] });
        var moved = r.moved + gridRows;
        var skipped = (r.skipped || 0) + gridSkipped;
        if (!moved && !skipped) { say('tools.already-tidy'); return; }
        var line = moved ? t(moved === 1 ? 'tools.tidied.one' : 'tools.tidied', { n: moved }) : '';
        if (skipped) line += (line ? ' ' : '') + t(skipped === 1 ? 'tidy.skipped.one' : 'tidy.skipped', { n: skipped });
        store.set({ notice: line });
      }
    }

    // ---- what each item does

    function grid() {
      var g = ctx.grid ? ctx.grid() : null;
      return g && g.offsetParent !== null ? g : null;
    }
    // The Edit menu's rows act on the view in use (the shared choose-and-copy layer). The tracker and
    // Classic keep their own route (the grid keeps the block it copied and pastes and merges);
    // every other view runs the rule it registered with the layer.
    function editName() {
      var ia = ui.interact;
      var n = ia && ia.editView ? ia.editView(doc, grid() ? (store.state.proLayout === 'classic' ? 'classic' : 'tracker') : null) : null;
      return n || (grid() ? 'tracker' : null);
    }
    function editRow(rule, onGrid) {
      var n = editName();
      if (!n) return;
      if (n === 'tracker' || n === 'classic') {
        var g = grid();
        if (!g) return;
        if (onGrid) onGrid(g); else ui.interact.command(rule, n);
        return;
      }
      ui.interact.menuCommand(rule, n);
    }
    // Whether an Edit row can be used on the view in use now.
    function editUsable(id) {
      var n = editName();
      if (!n) return false;
      if (n === 'tracker' || n === 'classic') return !!grid();
      var rule = { 'edit.cut': 'cut', 'edit.copy': 'copy', 'edit.paste': 'paste', 'edit.paste-merge': 'paste', 'edit.duplicate': 'duplicate', 'edit.select-all': 'selectAll', 'edit.clear': 'remove' }[id];
      return !!ui.interact.editRun(rule, n);
    }
    // A key pressed on the grid: the same path as the keyboard.
    function press(key, extra) {
      var g = grid();
      if (!g) return;
      g.focus({ preventScroll: true });
      var init = { key: key, code: (extra && extra.code) || key, bubbles: true, cancelable: true };
      if (extra) Object.keys(extra).forEach(function (k) { init[k] = extra[k]; });
      g.dispatchEvent(new (doc.defaultView.KeyboardEvent)('keydown', init));
    }
    function step(by) {
      var s = store.state;
      store.set({ position: Math.max(0, Math.min(s.song.positions.length - 1, s.position + by)), row: 0 });
    }
    // The octave a step up or down, kept in range; the range is in the
    // tracker's basics, which load with the page (the rest loads with Pro).
    function octaveAfter(by) {
      var tr = ui.tracker;
      return Math.max(tr.OCTAVE_MIN, Math.min(tr.OCTAVE_MAX, store.state.octave + by));
    }

    var RUN = {
      'file.new': function () { commands.newSong(); },
      'file.open': function () { commands.open(); },
      'file.save': function () { commands.save(); },
      'file.save-as': function () { commands.saveAs(); },
      'file.earlier': function () { commands.earlier(); },
      'file.backup': function () { commands.backup(); },
      'file.print': function () { commands.print(); },
      'file.settings': function () { commands.settings(); },
      'edit.undo': function () { store.undo(); },
      'edit.redo': function () { store.redo(); },
      'edit.history': function () { commands.history(); },
      'edit.cut': function () { editRow('cut', function (g) { g.copyChosen(); ui.cutChosen(store); }); },
      'edit.copy': function () { editRow('copy', function (g) { g.copyChosen(); }); },
      'edit.paste': function () { editRow('paste', function (g) { g.pasteKept(false); }); },
      'edit.paste-merge': function () { editRow('paste', function (g) { g.pasteKept(true); }); },
      'edit.duplicate': function () { editRow('duplicate', null); },
      'edit.select-all': function () { editRow('selectAll', function () { var p = store.pattern(); store.set({ anchor: { row: 0, channel: 0 }, row: p.rows - 1, channel: App.core.positionCells(p).length - 1 }); }); },
      'edit.clear': function () { editRow('remove', function () { press('Delete'); }); },
      'edit.transpose.up': function () { press('ArrowUp', { altKey: true }); },
      'edit.transpose.down': function () { press('ArrowDown', { altKey: true }); },
      'edit.tidy': tidy,
      'tools.room-map': function () { if (store.state.view === 'pro' && ctx.roomMapAsk) askSimple(); else ctx.roomMap(); },
      'instrument.studio': function () { ctx.studio(); },
      'instrument.ornaments': function () { ctx.ornaments(); },
      'find.open': function () { commands.palette(); },
      'view.simple': function () { store.set({ view: 'simple' }); },
      'view.pro': function () { store.set({ view: 'pro' }); },
      'view.project': function () { var p = store.state.panels; store.set({ panels: { left: p.left === 'docked' ? 'rail' : 'docked' } }); },
      'view.mixer': function () { var p = store.state.panels; store.set({ panels: { bottom: p.bottom === 'dock' ? 'collapsed' : 'dock' } }); },
      'view.fit': function () { var ia = ui.interact, n = ia.viewInUse(doc); if (n) { ia.fit(n); ia.refreshZoomTools(); } },
      'view.zoom-choice': function () { var ia = ui.interact, n = ia.viewInUse(doc); if (n) { ia.fitChoice(n); ia.refreshZoomTools(); } },
      'play.play': function () { ctx.transport.toggle(); },
      'play.from-here': function () { ctx.transport.playFromCursor(); },
      'play.loop': function () { store.set({ loop: !store.state.loop }); },
      'play.stop': function () { ctx.transport.stop(); },
      'song.tempo': function () { ctx.tempo(anchor(), false); },
      'tempo.tap': function () { ctx.tempo(anchor(), true); },
      'song.key': function () { ctx.key(anchor()); },
      'song.machine': function () { ui.menuDialogs.madeFor(ctx.root, store); },
      // The Songs screen: in the Song stage in Simple, the Arrange stage in Pro.
      'song.list': function () { store.set({ songsScreen: true, start: false, stage: store.state.view === 'pro' ? 'arrange' : 'song' }); },
      // The sound effects designer: the Sounds stage in Simple, the Sound stage in Pro.
      'tools.sfx': function () { store.set({ sfxScreen: true, start: false, library: false, stage: store.state.view === 'pro' ? 'sound' : 'sounds' }); },
      'check.run': function () { ctx.check(); },
      'simple.record': function () { ctx.record(); },
      'instrument.choose': function () { ctx.sounds(false); },
      'sounds.make': function () { ctx.sounds(true); },
      'pattern.new': function () { editOrder(ops.addPattern); },
      'pattern.copy': function () { editOrder(ops.copyPattern); },
      'pattern.rename': function () {
        ui.menuDialogs.rename(ctx.root, pattern().name || '', function (name) { editPattern(function (s, at) { return ops.rename(s, at, name); }); });
      },
      'pattern.length': function () {
        ui.menuDialogs.length(ctx.root, pattern().rows, function (text) {
          var n = Math.floor(Number(String(text).trim()));
          if (!(n >= 1 && n <= ops.MOST_ROWS)) { var why = t('menu.too-long', { n: ops.MOST_ROWS }); store.set({ notice: why }); return why; }
          editPattern(function (s, at) { return ops.setLength(s, at, n); });
        });
      },
      'pattern.double': function () { if (!editPattern(ops.double)) say('menu.too-long', { n: ops.MOST_ROWS }); },
      'pattern.halve': function () {
        var gone = ops.dropped(store.state.song, position());
        var go = function () { editPattern(ops.halve); };
        if (gone.length) ui.menuDialogs.halve(ctx.root, store, gone, go); else go();
      },
      'pattern.insert-row': function () { press('Insert'); },
      'pattern.swap-left': function () { var g = grid(); if (g) g.swapChosen(-1); },
      'pattern.swap-right': function () { var g = grid(); if (g) g.swapChosen(1); },
      'pattern.fade-in': function () { var g = grid(); if (g) g.fadeChosen('in'); },
      'pattern.fade-out': function () { var g = grid(); if (g) g.fadeChosen('out'); },
      'pattern.delete-row': function () { press('Backspace'); },
      'pattern.next': function () { step(1); },
      'pattern.prev': function () { step(-1); },
      'octave.up': function () { store.set({ octave: octaveAfter(1) }); },
      'octave.down': function () { store.set({ octave: octaveAfter(-1) }); },
      'simple.metronome': function () { store.set({ metronome: !store.state.metronome }); },
      'help.lesson': function () { ctx.lesson(); },
      'help.lessons': function () { ctx.lessons(); },
      'file.start': function () { ctx.startPage(); },
      'help.tips': function () { ctx.tips(); },
      'help.keys': function () { ui.menuDialogs.keys(ctx.root); },
      'help.glossary': function () { App.load('help').then(function () { ui.menuDialogs.glossary(ctx.root); }); },
      'help.about': function () { if (ctx.commands && ctx.commands.about) ctx.commands.about(); }
    };
    // What is on now, for the items that are on or off.
    var ON = {
      'view.simple': function (s) { return s.view === 'simple'; },
      'view.pro': function (s) { return s.view === 'pro'; },
      'view.project': function (s) { return s.panels.left === 'docked'; },
      'view.mixer': function (s) { return s.panels.bottom === 'dock'; },
      'play.loop': function (s) { return !!s.loop; },
      'simple.metronome': function (s) { return !!s.metronome; }
    };
    var CHOSEN = {
      'view.display': function (s) { return s.displayMode; },
      'view.note-names': function (s) { return s.noteNames; },
      'view.radix': function (s) { return s.radix; },
      'view.layout': function (s) { return s.proLayout; },
      'view.order': function (s) { return s.gridOrder; },
      'view.theme': function (s) { return s.theme; }
    };
    var APPLY = {
      'view.display': function (v) { store.set({ displayMode: v }); },
      'view.note-names': function (v) { store.set({ noteNames: v }); },
      'view.radix': function (v) { store.set({ radix: v }); },
      'view.layout': function (v) { ui.chooseLayout(store, v); },
      'view.order': function (v) { ui.chooseOrder(store, v); },
      'view.theme': function (v) { store.set({ theme: v }); }
    };
    // The items that change a pattern's length are off for a pattern written in parts or with a
    // chord track; their hover then says so.
    var LENGTH_ITEMS = ['pattern.length', 'pattern.double', 'pattern.halve'];
    function offBecause(it) {
      if (it.id === 'file.print') return commands.print && !ui.printModel.songHasNotes(store.state.song) ? 'file.print.off' : null;
      return LENGTH_ITEMS.indexOf(it.id) !== -1 && !ops.resizable(pattern()) ? 'menu.not-for-parts' : null;
    }
    // Whether an item can be used now; false switches it off.
    function usable(it) {
      var s = store.state;
      if (it.needs === 'grid' && !grid()) return false;
      if (it.needs === 'edit') return editUsable(it.id);
      switch (it.id) {
        case 'edit.undo': return store.canUndo();
        case 'edit.redo': return store.canRedo();
        case 'pattern.next': return s.position < s.song.positions.length - 1;
        case 'pattern.prev': return s.position > 0;
        case 'pattern.new': case 'pattern.copy': return !ops.full(s.song);
        case 'pattern.length': return true;
        case 'pattern.double': return pattern().rows * 2 <= ops.MOST_ROWS;
        case 'pattern.halve': return pattern().rows > 1;
        case 'edit.tidy': return chosenNotes() || chosenRows();
        case 'view.fit': return !!(ui.interact && ui.interact.viewInUse(doc));
        case 'view.zoom-choice': { var n = ui.interact && ui.interact.viewInUse(doc); return !!(n && ui.interact.canFitChoice(n)); }
        case 'tools.room-map': return !!ctx.roomMap;
        case 'instrument.studio': return !!ctx.studio;
        case 'instrument.ornaments': return !!ctx.ornaments;
        case 'song.tempo': case 'tempo.tap': return !!ctx.tempo;
        case 'song.key': return !!ctx.key;
        case 'song.list': case 'tools.sfx': return true;
        case 'check.run': return !!ctx.check;
        case 'simple.record': return !!ctx.record;
        case 'instrument.choose': case 'sounds.make': return !!ctx.sounds;
        case 'file.backup': return s.keeping === 'not-kept' && !!commands.backup;
        case 'file.settings': return !!commands.settings;
        case 'file.start': return !!ctx.startPage;
        case 'help.lessons': return !!ctx.lessons;
        case 'find.open': case 'edit.history': return !!(commands.palette || commands.history);
        default: return it.id.indexOf('file.') === 0 ? !!commands[fileCommand(it.id)] : true;
      }
    }
    function fileCommand(id) {
      return { 'file.new': 'newSong', 'file.open': 'open', 'file.recent': 'recent', 'file.save': 'save', 'file.save-as': 'saveAs', 'file.earlier': 'earlier', 'file.print': 'print' }[id] || id;
    }

    // ---- drawing one menu

    function mark(on) {
      return h(doc, 'span', { class: 'menu-mark', 'aria-hidden': 'true' }, on ? [ui.icon(doc, 'tick', 12)] : []);
    }
    function row(it, run, extra) {
      var e = extra || {};
      var keyId = it.keyId || 'menu.key.' + it.id;
      var keyText = e.noKey || !ui.hasString(keyId) ? null : t(keyId);
      var role = e.role || (it.kind === 'check' ? 'menuitemcheckbox' : 'menuitem');
      var attrs = {
        class: 'menu-item' + (e.cls ? ' ' + e.cls : ''), type: 'button', role: role,
        disabled: !run && !e.why, 'aria-disabled': e.why ? 'true' : undefined, 'aria-keyshortcuts': keyText ? model.ariaKeys(keyText) : undefined,
        'aria-haspopup': it.kind === 'sub' ? 'true' : undefined, 'aria-expanded': it.kind === 'sub' ? 'false' : undefined,
        on: run ? { click: run } : undefined
      };
      if (e.why) attrs['data-help'] = e.why;
      else if (it.help && !e.cls) attrs['data-help'] = it.help;
      if (role !== 'menuitem') attrs['aria-checked'] = String(!!e.on);
      return h(doc, 'button', attrs, [
        e.markSpace ? mark(e.on) : null,
        h(doc, 'span', { class: 'menu-label', text: e.text || t(it.label || 'menu.item.' + it.id) }),
        keyText ? h(doc, 'span', { class: 'menu-key', 'aria-hidden': 'true', text: keyText }) : null,
        it.kind === 'sub' ? h(doc, 'span', { class: 'menu-arrow', 'aria-hidden': 'true' }, [ui.icon(doc, 'right', 12)]) : null
      ]);
    }

    // In Simple view an item only Pro has says so and offers Pro view (menus.md, "Always reachable" 4).
    function proNote() {
      var where = anchor();
      var note = ui.popover(where, {
        role: 'dialog', label: t('menu.pro-only'), cls: 'menu-pro-note',
        build: function (close) {
          return [
            h(doc, 'p', { class: 'menu-pro-text', text: t('menu.pro-only') }),
            h(doc, 'button', { class: 'button primary', type: 'button', text: t('menu.switch-pro'), on: { click: function () { close(false); store.set({ view: 'pro' }); } } })
          ];
        }
      });
      note.el.setAttribute('data-help', 'menu.pro-only');
      var go = note.el.querySelector('button');
      if (go) go.focus();
    }

    // The room map is drawn only in Simple view: Pro view asks before it switches (BGN-001).
    function askSimple() {
      var note = ui.popover(anchor(), {
        role: 'dialog', label: t('menu.simple-only'), cls: 'menu-pro-note',
        build: function (close) {
          return [
            h(doc, 'p', { class: 'menu-pro-text', text: t('menu.simple-only') }),
            h(doc, 'button', { class: 'button primary', type: 'button', text: t('menu.switch-simple'), on: { click: function () { close(false); ctx.roomMap(); } } })
          ];
        }
      });
      var go = note.el.querySelector('button');
      if (go) go.focus();
    }

    // The rows of a list of items; pro: they are Pro-only ones shown in Simple view.
    function rows(items, menu, close, pro) {
      var act = function (fn) { return function () { close(false); fn(); }; };
      var s = store.state;
      var out = [];
      var marks = menu.items.some(function (x) { return x !== 'sep' && x.kind === 'check'; });
      items.forEach(function (it) {
        if (it === 'sep') { out.push(h(doc, 'div', { class: 'menu-line', role: 'separator' })); return; }
        if (it.kind === 'sub') { out.push.apply(out, sub(it, act)); return; }
        var why = pro ? null : offBecause(it);
        var run = pro ? act(proNote) : !why && usable(it) && RUN[it.id] ? act(RUN[it.id]) : null;
        var on = ON[it.id] ? ON[it.id](s) : false;
        out.push(row(it, run, { on: on, markSpace: marks && it.kind === 'check', why: why }));
      });
      return out;
    }

    function build(menu, close) {
      if (store.state.view !== 'simple') return rows(menu.items, menu, close, false);
      var split = model.simpleSplit(menu);
      var out = rows(split.main, menu, close, false);
      if (!split.more.length) return out;
      // The Pro-only items come in place under the row that shows them.
      var host = h(doc, 'div', { class: 'menu-more' });
      var shown = false;
      var more = h(doc, 'button', { class: 'menu-item menu-show-more', type: 'button', role: 'menuitem', 'aria-expanded': 'false', 'data-help': 'simple.show-more' }, [
        h(doc, 'span', { class: 'menu-label', text: t('menu.show-more') }),
        h(doc, 'span', { class: 'menu-arrow', 'aria-hidden': 'true' }, [ui.icon(doc, 'down', 12)])
      ]);
      more.addEventListener('click', function () {
        shown = !shown;
        ui.clear(host);
        if (shown) rows(split.more, menu, close, true).forEach(function (e) { host.appendChild(e); });
        more.setAttribute('aria-expanded', String(shown));
        more.querySelector('.menu-label').textContent = t(shown ? 'simple.show-less' : 'menu.show-more');
        ui.clear(more.querySelector('.menu-arrow')).appendChild(ui.icon(doc, shown ? 'up' : 'down', 12));
      });
      if (out.length) out.push(h(doc, 'div', { class: 'menu-line', role: 'separator' }));
      out.push(more, host);
      return out;
    }

    // An item that opens a short list under it, in the menu itself.
    function sub(it, act) {
      var list = h(doc, 'div', { class: 'menu-sub', role: 'group', 'aria-label': t(it.label || 'menu.item.' + it.id) });
      var head;
      function choices() {
        ui.clear(list);
        head.setAttribute('aria-expanded', 'true');
        if (it.id === 'file.recent') {
          // Every file opened or saved, with its type (import-export.md 12.1
          // point 4), then the songs kept on this computer.
          var filesFirst = commands.recentFiles ? Promise.resolve(commands.recentFiles()).then(null, function () { return []; }) : Promise.resolve([]);
          Promise.all([filesFirst, commands.recent()]).then(function (got) {
            var recentFiles = got[0] || [], songs = got[1] || [];
            if (!songs.length && !recentFiles.length) list.appendChild(h(doc, 'p', { class: 'menu-empty', text: t('recent.none') }));
            recentFiles.forEach(function (f) {
              var r = row({ id: it.id, kind: 'item', help: 'file.recent' }, act(function () { commands.openRecentFile(f.id); }), {
                cls: 'sub', noKey: true, text: f.name + ' · ' + ui.fileTypeName(f.name) + ' · ' + ui.timeAgo(f.time, Date.now())
              });
              r.setAttribute('data-recent-file', f.id);
              list.appendChild(r);
            });
            songs.forEach(function (song) {
              list.appendChild(row({ id: it.id, kind: 'item', help: 'file.recent' }, act(function () { commands.openRecent(song.songId); }), {
                cls: 'sub', noKey: true, text: (song.title || t('song')) + ' · ' + ui.timeAgo(song.time, Date.now())
              }));
            });
            var first = list.querySelector('button');
            if (first) first.focus();
          });
          return;
        }
        var now = CHOSEN[it.id](store.state);
        model.CHOICES[it.id].forEach(function (c) {
          list.appendChild(row({ id: it.id, kind: 'item' }, act(function () { APPLY[it.id](c[0]); }), {
            cls: 'sub', noKey: true, role: 'menuitemradio', on: now === c[0], markSpace: true, text: t(c[1])
          }));
        });
        var picked = list.querySelector('[aria-checked="true"]') || list.querySelector('button');
        if (picked) picked.focus();
      }
      var enabled = it.id === 'file.recent' ? !!commands.recent : true;
      head = row(it, enabled ? function () {
        if (head.getAttribute('aria-expanded') === 'true') { ui.clear(list); head.setAttribute('aria-expanded', 'false'); head.focus(); } else choices();
      } : null);
      return [head, list];
    }

    // ---- opening, moving, closing

    function items(popup) {
      return Array.prototype.filter.call(popup.el.querySelectorAll('[role^=menuitem]'), function (b) { return !b.disabled; });
    }
    function closeCurrent(giveBack) {
      if (current && current.popup.isOpen()) current.popup.close(giveBack);
      current = null;
    }
    function openMenu(index, focusFirst) {
      var button = buttons[index];
      if (!button) return;
      closeCurrent(false);
      lastIndex = index;
      var menu = model.MENUS[index];
      var popup = ui.popover(button, { role: 'menu', label: t('menu.' + menu.id), cls: 'menu-list', build: function (close) { return build(menu, close); } });
      popup.el.setAttribute('data-help', 'menu.' + menu.id);
      current = { index: index, popup: popup };
      popup.el.addEventListener('keydown', function (event) {
        var key = event.key;
        if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Home' || key === 'End') {
          event.preventDefault();
          var list = items(popup);
          if (!list.length) return;
          var at = list.indexOf(doc.activeElement);
          var next = key === 'Home' ? 0 : key === 'End' ? list.length - 1
            : key === 'ArrowDown' ? (at + 1) % list.length : (at <= 0 ? list.length - 1 : at - 1);
          list[next].focus();
        } else if (key === 'ArrowRight' || key === 'ArrowLeft') {
          // Inside a short list, Left closes it; otherwise on to the next menu.
          event.preventDefault();
          openMenu((index + (key === 'ArrowRight' ? 1 : buttons.length - 1)) % buttons.length, true);
        }
      });
      if (focusFirst) { var first = items(popup)[0]; if (first) first.focus(); }
      return popup;
    }

    // ---- the Menu button's panel

    function closePanel(giveBack) {
      if (panel && panel.popup.isOpen()) panel.popup.close(giveBack);
      panel = null;
    }
    // A pointer moving towards the open items is judged from its newest few points: three, the
    // fewest that give a direction steadier than one jittery step. It has stopped on a name once
    // no move has come for 300 ms: a hand still moving reports a move every 8 to 16 ms (a mouse
    // polled at 60 to 125 Hz), so 300 ms is a pause, and still short enough to read as at once.
    var AIM_POINTS = 3;
    var AIM_REST_MS = 300;
    function nameOf(menu) { return t('menu.' + menu.id); }
    function enabledIn(host) {
      return Array.prototype.filter.call(host.querySelectorAll('[role^=menuitem]'), function (b) { return !b.disabled; });
    }
    // Opens the panel under the Menu button: the menu names, and the items of the one chosen
    // beside them. On a phone the Menu button opens its own pages instead (phone-menu-pages.js).
    // startIndex: a menu to open at once (Alt plus its letter).
    function openPanel(startIndex) {
      var mb = ctx.menuButton;
      if (!mb) return null;
      if (ctx.root.getAttribute('data-layout') === 'phone') { mb.click(); return null; }
      closeCurrent(false);
      closePanel(false);
      var names = h(doc, 'div', { class: 'menu-col menu-names', role: 'menu', 'aria-label': t('menu.button') });
      var column = null;     // the items of the chosen menu
      var chosen = -1;
      var heads = [];
      var popup = null;
      function chooseMenu(index, focusFirst) {
        stopAim();
        if (column && column.parentNode) column.parentNode.removeChild(column);
        column = null;
        heads.forEach(function (r, i) { r.setAttribute('aria-expanded', String(i === index)); });
        chosen = index;
        lastIndex = index;
        var menu = model.MENUS[index];
        column = h(doc, 'div', { class: 'menu-col menu-list menu-items', role: 'menu', 'aria-label': nameOf(menu), 'data-help': 'menu.' + menu.id }, build(menu, function (back) {
          popup.close(back);
          panel = null;
        }));
        popup.el.appendChild(column);
        if (focusFirst) { var first = enabledIn(column)[0]; if (first) first.focus(); }
      }
      popup = ui.popover(mb, {
        role: 'group', label: t('menu.button'), cls: 'menu-panel',
        build: function () {
          model.MENUS.forEach(function (menu, index) {
            var head = h(doc, 'button', { class: 'menu-item menu-name', type: 'button', role: 'menuitem', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'data-help': 'menu.' + menu.id }, [
              h(doc, 'span', { class: 'menu-label', text: nameOf(menu) }),
              h(doc, 'span', { class: 'menu-arrow', 'aria-hidden': 'true' }, [ui.icon(doc, 'right', 12)])
            ]);
            head.addEventListener('click', function (event) { chooseMenu(index, event.detail === 0); });
            heads.push(head);
            names.appendChild(head);
          });
          return [names];
        }
      });
      panel = { popup: popup };
      // Pointing at a name chooses it at once, except while the pointer is moving towards the open
      // items: then a name passed on the way does not swap the list, and only resting on it does.
      // Towards means the pointer's newest point lies inside the triangle from its point a few
      // moves back to the top and bottom corners of the items column's near edge.
      var track = [];
      var aimTimer = null;
      var overHead = -1;
      function stopAim() { if (aimTimer) { window.clearTimeout(aimTimer); aimTimer = null; } }
      function side(p, a, b) { return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x); }
      function towardsItems() {
        if (!column || track.length < 2) return false;
        var from = track[0];
        var at = track[track.length - 1];
        var r = column.getBoundingClientRect();
        if (!(at.x > from.x) || at.x >= r.left) return false;
        var top = { x: r.left, y: r.top };
        var bottom = { x: r.left, y: r.bottom };
        var s1 = side(at, from, top);
        var s2 = side(at, top, bottom);
        var s3 = side(at, bottom, from);
        return (s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0);
      }
      popup.el.addEventListener('mousemove', function (event) {
        track.push({ x: event.clientX, y: event.clientY });
        if (track.length > AIM_POINTS) track.shift();
        var head = event.target && event.target.closest ? event.target.closest('.menu-name') : null;
        overHead = head ? heads.indexOf(head) : -1;
        if (overHead === -1 || overHead === chosen) { stopAim(); return; }
        if (towardsItems()) {
          stopAim();
          aimTimer = window.setTimeout(function () {
            aimTimer = null;
            if (overHead !== -1 && overHead !== chosen && panel && panel.popup === popup) chooseMenu(overHead, false);
          }, AIM_REST_MS);
          return;
        }
        stopAim();
        chooseMenu(overHead, false);
      });
      popup.el.addEventListener('mouseleave', function () { overHead = -1; stopAim(); });
      popup.el.addEventListener('keydown', function (event) {
        var key = event.key;
        var at = doc.activeElement;
        var inItems = !!(column && column.contains(at));
        if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Home' || key === 'End') {
          event.preventDefault();
          var list = enabledIn(!inItems ? names : column);
          if (!list.length) return;
          var i = list.indexOf(at);
          var next = key === 'Home' ? 0 : key === 'End' ? list.length - 1
            : key === 'ArrowDown' ? (i + 1) % list.length : (i <= 0 ? list.length - 1 : i - 1);
          list[next].focus();
        } else if (key === 'ArrowRight' && heads.indexOf(at) !== -1) {
          event.preventDefault();
          chooseMenu(heads.indexOf(at), true);
        } else if (key === 'ArrowLeft' && inItems && chosen !== -1) {
          event.preventDefault();
          heads[chosen].focus();
        }
      });
      if (startIndex !== undefined && startIndex !== null) chooseMenu(startIndex, true);
      else heads[0].focus();
      return popup;
    }
    if (ctx.menuButton) {
      ctx.menuButton.setAttribute('aria-haspopup', 'menu');
      ctx.menuButton.setAttribute('aria-expanded', 'false');
      ctx.menuButton.addEventListener('click', function () {
        if (panel && panel.popup.isOpen()) closePanel(false); else openPanel();
      });
    }

    buttons.forEach(function (button, index) {
      button.disabled = false;
      button.setAttribute('aria-haspopup', 'menu');
      button.setAttribute('aria-expanded', 'false');
      button.addEventListener('click', function () {
        if (current && current.index === index && current.popup.isOpen()) closeCurrent(false);
        else openMenu(index, false);
      });
    });

    // One item by its id, for command search (UIX-006): whether it can be used now, why not, and
    // running it as the menu does (a Pro-only item in Simple view offers Pro view).
    function find(id) {
      for (var m = 0; m < model.MENUS.length; m++) {
        for (var i = 0; i < model.MENUS[m].items.length; i++) { var it = model.MENUS[m].items[i]; if (it !== 'sep' && it.id === id) return it; }
      }
      return null;
    }
    function itemState(id) {
      var it = find(id);
      if (!it) return { usable: false };
      var why = offBecause(it);
      var tool = ['file.recent'].indexOf(id) === -1 && !!RUN[id];
      return { usable: tool && !why && usable(it), why: why };
    }
    function runItem(id) {
      var it = find(id);
      if (!it || !RUN[id]) return false;
      if (store.state.view === 'simple' && model.proOnly(it)) { proNote(); return true; }
      if (!itemState(id).usable) return false;
      RUN[id]();
      return true;
    }
    // The choices under a sub item (display, note names, numbers, theme): [value, string id].
    function choose(id, value) { if (APPLY[id]) APPLY[id](value); }

    return {
      state: itemState,
      run: runItem,
      choose: choose,
      open: function (index, focusFirst) { return openMenu(index, focusFirst); },
      openPanel: openPanel,
      close: function () { closeCurrent(false); closePanel(false); }
    };
  }

  ui.attachMenuBar = attachMenuBar;
})();
