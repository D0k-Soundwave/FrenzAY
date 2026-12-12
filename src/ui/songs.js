// SPDX-License-Identifier: GPL-3.0-or-later
// The Songs in this project screen (EDT-013, roadmap M4.25; boards
// desktop-69/70, tablet-48/49, phone-46/47; docs/design/interaction.md
// sections 1 and 2; menus.md song.list): the project's songs as a list, one
// open, each with Play from here, Open and a menu; Add a song and Copy this
// song; what every song shares; and the song set, one file with one player
// for all the songs (Share all the songs in Simple, Export song set in
// Pro). Simple and Pro show the same list in their own words. Every change
// is one step of undo; opening another song is not a step (the history is
// cleared, as the song kept in the project's own place changes). Loaded on
// first use (NFR-008); the workings are in songs-model.js.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var DRAG = 5;   // px a mouse press moves before it is a drag [A, as the Song stage's]

  // doc: the page. store: the app's store.
  // options: { transport: playTrial(song) hears a song, files: the song files' commands }
  // -> { element, update(state, changed), stale() }
  function createSongsScreen(doc, store, options) {
    var h = ui.h, t = ui.t, model = ui.songsModel, ia = ui.interact;
    var o = options || {};

    function song() { return store.state.song; }
    function openIx() { var n = store.state.songOpen | 0; return n >= 0 && n < model.count(song()) ? n : 0; }
    function isPro() { return store.state.view === 'pro'; }

    var chosen = [];         // the songs chosen, by number
    var anchor = null;
    var renaming = null;     // the number of the song being renamed
    var drag = null;
    var stale = true;
    var shown = [];          // the list as last drawn

    // ---- the heading
    var back = h(doc, 'button', { class: 'button songs-back', type: 'button', 'data-help': 'songs.back', 'aria-label': t('songs.back'), title: t('songs.back'),
      on: { click: goBack } }, [ui.icon(doc, 'left', 16)]);
    var title = h(doc, 'h2', { class: 'songs-title', text: t('songs.title') });
    var sub = h(doc, 'span', { class: 'songs-sub' });
    var dots = h(doc, 'span', { class: 'songs-dots', 'aria-hidden': 'true' }, ['var(--part-1)', 'var(--part-4)', 'var(--part-2)', 'var(--part-3)'].map(function (c) {
      return h(doc, 'span', { class: 'songs-dot', style: 'background: ' + c });
    }));
    var shortSub = h(doc, 'span', { class: 'songs-short', text: t('songs.shared-short') });
    var sharedOpen = h(doc, 'button', { class: 'button songs-shared-open', type: 'button', 'data-help': 'songs.shared', 'aria-label': t('songs.shared-open'), title: t('songs.shared-open'),
      'aria-expanded': 'false', on: { click: function () { var on = panel.classList.toggle('songs-panel-open'); sharedOpen.setAttribute('aria-expanded', String(on)); } } }, [ui.icon(doc, 'more', 16)]);
    var copyButton = h(doc, 'button', { class: 'button songs-copy', type: 'button', 'data-help': 'songs.copy', on: { click: function () { duplicateChosen(); } } }, [h(doc, 'span', { class: 'songs-copy-open', text: t('songs.copy-open') })]);
    var addButton = h(doc, 'button', { class: 'button songs-add', type: 'button', 'data-help': 'songs.add', on: { click: addSong } },
      [ui.icon(doc, 'plus', 14), h(doc, 'span', { text: t('songs.add') })]);
    var head = h(doc, 'div', { class: 'songs-head' }, [
      back, title, sub, dots, shortSub, h(doc, 'span', { class: 'grow' }), ia.chooseSwitch(doc, store), copyButton, addButton, sharedOpen
    ]);

    // ---- the list
    var listEl = h(doc, 'div', { class: 'songs-list', role: 'list', 'aria-label': t('songs.list') });
    var hint = h(doc, 'p', { class: 'songs-hint' });
    var line = h(doc, 'div', { class: 'songs-drop', 'aria-hidden': 'true', hidden: true });

    // The bottom bar of a phone: Add a song, Copy (Duplicate in Pro), the song set.
    var barAdd = h(doc, 'button', { class: 'button songs-bar-add', type: 'button', 'data-help': 'songs.add', on: { click: addSong } },
      [ui.icon(doc, 'plus', 14), h(doc, 'span', { text: t('songs.add') })]);
    var barCopy = h(doc, 'button', { class: 'button songs-bar-copy', type: 'button', 'data-help': 'songs.copy', on: { click: function () { duplicateChosen(); } } });
    var barShare = h(doc, 'button', { class: 'button primary songs-bar-share', type: 'button', 'data-help': 'songs.set', on: { click: shareAll } },
      [ui.icon(doc, 'export', 14), h(doc, 'span', { class: 'songs-share-text' })]);
    var bar = h(doc, 'div', { class: 'songs-bar' }, [barAdd, barCopy, h(doc, 'span', { class: 'grow' }), barShare]);

    var main = h(doc, 'div', { class: 'songs-main' }, [head, listEl, hint, bar]);

    // ---- the panel: what every song shares, and the song set
    var sharedBody = h(doc, 'div', { class: 'songs-rows' });
    var sharedNote = h(doc, 'p', { class: 'songs-note' });
    var setNote = h(doc, 'p', { class: 'songs-note' });
    var setWhy = h(doc, 'p', { class: 'songs-why', role: 'status' });
    var panelShare = h(doc, 'button', { class: 'button primary songs-share', type: 'button', 'data-help': 'songs.set', on: { click: shareAll } },
      [ui.icon(doc, 'export', 14), h(doc, 'span', { class: 'songs-share-text' })]);
    var sharedTitle = h(doc, 'div', { class: 'songs-card-title', text: t('songs.shared-title') });
    var setTitle = h(doc, 'div', { class: 'songs-card-title' });
    var panel = h(doc, 'aside', { class: 'songs-panel', 'aria-label': t('songs.shared-title') }, [
      h(doc, 'div', { class: 'songs-card songs-shared', 'data-help': 'songs.shared' }, [sharedTitle, sharedBody, sharedNote]),
      h(doc, 'div', { class: 'songs-card songs-set', 'data-help': 'songs.set' }, [setTitle, setNote, panelShare, setWhy])
    ]);

    var element = h(doc, 'section', { class: 'songs-stage', role: 'document', 'aria-label': t('songs.title') }, [main, panel, line]);

    // ---- changes: each one step of undo
    // Runs a model change on the project; the open song follows it. A change that moves the open song to
    // another number cannot be undone (the song kept in the project's own place would no longer match).
    function apply(make) {
      var result = null;
      var before = openIx();
      var did = store.edit(function (s) {
        result = make(s, before);
        if (result && result.changed) store.state.songOpen = result.open;
        return !!(result && result.changed);
      });
      if (!did) { if (result && result.full) store.set({ notice: t('songs.full', { n: model.MOST }) }); else if (result && result.last) store.set({ notice: t('songs.last') }); return result; }
      if (result.full) store.set({ notice: t('songs.pasted-some', { n: result.chosen.length, most: model.MOST }) });
      if (result.chosen) { chosen = result.chosen.slice(); anchor = chosen.length ? chosen[0] : null; }
      stale = true;
      draw();
      return result;
    }

    function addSong() {
      var r = apply(function (s, open) { return model.add(s, open); });
      if (r && r.changed) { var last = r.chosen[0]; scrollTo(last); }
    }
    function duplicateChosen() {
      if (!chosen.length) chosen = [openIx()];
      return apply(function (s, open) { return model.duplicate(s, open, chosen); }).changed;
    }
    function removeChosen() {
      if (!chosen.length) return false;
      var r = apply(function (s, open) { return model.remove(s, open, chosen); });
      return !!(r && r.changed);
    }
    function nudgeChosen(by) {
      if (!chosen.length) return false;
      var focused = doc.activeElement && listEl.contains(doc.activeElement) ? doc.activeElement.getAttribute('data-ia-item') : null;
      var was = focused ? Number(focused.slice(1)) : null;
      var wasChosen = was !== null && chosen.indexOf(was) !== -1;
      var r = apply(function (s, open) { return model.nudge(s, open, chosen, by); });
      if (r && r.changed) {
        // The focus goes with the song that moved (every chosen song moves one place), so the keys
        // pressed again move the same songs.
        if (was !== null) {
          var el = listEl.querySelector('[data-ia-item="s' + (wasChosen ? was + by : chosen[0]) + '"]');
          if (el) el.focus();
        }
        scrollTo(chosen[0]);
      }
      return !!(r && r.changed);
    }
    function renameTo(i, text) {
      renaming = null;
      var r = apply(function (s, open) { return model.rename(s, open, i, text); });
      if (!r || !r.changed) draw();
      var el = listEl.querySelector('[data-ia-item="s' + i + '"]');
      if (el) el.focus();
    }

    // Opens a song: it becomes the one the other views show and edit.
    function openSong(i) {
      if (i < 0 || i >= model.count(song())) return;
      var now = openIx();
      if (i !== now) {
        if (store.state.playing && o.transport && o.transport.stop) o.transport.stop();
        // The views draw the song again (the edit tells them). Opening is a step of undo of its own: Undo
        // takes back to the song that was open, and the steps made before stay (UIX-029; owner's ruling of
        // 12 December 2026: the history is never cleared by working inside the project).
        store.edit(function (s) { model.open(s, now, i); store.state.songOpen = i; return true; });
        store.set({ position: 0, row: 0, note: null, selection: [], anchor: null });
      }
      chosen = [i];
      anchor = i;
      stale = true;
      draw();
    }

    function playFrom(i) {
      if (!o.transport || !o.transport.playTrial) return;
      var whole = model.canonical(song(), openIx());
      o.transport.playTrial(App.core.subsongOf(whole, i));
    }

    function goBack() { store.set({ songsScreen: false }); }

    // ---- the song set
    function shareAll() {
      var check = model.setCheck(song());
      if (!check.ok) { store.set({ notice: t(check.id) }); return; }
      var whole = model.canonical(song(), openIx());
      var n = model.count(whole);
      store.set({ notice: t('songs.set-busy') });
      App.load('export').then(function () {
        var r = App.formats.buildProjectSet(whole, { target: whole.target.machine });
        if (!r.ok) {
          var why = r.id && ui.hasString(r.id) ? t(r.id, r.values || null) : (r.error || r.id || '');
          store.set({ notice: t('songs.set-failed', { reason: why }) });
          return null;
        }
        var base = String(whole.title || '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'songs';
        var name = base + '-songs.bin';
        return App.platform.ready().then(function (adapter) {
          return adapter.saveFile(name, r.bin, { kind: 'export', description: t('songs.set-title') });
        }).then(function (saved) {
          if (saved && saved.ok) store.set({ notice: t('songs.set-saved', { file: saved.name || name, n: n }) });
          else if (saved && !saved.cancelled) store.set({ notice: t('songs.set-failed', { reason: saved.error || '' }) });
          else store.set({ notice: '' });
        });
      }).then(null, function (e) { store.set({ notice: t('songs.set-failed', { reason: e && e.message ? e.message : String(e) }) }); });
    }

    // ---- choosing (interaction.md 1.1)
    function ids() { return shown.map(function (e) { return e.index; }); }
    function paint() {
      Array.prototype.forEach.call(listEl.querySelectorAll('.songs-item'), function (el) {
        var i = Number(el.getAttribute('data-ia-item').slice(1));
        var on = chosen.indexOf(i) !== -1;
        el.classList.toggle('ia-chosen', on);
        el.setAttribute('aria-current', i === openIx() ? 'true' : 'false');
      });
    }
    function setChosen(list) {
      chosen = list.filter(function (i) { return i >= 0 && i < model.count(song()); }).sort(function (a, b) { return a - b; });
      paint();
    }
    function press(i, e) {
      var mode = ia.how(e, ia.chooseOn());
      var next = ia.pick(ids(), chosen.filter(function (c) { return ids().indexOf(c) !== -1; }), anchor, i, mode);
      anchor = next.anchor;
      setChosen(next.chosen);
    }

    function scrollTo(i) {
      var el = listEl.querySelector('[data-ia-item="s' + i + '"]');
      if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
    }

    // ---- drawing
    function badge(text, cls) { return h(doc, 'span', { class: 'songs-badge ' + cls, text: text }); }

    function makeItem(e) {
      var pro = isPro();
      var number = pro ? (e.index < 10 ? '0' : '') + e.index : String(e.index + 1);
      var nameEl;
      if (renaming === e.index) {
        nameEl = h(doc, 'input', { class: 'songs-rename', type: 'text', value: e.name, 'aria-label': t('songs.rename-label', { n: number }), maxlength: '64' });
        var done = false;
        var finish = function (commit) { if (done) return; done = true; if (commit) renameTo(e.index, nameEl.value); else { renaming = null; draw(); } };
        nameEl.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); finish(true); }
          else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); finish(false); }
          else ev.stopPropagation();
        });
        nameEl.addEventListener('blur', function () { finish(true); });
        window.setTimeout(function () { if (nameEl.isConnected) { nameEl.focus(); nameEl.select(); } }, 0);
      } else {
        nameEl = h(doc, 'span', { class: 'songs-name', text: e.name });
      }
      var meta = h(doc, 'span', { class: 'songs-meta', text: pro ? model.metaPro(e) : model.metaSimple(e) });
      var play = h(doc, 'button', { class: 'button songs-play', type: 'button', 'data-help': 'songs.play', 'aria-label': t('songs.play') + ': ' + e.name, title: t('songs.play'),
        on: { click: function (ev) { ev.stopPropagation(); playFrom(e.index); } } }, [ui.icon(doc, 'play', 16)]);
      var openBtn = h(doc, 'button', { class: 'button songs-open', type: 'button', 'data-help': 'songs.open', 'aria-label': t('songs.open') + ': ' + e.name,
        on: { click: function (ev) { ev.stopPropagation(); openSong(e.index); } } }, [ui.icon(doc, 'right', 14), h(doc, 'span', { text: t('songs.open') })]);
      var more = h(doc, 'button', { class: 'button songs-more', type: 'button', 'data-help': 'songs.more', 'aria-label': t('songs.more') + ': ' + e.name, title: t('songs.more'), 'aria-haspopup': 'menu',
        on: { click: function (ev) { ev.stopPropagation(); openMenuFor(e.index, more); } } }, [ui.icon(doc, 'more', 16)]);
      var item = h(doc, 'div', {
        class: 'songs-item' + (e.open ? ' songs-item-open' : '') + (chosen.indexOf(e.index) !== -1 ? ' ia-chosen' : ''), role: 'listitem', tabindex: '0',
        'data-ia-item': 's' + e.index, 'data-help': 'songs.item', 'aria-current': e.open ? 'true' : 'false',
        'aria-label': e.name
      }, [
        h(doc, 'span', { class: 'songs-handle', 'aria-hidden': 'true', title: t('songs.drag') }),
        h(doc, 'span', { class: 'songs-number', text: number }),
        h(doc, 'span', { class: 'songs-body' }, [
          h(doc, 'span', { class: 'songs-line' }, [nameEl, e.open ? badge(t('songs.open-now'), 'songs-badge-open') : null, e.first ? badge(t('songs.first'), 'songs-badge-first') : null]),
          meta
        ]),
        h(doc, 'span', { class: 'songs-actions' }, [play, openBtn, more])
      ]);
      return item;
    }

    function draw() {
      var s = song();
      shown = model.entries(s, openIx());
      var pro = isPro();
      var n = shown.length;
      element.setAttribute('data-mode', pro ? 'pro' : 'simple');
      sub.textContent = t(pro ? (n === 1 ? 'songs.sub-pro-one' : 'songs.sub-pro') : (n === 1 ? 'songs.sub-one' : 'songs.sub'), { n: n });
      copyButton.firstChild.textContent = t('songs.copy-open');
      barCopy.textContent = pro ? t('edit.duplicate') : t('songs.copy');
      var shareWord = t(pro ? 'songs.set-button-pro' : 'songs.set-button');
      Array.prototype.forEach.call(element.querySelectorAll('.songs-share-text'), function (el) { el.textContent = shareWord; });
      var ok = model.setCheck(s).ok;
      panelShare.disabled = !ok; barShare.disabled = !ok;
      panelShare.setAttribute('aria-disabled', String(!ok)); barShare.setAttribute('aria-disabled', String(!ok));
      setWhy.textContent = ok ? '' : t('songs.set-one');
      setWhy.hidden = ok;
      setTitle.textContent = t(pro ? 'songs.set-title-pro' : 'songs.set-title');
      setNote.textContent = t(pro ? 'songs.set-pro' : 'songs.set', { n: n, last: (n - 1 < 10 ? '0' : '') + (n - 1) });
      sharedNote.textContent = t(pro ? 'songs.shared-pro' : 'songs.shared');
      hint.textContent = t(pro ? 'songs.status-pro' : 'songs.hint');
      ui.clear(sharedBody);
      var letters = { tune: 'A', chords: 'C', bass: 'B' };
      var colour = { tune: 'var(--part-1)', chords: 'var(--part-4)', bass: 'var(--part-2)', drums: 'var(--part-3)' };
      model.shared(s).forEach(function (r) {
        if (r.simple && pro) return;
        if (r.pro && !pro) return;
        var label = r.part && pro && letters[r.part] ? letters[r.part] + ' · ' + r.label : r.label;
        sharedBody.appendChild(h(doc, 'div', { class: 'songs-row' }, [
          h(doc, 'span', { class: 'songs-row-dot', 'aria-hidden': 'true', style: 'background: ' + (r.part ? colour[r.part] : 'var(--text-muted)') }),
          h(doc, 'span', { class: 'songs-row-label', text: label }),
          h(doc, 'span', { class: 'songs-row-value', text: r.value })
        ]));
      });
      var keepFocus = doc.activeElement && listEl.contains(doc.activeElement) ? doc.activeElement.getAttribute('data-ia-item') : null;
      ui.clear(listEl);
      shown.forEach(function (e) { listEl.appendChild(makeItem(e)); });
      if (keepFocus) { var again = listEl.querySelector('[data-ia-item="' + keepFocus + '"]'); if (again) again.focus(); }
      stale = false;
    }

    // ---- the item's menu (interaction.md section 2: own, Play, the Edit rows, What is this?)
    function openMenuFor(i, anchorEl, at) { return ia.openItemMenu(anchorEl, menuOptions(i, at)); }
    function menuOptions(i, at) {
      if (chosen.indexOf(i) === -1) { anchor = i; setChosen([i]); }
      var n = model.count(song());
      var first = chosen.length ? chosen[0] : i, last = chosen.length ? chosen[chosen.length - 1] : i;
      return {
        view: 'songs-list', label: model.name(song(), openIx(), i), at: at || null,
        own: [
          { key: 'songs.menu.open', keys: 'songs.key.open', cmd: 'open', run: function () { openSong(i); } },
          { key: 'songs.menu.rename', keys: 'songs.key.rename', cmd: 'rename', run: function () { startRename(i); } },
          { key: 'songs.menu.up', keys: 'songs.key.up', cmd: 'up', run: first > 0 ? function () { nudgeChosen(-1); } : null },
          { key: 'songs.menu.down', keys: 'songs.key.down', cmd: 'down', run: last < n - 1 ? function () { nudgeChosen(1); } : null }
        ],
        play: [{ key: 'songs.menu.play', keys: 'songs.key.play', cmd: 'play', run: function () { playFrom(i); } }]
      };
    }
    function startRename(i) { renaming = i; draw(); }

    var itemOf = function (target) {
      var el = target && target.closest ? target.closest('[data-ia-item]') : null;
      return el && listEl.contains(el) ? { el: el, i: Number(el.getAttribute('data-ia-item').slice(1)) } : null;
    };
    ia.attachMenus(listEl, {
      view: 'songs-list', itemAt: itemAt,
      current: function () {
        var c = itemOf(doc.activeElement);
        if (c) return c;
        var i = chosen.length ? chosen[0] : openIx();
        var el = listEl.querySelector('[data-ia-item="s' + i + '"]');
        return el ? { el: el, i: i } : null;
      },
      menu: function (ctx) { return menuOptions(ctx.i); },
      main: function (ctx) { openSong(ctx.i); return true; }
    });
    function itemAt(target) { return itemOf(target); }

    // ---- registration with the interaction layer (the Edit rows, keys, Choose)
    ia.register('songs-list', {
      root: listEl, axis: 'y',
      probe: function () {
        var els = listEl.querySelectorAll('[data-ia-item]');
        return {
          // A step is one item: from the top of one to the top of the next (the gap between them included).
          axis: 'y', unit: 1, step: els.length > 1 ? els[1].getBoundingClientRect().top - els[0].getBoundingClientRect().top : (els.length ? els[0].getBoundingClientRect().height : 0),
          chosen: chosen.map(function (i) { return 's' + i; }),
          // p: the song's name, so a move that only reorders the list shows.
          items: shown.map(function (e) { return { id: 's' + e.index, t: e.index, p: e.name || '', len: 1 }; })
        };
      },
      selectAll: function () { anchor = 0; setChosen(ids()); },
      choose: function (list) { setChosen(list.map(function (id) { return Number(id.slice(1)); })); },
      clear: function () { if (!chosen.length) return false; setChosen([]); return true; },
      copy: function () { return chosen.length ? { kind: 'songs', data: { songs: model.clipOf(song(), openIx(), chosen) } } : null; },
      paste: function (c) {
        if (!c || c.kind !== 'songs' || !c.data || !c.data.songs || !c.data.songs.length) return false;
        var after = chosen.length ? chosen[chosen.length - 1] : undefined;
        var r = apply(function (s, open) { return model.paste(s, open, c.data.songs, after); });
        return !!(r && r.changed);
      },
      remove: function () { return removeChosen(); },
      duplicate: function () { return chosen.length ? duplicateChosen() : false; },
      nudge: function (by) { return nudgeChosen(by); },
      openMenu: function () {
        var i = chosen.length ? chosen[0] : null;
        var el = i === null ? null : listEl.querySelector('[data-ia-item="s' + i + '"]');
        if (!el) return false;
        openMenuFor(i, el);
        return true;
      }
    });

    // ---- keys on the list: Enter opens, F2 renames, Shift+Space plays, Alt+Up and Alt+Down move
    listEl.addEventListener('keydown', function (e) {
      if (ia.typing(e.target) || e.defaultPrevented) return;
      var el = e.target.closest ? e.target.closest('[data-ia-item]') : null;
      var i = el ? Number(el.getAttribute('data-ia-item').slice(1)) : (chosen.length ? chosen[0] : null);
      if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.altKey && e.target === el) { e.preventDefault(); openSong(i); }
      else if (e.key === 'F2' && i !== null) { e.preventDefault(); e.stopPropagation(); startRename(i); }
      else if (e.key === ' ' && e.shiftKey && i !== null) { e.preventDefault(); playFrom(i); }
      else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); e.stopPropagation(); if (el && chosen.indexOf(i) === -1) setChosen([i]); nudgeChosen(e.key === 'ArrowUp' ? -1 : 1); }
      else if (e.key === ' ' && !e.shiftKey && el && e.target === el) { e.preventDefault(); press(i, e); }
    });

    listEl.addEventListener('click', function (e) {
      if (swallow) { swallow = false; return; }
      var ctx = itemOf(e.target);
      if (!ctx || (e.target.closest && e.target.closest('button, input'))) return;
      press(ctx.i, e);
    });

    // ---- drag to change the order (interaction.md 1.2): a mouse drags from anywhere on the row, a finger from the handle
    var swallow = false;
    function dropAt(y) {
      var els = Array.prototype.slice.call(listEl.querySelectorAll('.songs-item'));
      var to = 0;
      els.forEach(function (el) {
        var i = Number(el.getAttribute('data-ia-item').slice(1));
        if (drag.pick.indexOf(i) !== -1) return;
        var r = el.getBoundingClientRect();
        if (r.top + r.height / 2 < y) to += 1;
      });
      return to;
    }
    function showLine(to) {
      var els = Array.prototype.slice.call(listEl.querySelectorAll('.songs-item')).filter(function (el) { return drag.pick.indexOf(Number(el.getAttribute('data-ia-item').slice(1))) === -1; });
      var box = element.getBoundingClientRect();
      var y;
      if (!els.length) return;
      if (to >= els.length) y = els[els.length - 1].getBoundingClientRect().bottom + 3; else y = els[to].getBoundingClientRect().top - 3;
      var l = listEl.getBoundingClientRect();
      line.hidden = false;
      line.style.top = (y - box.top) + 'px';
      line.style.left = (l.left - box.left + 8) + 'px';
      line.style.width = (l.width - 16) + 'px';
    }
    function endDrag(commit) {
      if (!drag) return;
      var d = drag;
      drag = null;
      line.hidden = true;
      Array.prototype.forEach.call(listEl.querySelectorAll('.dragging'), function (el) { el.classList.remove('dragging'); });
      listEl.classList.remove('songs-dragging');
      doc.removeEventListener('pointermove', onMove, true);
      doc.removeEventListener('pointerup', onUp, true);
      doc.removeEventListener('pointercancel', onCancel, true);
      doc.removeEventListener('keydown', onDragKey, true);
      if (d.moved) { swallow = true; window.setTimeout(function () { swallow = false; }, 0); }
      if (commit && d.moved && d.to !== null) {
        var r = apply(function (s, open) { return model.moveTo(s, open, d.pick, d.to); });
        if (r && r.changed) scrollTo(chosen[0]);
      }
    }
    function onMove(e) {
      if (!drag) return;
      if (!drag.moved) {
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < (drag.touch ? (ui.TOUCH_SLOP || 10) : DRAG)) return;
        drag.moved = true;
        listEl.classList.add('songs-dragging');
        drag.pick.forEach(function (i) { var el = listEl.querySelector('[data-ia-item="s' + i + '"]'); if (el) el.classList.add('dragging'); });
      }
      drag.to = dropAt(e.clientY);
      showLine(drag.to);
      e.preventDefault();
    }
    function onUp() { endDrag(true); }
    function onCancel() { endDrag(false); }
    function onDragKey(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); endDrag(false); } }
    listEl.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || renaming !== null) return;
      var ctx = itemOf(e.target);
      if (!ctx || (e.target.closest && e.target.closest('button, input'))) return;
      var touch = e.pointerType === 'touch';
      if (touch && !(e.target.classList && e.target.classList.contains('songs-handle'))) return;
      // Shift and Ctrl presses change the choice on the click (a range, or one added); they start no drag.
      if (e.shiftKey || e.ctrlKey || e.metaKey) return;
      if (chosen.indexOf(ctx.i) === -1) { anchor = ctx.i; setChosen([ctx.i]); }
      drag = { x: e.clientX, y: e.clientY, pick: chosen.slice(), moved: false, to: null, touch: touch };
      doc.addEventListener('pointermove', onMove, true);
      doc.addEventListener('pointerup', onUp, true);
      doc.addEventListener('pointercancel', onCancel, true);
      doc.addEventListener('keydown', onDragKey, true);
    });

    // ---- the screen follows the store
    function update(state, changed) {
      if (!changed || stale || changed.indexOf('song') !== -1 || changed.indexOf('view') !== -1 || changed.indexOf('songOpen') !== -1) {
        var n = model.count(state.song);
        chosen = chosen.filter(function (i) { return i < n; });
        if (renaming !== null && renaming >= n) renaming = null;
        draw();
      }
    }

    return {
      element: element, update: update, stale: function () { stale = true; },
      // For the tests and the menu: the screen's own commands.
      open: openSong, add: addSong, share: shareAll, choose: setChosen, chosen: function () { return chosen.slice(); }
    };
  }

  ui.createSongsScreen = createSongsScreen;
})();
