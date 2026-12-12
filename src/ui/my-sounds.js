// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-011, SND-026, BGN-005, NFR-006. My sounds on the Sounds stage
// (docs/design/my-sounds.md; boards desktop-43, desktop-45, phone-35 to
// phone-38; help text AX): the user's sounds by favourites and category,
// each playing on click, with its heart; the chosen sound at the side with
// Hear an example, Play it yourself, Use for the part, Move to, Rename,
// Save this sound and Remove; Bring in sounds and the Sounds found sheet;
// Save a copy of all my sounds; the small keyboard, with a MIDI keyboard
// where the browser has one. Pro (board desktop-44) lists the sounds as a
// table by category, with where each came from, Choose and Save the chosen
// sounds, and Put this example in the part. Nothing here is written into
// the song except by Use for the part and Put this example. Loaded on
// first use with the Sounds stage; the workings are in my-sounds-model.js.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var SVG = 'http://www.w3.org/2000/svg';
  var CARD_WAVE = [120, 30];
  var PANEL_WAVE = [240, 56];
  var ROW_WAVE = [84, 22];
  // The small keyboard: two octaves from the C at or below the sound's
  // root; the computer keys of the lower row play the first octave, as on
  // the Pro grid.
  var KEYS = 'zsxdcvgbhnjm,l.;/';
  var OCTAVES = 2;
  var BLACK = [1, 3, 6, 8, 10];
  var HEART = 'M12 21s-7.5-4.6-9.6-9.1C.9 8.6 3 5 6.4 5c2 0 3.6 1.2 4.4 2.6h2.4C14 6.2 15.6 5 17.6 5 21 5 23.1 8.6 21.6 11.9 19.5 16.4 12 21 12 21z';

  // doc: the page. store: the app's store.
  // api: {
  //   list(), setList(list): My sounds (setList keeps it, asking first)
  //   hearts(), setHearts(ids): built-in sounds with a heart
  //   part(), partName(part), picture(sound, size, cls), nameOf(entry)
  //   hear(entry): heard on the part, as a library sound is
  //   use(entry): used for the part (one step of undo)
  //   soundParts(parts, rows, song), soundDrums(hits, rows, song)
  //   trial(change): a copy of the song to hear, not kept
  //   warn(): the once-only warning is to show now
  //   saveFile(name, bytes) -> promise of { ok, name, cancelled }
  //   putExample(part, notes, entry): the example's notes and the sound put
  //     into the part at the block shown (one step of undo)
  //   changed(): the stage's hint may have changed
  // }
  // -> { main, side, libraryBox, draw(), bringInFiles(files), pickFiles(), hide(), select(id), library(item) }
  //   keysHost(): where Play it's keys go for a library sound (else in My sounds)
  function createMySounds(doc, store, api) {
    var h = ui.h, t = ui.t, model = ui.mySoundsModel, core = App.core;
    var sm = ui.soundsModel;
    var selected = null;      // the id of the sound at the side
    var searchText = '';
    // Every change to the list and the hearts is one step of the list's own history (UIX-029): the Undo line and
    // Ctrl+Z while the list has the keyboard take it back, Ctrl+Y puts it back (my-sounds-model.js createHistory).
    // The Sounds stage hands in the one history its other changes go through too.
    var history = api.history || model.createHistory(api);
    // Pro's Choose: whether the ticks show, the ids ticked, and the last
    // one ticked (Shift-click ticks the run from it).
    var choosing = false;
    var chosen = {};
    var lastTick = null;

    function view() { return store.state.view === 'pro' ? 'pro' : 'simple'; }
    function song() { return store.state.song; }
    function heartIcon(on) {
      var svg = doc.createElementNS(SVG, 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('width', '16');
      svg.setAttribute('height', '16');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('class', 'heart-icon' + (on ? ' on' : ''));
      var p = doc.createElementNS(SVG, 'path');
      p.setAttribute('d', HEART);
      svg.appendChild(p);
      return svg;
    }
    function catName(c) { return t('mysounds.cat.' + c); }
    function items() {
      return model.grouped(api.list(), view(), api.hearts()).reduce(function (all, g) { return all.concat(g.items); }, []);
    }
    function itemById(id) {
      var all = items();
      for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
      return null;
    }
    function entryOf(item) { return { id: item.builtIn || item.id, name: item.name, range: item.range || null, sound: item.sound, family: 'mine' }; }
    function rangeText(item) {
      if (model.DRUMS[item.category]) return t('mysounds.range.drum');
      if (!item.range) return '';
      var nm = function (n) { return ui.rollModel.noteName(n, { fifths: 0 }); };
      return t('sounds.range', { low: nm(item.range[0]), high: nm(item.range[1]) });
    }
    function fromText(item) {
      if (item.builtIn) {
        var f = App.presets.library.sounds[item.builtIn].family;
        return t('mysounds.built-in', { family: ui.hasString(ui.soundsModel.familyKey(f)) ? t(ui.soundsModel.familyKey(f)) : f });
      }
      var from = item.from || { how: 'made' };
      return from.how === 'imported' ? t('mysounds.from.imported', { file: from.file || '' }) : t('mysounds.from.' + from.how);
    }

    // ---- the middle: head, warning, groups
    var title = h(doc, 'span', { class: 'sounds-title', text: t('mysounds.title') });
    var count = h(doc, 'span', { class: 'sounds-count' });
    var findField = h(doc, 'input', {
      class: 'sound-find mine-find', type: 'search', 'aria-label': t('mysounds.search'), placeholder: t('mysounds.search'), 'data-help': 'simple.find-sound',
      on: { input: function () { searchText = findField.value; drawGroups(); } }
    });
    var bringButton = h(doc, 'button', { class: 'button mine-import', type: 'button', 'data-help': 'mysounds.import', on: { click: function () { picker.click(); } } },
      [ui.icon(doc, 'down', 14), h(doc, 'span', { class: 'mine-import-label' })]);
    var picker = h(doc, 'input', {
      type: 'file', multiple: true, hidden: true, class: 'mine-picker',
      accept: ['.pt3', '.stc', '.mod', App.identity.soundFileExtension].concat(core.projectFileExtensions()).join(','),
      on: { change: function () { var f = Array.prototype.slice.call(picker.files || []); picker.value = ''; if (f.length) bringInFiles(f); } }
    });
    var chooseButton = h(doc, 'button', { class: 'button mine-choose', type: 'button', 'aria-pressed': 'false', 'data-help': 'mysounds.choose', text: t('mysounds.choose'),
      on: { click: function () { choosing = !choosing; if (!choosing) { chosen = {}; lastTick = null; } draw(); } } });
    var chosenText = h(doc, 'span', { class: 'mine-chosen' });
    var saveChosenButton = h(doc, 'button', { class: 'button mine-save-chosen', type: 'button', 'data-help': 'mysounds.save.chosen', on: { click: saveChosen } },
      [ui.icon(doc, 'up', 14), h(doc, 'span', { text: t('mysounds.save.chosen') })]);
    // The touch Choose switch (interaction.md section 3), as on the library's heading; Pro's own Choose stands in for it there.
    var touchChoose = ui.interact ? ui.interact.chooseSwitch(doc, store) : null;
    var head = h(doc, 'div', { class: 'sounds-head mine-head' }, [title, count, findField, h(doc, 'span', { class: 'grow' }), touchChoose, chooseButton, chosenText, saveChosenButton, bringButton, picker]);
    var warnText = h(doc, 'span', { class: 'mine-warn-text' });
    var warnLine = h(doc, 'div', { class: 'mine-warn', hidden: true }, [
      ui.icon(doc, 'info', 16), warnText,
      h(doc, 'button', { class: 'button', type: 'button', 'data-help': 'mysounds.save.all', on: { click: saveAll } }, [ui.icon(doc, 'up', 14), h(doc, 'span', { text: t('mysounds.save.all') })])
    ]);
    var undoText = h(doc, 'span');
    var undoLine = h(doc, 'div', { class: 'mine-undo', hidden: true }, [undoText,
      h(doc, 'button', { class: 'button', type: 'button', text: t('mysounds.undo'), on: { click: undoRemove } })]);
    var groups = h(doc, 'div', { class: 'mine-groups' });
    var empty = h(doc, 'p', { class: 'sounds-none mine-empty', hidden: true });
    var scroll = h(doc, 'div', { class: 'sound-scroll mine-scroll' }, [warnLine, undoLine, empty, groups]);
    var main = h(doc, 'div', { class: 'mine-main', hidden: true }, [head, scroll]);
    // Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z while My sounds has the keyboard take back and put back a change of the
    // list (its own history, UIX-029), not of the song; in a field for typing they belong to the field.
    main.addEventListener('keydown', function (e) {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      var tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      var k = String(e.key).toLowerCase();
      var back = k === 'z' && !e.shiftKey, again = k === 'y' || (k === 'z' && e.shiftKey);
      if (!back && !again) return;
      e.preventDefault();
      e.stopPropagation();
      if (back) undoRemove(); else redoChange();
      keepKeyboard();
    });
    // The step redraws the cards, so the one that had the keyboard is gone: the keyboard stays in the list, on the
    // sound at the side or else the first, so the next Ctrl+Z or Ctrl+Y is the list's too.
    function keepKeyboard() {
      var at = doc.activeElement;
      if (at && main.contains(at)) return;
      var card = selected ? groups.querySelector('[data-ia-item="' + selected.replace(/["\\]/g, '\\$&') + '"]') : null;
      var el = (card && card.querySelector('.mine-pick')) || card || groups.querySelector('[data-ia-item] .mine-pick') || groups.querySelector('[data-ia-item]');
      if (el) el.focus();
    }

    function card(item) {
      var on = !!item.heart;
      var r = rangeText(item);
      var badges = sm.badges(item.sound).map(function (b) { return h(doc, 'span', { class: 'badge', 'data-help': 'simple.badge.' + b, text: t('simple.badge.' + b) }); });
      // A right click or a long press: the sound's menu (my-sounds.md 5), as Pro's More gives it.
      var el = h(doc, 'div', { class: 'sound-card mine-card' + (item.id === selected ? ' current' : '') + (chosen[item.id] ? ' ia-chosen' : ''), 'data-sound': item.id, 'data-ia-item': item.id, role: 'group', 'aria-label': item.name,
        on: { contextmenu: function (e) { e.preventDefault(); itemMenu(item, el, e); } } }, [
        h(doc, 'button', {
          class: 'mine-pick', type: 'button', 'data-help': 'simple.sound-card', 'aria-label': item.name,
          on: { click: function (e) { pressItem(item, e); }, pointerenter: function (e) { if (e.pointerType === 'mouse') api.hear(entryOf(item)); } }
        }, [
          h(doc, 'span', { class: 'sound-card-top' }, [h(doc, 'span', { class: 'sound-name', text: item.name })]),
          api.picture(item.sound, CARD_WAVE),
          h(doc, 'span', { class: 'sound-card-foot' }, [r ? h(doc, 'span', { class: 'sound-range', text: r }) : null].concat(badges))
        ]),
        heartButton(item, on)
      ]);
      return el;
    }
    function heartButton(item, on) {
      return h(doc, 'button', {
        class: 'mine-heart', type: 'button', 'aria-pressed': String(on), 'aria-label': t('mysounds.favourite'), 'data-help': 'mysounds.favourite',
        on: { click: function (e) { e.stopPropagation(); toggleHeart(item); } }
      }, [heartIcon(on)]);
    }
    function drawGroups() {
      ui.clear(groups);
      var list = api.list();
      var shown = model.search(list, searchText, view(), wordsOfCategories());
      var hearts = api.hearts();
      var g = model.grouped(shown, view(), searchText.trim() ? [] : hearts);
      var n = list.length + hearts.length;
      count.textContent = t(n === 1 ? 'mysounds.count.one' : 'mysounds.count', { n: n });
      empty.textContent = t('mysounds.empty');
      empty.hidden = n > 0;
      var pro = view() === 'pro';
      groups.classList.toggle('mine-table', pro);
      if (pro && g.length) {
        groups.appendChild(h(doc, 'div', { class: 'mine-table-head', 'aria-hidden': 'true' }, [
          h(doc, 'span', { class: 'mine-col-lead' }), h(doc, 'span', { class: 'mine-col-name', text: t('mysounds.name') }),
          h(doc, 'span', { class: 'mine-col-cat', text: t('mysounds.category') }), h(doc, 'span', { class: 'mine-col-wave' }),
          h(doc, 'span', { class: 'mine-col-from', text: t('mysounds.from') }), h(doc, 'span', { class: 'mine-col-range', text: t('mysounds.range') }),
          h(doc, 'span', { class: 'mine-col-uses', text: t('mysounds.uses') }), h(doc, 'span', { class: 'mine-col-end' })
        ]));
      }
      g.forEach(function (grp) {
        var name = grp.id === 'favourites' ? t('mysounds.favourites') : catName(grp.id);
        groups.appendChild(h(doc, 'div', { class: 'sound-group-title mine-group', 'data-group': grp.id }, [
          h(doc, 'span', { class: 'mine-group-name', text: name }), h(doc, 'span', { class: 'mine-group-count', text: String(grp.items.length) })
        ]));
        var box = h(doc, 'div', { class: pro ? 'mine-rows' : 'sound-grid mine-grid', role: pro ? 'list' : null });
        grp.items.forEach(function (item) { box.appendChild(pro ? tableRow(item) : card(item)); });
        groups.appendChild(box);
      });
      var n2 = Object.keys(chosen).length;
      chooseButton.hidden = !pro;
      if (touchChoose) touchChoose.hidden = pro;
      chooseButton.setAttribute('aria-pressed', String(choosing));
      chosenText.hidden = saveChosenButton.hidden = !pro || !choosing;
      chosenText.textContent = t('mysounds.chosen', { n: n2 });
      saveChosenButton.disabled = !n2;
    }
    // The sounds in the order shown, for Shift-click's run.
    function shownOrder() {
      return Array.prototype.map.call(groups.querySelectorAll('[data-ia-item]'), function (r) { return r.getAttribute('data-ia-item'); });
    }
    function tick(id, on, run) {
      if (run && lastTick !== null) {
        var order = shownOrder();
        var a = order.indexOf(lastTick), b = order.indexOf(id);
        if (a !== -1 && b !== -1) order.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(function (x) { chosen[x] = true; });
        else if (on) chosen[id] = true;
      } else if (on) chosen[id] = true;
      else delete chosen[id];
      lastTick = id;
      markChosen();
    }
    // Pro: one row a sound (board desktop-44). A click hears its example
    // and shows it at the side; a double-click uses it for the part.
    function tableRow(item) {
      var on = !!item.heart;
      var badges = sm.badges(item.sound).map(function (b) { return h(doc, 'span', { class: 'badge', 'data-help': 'simple.badge.' + b, text: t('simple.badge.' + b) }); });
      var playing = example.id === item.id;
      var box = null;
      if (choosing) {
        box = h(doc, 'input', { type: 'checkbox', class: 'mine-tick', 'aria-label': item.name, 'data-help': 'mysounds.choose' });
        box.checked = !!chosen[item.id];
        box.addEventListener('click', function (e) { e.stopPropagation(); tick(item.id, box.checked, e.shiftKey); });
      }
      var el = h(doc, 'div', {
        class: 'mine-row' + (item.id === selected ? ' current' : '') + (chosen[item.id] ? ' ia-chosen' : ''), 'data-sound': item.id, 'data-ia-item': item.id, role: 'listitem', 'aria-label': item.name, 'data-help': 'mysounds.example',
        on: {
          click: function (e) { if (e.detail > 1) return; pressItem(item, e); },
          dblclick: function () { selected = item.id; useIt(); draw(); },
          // A right click or a long press: the sound's menu, its own rows then the Edit rows (interaction.md section 2).
          contextmenu: function (e) { e.preventDefault(); itemMenu(item, el, e); }
        }
      }, [
        h(doc, 'span', { class: 'mine-col-lead' }, [box,
          h(doc, 'button', { class: 'mine-row-play', type: 'button', 'aria-pressed': String(playing), 'aria-label': t(playing ? 'mysounds.example.stop' : 'mysounds.example') + ' \u00b7 ' + item.name, 'data-help': 'mysounds.example',
            on: { click: function (e) { e.stopPropagation(); pickPro(item.id); } } }, [ui.icon(doc, playing ? 'stop' : 'play', 12)])]),
        h(doc, 'span', { class: 'mine-col-name mine-row-name', text: item.name }),
        h(doc, 'span', { class: 'mine-col-cat mine-row-cat', text: catName(item.category) }),
        h(doc, 'span', { class: 'mine-col-wave' }, [api.picture(item.sound, ROW_WAVE)]),
        h(doc, 'span', { class: 'mine-col-from mine-row-from', text: fromText(item) }),
        h(doc, 'span', { class: 'mine-col-range mine-row-range', text: rangeText(item) }),
        h(doc, 'span', { class: 'mine-col-uses' }, badges),
        h(doc, 'span', { class: 'mine-col-end' }, [heartButton(item, on),
          h(doc, 'button', { class: 'mine-more', type: 'button', 'aria-haspopup': 'menu', 'aria-label': t('mysounds.more') + ' \u00b7 ' + item.name, 'data-help': 'mysounds.more',
            on: { click: function (e) { e.stopPropagation(); moreMenu(item, e.currentTarget); } } }, [ui.icon(doc, 'more', 14)])])
      ]);
      return el;
    }
    // A click in Pro: the sound at the side, its example playing (a second click stops it).
    function pickPro(id) {
      selected = id;
      var it = itemById(id);
      if (keys.open && it) keysFor(it);
      toggleExample();
      draw();
    }
    function saveWav(item) {
      var view = store.state.view === 'pro' ? 'pro' : 'simple';
      ui.interact.soundTool('soundWav', { doc: doc, store: store, view: view, source: { kind: 'sound', name: item.name, sound: item.sound }, subValues: { sound: item.name, part: api.partName(api.part()) } });
    }
    // The row's "more": the sound's menu, as a right click opens it.
    function moreMenu(item, anchor) { itemMenu(item, anchor, null); }
    function wordsOfCategories() {
      var w = {};
      model.CATEGORIES.forEach(function (c) { w[c] = catName(c); });
      return w;
    }

    // ---- the side: the chosen sound
    var sideName = h(doc, 'span', { class: 'sound-panel-name' });
    var sideHeart = h(doc, 'span', { class: 'mine-side-heart' });
    var sidePicture = h(doc, 'div', { class: 'sound-picture' });
    var kindValue = h(doc, 'span', { class: 'mine-kind-value' });
    var moveMenu = h(doc, 'div', { class: 'mine-move-menu', role: 'menu', hidden: true });
    var moveButton = h(doc, 'button', { class: 'button mine-move', type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'data-help': 'mysounds.category.change', on: {
      click: function () { if (moveMenu.hidden) openMove(); else closeMove(false); },
      keydown: function (e) { if (e.key === 'ArrowDown' && moveMenu.hidden) { e.preventDefault(); openMove(); } }
    } });
    var proFacts = h(doc, 'dl', { class: 'mine-facts' });
    var kindRow = h(doc, 'div', { class: 'mine-kind' }, [h(doc, 'span', { class: 'mine-kind-label' }), kindValue, moveButton]);
    var exampleButton = h(doc, 'button', { class: 'button mine-example', type: 'button', 'aria-pressed': 'false', 'data-help': 'mysounds.example', on: { click: function () { toggleExample(); } } });
    var playButton = h(doc, 'button', { class: 'button mine-play', type: 'button', 'data-help': 'mysounds.play', on: { click: function () { openKeys(); } } },
      [ui.icon(doc, 'keyboard', 14), h(doc, 'span', { class: 'mine-play-label' })]);
    var playHint = h(doc, 'p', { class: 'mine-play-hint' });
    var playingLabel = h(doc, 'span', { class: 'mine-example-playing', role: 'status', hidden: true });
    var putButton = h(doc, 'button', { class: 'button mine-example-use', type: 'button', 'data-help': 'mysounds.example.use', on: { click: function () { putExample(); } } });
    var useButton = h(doc, 'button', { class: 'button primary mine-use', type: 'button', 'data-help': 'simple.use-for', on: { click: useIt } });
    var sideCard = h(doc, 'div', { class: 'note-card mine-side-card' }, [
      h(doc, 'div', { class: 'sound-now-head' }, [sideName, sideHeart]), sidePicture, kindRow, moveMenu, proFacts, h(doc, 'div', { class: 'mine-example-row' }, [exampleButton, playingLabel]), playButton, playHint, putButton, useButton
    ]);
    var renameButton = h(doc, 'button', { class: 'mine-action', type: 'button', 'data-help': 'mysounds.rename', text: t('mysounds.rename'), on: { click: renameIt } });
    var saveOneButton = h(doc, 'button', { class: 'mine-action', type: 'button', 'data-help': 'mysounds.save.one', on: { click: saveOne } }, [ui.icon(doc, 'up', 14), h(doc, 'span', { text: t('mysounds.save.one') })]);
    var removeButton = h(doc, 'button', { class: 'mine-action', type: 'button', 'data-help': 'mysounds.remove', text: t('mysounds.remove'), on: { click: removeIt } });
    var actions = h(doc, 'div', { class: 'note-card mine-actions' }, [renameButton, saveOneButton, removeButton]);
    var side = h(doc, 'div', { class: 'mine-side', hidden: true }, [sideCard, actions]);

    function current() {
      var it = selected ? itemById(selected) : null;
      if (!it) { var all = items(); it = all[0] || null; selected = it ? it.id : null; }
      return it;
    }
    function drawMove() {
      ui.clear(moveMenu);
      var it = current();
      model.CATEGORIES.forEach(function (c) {
        if (c === 'kit') return;
        moveMenu.appendChild(h(doc, 'button', {
          class: 'mine-move-item', type: 'button', role: 'menuitemradio', tabindex: '-1', 'aria-checked': String(!!it && it.category === c), text: catName(c),
          on: { click: function () { closeMove(true); moveTo(c); } }
        }));
      });
    }
    // The Move to menu by keys, as the menu bar's menus work: Enter or
    // Down opens it with focus inside, the arrows, Home and End move,
    // Escape (or a click elsewhere) closes it, Escape back to the button.
    function moveItems() { return Array.prototype.slice.call(moveMenu.querySelectorAll('[role="menuitemradio"]')); }
    function openMove() {
      moveMenu.hidden = false;
      moveButton.setAttribute('aria-expanded', 'true');
      drawMove();
      var all = moveItems();
      var on = all.filter(function (b) { return b.getAttribute('aria-checked') === 'true'; })[0] || all[0];
      if (on) on.focus();
    }
    function closeMove(focusButton) {
      moveMenu.hidden = true;
      moveButton.setAttribute('aria-expanded', 'false');
      if (focusButton) moveButton.focus();
    }
    moveMenu.addEventListener('keydown', function (e) {
      var all = moveItems();
      var at = all.indexOf(doc.activeElement);
      var to;
      if (e.key === 'ArrowDown') to = (at + 1) % all.length;
      else if (e.key === 'ArrowUp') to = (at <= 0 ? all.length : at) - 1;
      else if (e.key === 'Home') to = 0;
      else if (e.key === 'End') to = all.length - 1;
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMove(true); return; }
      else if (e.key === 'Tab') { closeMove(false); return; }
      else return;
      e.preventDefault();
      if (all[to]) all[to].focus();
    });
    doc.addEventListener('click', function (e) {
      if (moveMenu.hidden || moveMenu.contains(e.target) || moveButton.contains(e.target)) return;
      closeMove(false);
    }, true);

    function drawSide() {
      var it = current();
      side.hidden = !it;
      if (!it) return;
      sideName.textContent = it.name;
      ui.clear(sideHeart);
      sideHeart.appendChild(heartButton(it, !!it.heart));
      ui.clear(sidePicture);
      sidePicture.appendChild(api.picture(it.sound, PANEL_WAVE, 'big'));
      kindRow.firstChild.textContent = t('mysounds.category');
      closeMove(false);
      kindValue.textContent = catName(it.category);
      moveButton.textContent = t('mysounds.category.change');
      moveButton.hidden = !!it.builtIn;
      ui.clear(proFacts);
      proFacts.hidden = view() !== 'pro';
      if (view() === 'pro') {
        [['mysounds.from', fromText(it)], ['mysounds.range', rangeText(it)]].forEach(function (f) {
          if (!f[1]) return;
          proFacts.appendChild(h(doc, 'dt', { text: t(f[0]) }));
          proFacts.appendChild(h(doc, 'dd', { text: f[1] }));
        });
      }
      var playingThis = example.id === it.id;
      exampleButton.setAttribute('aria-pressed', String(playingThis));
      ui.clear(exampleButton);
      exampleButton.appendChild(ui.icon(doc, playingThis ? 'stop' : 'play', 12));
      exampleButton.appendChild(h(doc, 'span', { text: t(playingThis ? 'mysounds.example.stop' : 'mysounds.example') }));
      playingLabel.hidden = !playingThis;
      playingLabel.textContent = playingThis ? t('mysounds.example.playing', { name: it.name }) : '';
      // Pro: the example's notes into the part, for a sound that plays notes.
      putButton.hidden = view() !== 'pro' || !!model.DRUMS[it.category] || it.category === 'kit';
      putButton.textContent = t('mysounds.example.use', { part: api.partName(api.part()) });
      playButton.lastChild.textContent = t('mysounds.play');
      playHint.textContent = t('mysounds.play.hint');
      useButton.textContent = t('mysounds.use', { part: api.partName(api.part()) });
      renameButton.hidden = !!it.builtIn;
      removeButton.hidden = !!it.builtIn;
    }

    // A click uses the sound for the part, as in the library, and shows it at the side.
    function pick(id) {
      selected = id;
      var it = itemById(id);
      if (it) api.use(entryOf(it));
      if (keys.open && it) keysFor(it);
      draw();
    }
    function toggleHeart(item) {
      if (item.builtIn) history.setHearts(api.hearts().filter(function (x) { return x !== item.builtIn; }), { name: item.name });
      else history.set(model.heart(api.list(), item.id, !item.heart), { name: item.name });
      draw();
    }
    function moveTo(c) {
      var it = current();
      if (!it || it.builtIn) return;
      history.set(model.setCategory(api.list(), it.id, c), { name: it.name });
      draw();
    }
    function useIt() {
      var it = current();
      if (it) api.use(entryOf(it));
    }
    function renameIt() {
      var it = current();
      if (!it || it.builtIn) return;
      ui.openDialog(doc.getElementById('app'), {
        name: t('mysounds.rename'), cls: 'question mine-rename', closeLabel: t('mysounds.close'),
        escape: function (close) { close(); },
        build: function (close) {
          var field = h(doc, 'input', { class: 'mine-rename-field', type: 'text', value: it.name, 'aria-label': t('mysounds.name'),
            on: { keydown: function (e) { if (e.key === 'Enter') { e.preventDefault(); done(); } } } });
          function done() { history.set(model.rename(api.list(), it.id, field.value), { name: it.name }); close(); draw(); }
          window.setTimeout(function () { field.focus(); field.select(); }, 0);
          return [field, h(doc, 'div', { class: 'dialog-buttons' }, [
            h(doc, 'button', { class: 'button primary', type: 'button', text: t('mysounds.rename'), on: { click: done } }),
            h(doc, 'button', { class: 'button', type: 'button', text: t('mysounds.cancel'), on: { click: function () { close(); } } })
          ])];
        }
      });
    }
    function removeIt() {
      var it = current();
      if (!it || it.builtIn) return;
      askRemove([it]);
    }
    // Remove asks first, naming the sounds (my-sounds.md 5); `items`: own sounds, not built-in ones.
    function askRemove(items) {
      ui.openDialog(doc.getElementById('app'), {
        name: t('mysounds.remove.ask', { name: items.map(function (x) { return x.name; }).join(', ') }), cls: 'question mine-remove',
        escape: function (close) { close(); },
        build: function (close) {
          return [h(doc, 'div', { class: 'dialog-buttons' }, [
            h(doc, 'button', { class: 'button primary', type: 'button', text: t('mysounds.remove'), on: { click: function () { close(); takeAway(items); } } }),
            h(doc, 'button', { class: 'button', type: 'button', text: t('mysounds.cancel'), on: { click: function () { close(); } } })
          ])];
        }
      });
    }
    // Takes the sounds out of My sounds at once: one entry of the list's Undo brings them all back.
    function takeAway(items) {
      var list = api.list();
      var ids = items.map(function (x) { return x.id; });
      var gone = [];
      list.forEach(function (e, at) { if (ids.indexOf(e.id) !== -1) gone.push({ entry: e, at: at }); });
      if (!gone.length) return false;
      var names = gone.map(function (g) { return g.entry.name; }).join(', ');
      if (ids.indexOf(selected) !== -1) selected = null;
      ids.forEach(function (id) { delete chosen[id]; });
      history.set(list.filter(function (e) { return ids.indexOf(e.id) === -1; }), { name: names, kind: 'remove' });
      store.set({ notice: t('mysounds.removed', { name: names }) });
      draw();
      return true;
    }
    // The list's Undo and Redo: one change of the list or the hearts each.
    function cameBack(was) {
      var had = {};
      was.forEach(function (e) { had[e.id] = true; });
      var back = api.list().filter(function (e) { return !had[e.id]; })[0];
      selected = back ? back.id : api.list().some(function (e) { return e.id === selected; }) ? selected : null;
    }
    function undoRemove() {
      var was = api.list();
      if (!history.undo()) return false;
      cameBack(was);
      draw();
      return true;
    }
    function redoChange() {
      var was = api.list();
      if (!history.redo()) return false;
      cameBack(was);
      draw();
      return true;
    }

    // ---- choosing, the clipboard and the item menu (interaction.md 1.1, 1.3, section 2): the shared
    // layer's keys, Pro's ticks the same choice.
    function chosenList() { return shownOrder().filter(function (id) { return !!chosen[id]; }); }
    function chosenItems() { return chosenList().map(itemById).filter(Boolean); }
    function ownChosen() { return chosenItems().filter(function (x) { return !x.builtIn; }); }
    function markChosen() {
      Array.prototype.forEach.call(groups.querySelectorAll('[data-ia-item]'), function (el) {
        var on = !!chosen[el.getAttribute('data-ia-item')];
        el.classList.toggle('ia-chosen', on);
        var box = el.querySelector('.mine-tick');
        if (box) box.checked = on;
      });
      var n = Object.keys(chosen).length;
      chosenText.textContent = t('mysounds.chosen', { n: n });
      saveChosenButton.disabled = !n;
    }
    function setChosen(ids) {
      chosen = {};
      ids.forEach(function (id) { chosen[id] = true; });
      markChosen();
    }
    // A press on a sound: a plain one does what it did (Simple uses the sound, Pro hears it) and chooses it
    // alone; Ctrl, or the Choose switch (Pro's Choose with its ticks too), adds or takes away; Shift a run.
    function pressItem(item, e) {
      var ia = ui.interact;
      var mode = ia.how(e, ia.chooseOn() || (view() === 'pro' && choosing));
      var next = ia.pick(shownOrder(), chosenList(), lastTick, item.id, mode);
      lastTick = next.anchor;
      setChosen(next.chosen);
      if (mode !== 'only') return;
      if (view() === 'pro') pickPro(item.id); else pick(item.id);
    }
    function clipOf(items) {
      if (!items.length) return null;
      return { kind: 'sounds', data: { sounds: items.map(function (x) {
        var c = { name: x.name, sound: JSON.parse(JSON.stringify(x.sound)), category: x.category };
        if (x.range) c.range = x.range.slice();
        return c;
      }) } };
    }
    // Sounds copied here or in the library kept as copies, chosen after (one change of the list).
    function pasteSounds(c) {
      if (!c || c.kind !== 'sounds' || !c.data || !c.data.sounds || !c.data.sounds.length) return false;
      var before = api.list();
      var items2 = c.data.sounds.map(function (x) {
        return { name: x.name, sound: x.sound, range: x.range, from: { how: 'copied' },
          category: model.CATEGORIES.indexOf(x.category) !== -1 ? x.category : model.categorise(x.sound, { part: api.part() }) };
      });
      var list = model.add(before, items2, Date.now());
      var made = list.slice(before.length);
      history.set(list, { name: made.map(function (e) { return e.name; }).join(', ') });
      selected = made[made.length - 1].id;
      setChosen(made.map(function (e) { return e.id; }));
      draw();
      store.set({ notice: t('mysounds.kept', { sound: made[made.length - 1].name }) });
      return true;
    }
    function itemMenu(item, anchor, e) {
      // A right click on a sound not chosen chooses it alone first (the Edit rows act on the choice).
      if (!chosen[item.id]) { lastTick = item.id; setChosen([item.id]); }
      selected = item.id;
      drawSide();
      var own = [{ key: 'mysounds.use', values: { part: api.partName(api.part()) }, cmd: 'use', run: useIt }];
      if (!item.builtIn) own.push({ key: 'mysounds.rename', cmd: 'rename', run: renameIt });
      own.push({ key: 'mysounds.save.one', cmd: 'save', run: saveOne });
      // Save this sound as a WAV (SND-030).
      own.push({ key: 'soundwav.menu', cmd: 'wav', run: function () { saveWav(item); } });
      ui.interact.openItemMenu(anchor, {
        view: 'my-sounds', label: item.name, at: e && e.clientX ? { x: e.clientX, y: e.clientY } : null,
        own: own, editWords: { remove: 'mysounds.remove' }
      });
    }
    ui.interact.register('my-sounds', {
      root: groups, axis: view() === 'pro' ? 'y' : 'x',
      probe: function () {
        var els = groups.querySelectorAll('[data-ia-item]');
        var r = els.length ? els[0].getBoundingClientRect() : null;
        return {
          axis: view() === 'pro' ? 'y' : 'x', unit: 1, step: r ? (view() === 'pro' ? r.height : r.width) : 0, chosen: chosenList(),
          items: shownOrder().map(function (id, i) { return { id: id, t: i, p: 0, len: 1 }; })
        };
      },
      selectAll: function () { var all = shownOrder(); lastTick = all[0] || null; setChosen(all); },
      choose: function (ids) { setChosen(ids); },
      clear: function () { if (!chosenList().length) return false; setChosen([]); return true; },
      copy: function () { return clipOf(chosenItems()); },
      paste: pasteSounds,
      duplicate: function () { var c = clipOf(chosenItems()); return c ? pasteSounds(c) : false; },
      // Cut takes the sounds away at once (they are on the clipboard and the list's Undo); Delete asks first.
      remove: function (how) {
        var own = ownChosen();
        if (!own.length) return false;
        if (how === 'cut') return takeAway(own);
        askRemove(own);
        return true;
      },
      // A built-in sound with a heart stays (its heart is taken off in the library).
      can: function (rule) { return !((rule === 'remove' || rule === 'cut') && !ownChosen().length); },
      openMenu: function () {
        var id = chosenList()[0];
        var el = id ? groups.querySelector('[data-ia-item="' + id.replace(/["\\]/g, '\\$&') + '"]') : null;
        var it = id ? itemById(id) : null;
        if (!el || !it) return false;
        itemMenu(it, el, null);
        return true;
      }
    });

    // A drag on the empty space between and around the sounds draws a box (1.1), as in the library.
    var boxEl = h(doc, 'div', { class: 'ia-box', 'aria-hidden': 'true' });
    var box = null;
    scroll.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || e.pointerType !== 'mouse') return;
      if (e.target.closest && e.target.closest('[data-ia-item], button, input, .mine-undo, .mine-warn')) return;
      box = { x0: e.clientX, y0: e.clientY, before: chosenList(), add: e.shiftKey };
      e.preventDefault();
    });
    doc.addEventListener('pointermove', function (e) {
      if (!box) return;
      if (!(e.buttons & 1)) { box = null; if (boxEl.parentNode) boxEl.parentNode.removeChild(boxEl); return; }
      var x0 = Math.min(box.x0, e.clientX), x1 = Math.max(box.x0, e.clientX);
      var y0 = Math.min(box.y0, e.clientY), y1 = Math.max(box.y0, e.clientY);
      var sb = scroll.getBoundingClientRect();
      if (!boxEl.parentNode) scroll.appendChild(boxEl);
      boxEl.style.left = (x0 - sb.left + scroll.scrollLeft) + 'px';
      boxEl.style.top = (y0 - sb.top + scroll.scrollTop) + 'px';
      boxEl.style.width = (x1 - x0) + 'px';
      boxEl.style.height = (y1 - y0) + 'px';
      var inside = [];
      Array.prototype.forEach.call(groups.querySelectorAll('[data-ia-item]'), function (el) {
        var b = el.getBoundingClientRect();
        if (b.right >= x0 && b.left <= x1 && b.bottom >= y0 && b.top <= y1) inside.push(el.getAttribute('data-ia-item'));
      });
      var next = ui.interact.boxPick(box.before, inside, box.add);
      lastTick = next.length ? next[next.length - 1] : null;
      setChosen(next);
    });
    doc.addEventListener('pointerup', function () { if (!box) return; box = null; if (boxEl.parentNode) boxEl.parentNode.removeChild(boxEl); });

    // ---- saving sounds to a file
    function save(list, name) {
      var file = model.writeSoundFile(list);
      return api.saveFile(model.soundFileName(name), file.bytes).then(function (r) {
        if (r && r.ok) store.set({ notice: t('mysounds.saved', { file: r.name || model.soundFileName(name) }) });
        return r;
      });
    }
    function saveOne() {
      var it = current();
      if (it) save([it], it.name);
    }
    function saveAll() {
      var list = api.list().concat(items().filter(function (x) { return x.builtIn; }));
      save(list, t('mysounds.title'));
    }

    function saveChosen() {
      var list = items().filter(function (x) { return chosen[x.id]; });
      if (list.length) save(list, list.length === 1 ? list[0].name : t('mysounds.title'));
    }

    // ---- Put this example in the part (Pro): its notes and the sound
    function putExample(item) {
      var it = item || current();
      if (!it || model.DRUMS[it.category] || it.category === 'kit') return;
      var ex = exampleOf(it);
      if (!ex.parts) return;
      var p = api.part();
      var notes = ex.parts[ex.part] || [];
      // One note a step outside the Chords: the highest of a chord.
      if (p !== 'chords') {
        var top = {};
        notes.forEach(function (n) { if (!top[n.row] || top[n.row].note < n.note) top[n.row] = n; });
        notes = Object.keys(top).map(function (r) { return top[r]; }).sort(function (a, b) { return a.row - b.row; });
      }
      stopExample();
      api.putExample(p, notes.map(function (n) { return { row: n.row, length: n.length, note: n.note }; }), entryOf(it), ex.steps);
      drawSide();
      drawLib();
    }

    // ---- Hear an example: loops until stopped
    var example = { id: null, timer: null };
    function stopExample() {
      if (example.timer) window.clearTimeout(example.timer);
      var was = example.id;
      example.id = null;
      example.timer = null;
      if (was) { api.soundParts({ tune: [] }, 1, song()); drawLib(); }
    }
    function rootFor(item) { return model.rootOf(song().key, item.range || null); }
    function exampleOf(item) {
      var key = song().key || { fifths: 0, mode: 'major' };
      return model.example(item.category, item.sound, { root: rootFor(item), minor: key.mode === 'minor' });
    }
    function toggleExample(item) {
      var it = item || current();
      if (!it) return;
      if (example.id === it.id) { stopExample(); drawSide(); drawLib(); return; }
      stopExample();
      example.id = it.id;
      var ex = exampleOf(it);
      var entry = entryOf(it);
      var go = function () {
        if (example.id !== it.id) return;
        if (ex.drums) api.soundDrums(ex.drums, ex.steps, song());
        else {
          var copy = api.trial(function (x) { sm.useSound(x, ex.part, entry); });
          api.soundParts(ex.parts, ex.steps, copy);
        }
        var s = song();
        example.timer = window.setTimeout(go, Math.max(500, ex.steps * s.speed / core.rateOf(s) * 1000));
      };
      go();
      drawSide();
      drawLib();
    }

    // ---- Play it yourself: the small keyboard, nothing written
    var keysName = h(doc, 'span', { class: 'mine-keys-name' });
    var keysHint = h(doc, 'span', { class: 'mine-keys-hint' });
    var keysRow = h(doc, 'div', { class: 'mine-keyboard', role: 'group' });
    var keys = {
      open: false, root: 48, item: null,
      element: h(doc, 'div', { class: 'mine-keys', hidden: true }, [
        h(doc, 'div', { class: 'mine-keys-head' }, [
          h(doc, 'strong', { class: 'mine-keys-title' }), keysName, keysHint, h(doc, 'span', { class: 'grow' }),
          h(doc, 'button', { class: 'dialog-close mine-keys-close', type: 'button', 'aria-label': t('mysounds.close'), on: { click: closeKeys } }, [ui.icon(doc, 'close', 14)])
        ]),
        keysRow
      ])
    };
    function keysFor(it) {
      keys.item = it;
      keys.root = 12 * Math.floor(rootFor(it) / 12);
      keys.element.querySelector('.mine-keys-title').textContent = t('mysounds.play');
      keysName.textContent = it.name;
      keysHint.textContent = t('mysounds.play.hint');
      keysRow.setAttribute('aria-label', t('mysounds.play'));
      ui.clear(keysRow);
      for (var i = 0; i < 12 * OCTAVES + 1; i++) {
        (function (k) {
          var black = BLACK.indexOf(k % 12) !== -1;
          var letter = KEYS.charAt(k);
          keysRow.appendChild(h(doc, 'button', {
            class: 'mine-key' + (black ? ' black' : ''), type: 'button', 'data-key': k, 'aria-label': ui.rollModel.noteName(keys.root + k, { fifths: 0 }),
            on: { pointerdown: function (e) { e.preventDefault(); playKey(k); } }
          }, [letter && !black ? h(doc, 'span', { class: 'mine-key-letter', text: letter.toUpperCase() }) : null]));
        })(i);
      }
    }
    function playKey(k) {
      playNote(keys.root + k);
    }
    function playNote(note) {
      var it = keys.item;
      if (!it) return;
      var k = note - keys.root;
      var entry = entryOf(it);
      var copy = api.trial(function (x) { sm.useSound(x, 'tune', entry); });
      api.soundParts({ tune: [{ row: 0, length: 4, note: note }] }, 4, copy);
      var el = keysRow.querySelector('[data-key="' + k + '"]');
      if (el) { el.classList.add('down'); window.setTimeout(function () { el.classList.remove('down'); }, 250); }
    }
    function onKey(e) {
      if (!keys.open || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      var tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      var k = KEYS.indexOf(String(e.key).toLowerCase());
      if (k === -1) { if (e.key === 'Escape') { closeKeys(); e.stopPropagation(); } return; }
      e.preventDefault();
      e.stopPropagation();
      playKey(k);
    }
    doc.addEventListener('keydown', onKey, true);
    // A connected MIDI keyboard plays the sound while the keys are open.
    var midi = null;
    function listenMidi() {
      var nav = window.navigator;
      if (midi || !nav || typeof nav.requestMIDIAccess !== 'function') return;
      midi = { inputs: [] };
      var mine = midi;
      Promise.resolve(nav.requestMIDIAccess()).then(function (access) {
        if (midi !== mine) return;
        access.inputs.forEach(function (input) {
          mine.inputs.push(input);
          input.onmidimessage = function (e) {
            var d = e.data || [];
            if ((d[0] & 0xf0) === 0x90 && d[2] > 0) playNote(d[1]);
          };
        });
      }, function () { /* no MIDI keyboard to use */ });
    }
    function stopMidi() {
      if (midi) midi.inputs.forEach(function (input) { input.onmidimessage = null; });
      midi = null;
    }
    function openKeys(item) {
      var it = item || current();
      if (!it) return;
      keys.lib = !!item;
      (item && api.keysHost ? api.keysHost() : main).appendChild(keys.element);
      keys.open = true;
      keysFor(it);
      keys.element.hidden = false;
      listenMidi();
    }
    function closeKeys() {
      keys.open = false;
      keys.element.hidden = true;
      stopMidi();
    }
    main.appendChild(keys.element);

    // ---- every library sound: Hear an example, Play it, Put this example
    // (my-sounds.md 3.2), in the sound's panel on the Sounds stage. The
    // buttons are the ones My sounds has, on the library sound shown there.
    var lib = { item: null };
    var libExample = h(doc, 'button', { class: 'button lib-example', type: 'button', 'aria-pressed': 'false', 'data-help': 'mysounds.example', on: { click: function () { if (lib.item) toggleExample(lib.item); } } });
    var libPlay = h(doc, 'button', { class: 'button lib-play', type: 'button', 'data-help': 'mysounds.play', on: { click: function () { if (lib.item) openKeys(lib.item); } } },
      [ui.icon(doc, 'keyboard', 14), h(doc, 'span')]);
    var libHint = h(doc, 'p', { class: 'lib-play-hint' });
    var libPut = h(doc, 'button', { class: 'button lib-example-use', type: 'button', 'data-help': 'mysounds.example.use', on: { click: function () { if (lib.item) putExample(lib.item); } } });
    var libPlaying = h(doc, 'span', { class: 'lib-example-playing', role: 'status', hidden: true });
    var libBox = h(doc, 'div', { class: 'lib-hear', hidden: true }, [libExample, libPlaying, libPlay, libHint, libPut]);
    function drawLib() {
      var it = lib.item;
      libBox.hidden = !it;
      if (!it) return;
      var on = example.id === it.id;
      libExample.setAttribute('aria-pressed', String(on));
      ui.clear(libExample);
      libExample.appendChild(ui.icon(doc, on ? 'stop' : 'play', 12));
      libExample.appendChild(h(doc, 'span', { text: t(on ? 'mysounds.example.stop' : 'mysounds.example') }));
      libPlaying.hidden = !on;
      libPlaying.textContent = on ? t('mysounds.example.playing', { name: it.name }) : '';
      libPlay.lastChild.textContent = t('mysounds.play');
      libHint.textContent = t('mysounds.play.hint');
      libPut.hidden = view() !== 'pro' || !!model.DRUMS[it.category] || it.category === 'kit';
      libPut.textContent = t('mysounds.example.use', { part: api.partName(api.part()) });
    }
    // item: the library sound shown (null: none, as for the drum kits).
    function showLibrary(item) {
      var was = lib.item;
      lib.item = item;
      if (was && (!item || was.id !== item.id)) {
        if (example.id === was.id) stopExample();
        if (keys.open && keys.lib) closeKeys();
      }
      drawLib();
    }

    // ---- Bring in sounds: the Sounds found sheet
    function read(file) {
      return file.arrayBuffer().then(function (buf) {
        var bytes = new Uint8Array(buf);
        var name = file.name || '';
        var ext = (name.match(/\.[^.]+$/) || [''])[0].toLowerCase();
        if (model.isSoundFile(bytes)) {
          var s = model.readSoundFile(bytes);
          return { file: name, found: s.ok ? s.sounds.map(function (x, i) { return { name: x.name, category: x.category, heart: x.heart, sound: x.sound, used: 0, n: i + 1 }; }) : null };
        }
        if (core.isProject(bytes)) {
          var p = core.readProject(bytes);
          return { file: name, found: p.ok ? named(model.soundsOfSong(p.song)) : null };
        }
        var group = ext === '.mod' ? 'mod' : 'formats';
        if (['.pt3', '.stc', '.mod'].indexOf(ext) === -1) return { file: name, found: null };
        return App.load(group).then(function () {
          var f = App.formats;
          var r = ext === '.pt3' ? f.importPT3(bytes) : ext === '.stc' ? f.importSTC(bytes) : f.importMOD(bytes, { machine: song().target && song().target.machine });
          return Promise.resolve(r).then(function (got) { return { file: name, found: got && got.ok ? named(model.soundsOfSong(got.song)) : null }; });
        });
      }).then(null, function () { return { file: file.name || '', found: null }; });
    }
    function two(n) { return n < 10 ? '0' + n : String(n); }
    function named(found) {
      return found.map(function (f, i) {
        var n = f.sample || i + 1;
        var name = f.sample
          ? t('mysounds.unnamed', { s: two(f.sample), o: two(f.ornament), n: n })
          : (f.name || t('mysounds.part-name', { part: api.partName(f.part) }));
        f.name = name;
        return f;
      });
    }
    // What the sheet cannot show (a file it did not foresee) is said, as a
    // file not read is, and nothing else changes.
    function bringInFiles(files) {
      return Promise.all(files.map(read)).then(showFound).then(null, function () {
        files.forEach(function (f) { store.set({ notice: t('mysounds.not-read', { file: f.name || '' }) }); });
        return null;
      });
    }
    function showFound(results) {
      var notRead = results.filter(function (r) { return r.found === null; });
      notRead.forEach(function (r) { store.set({ notice: t('mysounds.not-read', { file: r.file }) }); });
      var ok = results.filter(function (r) { return r.found !== null; });
      var none = ok.filter(function (r) { return !r.found.length; });
      if (none.length) store.set({ notice: t('mysounds.import.none-found', { file: none[0].file }) });
      ok = ok.filter(function (r) { return r.found.length; });
      if (!ok.length) return null;
      var pro = view() === 'pro';
      var skipSame = true;
      var ticks = new Map();
      ok.forEach(function (r) { r.found.forEach(function (f) { ticks.set(f, true); }); });
      var body = h(doc, 'div', { class: 'found-list' });
      var sameLine = h(doc, 'p', { class: 'found-same', hidden: true });
      var keepButton;
      function shownOf() {
        var mine = api.list();
        var left = 0;
        var out = ok.map(function (r) {
          if (!skipSame) return { file: r.file, found: r.found };
          var x = model.leaveOutSame(r.found, mine);
          left += x.left;
          mine = mine.concat(x.kept);
          return { file: r.file, found: x.kept };
        });
        return { files: out, left: left };
      }
      function drawFound() {
        ui.clear(body);
        var s = shownOf();
        sameLine.hidden = !s.left;
        sameLine.textContent = t('mysounds.import.same', { n: s.left });
        s.files.forEach(function (r) {
          body.appendChild(h(doc, 'div', { class: 'found-file', text: t('mysounds.import.from', { file: r.file }) }));
          model.CATEGORIES.forEach(function (c) {
            var inCat = r.found.filter(function (f) { return f.category === c; });
            if (!inCat.length) return;
            body.appendChild(h(doc, 'div', { class: 'found-group', text: catName(c) }));
            inCat.forEach(function (f) { body.appendChild(foundRow(f)); });
          });
        });
        if (keepButton) keepButton.disabled = !tickedNow().length;
      }
      function tickedNow() {
        var out = [];
        shownOf().files.forEach(function (r) { r.found.forEach(function (f) { if (ticks.get(f)) out.push({ f: f, file: r.file }); }); });
        return out;
      }
      function foundRow(f) {
        var box = h(doc, 'input', { type: 'checkbox', class: 'found-tick', 'aria-label': f.name });
        box.checked = !!ticks.get(f);
        box.addEventListener('change', function () { ticks.set(f, box.checked); if (keepButton) keepButton.disabled = !tickedNow().length; });
        var entry = { id: 'found', name: f.name, range: f.range || null, sound: f.sound };
        return h(doc, 'div', { class: 'found-row' }, [
          box,
          h(doc, 'button', { class: 'found-play', type: 'button', 'aria-label': t('simple.hear-it') + ' · ' + f.name, on: { click: function () { api.hear(entry); } } }, [ui.icon(doc, 'play', 12)]),
          h(doc, 'span', { class: 'found-name', text: f.name }),
          api.picture(f.sound, ROW_WAVE, 'found-wave'),
          pro ? h(doc, 'span', { class: 'found-cat', text: catName(f.category) }) : null,
          pro && f.used ? h(doc, 'span', { class: 'found-used', text: t('mysounds.import.used', { n: f.used }) }) : null
        ]);
      }
      ui.openDialog(doc.getElementById('app'), {
        name: t('mysounds.import.title'), cls: 'sounds-found', closeLabel: t('mysounds.close'),
        escape: function (close) { close(); },
        build: function (close) {
          keepButton = h(doc, 'button', { class: 'button primary found-keep', type: 'button', text: t('mysounds.import.keep'), on: { click: function () {
            var chosen = tickedNow();
            var at = Date.now();
            var items2 = chosen.map(function (c) {
              return { name: c.f.name, sound: c.f.sound, category: c.f.category, heart: c.f.heart, range: c.f.range, from: { how: 'imported', file: c.file } };
            });
            close();
            if (!items2.length) return;
            history.set(model.add(api.list(), items2, at), { name: items2.map(function (x) { return x.name; }).join(', ') });
            store.set({ notice: items2.length === 1 ? t('mysounds.import.kept.one') : t('mysounds.import.kept', { n: items2.length }) });
            draw();
          } } });
          var tools = pro ? [
            h(doc, 'button', { class: 'button', type: 'button', text: t('mysounds.import.all'), on: { click: function () { ticks.forEach(function (v, k) { ticks.set(k, true); }); drawFound(); } } }),
            h(doc, 'button', { class: 'button', type: 'button', text: t('mysounds.import.none'), on: { click: function () { ticks.forEach(function (v, k) { ticks.set(k, false); }); drawFound(); } } }),
            h(doc, 'label', { class: 'found-skip' }, [
              (function () { var c = h(doc, 'input', { type: 'checkbox', checked: true }); c.addEventListener('change', function () { skipSame = c.checked; drawFound(); }); return c; })(),
              h(doc, 'span', { text: t('mysounds.import.skip-same') })
            ])
          ] : [];
          drawFound();
          return [sameLine, body, h(doc, 'div', { class: 'dialog-buttons found-buttons' }, tools.concat([h(doc, 'span', { class: 'grow' }), keepButton]))];
        }
      });
      return true;
    }

    function draw() {
      bringButton.querySelector('.mine-import-label').textContent = t('mysounds.import');
      warnText.textContent = t('mysounds.store.warn');
      warnLine.hidden = !api.warn();
      // The Undo line shows while there is a change to take back, saying what the last one was.
      var last = history.last();
      undoLine.hidden = !last;
      if (last) undoText.textContent = last.kind === 'remove' ? t('mysounds.removed', { name: last.name }) : t('mysounds.changed', { name: last.name });
      findField.placeholder = t('mysounds.search');
      drawGroups();
      drawSide();
    }

    return {
      main: main,
      side: side,
      libraryBox: libBox,
      draw: draw,
      bringInFiles: bringInFiles,
      pickFiles: function () { picker.click(); },
      hide: function () { stopExample(); closeKeys(); },
      library: showLibrary,
      select: function (id) { selected = id; }
    };
  }

  ui.createMySounds = createMySounds;
})();
