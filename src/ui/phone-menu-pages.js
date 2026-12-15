// SPDX-License-Identifier: GPL-3.0-or-later
// The phone's Menu pages (UIX-021; boards phone-215 to phone-224): the hub the Menu button opens, the seven menus as big
// buttons, the tempo page and Find anything. The items are the app's own menu items (menu-model.js); each runs what the
// menu bar runs (menus.run), or opens a page of its own (phone-extra-pages.js, phone-settings-pages.js). Built by
// phone-pages.js, which gives each page its header with the mini-player.
//
// Each page: ui.phoneBodies[name](ctx) -> { up, title(), sub(), enter(), draw(host) }
//   ctx: { doc, store, redraw(), view(), menus(), loadMenus(), page(name), act(name), toWrite(then), isOpen(name), commands() }
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var bodies = ui.phoneBodies = ui.phoneBodies || {};

  var shared = { more: false };      // Show more, in Simple: the Pro-only items of every menu page

  function has(id) { return ui.hasString ? ui.hasString(id) : true; }

  // One big button of a list: the icon, the words, and a tick or an arrow.
  function row(doc, o) {
    var h = ui.h;
    return h(doc, 'button', { class: 'pp-item pp-menu-item' + (o.on ? ' on' : ''), type: 'button', 'data-item': o.id, 'data-value': o.value || null, 'data-help': o.help || 'phone.item',
      disabled: o.off ? '' : null, 'aria-pressed': o.check ? String(!!o.on) : null, on: { click: o.run } }, [
      h(doc, 'span', { class: 'pp-item-icon', 'aria-hidden': 'true' }, [ui.icon(doc, o.icon, 18)]),
      h(doc, 'span', { class: 'pp-item-words' }, [h(doc, 'span', { class: 'pp-item-title', text: o.title }), h(doc, 'span', { class: 'pp-item-sub', text: o.sub || '' })]),
      h(doc, 'span', { class: 'pp-item-go', 'aria-hidden': 'true' }, [ui.icon(doc, o.check ? (o.on ? 'tick' : 'plus') : 'right', 14)])
    ]);
  }
  ui.phoneMenuRow = row;

  // What an item's second line says: its own words, or a fact about the song.
  function itemSub(it, store) {
    var s = store.state, song = s.song, t = ui.t;
    if (it.id === 'song.tempo') return t('phone.top.tempo', { bpm: ui.writeTools.tempoAt(song, s.position, s.row) });
    if (it.id === 'song.key') { var k = ui.simpleModel.keyName(song.key); return t('simple.key.' + k.mode, { note: k.note }); }
    if (it.id === 'song.machine') return ui.hasString('simple.machine.' + song.target.machine) ? t('simple.machine.' + song.target.machine) : t('machine.' + song.target.machine);
    if (it.id === 'song.list') return t('phone.menu.sub.song.list.n', { n: song.positions ? (App.core.songsOf ? App.core.songsOf(song).length : 1) : 1 });
    if (it.id === 'pattern.length') return t('phone.menu.sub.pattern.length.n', { n: store.pattern() ? store.pattern().rows : 0 });
    var key = 'phone.menu.sub.' + it.id + (it.value ? '.' + it.value : '');
    return has(key) ? t(key) : '';
  }

  function isOn(it, store) {
    var s = store.state;
    if (it.id === 'view.simple') return s.view === 'simple';
    if (it.id === 'view.pro') return s.view === 'pro';
    if (it.id === 'simple.metronome') return !!s.metronome;
    if (it.id === 'view.display') {
      var shown = s.view === 'pro' ? s.displayMode : (ui.phoneModeShown ? ui.phoneModeShown('simple', s.displayMode) : s.displayMode);
      return (shown || 'roll') === it.value;
    }
    return false;
  }

  // ---- the hub (board phone-215)
  bodies['menu-hub'] = function (ctx) {
    var doc = ctx.doc, h = ui.h, t = ui.t, m = ui.phoneMenuModel;
    return {
      up: 'music',
      title: function () { return t('menu.button'); },
      sub: function () { return t('phone.menu.hub.sub'); },
      enter: function () { ctx.loadMenus(); },
      draw: function (host) {
        var grid = h(doc, 'div', { class: 'pp-menu-grid' });
        m.HUB.forEach(function (id) {
          grid.appendChild(row(doc, { id: id, icon: m.HUB_ICON[id], title: t(id === 'find' ? 'phone.menu.find' : id === 'settings' ? 'phone.edge.settings' : 'menu.' + id),
            sub: t('phone.menu.hub.' + id), help: 'phone.menu',
            run: function () { if (id === 'find') ctx.open('find'); else if (id === 'settings') ctx.openEdge('settings'); else ctx.open('menu-' + id); } }));
        });
        host.appendChild(grid);
        host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('phone.menu.hub.note') }));
        if (ctx.view() !== 'pro') {
          host.appendChild(h(doc, 'div', { class: 'pp-big-row pp-big-row-left' }, [h(doc, 'button', { class: 'pp-big pp-show-more', type: 'button', 'aria-pressed': String(shared.more),
            text: t(shared.more ? 'phone.menu.fewer' : 'phone.menu.more'), on: { click: function () { shared.more = !shared.more; ctx.redraw(); } } })]));
        }
      }
    };
  };

  // ---- one menu (boards phone-216 to phone-222)
  function menuBody(id) {
    return function (ctx) {
      var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t, m = ui.phoneMenuModel;
      function run(it) {
        var menus = ctx.menus();
        if (it.page) { ctx.page(it.page); return; }
        if (it.id === 'file.settings') { ctx.openEdge('settings'); return; }
        if (it.id === 'help.about') { ctx.page('set-about'); return; }
        if (it.id === 'tools.sfx') { ctx.act('effects'); return; }
        if (it.id === 'edit.tidy') { ctx.act('tidy'); return; }
        if (it.id === 'edit.transpose.up') { ctx.toWrite(function () { ctx.act('pitch-up'); }); return; }
        if (it.id === 'edit.transpose.down') { ctx.toWrite(function () { ctx.act('pitch-down'); }); return; }
        if (!menus) return;
        if (it.value) {
          menus.choose(it.id, it.value);
          // A display other than the roll is the music page itself (boards phone-294 and phone-295).
          ctx.toWrite();
          return;
        }
        if (it.stay) { menus.run(it.id); ctx.redraw(); return; }
        // The rest act on the music page, so it comes back first.
        ctx.toWrite(function () { menus.run(it.id); });
      }
      return {
        up: 'menu-hub',
        title: function () { return t('menu.' + id); },
        sub: function () { return t('phone.menu.sub.' + id); },
        enter: function () { ctx.loadMenus(); },
        draw: function (host) {
          var menus = ctx.menus();
          if (!menus || !ui.menuModel) { host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('phone.find.loading') })); ctx.loadMenus(); return; }
          var r = m.menuItems(id, ctx.view(), shared.more);
          var grid = h(doc, 'div', { class: 'pp-menu-grid' });
          r.items.forEach(function (it) {
            var usable = it.page || it.value || !menus ? true : menus.state(it.id).usable;
            var title = it.value ? t('write.mode.' + it.value) : t(it.label || ('menu.item.' + it.id));
            grid.appendChild(row(doc, { id: it.id, value: it.value, icon: it.icon, title: title.replace(/…$/, '...'), sub: itemSub(it, store), check: it.check, on: it.check && isOn(it, store),
              off: !usable, help: 'menu.' + id, run: function () { run(it); } }));
          });
          // The tools of the music page, which the phone has no bar for: Draw and Select on Edit, Snap and the
          // two zooms on View, as rows like the others.
          if (id === 'edit') {
            var tool = store.state.tool;
            [['draw', tool !== 'select' && tool !== 'rubber'], ['select', tool === 'select']].forEach(function (x) {
              grid.appendChild(row(doc, { id: 'tool-' + x[0], icon: x[0] === 'draw' ? 'write' : 'select', title: t(x[0] === 'draw' ? 'roll.draw' : 'roll.select'), sub: t('phone.menu.sub.edit.' + x[0]),
                check: true, on: x[1], help: 'menu.edit', run: function () { store.set({ tool: x[0] }); ctx.redraw(); } }));
            });
          }
          if (id === 'view') {
            var snaps = ui.interact && ui.interact.SNAPS ? ui.interact.SNAPS : ['step', 'beat', 'bar', 'off'];
            var snap = snaps.indexOf(store.state.snap) === -1 ? 'step' : store.state.snap;
            grid.appendChild(row(doc, { id: 'snap', icon: 'grid', title: t('snap.label'), sub: t('snap.' + snap), help: 'menu.view',
              run: function () { store.set({ snap: snaps[(snaps.indexOf(snap) + 1) % snaps.length] }); ctx.redraw(); } }));
            [['in', 'plus', 1.25], ['out', 'minus', 1 / 1.25]].forEach(function (z) {
              grid.appendChild(row(doc, { id: 'zoom-' + z[0], icon: z[1], title: t('view.zoom-' + z[0]), sub: t('phone.menu.sub.view.zoom-' + z[0]), help: 'menu.view',
                run: function () { ctx.toWrite(function () { var ia = ui.interact, n = ia && ia.viewInUse(doc); if (n) { ia.zoomBy(n, z[2], null); ia.refreshZoomTools(); } }); } }));
            });
          }
          // Which time leads, seconds or bars (UIX-030): one row that swaps them, as the old More list's two did.
          if (id === 'view' && ui.timeModel) {
            var leads = ui.timeModel.leads(store.state);
            grid.appendChild(row(doc, { id: 'time-first', icon: 'clock', title: t('time.' + leads + '-first'), sub: t('phone.menu.sub.timefirst'), help: 'menu.view',
              run: function () { store.set({ timeFirst: leads === 'seconds' ? 'bars' : 'seconds' }); ctx.redraw(); } }));
          }
          host.appendChild(grid);
          if (id === 'view') host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('phone.menu.view.note') }));
          if (r.hasMore || (shared.more && ctx.view() !== 'pro')) {
            host.appendChild(h(doc, 'div', { class: 'pp-big-row pp-big-row-left' }, [h(doc, 'button', { class: 'pp-big pp-show-more', type: 'button', 'aria-pressed': String(shared.more),
              text: t(shared.more ? 'phone.menu.fewer' : 'phone.menu.more'), on: { click: function () { shared.more = !shared.more; ctx.redraw(); } } })]));
          }
        }
      };
    };
  }
  ['file', 'edit', 'view', 'song', 'tools', 'help', 'pattern'].forEach(function (id) { bodies['menu-' + id] = menuBody(id); });

  // ---- Tempo (board phone-223): the app's own tempo box with tap tempo, drawn into the page
  bodies.tempo = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t;
    var box = null;     // one element for the page's life: the box is drawn into it again and again
    return {
      up: 'from',
      title: function () { return t('tempo.title'); },
      sub: function () { return t('phone.tempo.sub'); },
      enter: function () { box = null; },
      draw: function (host) {
        if (!box) box = h(doc, 'div', { class: 'tempo-box tempo-page', 'data-help': 'tempo.tap' });
        host.appendChild(box);
        ui.tempoBox.openAt({ position: store.state.position, row: store.state.row, into: box, choose: true,
          onDone: function () { if (ctx.isOpen('tempo')) ctx.toWrite(); } });
        host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('phone.tempo.note') }));
      }
    };
  };

  // ---- Find anything (board phone-224): the same commands as the box, as big buttons under a search field
  var found = null;
  var query = '';
  var focused = false;
  bodies.find = function (ctx) {
    var doc = ctx.doc, h = ui.h, t = ui.t;
    function load() {
      if (found) return;
      var c = ctx.commands();
      if (!c || !c.findData) return;
      c.findData().then(function (d) { found = d; ctx.redraw(); }, function () { /* the page stays empty */ });
    }
    return {
      up: 'menu-hub',
      title: function () { return t('phone.menu.find'); },
      sub: function () { return t('phone.find.sub'); },
      enter: function () { query = ''; focused = true; load(); },
      draw: function (host) {
        load();
        var results = h(doc, 'div', { class: 'pp-menu-grid pp-find-results', 'aria-live': 'polite' });
        var field = h(doc, 'input', { class: 'field pp-find-field', type: 'search', 'aria-label': t('palette.box'), 'data-help': 'palette.box', autocomplete: 'off', spellcheck: 'false', placeholder: t('phone.find.placeholder') });
        field.value = query;
        function fill() {
          ui.clear(results);
          if (!found) { results.appendChild(h(doc, 'p', { class: 'pp-note', text: t('phone.find.loading') })); return; }
          var rows = ui.paletteModel.search(found.entries, query, found.recent).slice(0, 60);
          if (!rows.length) { results.appendChild(h(doc, 'p', { class: 'pp-note', text: t('palette.none') })); return; }
          rows.forEach(function (r) {
            var label = h(doc, 'span', { class: 'pp-item-title' });
            var text = r.entry.label, at = 0;
            (r.marks || []).forEach(function (mk) {
              if (mk[0] > at) label.appendChild(doc.createTextNode(text.slice(at, mk[0])));
              label.appendChild(h(doc, 'strong', { text: text.slice(mk[0], mk[1]) }));
              at = mk[1];
            });
            if (at < text.length) label.appendChild(doc.createTextNode(text.slice(at)));
            results.appendChild(h(doc, 'button', { class: 'pp-item pp-menu-item pp-find-row', type: 'button', 'data-help': 'palette.box', on: { click: function () {
              if (found.remember) found.remember(r.entry.id);
              ctx.toWrite(function () { r.entry.run(); });
            } } }, [
              h(doc, 'span', { class: 'pp-item-icon', 'aria-hidden': 'true' }, [ui.icon(doc, 'search', 18)]),
              h(doc, 'span', { class: 'pp-item-words' }, [label, h(doc, 'span', { class: 'pp-item-sub', text: r.entry.stage || '' })])
            ]));
          });
        }
        field.addEventListener('input', function () { query = field.value; fill(); });
        field.addEventListener('focus', function () { focused = true; });
        field.addEventListener('blur', function () { if (field.isConnected) focused = false; });
        host.appendChild(field);
        host.appendChild(results);
        fill();
        if (focused) field.focus({ preventScroll: true });
      }
    };
  };
})();
