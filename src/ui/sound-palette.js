// SPDX-License-Identifier: GPL-3.0-or-later
// The sound palette (SND-034, EDT-027): the song's own sounds as a card at the right of every edit view
// (Simple Write and its rolls and drum boxes, the Pro tracker) and on the Sounds page. A sound is dragged
// from it onto notes (or onto a chosen group), or a note is chosen and then a sound tapped; held over
// notes it plays them once in that sound, and letting go elsewhere changes nothing. The palette
// card also adds and removes sounds and saves and loads set-ups (a palette as a file). The views register
// what can be dropped on (addTarget); a view that moves notes asks itemAt to see whether they were let go
// on a sound. The workings are ui.soundPaletteModel and core.note-sounds.
//
// Loaded with the Write stage, the Sounds stage and the Pro grid.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var core = App.core;

  var DRAG_FROM = 6;     // pixels the pointer moves before a press is a drag
  var targets = [];
  var session = null;    // the drag in progress

  function colourOf(entry) { return core.PALETTE_COLOURS[(entry.colour || 0) % core.PALETTE_COLOURS.length]; }

  // ---- what can be dropped on: { at(x, y) -> hit | null, mark(hit | null), words(hit, entry) ->
  // { what, n }, preview(hit, entry), drop(hit, entry) }
  function addTarget(target) {
    targets.push(target);
    return function () { targets = targets.filter(function (x) { return x !== target; }); };
  }
  function hitAt(x, y) {
    for (var i = 0; i < targets.length; i++) {
      var hit = targets[i].at(x, y);
      if (hit) return { target: targets[i], hit: hit };
    }
    return null;
  }

  // The palette item under a point, in any palette on the page: { id, el } or null.
  function itemAt(doc, x, y) {
    var under = doc.elementFromPoint ? doc.elementFromPoint(x, y) : null;
    var el = under && under.closest ? under.closest('.spal-item') : null;
    return el ? { id: el.getAttribute('data-sound'), el: el } : null;
  }
  // Marks the item a group is held over (null: none).
  function hot(doc, id) {
    Array.prototype.forEach.call(doc.querySelectorAll('.spal-item'), function (el) {
      el.classList.toggle('drop-hot', id !== null && el.getAttribute('data-sound') === id);
    });
  }

  // Where the floating pieces go: inside the app, where the colours are defined.
  function hostOf(doc) { return doc.getElementById('app') || doc.body; }

  // ---- the floating words while a drag is held (board desktop-149, 157)
  function tipFor(doc) {
    var el = doc.querySelector('.spal-tip');
    if (el) return el;
    var h = ui.h;
    el = h(doc, 'div', { class: 'spal-tip', role: 'status', 'aria-live': 'polite', hidden: '' }, [
      h(doc, 'div', { class: 'spal-tip-hearing' }), h(doc, 'div', { class: 'spal-tip-title' }), h(doc, 'div', { class: 'spal-tip-body' })]);
    hostOf(doc).appendChild(el);
    return el;
  }
  function showTip(doc, x, y, title, body, hearing) {
    var tip = tipFor(doc);
    tip.hidden = false;
    tip.querySelector('.spal-tip-title').textContent = title;
    tip.querySelector('.spal-tip-body').textContent = body;
    var hear = tip.querySelector('.spal-tip-hearing');
    hear.textContent = hearing || '';
    hear.hidden = !hearing;
    var w = doc.documentElement.clientWidth || 800;
    var left = Math.min(Math.max(8, x - 20), Math.max(8, w - 300));
    tip.style.left = left + 'px';
    tip.style.top = (y + 26) + 'px';
  }
  function hideTip(doc) {
    var tip = doc.querySelector('.spal-tip');
    if (tip) tip.hidden = true;
  }

  // ---- giving by drag
  function endDrag(doc, keep) {
    var s = session;
    if (!s) return;
    session = null;
    doc.removeEventListener('pointermove', s.move, true);
    doc.removeEventListener('pointerup', s.up, true);
    doc.removeEventListener('pointercancel', s.cancel, true);
    doc.removeEventListener('keydown', s.key, true);
    if (s.ghost.parentNode) s.ghost.parentNode.removeChild(s.ghost);
    if (s.over) s.over.target.mark(null);
    hideTip(doc);
    hot(doc, null);
    if (keep && s.over) s.over.target.drop(s.over.hit, s.entry);
  }
  function startDrag(doc, store, entry, e, source) {
    var h = ui.h;
    var ghost = h(doc, 'div', { class: 'spal-ghost', 'aria-hidden': 'true', style: '--sound: ' + colourOf(entry) }, [
      h(doc, 'span', { class: 'spal-dot' }), h(doc, 'span', { text: entry.name })]);
    hostOf(doc).appendChild(ghost);
    var s = { entry: entry, ghost: ghost, over: null, key: null, shownKey: '' };
    function place(ev) { ghost.style.left = (ev.clientX + 12) + 'px'; ghost.style.top = (ev.clientY + 4) + 'px'; }
    place(e);
    s.move = function (ev) {
      place(ev);
      var found = hitAt(ev.clientX, ev.clientY);
      var key = found ? found.target.keyOf(found.hit) : '';
      if (s.over && (!found || found.target !== s.over.target || key !== s.shownKey)) s.over.target.mark(null);
      s.over = found;
      if (!found) { s.shownKey = ''; hideTip(doc); ghost.classList.remove('over'); return; }
      ghost.classList.add('over');
      var first = key !== s.shownKey;
      s.shownKey = key;
      found.target.mark(found.hit, entry);
      var w = found.target.words(found.hit, entry);
      var t = ui.t;
      var many = w.n !== 1;
      showTip(doc, ev.clientX, ev.clientY,
        t(many ? 'spal.drop.many' : 'spal.drop.one', { n: w.n, what: w.what, sound: entry.name }),
        t(many ? 'spal.preview.many' : 'spal.preview.one', { n: w.n, what: w.what, sound: entry.name }),
        t('spal.hearing', { sound: entry.name }));
      if (first) found.target.preview(found.hit, entry);
    };
    s.up = function (ev) { s.move(ev); endDrag(doc, true); };
    s.cancel = function () { endDrag(doc, false); };
    s.key = function (ev) { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); endDrag(doc, false); } };
    doc.addEventListener('pointermove', s.move, true);
    doc.addEventListener('pointerup', s.up, true);
    doc.addEventListener('pointercancel', s.cancel, true);
    doc.addEventListener('keydown', s.key, true);
    session = s;
    s.move(e);
    return s;
  }

  // ---- the card
  // o: { variant: 'write' | 'sounds' | 'pro', words: 'notes' | 'hits' | 'cells', hear(entry),
  //      chosen() -> { pi, picks } | null, openSounds(), kitDrums() }
  function createSoundPalette(doc, store, options) {
    var o = options || {};
    var h = ui.h, t = ui.t, model = ui.soundPaletteModel;
    var variant = o.variant || 'write';
    var picked = null;       // the palette sound chosen in the card (for Remove)
    function song() { return store.state.song; }

    var title = h(doc, 'span', { class: 'spal-title' });
    var count = h(doc, 'span', { class: 'spal-count' });
    var hint = h(doc, 'p', { class: 'spal-hint' });
    var list = h(doc, 'ul', { class: 'spal-list', role: 'list' });
    var empty = h(doc, 'p', { class: 'spal-empty', text: t('spal.empty') });
    var setup = h(doc, 'p', { class: 'spal-setup' });
    var proNote = h(doc, 'p', { class: 'spal-hint spal-pro-note', text: t('spal.hint.pro-own') });
    var buzzNote = h(doc, 'p', { class: 'spal-buzz-note', text: t('spal.buzz-note', { app: App.identity ? App.identity.name : '' }) });
    function button(cls, key, help, run) {
      return h(doc, 'button', { class: 'button spal-' + cls, type: 'button', 'data-help': help, text: t(key), on: { click: run } });
    }
    var addButton = button('add', 'spal.add', 'spal.help.add', function () { openAdd(addButton); });
    var removeButton = button('remove', 'spal.remove', 'spal.help.remove', function () { removePicked(); });
    var saveButton = button('save', 'spal.save', 'spal.help.save', function () { saveSetup(); });
    var loadButton = button('load', 'spal.load', 'spal.help.load', function () { loadSetup(); });
    var buttons = h(doc, 'div', { class: 'spal-buttons' }, [addButton, removeButton, saveButton, loadButton]);
    var element = h(doc, 'section', { class: 'sound-palette spal spal-' + variant, 'aria-label': t('spal.title'), 'data-help': 'spal.help.palette' }, [
      h(doc, 'div', { class: 'spal-head' }, [title, count]), hint, list, empty, setup, buttons, proNote, buzzNote]);

    function say(text) { if (text) store.set({ notice: text }); }

    // ---- the list
    function entryEl(entry, current, usual) {
      var badge = variant === 'sounds' ? ui.soundPaletteModel.badgeOf(entry) : '';
      var pick = h(doc, 'button', {
        class: 'spal-pick', type: 'button', 'data-help': 'spal.help.item', 'aria-pressed': String(picked === entry.id), 'data-sound-pick': entry.id,
        style: 'touch-action: none',
        'aria-label': entry.name,
        on: {
          click: function () { pressed(entry); },
          pointerdown: function (e) { beginPress(entry, e); },
          dblclick: function () { /* a double click is two presses: the second is the same as the first */ }
        }
      }, [h(doc, 'span', { class: 'spal-dot', 'aria-hidden': 'true' }),
        h(doc, 'span', { class: 'spal-name', text: entry.name }),
        usual ? h(doc, 'span', { class: 'spal-usual', text: t('spal.usual', { part: t('part.' + usual) }) }) : null,
        badge ? h(doc, 'span', { class: 'spal-badge', text: t('spal.badge.' + badge) }) : null].filter(Boolean));
      var play = h(doc, 'button', {
        class: 'spal-play', type: 'button', 'data-help': 'spal.help.play', 'aria-label': t('spal.play.label', { sound: entry.name }),
        on: { click: function (e) { e.stopPropagation(); hear(entry); } }
      }, [ui.icon(doc, 'play', 11), h(doc, 'span', { text: t('spal.play') })]);
      return h(doc, 'li', {
        class: 'spal-item' + (current ? ' current' : '') + (picked === entry.id ? ' picked' : ''), 'data-sound': entry.id, style: '--sound: ' + colourOf(entry)
      }, [pick, play]);
    }
    function hear(entry) { if (o.hear) o.hear(entry); }

    // A press that moves is a drag; one that does not is a click.
    var suppress = false;
    function beginPress(entry, e) {
      if (e.button !== undefined && e.button !== 0) return;
      var x0 = e.clientX, y0 = e.clientY;
      var moved = false;
      var onMove = function (ev) {
        if (moved || Math.hypot(ev.clientX - x0, ev.clientY - y0) < DRAG_FROM) return;
        moved = true;
        suppress = true;
        doc.removeEventListener('pointermove', onMove, true);
        doc.removeEventListener('pointerup', onUp, true);
        startDrag(doc, store, entry, ev, element);
      };
      var onUp = function () {
        doc.removeEventListener('pointermove', onMove, true);
        doc.removeEventListener('pointerup', onUp, true);
      };
      doc.addEventListener('pointermove', onMove, true);
      doc.addEventListener('pointerup', onUp, true);
    }
    // A click on a palette sound: with notes chosen it gives them the sound (tap a note, then a sound);
    // otherwise it is chosen in the card, for Remove, and heard.
    function pressed(entry) {
      if (suppress) { suppress = false; return; }
      if (o.apply && o.apply(entry)) { hear(entry); return; }
      var c = o.chosen ? o.chosen() : null;
      if (c && c.picks && c.picks.length) {
        var r = model.give(store, c.pi, c.picks, entry.id);
        say(r.notice);
        if (r.changed) hear(entry);
        return;
      }
      picked = picked === entry.id ? null : entry.id;
      draw();
      if (variant !== 'sounds') hear(entry);
    }

    function draw() {
      var s = song();
      var all = core.paletteOf(s);
      if (picked && !all.some(function (e) { return e.id === picked; })) picked = null;
      var c = o.chosen ? o.chosen() : null;
      var own = c && c.picks && c.picks.length ? model.soundOfPicks(s, c.pi, c.picks) : null;
      title.textContent = t(variant === 'sounds' ? 'spal.title.sounds' : 'spal.title');
      count.textContent = all.length === 1 ? t('spal.count.one') : t('spal.count', { n: all.length });
      hint.textContent = t(variant === 'sounds' ? 'spal.hint.sounds' : variant === 'pro' ? 'spal.hint.pro' : (o.words === 'hits' ? 'spal.hint.hit' : 'spal.hint'));
      ui.clear(list);
      all.forEach(function (e) { list.appendChild(entryEl(e, !!own && own.id === e.id, model.usualFor(s, e))); });
      empty.hidden = all.length > 0;
      list.hidden = all.length === 0;
      var name = s.palette && s.palette.name;
      setup.hidden = variant !== 'sounds' && variant !== 'write' ? true : false;
      setup.textContent = name ? t('spal.setup', { name: name }) : t('spal.setup.none');
      setup.hidden = variant !== 'sounds';
      removeButton.disabled = !picked;
      proNote.hidden = variant !== 'pro';
      buzzNote.hidden = variant !== 'sounds';
      element.setAttribute('data-count', String(all.length));
    }

    // ---- Add, Remove, Save, Load
    function put(entry) {
      var had = model.inPalette(song(), entry.id);
      store.edit(function (s) { core.paletteAdd(s, entry); return !had; }, null, 'history.step.palette');
      say(t('spal.notice.in', { sound: entry.name }));
    }
    function openAdd(anchor) {
      var rows = [];
      var kit = o.addList ? o.addList() : model.kitDrums(song());
      kit.forEach(function (d) {
        rows.push({ text: d.name, checked: model.inPalette(song(), d.id), run: function () { put(d); } });
      });
      if (!o.addList) rows.push({ text: t('spal.add.sounds'), run: function () { if (o.openSounds) o.openSounds(); say(t('spal.notice.sounds')); } });
      var ia = ui.interact;
      if (ia && ia.openItemMenu) ia.openItemMenu(anchor, { view: null, edit: false, own: rows, words: 'simple', help: addButton });
    }
    function removePicked() {
      if (!picked) return;
      var id = picked;
      var e = core.paletteEntry(song(), id);
      var result = 'none';
      store.edit(function (s) { result = core.paletteRemove(s, id); return result !== 'none'; }, null, 'history.step.palette');
      picked = null;
      if (e && result === 'kept') say(t('spal.notice.kept', { sound: e.name }));
    }
    function platform() { return App.platform && App.platform.ready ? App.platform.ready() : Promise.reject(new Error('no files')); }
    function saveSetup() {
      var s = song();
      var name = (s.palette && s.palette.name) || (s.title ? s.title + ' palette' : 'Palette');
      var file = core.paletteFile.write(s, name);
      platform().then(function (a) {
        return a.saveFile(name + App.identity.soundFileExtension, file.bytes, { accept: [App.identity.soundFileExtension], description: t('spal.title'), kind: 'sounds' });
      }).then(function (r) {
        if (r && r.ok) {
          if (!s.palette || s.palette.name !== name) store.edit(function (x) { if (x.palette) x.palette.name = name; return !!x.palette; }, null, 'history.step.palette');
          say(t('spal.notice.saved', { name: name }));
        }
      }, function (e) { say(e && e.message ? e.message : String(e)); });
    }
    function loadSetup() {
      platform().then(function (a) {
        return a.openFile({ accept: ['.json', App.identity.soundFileExtension], description: t('spal.title'), kind: 'sounds' });
      }).then(function (f) {
        if (!f) return;
        var r = core.paletteFile.read(f.bytes);
        if (!r.ok) { say(t('spal.notice.bad')); return; }
        store.edit(function (x) { core.paletteLoad(x, r.sounds, r.name); return true; }, null, 'history.step.palette');
        say(t('spal.notice.loaded', { name: r.name || '' }));
      }, function (e) { say(e && e.message ? e.message : String(e)); });
    }

    // Keys in the list: arrows move between sounds, Delete takes the chosen one out.
    list.addEventListener('keydown', function (e) {
      var picks = Array.prototype.slice.call(list.querySelectorAll('.spal-pick'));
      var at = picks.indexOf(doc.activeElement);
      if (e.key === 'ArrowDown' && at < picks.length - 1) { e.preventDefault(); picks[at + 1].focus(); }
      else if (e.key === 'ArrowUp' && at > 0) { e.preventDefault(); picks[at - 1].focus(); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && at >= 0) { e.preventDefault(); picked = picks[at].getAttribute('data-sound-pick'); removePicked(); }
    });

    draw();
    return {
      element: element,
      update: function () { draw(); },
      pick: function (id) { picked = id; draw(); },
      picked: function () { return picked; }
    };
  }

  // ---- the item menu's Sound rows (board desktop-151): the palette's sounds with the one in force
  // ticked, Use the part's sound, Choose another sound. -> rows for ia.openItemMenu's `own`.
  function soundRows(store, pi, picks, o) {
    var t = ui.t, model = ui.soundPaletteModel;
    var s = store.state.song;
    var now = model.soundOfPicks(s, pi, picks);
    var part = picks[0] ? picks[0].part : 'tune';
    var rows = core.paletteOf(s).filter(function (e) { return model.fitting(s, pi, picks, e.id).fits.length > 0; }).map(function (e) {
      var usualPart = model.usualFor(s, e);
      return { text: e.name + (usualPart === part ? ' ' + t('spal.usual', { part: t('part.' + part) }) : ''), checked: now.id ? now.id === e.id : usualPart === part, run: function () { var r = model.give(store, pi, picks, e.id); if (r.notice) store.set({ notice: r.notice }); if (o && o.hear) o.hear(e); } };
    });
    rows.push({ text: t('spal.menu.usual', { part: t('part.' + part) }), run: now.none ? null : function () { var r = model.give(store, pi, picks, null); if (r.notice) store.set({ notice: r.notice }); } });
    rows.push({ text: t('spal.menu.other'), run: function () { if (o && o.openSounds) o.openSounds(); store.set({ notice: t('spal.notice.sounds') }); } });
    return rows;
  }
  function openSoundMenu(anchor, store, pi, picks, at, o) {
    var ia = ui.interact;
    if (!ia || !ia.openItemMenu) return null;
    return ia.openItemMenu(anchor, { view: null, edit: false, at: at || null, words: 'simple', own: soundRows(store, pi, picks, o), help: anchor });
  }

  ui.createSoundPalette = createSoundPalette;
  ui.soundPalette = {
    colourOf: colourOf,
    addTarget: addTarget,
    itemAt: itemAt,
    hot: hot,
    showTip: showTip,
    hideTip: hideTip,
    soundRows: soundRows,
    openSoundMenu: openSoundMenu,
    dragging: function () { return !!session; }
  };
})();
