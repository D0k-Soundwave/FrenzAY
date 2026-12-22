// SPDX-License-Identifier: GPL-3.0-or-later
// Opening the hover card (UIX-016, UIX-018, UIX-019; docs/17-hover-help.md
// section 4). This small file is all that is there at start-up: the card,
// its words and the glossary load the first time help is asked for
// (NFR-008).
//
//   Mouse:    hover 3 s, or the wait set in Settings, 1 to 10 s (at once if a card is open or closed in the last second);
//             it stays while the pointer is on the item or the card.
//   Keyboard: focus shows a one-line version; F1 or ? shows the full card;
//             Escape closes it.
//   Touch:    a long press (500 ms) shows the card as a sheet.
//   Settings > Help (UIX-016, board desktop-204; ui.HOVER below): Hover help shown after the pause, or only when F1
//             is pressed (F1 then shows the card for what the mouse is over; F1 again or Escape closes it); the
//             card Short (one line) or Full; the hover text size. F1 always shows the full card.
//
// An item is anything inside an element with data-help or data-help-tip (an
// item's own words, set through ui.h's title or ui.setTip; the browser's own
// tip is never used). Its number, where the card should explain one, is in
// data-help-spec ("speed:6").
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // The hover time and the long-press time. The hover time is the store's hoverWait, in whole seconds
  // (D0k, 20 December 2026: 3 s by default, 1 to 10 in Settings). [P: the long press is Android's
  // ViewConfiguration.DEFAULT_LONG_PRESS_TIMEOUT.]
  var HOVER_DEFAULT_S = 3;
  var QUICK_MS = 1000;      // a second card within this opens at once
  var PRESS_MS = 500;
  var LEAVE_MS = 120;       // grace for the pointer to cross to the card

  // Where a touch long press is left to the editing surface itself, which
  // has its own (cell menus, block menus). A drum box and a note show their help.
  var OWN_PRESS = /^(tracker\.|roll\.|simple[.](roll-row|block))/;
  // The same by what is under the finger: a control with its own long-press action does that
  // action only and never also shows its help (UIX-019). A button inside one (a head's Mute) has
  // no action of its own and keeps its help. The first three do their own timing; the second
  // list have only the right-click menu, which a long press asks for here.
  // A row number has no long-press action on touch (the loop is set from the Pro bar's More there,
  // docs/14-responsive-ui.md section 2), so it shows its help.
  var OWN_TARGETS = '.tracker-ch, .tracker-cell, .song-block, .order-item, .lane-cell, .mine-pick, .mine-row';
  var MENU_TARGETS = '.order-item, .lane-cell, .mine-pick, .mine-row';
  var HELP_TARGETS = '.tracker-num';

  var ITEMS = '[data-help], [data-help-tip]';

  // The Help page's choices, as a table of constants: Hover help, Card, and the hover text size in CSS px at Normal
  // (the app's Text size grows it with everything else: 12 at Larger draws about 14 [C: 12 x 1.15 = 13.8]).
  ui.HOVER = Object.freeze({
    MODES: Object.freeze(['pause', 'f1']),
    CARDS: Object.freeze(['short', 'full']),
    SIZES: Object.freeze([11, 12, 14, 16]),
    SIZE_DEFAULT: 12
  });

  function installHelp(root, store, win) {
    var doc = win.document;
    var loading = null;
    var view = null;          // the card, once loaded
    var hoverTimer = null;
    var leaveTimer = null;
    var pressTimer = null;
    var pressFrom = null;
    var swallowClick = false;
    var menuTimer = null;     // a long press that asks an own-action control for its menu
    var menuFired = 0;        // when it did, so the browser's own contextmenu for the same press is dropped
    var closedAt = 0;
    var overItem = null;      // what the pointer is on
    var keyboardFocus = false;
    var wanted = null;        // the item a card was asked for, until it shows
    var wantedByPointer = false; // whether the pointer resting on it asked for that card

    // The card the pointer asks for, Short or Full, and whether resting the pointer asks at all (Settings > Help).
    function cardDetail() { return store && store.state && store.state.hoverCard === 'short' ? 'short' : 'full'; }
    function byKeyOnly() { return !!(store && store.state && store.state.hoverMode === 'f1'); }
    function hoverMs() {
      var s = store && store.state ? store.state.hoverWait : null;
      return (typeof s === 'number' && s >= 1 && s <= 10 ? s : HOVER_DEFAULT_S) * 1000;
    }

    function ensure() {
      if (!loading) {
        loading = App.load('help').then(function () {
          view = ui.help.createHelpCard(doc, root);
          view.element.addEventListener('pointerenter', function () { win.clearTimeout(leaveTimer); });
          view.element.addEventListener('pointerleave', function () { scheduleClose(); });
          return view;
        }, function (e) { loading = null; if (store && store.set) store.set({ notice: ui.t('help.load-failed', { reason: e.message }) }); throw e; });
      }
      return loading;
    }

    // The item under the mouse or the keyboard: the nearest with a help id or words of its own.
    function itemOf(node) {
      return node && node.closest ? node.closest(ITEMS) : null;
    }
    // The item a touch press is for: the nearest with a help id, as before there were words on the
    // card (the browser showed no tip to a finger), so a surface's own long press is unchanged.
    function pressItemOf(node) {
      return node && node.closest ? node.closest('[data-help]') : null;
    }
    // Where an item's card comes from: its own help id, else the nearest around it (its words then
    // show under that card's title, as the browser's tip and that card both did), else none.
    function sourceOf(item) {
      if (item.hasAttribute('data-help')) return item;
      var up = item.parentNode && item.parentNode.closest ? item.parentNode.closest('[data-help]') : null;
      return up || item;
    }

    function machine() {
      var song = store && store.state && store.state.song;
      // The song's machine's key in the help cards, from the machine table;
      // a machine with none takes the reference machine's (ENG-010).
      var row = song && song.target ? App.core.machines.machine(song.target.machine) : null;
      return row && row.live && row.helpName ? row.helpName : App.core.machines.listed()[0].helpName;
    }

    function labelOf(item) {
      var text = item.getAttribute('aria-label') || item.getAttribute('data-help-title') || item.textContent || '';
      return text.replace(/\s+/g, ' ').trim().slice(0, 60);
    }

    // A title set from outside the app's own code (a library's drawing) would put the browser's own
    // tip over ours: its words become the item's words on the card, by the one rule (ui.setTip).
    function quietNativeTip(item) {
      var tip = item.getAttribute('title');
      if (tip === null) return;
      item.removeAttribute('title');
      if (!ui.tipOf(item)) ui.setTip(item, tip);
    }

    // The content for a card, worked out again each time the card redraws.
    function wordsFor(item, how) {
      return function () {
        var from = sourceOf(item);
        var spec = from.getAttribute('data-help-spec') || '';
        var first = spec.slice(spec.indexOf(':') + 1).split(',')[0];
        var values = first !== '' && spec ? { n: first } : {};
        // An item whose title carries several figures names them in data-help-values (JSON).
        var named = from.getAttribute('data-help-values');
        if (named) { try { values = JSON.parse(named); } catch { /* the plain title is used */ } }
        return ui.help.card(from.getAttribute('data-help') || '', {
          spec: spec, values: values, machine: machine(), tip: ui.tipOf(item),
          detail: how === 'short' ? 'short' : 'full', label: labelOf(from)
        });
      };
    }

    function open(item, how, byPointer) {
      wanted = item;
      wantedByPointer = !!byPointer;
      quietNativeTip(item);
      ensure().then(function () {
        if (wanted !== item || !item.isConnected) return;
        view.show(item, wordsFor(item, how), how);
      }, function () { /* the notice says why */ });
    }

    function close() {
      win.clearTimeout(hoverTimer);
      win.clearTimeout(leaveTimer);
      wanted = null;
      if (view && view.isOpen()) { view.hide(); closedAt = Date.now(); }
    }

    function scheduleClose() {
      win.clearTimeout(leaveTimer);
      leaveTimer = win.setTimeout(close, LEAVE_MS);
    }

    // ---- mouse

    doc.addEventListener('pointerover', function (e) {
      if (e.pointerType === 'touch') return;
      var item = itemOf(e.target);
      if (item === overItem) return;
      overItem = item;
      win.clearTimeout(hoverTimer);
      // A card the pointer asked for, still waiting for the help files on first use, is for the
      // item the pointer has now left: it does not open when they arrive, as nothing would close it.
      if (wantedByPointer && wanted !== item) { wanted = null; wantedByPointer = false; }
      if (!item) { if (view && view.isOpen() && !(view.element.contains(e.target))) scheduleClose(); return; }
      win.clearTimeout(leaveTimer);
      if (byKeyOnly()) return;
      if (view && view.isOpen() && view.target() === item) return;
      var quick = view && Date.now() - closedAt < QUICK_MS;
      var shown = view && view.isOpen();
      hoverTimer = win.setTimeout(function () {
        // A menu name whose items are open has no card of its own: the items
        // are the answer, and a card still open for another item goes.
        if (item.classList && item.classList.contains('menu-name') && item.getAttribute('aria-expanded') === 'true') { close(); return; }
        open(item, cardDetail(), true);
      }, (quick || shown) && !(item.closest && item.closest('.popover.menu-list, .popover.menu-panel')) ? 0 : hoverMs());
    }, true);

    // ---- keyboard

    doc.addEventListener('keydown', function (e) {
      keyboardFocus = true;
      if (e.key === 'Escape') {
        // The card closes and the key goes on: Escape also closes the menu or dialog it is over.
        if (view && view.isOpen()) close();
        return;
      }
      var typing = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable);
      if (e.key !== 'F1' && !(e.key === '?' && !typing)) return;
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      // Only when I press F1: the card is for what the mouse is over, and F1 again closes it.
      var item = byKeyOnly() ? (overItem || itemOf(doc.activeElement)) : (itemOf(doc.activeElement) || overItem);
      if (!item) return;
      e.preventDefault();
      e.stopPropagation();
      if (byKeyOnly() && view && view.isOpen() && view.target() === item) { close(); return; }
      open(item, 'full');
    }, true);

    doc.addEventListener('pointerdown', function (e) {
      keyboardFocus = false;
      // Pressing the item ends its hover card, and one still to come (touch
      // has its own, below).
      if (e.pointerType !== 'touch' && !(view && view.element.contains(e.target))) close();
    }, true);

    doc.addEventListener('focusin', function (e) {
      var item = itemOf(e.target);
      if (!item || !keyboardFocus || byKeyOnly()) return;
      if (view && view.isOpen() && view.target() === item) return;
      open(item, 'short');
    }, true);

    doc.addEventListener('focusout', function (e) {
      // Focus passing into the card itself (a press on its Close) is not the item losing the card.
      if (view && view.isOpen() && e.relatedTarget && view.element.contains(e.relatedTarget)) return;
      if (view && view.isOpen() && view.target() === itemOf(e.target)) close();
    }, true);

    // ---- touch

    function cancelPress() { win.clearTimeout(pressTimer); pressTimer = null; win.clearTimeout(menuTimer); menuTimer = null; pressFrom = null; }

    doc.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'touch') return;
      var item = pressItemOf(e.target);
      swallowClick = false;
      if (view && view.isOpen() && !view.element.contains(e.target)) close();
      // A card the mouse asked for and still to come (the help files loading on first use) is not for this press.
      win.clearTimeout(hoverTimer);
      if (wantedByPointer) { wanted = null; wantedByPointer = false; }
      cancelPress();
      // A surface with item menus (interaction.md 1.5): a long press opens the menu of what is under
      // the finger, as a right click does. Controls with their own long press keep it.
      var menus = e.target.closest ? e.target.closest('[data-ia-menus]') : null;
      var timed = item && item.matches && item.matches(OWN_TARGETS) && !item.matches(MENU_TARGETS);
      if (menus && !timed && !(item && item.matches && item.matches(HELP_TARGETS))) {
        pressFrom = { x: e.clientX, y: e.clientY };
        var spot = { x: e.clientX, y: e.clientY };
        var under = e.target;
        menuTimer = win.setTimeout(function () {
          menuTimer = null;
          var el = under.isConnected ? under : doc.elementFromPoint(spot.x, spot.y);
          if (!el) return;
          menuFired = Date.now();
          swallowClick = true;
          // The surface's own lift does nothing after this (as after help).
          ui.helpPresses = (ui.helpPresses || 0) + 1;
          el.dispatchEvent(new win.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: spot.x, clientY: spot.y, button: 2 }));
        }, PRESS_MS);
        return;
      }
      if (!item) return;
      var own = item.matches && item.matches(OWN_TARGETS);
      var helped = item.matches && item.matches(HELP_TARGETS);
      if (!helped && (own || OWN_PRESS.test(item.getAttribute('data-help')))) {
        if (own && item.matches(MENU_TARGETS)) {
          pressFrom = { x: e.clientX, y: e.clientY };
          var at = { x: e.clientX, y: e.clientY };
          menuTimer = win.setTimeout(function () {
            menuTimer = null;
            if (!item.isConnected) return;
            menuFired = Date.now();
            swallowClick = true;
            item.dispatchEvent(new win.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: at.x, clientY: at.y, button: 2 }));
          }, PRESS_MS);
        }
        return;
      }
      pressFrom = { x: e.clientX, y: e.clientY };
      var pressAt = { x: e.clientX, y: e.clientY };
      pressTimer = win.setTimeout(function () {
        pressTimer = null;
        // The press may have redrawn what was under the finger (a note chosen): the item is found again where the finger is.
        if (!item.isConnected) { item = pressItemOf(doc.elementFromPoint(pressAt.x, pressAt.y)); if (!item) return; }
        swallowClick = true;
        // The surface under the finger (a drum box, a note) is told that this press became help, so its lift does nothing.
        ui.helpPresses = (ui.helpPresses || 0) + 1;
        open(item, 'sheet');
      }, PRESS_MS);
    }, true);

    doc.addEventListener('pointermove', function (e) {
      if (!pressFrom) return;
      if (Math.hypot(e.clientX - pressFrom.x, e.clientY - pressFrom.y) > ui.TOUCH_SLOP) cancelPress();
    }, true);
    doc.addEventListener('pointerup', function () {
      cancelPress();
      // A long press ends without a click on most phones; do not keep the next real one.
      if (swallowClick) win.setTimeout(function () { swallowClick = false; }, 400);
    }, true);
    doc.addEventListener('pointercancel', cancelPress, true);

    // The press that opened a card must not also press the button.
    doc.addEventListener('click', function (e) {
      if (!swallowClick) return;
      swallowClick = false;
      e.preventDefault();
      e.stopPropagation();
    }, true);
    doc.addEventListener('contextmenu', function (e) {
      if (e.isTrusted && menuFired && Date.now() - menuFired < 1500) { e.preventDefault(); e.stopPropagation(); return; }
      // The browser's own menu came first: the control has answered, so the press asks no more.
      if (e.isTrusted && menuTimer) { win.clearTimeout(menuTimer); menuTimer = null; }
      if (swallowClick || pressTimer) e.preventDefault();
    }, true);

    // "What is this?" on an item's menu (interaction.md 1.5): that item's card.
    ui.showHelp = function (item) { open(item, store && store.state && store.state.touch ? 'sheet' : 'full'); };
    return { close: close, open: open, ensure: ensure };
  }

  ui.installHelp = installHelp;
})();
